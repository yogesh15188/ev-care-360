-- =============================================================================
-- EV CARE 360 — 0005 Service operations: inspections, estimates, repairs,
-- escalations, warranty claims, spare parts and appointments
-- =============================================================================

create table if not exists private.doc_counters (
  prefix text not null,
  year integer not null,
  last_value integer not null default 0,
  primary key (prefix, year)
);

create or replace function private.next_doc_number(p_prefix text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_year integer := extract(year from timezone('utc', now()))::integer;
  v_next integer;
begin
  insert into private.doc_counters as c (prefix, year, last_value)
  values (p_prefix, v_year, 1)
  on conflict (prefix, year) do update set last_value = c.last_value + 1
  returning c.last_value into v_next;

  return upper(p_prefix) || '-' || v_year::text || '-' || lpad(v_next::text, 6, '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- inspections
-- -----------------------------------------------------------------------------
create table if not exists public.inspections (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  technician_id uuid references public.profiles (id) on delete set null,
  scheduled_for timestamptz not null,
  status public.inspection_status not null default 'scheduled',
  odometer_km integer,
  findings text,
  recommendations text,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists inspections_complaint_idx on public.inspections (complaint_id, scheduled_for desc);
create index if not exists inspections_branch_idx on public.inspections (branch_id, scheduled_for);
create index if not exists inspections_technician_idx on public.inspections (technician_id) where technician_id is not null;

-- -----------------------------------------------------------------------------
-- diagnostic_reports
-- -----------------------------------------------------------------------------
create table if not exists public.diagnostic_reports (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  inspection_id uuid references public.inspections (id) on delete set null,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  summary text not null default '',
  findings jsonb not null default '[]'::jsonb,
  file_path text,
  file_name text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists diagnostic_reports_complaint_idx on public.diagnostic_reports (complaint_id, created_at desc);

-- -----------------------------------------------------------------------------
-- repair_estimates
-- -----------------------------------------------------------------------------
create table if not exists public.repair_estimates (
  id uuid primary key default gen_random_uuid(),
  estimate_number text not null unique default private.next_doc_number('EST'),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  submitted_by uuid references public.profiles (id) on delete set null,
  line_items jsonb not null default '[]'::jsonb,
  parts_amount numeric(12, 2) not null default 0 check (parts_amount >= 0),
  labour_amount numeric(12, 2) not null default 0 check (labour_amount >= 0),
  tax_amount numeric(12, 2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12, 2) generated always as (parts_amount + labour_amount + tax_amount) stored,
  currency text not null default 'INR',
  status public.estimate_status not null default 'submitted',
  is_warranty_covered boolean not null default false,
  valid_until date,
  customer_remarks text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists repair_estimates_complaint_idx on public.repair_estimates (complaint_id, created_at desc);
create unique index if not exists repair_estimates_one_pending
  on public.repair_estimates (complaint_id) where status = 'submitted';

-- -----------------------------------------------------------------------------
-- repair_records
-- -----------------------------------------------------------------------------
create table if not exists public.repair_records (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  technician_id uuid references public.profiles (id) on delete set null,
  work_performed text not null,
  parts_replaced text,
  started_at timestamptz,
  completed_at timestamptz,
  before_attachments jsonb not null default '[]'::jsonb,
  after_attachments jsonb not null default '[]'::jsonb,
  is_warranty boolean not null default false,
  road_test_done boolean not null default false,
  resolution_report_path text,
  next_service_due date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists repair_records_complaint_idx on public.repair_records (complaint_id, created_at desc);

-- -----------------------------------------------------------------------------
-- escalations — dealership → manufacturer hand-off with full case snapshot
-- -----------------------------------------------------------------------------
create table if not exists public.escalations (
  id uuid primary key default gen_random_uuid(),
  escalation_number text not null unique default private.next_doc_number('ESC'),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  from_dealership_id uuid not null references public.dealerships (id) on delete cascade,
  from_branch_id uuid references public.branches (id) on delete set null,
  to_manufacturer_id uuid not null references public.manufacturers (id) on delete cascade,
  diagnostic_report_id uuid references public.diagnostic_reports (id) on delete set null,
  reason text not null check (char_length(btrim(reason)) >= 10),
  requested_assistance text not null,
  priority public.complaint_priority not null default 'medium',
  status public.escalation_status not null default 'open',
  snapshot jsonb not null default '{}'::jsonb,
  requested_by uuid references public.profiles (id) on delete set null,
  acknowledged_by uuid references public.profiles (id) on delete set null,
  acknowledged_at timestamptz,
  responded_by uuid references public.profiles (id) on delete set null,
  responded_at timestamptz,
  response_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists escalations_complaint_idx on public.escalations (complaint_id, created_at desc);
create index if not exists escalations_manufacturer_idx on public.escalations (to_manufacturer_id, status, created_at desc);
create unique index if not exists escalations_one_open_per_complaint
  on public.escalations (complaint_id) where status in ('open', 'acknowledged', 'approved');

-- -----------------------------------------------------------------------------
-- warranty_claims
-- -----------------------------------------------------------------------------
create table if not exists public.warranty_claims (
  id uuid primary key default gen_random_uuid(),
  claim_number text not null unique default private.next_doc_number('WCL'),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  escalation_id uuid references public.escalations (id) on delete set null,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  claim_type text not null check (claim_type in ('battery_replacement', 'motor_replacement', 'component_replacement', 'repair', 'labour', 'other')),
  description text not null default '',
  requested_by_dealership_id uuid references public.dealerships (id) on delete set null,
  requested_amount numeric(12, 2) check (requested_amount is null or requested_amount >= 0),
  approved_amount numeric(12, 2) check (approved_amount is null or approved_amount >= 0),
  status public.warranty_claim_status not null default 'pending',
  decision_by uuid references public.profiles (id) on delete set null,
  decision_reason text,
  decided_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint warranty_claims_decision_chk check (
    status not in ('approved', 'rejected') or (decision_by is not null and decision_reason is not null and btrim(decision_reason) <> '')
  )
);

create index if not exists warranty_claims_complaint_idx on public.warranty_claims (complaint_id, created_at desc);
create index if not exists warranty_claims_vehicle_idx on public.warranty_claims (vehicle_id);
create index if not exists warranty_claims_status_idx on public.warranty_claims (status);

-- -----------------------------------------------------------------------------
-- spare_parts_requests
-- -----------------------------------------------------------------------------
create table if not exists public.spare_parts_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique default private.next_doc_number('SPR'),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  escalation_id uuid references public.escalations (id) on delete set null,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  part_name text not null,
  part_number text,
  quantity integer not null default 1 check (quantity between 1 and 100),
  estimated_cost numeric(12, 2) check (estimated_cost is null or estimated_cost >= 0),
  status public.spare_part_status not null default 'requested',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  required_by date,
  expected_delivery_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists spare_parts_complaint_idx on public.spare_parts_requests (complaint_id, created_at desc);
create index if not exists spare_parts_dealership_idx on public.spare_parts_requests (dealership_id, status);

-- -----------------------------------------------------------------------------
-- appointments
-- -----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid references public.complaints (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  type public.appointment_type not null default 'inspection',
  scheduled_for timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists appointments_customer_idx on public.appointments (customer_id, scheduled_for desc);
create index if not exists appointments_branch_idx on public.appointments (branch_id, scheduled_for);
create index if not exists appointments_complaint_idx on public.appointments (complaint_id);

-- updated_at
do $$
declare t text;
begin
  foreach t in array array['inspections', 'repair_estimates', 'repair_records', 'escalations', 'warranty_claims', 'spare_parts_requests', 'appointments']
  loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$s', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$s for each row execute function private.set_updated_at()', t);
  end loop;
end $$;
