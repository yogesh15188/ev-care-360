-- =============================================================================
-- EV CARE 360 — 0003 Vehicle catalogue, customer vehicles and documents
-- =============================================================================

-- -----------------------------------------------------------------------------
-- vehicle_models — dynamically managed by Super Admin
-- -----------------------------------------------------------------------------
create table if not exists public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid not null references public.manufacturers (id) on delete cascade,
  name text not null,
  slug text not null,
  segment text,
  body_type text check (body_type in ('hatchback', 'sedan', 'suv', 'crossover', 'mpv', 'other')),
  image_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint vehicle_models_slug_uidx unique (manufacturer_id, slug)
);

create index if not exists vehicle_models_manufacturer_idx on public.vehicle_models (manufacturer_id, sort_order);

-- -----------------------------------------------------------------------------
-- vehicle_variants — technical data is operator-managed and flagged when unverified
-- -----------------------------------------------------------------------------
create table if not exists public.vehicle_variants (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.vehicle_models (id) on delete cascade,
  name text not null,
  battery_capacity_kwh numeric(6, 2) check (battery_capacity_kwh is null or battery_capacity_kwh between 1 and 300),
  usable_battery_kwh numeric(6, 2),
  range_km integer check (range_km is null or range_km between 50 and 1500),
  motor_power_kw numeric(7, 2),
  motor_type text,
  charger_type text,
  fast_charge_supported boolean,
  seats smallint check (seats is null or seats between 2 and 9),
  specs_verified boolean not null default false,
  data_source text not null default 'pending_verification',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint vehicle_variants_name_uidx unique (model_id, name)
);

create index if not exists vehicle_variants_model_idx on public.vehicle_variants (model_id, sort_order);

-- -----------------------------------------------------------------------------
-- vehicles — customer garages. Multiple vehicles per account.
-- -----------------------------------------------------------------------------
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  manufacturer_id uuid not null references public.manufacturers (id) on delete restrict,
  model_id uuid not null references public.vehicle_models (id) on delete restrict,
  variant_id uuid references public.vehicle_variants (id) on delete set null,
  registration_number text not null,
  chassis_number text,
  motor_number text,
  battery_serial_number text,
  battery_capacity_kwh numeric(6, 2),
  manufacturing_year smallint check (manufacturing_year is null or manufacturing_year between 2000 and 2100),
  purchase_date date,
  registration_date date,
  colour text,
  odometer_km integer not null default 0 check (odometer_km >= 0 and odometer_km <= 2000000),
  odometer_updated_at timestamptz,
  selling_dealership_id uuid references public.dealerships (id) on delete set null,
  preferred_branch_id uuid references public.branches (id) on delete set null,
  warranty_status text not null default 'unknown' check (warranty_status in ('active', 'expired', 'extended', 'unknown')),
  warranty_expiry_date date,
  insurance_provider text,
  insurance_policy_number text,
  insurance_expiry_date date,
  previous_service_history text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint vehicles_registration_format_chk check (registration_number ~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$'),
  constraint vehicles_chassis_format_chk check (chassis_number is null or chassis_number ~ '^[A-HJ-NPR-Z0-9]{11,17}$'),
  constraint vehicles_vin_uidx unique (chassis_number)
);

create index if not exists vehicles_owner_idx on public.vehicles (owner_id);
create index if not exists vehicles_registration_idx on public.vehicles (registration_number);
create unique index if not exists vehicles_verified_registration_uidx
  on public.vehicles (registration_number) where verification_status = 'verified';
create index if not exists vehicles_model_idx on public.vehicles (model_id);
create index if not exists vehicles_manufacturer_idx on public.vehicles (manufacturer_id);
create index if not exists vehicles_branch_idx on public.vehicles (preferred_branch_id);

-- -----------------------------------------------------------------------------
-- vehicle_documents — RC, invoice, insurance copy, vehicle photographs
-- storage_path convention: <owner_id>/<vehicle_id>/<uuid>-<filename>
-- -----------------------------------------------------------------------------
create table if not exists public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  doc_type public.vehicle_doc_type not null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  is_verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  constraint vehicle_documents_path_uidx unique (storage_path)
);

create index if not exists vehicle_documents_vehicle_idx on public.vehicle_documents (vehicle_id);
create index if not exists vehicle_documents_owner_idx on public.vehicle_documents (owner_id);

-- -----------------------------------------------------------------------------
-- Registration normalisation + duplicate protection
-- -----------------------------------------------------------------------------
create or replace function private.prepare_vehicle_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing record;
begin
  new.registration_number := private.normalize_registration_number(new.registration_number);
  if not private.is_valid_indian_registration(new.registration_number) then
    raise exception 'Invalid Indian vehicle registration number. Expected format like TN01AB1234.'
      using errcode = '23514';
  end if;

  new.chassis_number := nullif(upper(regexp_replace(coalesce(new.chassis_number, ''), '[^A-Za-z0-9]', '', 'g')), '');
  new.battery_serial_number := private.normalize_text(new.battery_serial_number);
  new.colour := private.normalize_text(new.colour);

  -- A registration number can only be verified once across the platform.
  select v.id, v.owner_id, v.verification_status into v_existing
  from public.vehicles v
  where v.registration_number = new.registration_number
    and v.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
    and v.verification_status = 'verified'
  limit 1;

  if found and new.verification_status = 'verified' then
    raise exception 'This registration number is already verified on another vehicle.' using errcode = '23505';
  end if;

  -- If the same owner already added this vehicle, block duplicate garaging
  if exists (
    select 1 from public.vehicles v
    where v.owner_id = new.owner_id
      and v.registration_number = new.registration_number
      and v.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) then
    raise exception 'You have already registered this vehicle.' using errcode = '23505';
  end if;

  -- Model must belong to the selected manufacturer
  if not exists (
    select 1 from public.vehicle_models m where m.id = new.model_id and m.manufacturer_id = new.manufacturer_id
  ) then
    raise exception 'Vehicle model does not belong to the selected manufacturer.' using errcode = '23514';
  end if;

  if new.variant_id is not null and not exists (
    select 1 from public.vehicle_variants vv where vv.id = new.variant_id and vv.model_id = new.model_id
  ) then
    raise exception 'Variant does not belong to the selected model.' using errcode = '23514';
  end if;

  if new.odometer_updated_at is null then
    new.odometer_updated_at := timezone('utc', now());
  end if;

  if new.manufacturing_year is not null and new.manufacturing_year > extract(year from timezone('utc', now())) + 1 then
    raise exception 'Manufacturing year cannot be in the future.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_vehicles_prepare on public.vehicles;
create trigger trg_vehicles_prepare
  before insert or update of registration_number, chassis_number, model_id, variant_id, manufacturer_id, owner_id, verification_status
  on public.vehicles
  for each row execute function private.prepare_vehicle_row();

drop trigger if exists trg_vehicles_updated on public.vehicles;
create trigger trg_vehicles_updated before update on public.vehicles
  for each row execute function private.set_updated_at();

drop trigger if exists trg_vehicle_models_updated on public.vehicle_models;
create trigger trg_vehicle_models_updated before update on public.vehicle_models
  for each row execute function private.set_updated_at();

drop trigger if exists trg_vehicle_variants_updated on public.vehicle_variants;
create trigger trg_vehicle_variants_updated before update on public.vehicle_variants
  for each row execute function private.set_updated_at();

-- Only one primary vehicle per owner
create unique index if not exists vehicles_primary_per_owner_uidx on public.vehicles (owner_id) where is_primary and is_active;

-- Vehicle documents: ensure parent vehicle belongs to the uploading owner
create or replace function private.guard_vehicle_document()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.vehicles v where v.id = new.vehicle_id and v.owner_id = new.owner_id) then
    raise exception 'Vehicle does not belong to this owner.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_vehicle_documents_guard on public.vehicle_documents;
create trigger trg_vehicle_documents_guard
  before insert or update on public.vehicle_documents
  for each row execute function private.guard_vehicle_document();
