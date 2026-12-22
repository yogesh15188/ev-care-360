-- =============================================================================
-- EV CARE 360 — 0004 Complaints: categories, complaints, attachments, history, assignments
-- =============================================================================

-- -----------------------------------------------------------------------------
-- complaint_categories — platform-wide (manufacturer_id null) or manufacturer-specific
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_categories (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  icon text,
  default_priority public.complaint_priority not null default 'medium',
  is_safety_critical boolean not null default false,
  triggers_emergency boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists complaint_categories_code_uidx
  on public.complaint_categories (coalesce(manufacturer_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

create index if not exists complaint_categories_active_idx on public.complaint_categories (is_active, sort_order);

-- -----------------------------------------------------------------------------
-- Year-scoped complaint number sequence → EVC-2026-000001
-- -----------------------------------------------------------------------------
create table if not exists private.complaint_counters (
  year integer primary key,
  last_value integer not null default 0
);

create or replace function private.next_complaint_number(p_year integer default null)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_year integer := coalesce(p_year, extract(year from timezone('utc', now()))::integer);
  v_next integer;
begin
  insert into private.complaint_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update set last_value = c.last_value + 1
  returning c.last_value into v_next;

  return 'EVC-' || v_year::text || '-' || lpad(v_next::text, 6, '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- complaints
-- -----------------------------------------------------------------------------
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_number text not null unique,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  category_id uuid not null references public.complaint_categories (id) on delete restrict,

  title text not null check (char_length(btrim(title)) between 4 and 160),
  description text not null default '' check (char_length(description) <= 8000),

  incident_at timestamptz,
  frequency public.complaint_frequency not null default 'once',

  location_lat numeric(9, 6),
  location_lng numeric(9, 6),
  location_address text,
  location_city text,
  location_state text,
  location_consent boolean not null default false,

  odometer_km integer check (odometer_km is null or (odometer_km >= 0 and odometer_km <= 2000000)),
  battery_percentage smallint check (battery_percentage is null or (battery_percentage between 0 and 100)),
  estimated_range_km integer check (estimated_range_km is null or (estimated_range_km >= 0 and estimated_range_km <= 1500)),
  warning_messages text[] not null default '{}',
  charging_conditions text,
  vehicle_condition text check (vehicle_condition is null or vehicle_condition in ('drivable', 'limited', 'not_drivable', 'towed', 'at_dealership')),
  previous_occurrence boolean not null default false,
  previous_repair_details text,

  preferred_service_date date,
  preferred_contact_method text not null default 'app'
    check (preferred_contact_method in ('app', 'phone', 'sms', 'whatsapp', 'email')),
  priority public.complaint_priority not null default 'medium',
  priority_overridden boolean not null default false,

  status public.complaint_status not null default 'draft',
  responsible_party public.responsible_party not null default 'customer',

  manufacturer_id uuid not null references public.manufacturers (id) on delete restrict,
  current_dealership_id uuid references public.dealerships (id) on delete set null,
  current_branch_id uuid references public.branches (id) on delete set null,
  assigned_technician_id uuid references public.profiles (id) on delete set null,

  source public.complaint_source not null default 'mobile_app',
  language text not null default 'en' check (language in ('en', 'ta', 'hi')),

  sla_ack_due_at timestamptz,
  sla_resolve_due_at timestamptz,
  sla_confirm_due_at timestamptz,
  first_acknowledged_at timestamptz,
  first_response_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  resolution_party public.responsible_party,
  resolution_summary text,
  reopened_count smallint not null default 0,
  escalation_level smallint not null default 0,

  ai_summary text,
  ai_suggested_priority public.complaint_priority,
  ai_category_confidence numeric(4, 3),
  ai_language text,
  ai_duplicate_of uuid references public.complaints (id) on delete set null,
  ai_processed_at timestamptz,
  ai_review_required boolean not null default false,

  submitted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  search_vector tsvector generated always as (
    to_tsvector('simple',
      coalesce(complaint_number, '') || ' ' || coalesce(title, '') || ' ' || coalesce(description, '') || ' ' ||
      coalesce(resolution_summary, '') || ' ' || coalesce(location_city, '') || ' ' || coalesce(location_state, ''))
  ) stored,
  constraint complaints_emergency_flag_chk check (priority <> 'emergency' or status <> 'draft')
);

create index if not exists complaints_customer_idx on public.complaints (customer_id, created_at desc);
create index if not exists complaints_vehicle_idx on public.complaints (vehicle_id);
create index if not exists complaints_status_idx on public.complaints (status);
create index if not exists complaints_priority_idx on public.complaints (priority);
create index if not exists complaints_dealership_idx on public.complaints (current_dealership_id) where current_dealership_id is not null;
create index if not exists complaints_branch_idx on public.complaints (current_branch_id) where current_branch_id is not null;
create index if not exists complaints_manufacturer_idx on public.complaints (manufacturer_id, created_at desc);
create index if not exists complaints_category_idx on public.complaints (category_id);
create index if not exists complaints_created_idx on public.complaints (created_at desc);
create index if not exists complaints_sla_idx on public.complaints (sla_ack_due_at) where sla_ack_due_at is not null and first_acknowledged_at is null;
create index if not exists complaints_search_idx on public.complaints using gin (search_vector);
create index if not exists complaints_title_trgm_idx on public.complaints using gin (title extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- complaint_attachments
-- storage_path convention: complaint-media/<complaint_id>/<uploader_id>/<uuid>-<filename>
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_attachments (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  kind public.attachment_kind not null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 1 and 3600),
  caption text,
  transcription text,
  is_internal boolean not null default false,
  scan_status text not null default 'pending' check (scan_status in ('pending', 'clean', 'rejected')),
  created_at timestamptz not null default timezone('utc', now()),
  constraint complaint_attachments_path_uidx unique (storage_path)
);

create index if not exists complaint_attachments_complaint_idx on public.complaint_attachments (complaint_id, created_at);
create index if not exists complaint_attachments_uploader_idx on public.complaint_attachments (uploaded_by);

create or replace function private.validate_attachment()
returns trigger
language plpgsql
as $$
declare
  v_limit bigint;
  v_allowed text[];
begin
  if new.kind = 'image' then
    v_limit := 10485760; v_allowed := array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  elsif new.kind = 'video' then
    v_limit := 104857600; v_allowed := array['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'];
  elsif new.kind = 'audio' then
    v_limit := 26214400; v_allowed := array['audio/m4a', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/3gpp'];
  else
    v_limit := 26214400; v_allowed := array['application/pdf', 'image/jpeg', 'image/png', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
  end if;

  if new.size_bytes > v_limit then
    raise exception 'Attachment exceeds the % MB limit for %.', (v_limit / 1048576), new.kind using errcode = '23514';
  end if;
  if not (new.mime_type = any (v_allowed)) then
    raise exception 'Unsupported file type: %', new.mime_type using errcode = '23514';
  end if;
  if position(new.complaint_id::text in new.storage_path) = 0 then
    raise exception 'Attachment path must be scoped to the complaint.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_complaint_attachments_validate on public.complaint_attachments;
create trigger trg_complaint_attachments_validate
  before insert or update on public.complaint_attachments
  for each row execute function private.validate_attachment();

-- -----------------------------------------------------------------------------
-- complaint_status_history — append-only audit of every workflow transition
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_status_history (
  id bigserial primary key,
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  from_status public.complaint_status,
  to_status public.complaint_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_by_role public.app_role not null default 'customer',
  actor_org_type public.org_type,
  actor_org_id uuid,
  remarks text,
  attachments jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists complaint_status_history_complaint_idx on public.complaint_status_history (complaint_id, created_at);
create index if not exists complaint_status_history_created_idx on public.complaint_status_history (created_at desc);

create or replace function private.protect_history_rows()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Complaint history is immutable. Append a new event instead.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_complaint_history_immutable on public.complaint_status_history;
create trigger trg_complaint_history_immutable
  before update or delete on public.complaint_status_history
  for each row execute function private.protect_history_rows();

-- -----------------------------------------------------------------------------
-- complaint_assignments — who is responsible for a complaint and when
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_assignments (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  target_type public.assignment_target not null,
  dealership_id uuid references public.dealerships (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete cascade,
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  assigned_user_id uuid references public.profiles (id) on delete set null,
  assigned_by uuid references public.profiles (id) on delete set null,
  reason text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  constraint complaint_assignments_target_chk check (
    (target_type = 'dealership' and dealership_id is not null and branch_id is not null)
    or (target_type = 'manufacturer' and manufacturer_id is not null)
    or (target_type = 'platform')
    or (target_type = 'technician' and assigned_user_id is not null)
  )
);

create index if not exists complaint_assignments_complaint_idx on public.complaint_assignments (complaint_id, created_at desc);
create index if not exists complaint_assignments_branch_active_idx on public.complaint_assignments (branch_id) where is_active;
create unique index if not exists complaint_assignments_one_active_org
  on public.complaint_assignments (complaint_id, target_type, coalesce(dealership_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(manufacturer_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_active;

-- -----------------------------------------------------------------------------
-- Complaint insert preparation: numbering, ownership, default routing, SLA stamps
-- -----------------------------------------------------------------------------
create or replace function private.prepare_complaint_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_vehicle record;
  v_category record;
  v_branch uuid;
begin
  new.title := private.normalize_text(new.title);
  new.description := btrim(coalesce(new.description, ''));

  -- Ownership: customers may only raise complaints for their own vehicles
  select v.*, d.manufacturer_id as dealer_manufacturer into v_vehicle
  from public.vehicles v
  left join public.dealerships d on d.id = v.selling_dealership_id
  where v.id = new.vehicle_id;

  if not found then
    raise exception 'Vehicle not found.' using errcode = '23503';
  end if;
  if v_vehicle.owner_id <> new.customer_id then
    raise exception 'You can only raise complaints for vehicles you own.' using errcode = '42501';
  end if;

  new.manufacturer_id := v_vehicle.manufacturer_id;

  if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
    select * into v_category from public.complaint_categories where id = new.category_id and is_active;
    if not found then
      raise exception 'Complaint category is not available.' using errcode = '23503';
    end if;
    if v_category.manufacturer_id is not null and v_category.manufacturer_id <> new.manufacturer_id then
      raise exception 'Category does not apply to this manufacturer.' using errcode = '23514';
    end if;
  else
    select * into v_category from public.complaint_categories where id = new.category_id;
  end if;

  if new.complaint_number is null or btrim(new.complaint_number) = '' then
    new.complaint_number := private.next_complaint_number();
  end if;

  -- Safety-critical categories can never be filed below High priority
  if v_category.is_safety_critical and new.priority in ('low', 'medium')
     and (tg_op = 'INSERT' or new.priority is distinct from old.priority) then
    new.priority := 'high';
    new.priority_overridden := true;
  end if;

  -- Default routing to the customer's preferred service branch, else selling dealership's first service branch
  if new.current_branch_id is null then
    v_branch := v_vehicle.preferred_branch_id;
    if v_branch is null and v_vehicle.selling_dealership_id is not null then
      select b.id into v_branch from public.branches b
      where b.dealership_id = v_vehicle.selling_dealership_id and b.is_service_centre and b.status = 'active'
      order by b.created_at limit 1;
    end if;
    new.current_branch_id := v_branch;
  end if;

  if new.current_branch_id is not null then
    select b.dealership_id into new.current_dealership_id from public.branches b where b.id = new.current_branch_id;
  end if;

  if new.status = 'submitted' then
    new.submitted_at := coalesce(new.submitted_at, timezone('utc', now()));
    if new.current_dealership_id is not null then
      new.responsible_party := 'dealership';
    end if;
  end if;

  -- Keep the odometer snapshot on the vehicle in sync when the reading is higher
  if new.odometer_km is not null and new.odometer_km > coalesce(v_vehicle.odometer_km, 0) then
    update public.vehicles
       set odometer_km = new.odometer_km,
           odometer_updated_at = timezone('utc', now())
     where id = new.vehicle_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_complaints_prepare on public.complaints;
create trigger trg_complaints_prepare
  before insert or update of vehicle_id, customer_id, category_id, priority, status, current_branch_id
  on public.complaints
  for each row execute function private.prepare_complaint_row();

drop trigger if exists trg_complaints_updated on public.complaints;
create trigger trg_complaints_updated before update on public.complaints
  for each row execute function private.set_updated_at();

drop trigger if exists trg_complaint_categories_updated on public.complaint_categories;
create trigger trg_complaint_categories_updated before update on public.complaint_categories
  for each row execute function private.set_updated_at();
