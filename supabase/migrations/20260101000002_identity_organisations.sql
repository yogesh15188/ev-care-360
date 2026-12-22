-- =============================================================================
-- EV CARE 360 — 0002 Identity, RBAC and organisations
-- =============================================================================

-- -----------------------------------------------------------------------------
-- roles (reference data for the four primary roles)
-- -----------------------------------------------------------------------------
create table if not exists public.roles (
  key public.app_role primary key,
  name text not null,
  description text not null default '',
  is_privileged boolean not null default false,
  requires_mfa boolean not null default false,
  permissions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- profiles — one row per authenticated identity (auth.uid()).
-- With Supabase's third-party Firebase Auth integration there is no auth.users
-- row, so profiles.id is intentionally a standalone UUID that equals the
-- Firebase UID / JWT `sub` claim. Profiles are created by public.ensure_profile().
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key,
  full_name text not null default '',
  email text,
  phone text,
  alt_phone text,
  avatar_url text,
  address_line text,
  city text,
  district text,
  state text,
  pincode text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta', 'hi')),
  preferred_contact_method text not null default 'app'
    check (preferred_contact_method in ('app', 'phone', 'sms', 'whatsapp', 'email')),
  primary_role public.app_role not null default 'customer',
  is_active boolean not null default true,
  mfa_enrolled boolean not null default false,
  last_seen_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint profiles_pincode_chk check (pincode is null or private.is_valid_pin_code(pincode)),
  constraint profiles_phone_chk check (phone is null or phone ~ '^\+?[0-9]{10,15}$'),
  constraint profiles_alt_phone_chk check (alt_phone is null or alt_phone ~ '^\+?[0-9]{10,15}$')
);

create unique index if not exists profiles_email_uidx on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_phone_idx on public.profiles (phone);
create index if not exists profiles_primary_role_idx on public.profiles (primary_role);
create index if not exists profiles_location_idx on public.profiles (state, district, city);

-- -----------------------------------------------------------------------------
-- manufacturers
-- -----------------------------------------------------------------------------
create table if not exists public.manufacturers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  legal_name text,
  logo_url text,
  website text,
  support_email text,
  support_phone text,
  emergency_phone text,
  gstin text,
  status public.entity_status not null default 'pending_approval',
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists manufacturers_name_uidx on public.manufacturers (lower(name));

-- -----------------------------------------------------------------------------
-- dealerships (owned by a manufacturer)
-- -----------------------------------------------------------------------------
create table if not exists public.dealerships (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid not null references public.manufacturers (id) on delete restrict,
  name text not null,
  legal_name text,
  code text not null,
  email text,
  phone text,
  gstin text,
  status public.entity_status not null default 'pending_approval',
  onboarded_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists dealerships_code_uidx on public.dealerships (code);
create unique index if not exists dealerships_name_per_mfr_uidx on public.dealerships (manufacturer_id, lower(name));
create index if not exists dealerships_manufacturer_idx on public.dealerships (manufacturer_id);
create index if not exists dealerships_status_idx on public.dealerships (status);

-- -----------------------------------------------------------------------------
-- branches / service centres
-- -----------------------------------------------------------------------------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  name text not null,
  code text not null,
  is_service_centre boolean not null default true,
  is_sales_outlet boolean not null default true,
  contact_person text,
  phone text,
  email text,
  address_line text,
  city text not null,
  district text not null,
  state text not null,
  pincode text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  working_hours jsonb not null default '{"mon_sat":"09:00-18:30","sun":"closed"}'::jsonb,
  status public.entity_status not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint branches_code_uidx unique (dealership_id, code),
  constraint branches_pincode_chk check (pincode is null or private.is_valid_pin_code(pincode))
);

create index if not exists branches_dealership_idx on public.branches (dealership_id);
create index if not exists branches_geo_idx on public.branches (state, district, city);
create index if not exists branches_service_idx on public.branches (is_service_centre) where status = 'active';

-- -----------------------------------------------------------------------------
-- organization_memberships — authoritative source for privileged RBAC.
-- Customers never hold a membership row; they are identified by profiles.primary_role.
-- -----------------------------------------------------------------------------
create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  org_type public.org_type not null,
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  dealership_id uuid references public.dealerships (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete cascade,
  status public.membership_status not null default 'pending',
  designation text,
  employee_id text,
  request_note text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rejected_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint org_memberships_role_not_customer check (role <> 'customer'),
  constraint org_memberships_scope_chk check (
    (role = 'super_admin' and org_type = 'platform' and manufacturer_id is null and dealership_id is null and branch_id is null)
    or (role = 'manufacturer_owner' and org_type = 'manufacturer' and manufacturer_id is not null and dealership_id is null and branch_id is null)
    or (role = 'dealership_owner' and org_type = 'dealership' and dealership_id is not null)
  )
);

create unique index if not exists org_memberships_unique_active_pending
  on public.organization_memberships (
    user_id,
    coalesce(manufacturer_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(dealership_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where status in ('pending', 'active');

create index if not exists org_memberships_user_idx on public.organization_memberships (user_id);
create index if not exists org_memberships_manufacturer_idx on public.organization_memberships (manufacturer_id) where status = 'active';
create index if not exists org_memberships_dealership_idx on public.organization_memberships (dealership_id) where status = 'active';
create index if not exists org_memberships_status_idx on public.organization_memberships (status);

-- Super administrators are provisioned only by trusted server-side roles (service_role / postgres).
create or replace function private.guard_privileged_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role = 'super_admin' then
    if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
       and session_user not in ('postgres', 'supabase_admin')
       and coalesce(current_setting('app.provisioning', true), '') <> 'on' then
      raise exception 'super_admin accounts can only be provisioned by the platform owner' using errcode = '42501';
    end if;
  end if;
  if new.role = 'manufacturer_owner' and new.manufacturer_id is not null then
    if not exists (select 1 from public.manufacturers m where m.id = new.manufacturer_id and m.status in ('active', 'pending_approval')) then
      raise exception 'manufacturer organisation is not eligible for membership' using errcode = '23514';
    end if;
  end if;
  if new.role = 'dealership_owner' and new.dealership_id is not null then
    if not exists (select 1 from public.dealerships d where d.id = new.dealership_id and d.status in ('active', 'pending_approval')) then
      raise exception 'dealership organisation is not eligible for membership' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_org_memberships_guard on public.organization_memberships;
create trigger trg_org_memberships_guard
  before insert or update of role, org_type, manufacturer_id, dealership_id, status
  on public.organization_memberships
  for each row execute function private.guard_privileged_membership();

-- Keep profiles.primary_role in sync with active memberships; highest privilege wins.
create or replace function private.sync_primary_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid;
  v_role public.app_role;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id;
  else
    v_user := new.user_id;
  end if;

  select m.role into v_role
  from public.organization_memberships m
  where m.user_id = v_user and m.status = 'active'
  order by case m.role
    when 'super_admin' then 4
    when 'manufacturer_owner' then 3
    when 'dealership_owner' then 2
    else 1
  end desc
  limit 1;

  update public.profiles
     set primary_role = coalesce(v_role, 'customer'),
         updated_at = timezone('utc', now())
   where id = v_user;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_org_memberships_sync_role on public.organization_memberships;
create trigger trg_org_memberships_sync_role
  after insert or update or delete on public.organization_memberships
  for each row execute function private.sync_primary_role();

-- NOTE: profile bootstrap lives in public.ensure_profile() (see 0015_identity_bridge.sql).
-- Application roles are NEVER read from Firebase custom claims or client metadata —
-- they are derived exclusively from public.organization_memberships.

-- updated_at triggers
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function private.set_updated_at();

drop trigger if exists trg_manufacturers_updated on public.manufacturers;
create trigger trg_manufacturers_updated before update on public.manufacturers
  for each row execute function private.set_updated_at();

drop trigger if exists trg_dealerships_updated on public.dealerships;
create trigger trg_dealerships_updated before update on public.dealerships
  for each row execute function private.set_updated_at();

drop trigger if exists trg_branches_updated on public.branches;
create trigger trg_branches_updated before update on public.branches
  for each row execute function private.set_updated_at();

drop trigger if exists trg_org_memberships_updated on public.organization_memberships;
create trigger trg_org_memberships_updated before update on public.organization_memberships
  for each row execute function private.set_updated_at();
