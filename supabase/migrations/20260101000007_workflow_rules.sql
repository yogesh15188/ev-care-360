-- =============================================================================
-- EV CARE 360 — 0007 Workflow rules, SLA configuration, status metadata,
-- platform settings, emergency contacts and immutable audit logging
-- =============================================================================

-- -----------------------------------------------------------------------------
-- status metadata (drives UI labels, colours and dashboard aggregation)
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_status_meta (
  status public.complaint_status primary key,
  label text not null,
  description text not null default '',
  customer_label text,
  is_terminal boolean not null default false,
  is_resolved boolean not null default false,
  is_open boolean not null default true,
  tone text not null default 'slate' check (tone in ('slate', 'blue', 'cyan', 'amber', 'red', 'emerald', 'violet')),
  sort_order integer not null default 0
);

insert into public.complaint_status_meta (status, label, description, customer_label, is_terminal, is_resolved, is_open, tone, sort_order) values
  ('draft', 'Draft', 'Saved but not submitted', 'Draft', false, false, false, 'slate', 1),
  ('submitted', 'Submitted', 'Waiting for assignment to a dealership', 'Submitted', false, false, true, 'blue', 2),
  ('assigned_to_dealership', 'Assigned to Dealership', 'Routed to the selected service centre', 'Assigned to service centre', false, false, true, 'blue', 3),
  ('acknowledged', 'Acknowledged', 'Dealership has accepted ownership', 'Acknowledged by service centre', false, false, true, 'cyan', 4),
  ('inspection_scheduled', 'Inspection Scheduled', 'Inspection appointment booked', 'Inspection scheduled', false, false, true, 'cyan', 5),
  ('under_inspection', 'Under Inspection', 'Technician is diagnosing the vehicle', 'Vehicle under inspection', false, false, true, 'cyan', 6),
  ('in_progress', 'In Progress', 'Repair or diagnostic work in progress', 'Work in progress', false, false, true, 'blue', 7),
  ('awaiting_customer_response', 'Awaiting Customer Response', 'Dealership needs information or approval', 'Action needed from you', false, false, true, 'amber', 8),
  ('awaiting_spare_parts', 'Awaiting Spare Parts', 'Waiting for a part to arrive', 'Awaiting spare part', false, false, true, 'amber', 9),
  ('awaiting_warranty_approval', 'Awaiting Warranty Approval', 'Warranty claim awaiting manufacturer decision', 'Warranty approval in progress', false, false, true, 'amber', 10),
  ('escalated_to_manufacturer', 'Escalated to Manufacturer', 'Forwarded for technical or warranty support', 'Escalated to manufacturer', false, false, true, 'violet', 11),
  ('under_manufacturer_review', 'Under Manufacturer Review', 'Manufacturer engineering team reviewing the case', 'Under manufacturer review', false, false, true, 'violet', 12),
  ('manufacturer_approved', 'Manufacturer Approved', 'Manufacturer approved the requested action', 'Approved by manufacturer', false, false, true, 'violet', 13),
  ('returned_to_dealership', 'Returned to Dealership', 'Manufacturer returned the case with instructions', 'Returned to service centre', false, false, true, 'blue', 14),
  ('repair_completed', 'Repair Completed', 'Repair work finished, resolution being prepared', 'Repair completed', false, false, true, 'cyan', 15),
  ('resolved_by_dealership', 'Resolved by Dealership', 'Dealership submitted the resolution report', 'Resolved — awaiting your confirmation', false, true, true, 'emerald', 16),
  ('resolved_by_manufacturer', 'Resolved by Manufacturer', 'Manufacturer resolved the complaint directly', 'Resolved by manufacturer — awaiting your confirmation', false, true, true, 'emerald', 17),
  ('awaiting_customer_confirmation', 'Awaiting Customer Confirmation', 'Customer requested time to verify the fix', 'Awaiting your confirmation', false, true, true, 'emerald', 18),
  ('closed', 'Closed', 'Customer confirmed resolution or auto-closed', 'Closed', true, true, false, 'emerald', 19),
  ('reopened', 'Reopened', 'Customer reopened the complaint with a reason', 'Reopened', false, false, true, 'red', 20),
  ('cancelled', 'Cancelled', 'Complaint withdrawn or cancelled', 'Cancelled', true, false, false, 'slate', 21)
on conflict (status) do update
  set label = excluded.label, description = excluded.description, customer_label = excluded.customer_label,
      is_terminal = excluded.is_terminal, is_resolved = excluded.is_resolved, is_open = excluded.is_open,
      tone = excluded.tone, sort_order = excluded.sort_order;

-- -----------------------------------------------------------------------------
-- SLA rules — global per priority, optionally overridden per manufacturer
-- -----------------------------------------------------------------------------
create table if not exists public.sla_rules (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  name text not null,
  priority public.complaint_priority not null,
  ack_minutes integer not null check (ack_minutes between 5 and 20160),
  resolve_minutes integer not null check (resolve_minutes between 30 and 129600),
  escalate_to_manufacturer_after_minutes integer check (escalate_to_manufacturer_after_minutes is null or escalate_to_manufacturer_after_minutes > 0),
  notify_super_admin_after_minutes integer check (notify_super_admin_after_minutes is null or notify_super_admin_after_minutes > 0),
  reminder_offsets_minutes integer[] not null default '{60}',
  auto_close_after_days integer not null default 7 check (auto_close_after_days between 1 and 60),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists sla_rules_scope_priority_uidx
  on public.sla_rules (coalesce(manufacturer_id, '00000000-0000-0000-0000-000000000000'::uuid), priority)
  where is_active;

-- -----------------------------------------------------------------------------
-- complaint_status_transitions — the ONLY authority on allowed workflow moves
-- -----------------------------------------------------------------------------
create table if not exists public.complaint_status_transitions (
  from_status public.complaint_status not null,
  to_status public.complaint_status not null,
  allowed_roles public.app_role[] not null,
  requires_remarks boolean not null default false,
  next_responsible_party public.responsible_party,
  is_active boolean not null default true,
  primary key (from_status, to_status),
  constraint transitions_not_same check (from_status <> to_status)
);

insert into public.complaint_status_transitions (from_status, to_status, allowed_roles, requires_remarks, next_responsible_party) values
  -- draft
  ('draft', 'submitted', '{customer}', false, 'dealership'),
  ('draft', 'cancelled', '{customer,super_admin}', false, null),
  -- submitted
  ('submitted', 'assigned_to_dealership', '{customer,super_admin}', false, 'dealership'),
  ('submitted', 'cancelled', '{customer,super_admin}', true, null),
  -- assigned
  ('assigned_to_dealership', 'acknowledged', '{dealership_owner,super_admin}', false, 'dealership'),
  ('assigned_to_dealership', 'cancelled', '{customer,super_admin}', true, null),
  -- acknowledged
  ('acknowledged', 'inspection_scheduled', '{dealership_owner,super_admin}', false, 'dealership'),
  ('acknowledged', 'in_progress', '{dealership_owner,super_admin}', false, 'dealership'),
  ('acknowledged', 'awaiting_customer_response', '{dealership_owner,manufacturer_owner,super_admin}', true, 'customer'),
  ('acknowledged', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('acknowledged', 'resolved_by_dealership', '{dealership_owner,super_admin}', true, 'customer'),
  ('acknowledged', 'cancelled', '{customer,super_admin}', true, null),
  -- inspection scheduled
  ('inspection_scheduled', 'under_inspection', '{dealership_owner,super_admin}', false, 'dealership'),
  ('inspection_scheduled', 'in_progress', '{dealership_owner,super_admin}', false, 'dealership'),
  ('inspection_scheduled', 'awaiting_customer_response', '{dealership_owner,super_admin}', true, 'customer'),
  ('inspection_scheduled', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('inspection_scheduled', 'cancelled', '{customer,super_admin}', true, null),
  -- under inspection
  ('under_inspection', 'in_progress', '{dealership_owner,super_admin}', false, 'dealership'),
  ('under_inspection', 'awaiting_spare_parts', '{dealership_owner,super_admin}', true, 'dealership'),
  ('under_inspection', 'awaiting_warranty_approval', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('under_inspection', 'awaiting_customer_response', '{dealership_owner,super_admin}', true, 'customer'),
  ('under_inspection', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  -- in progress
  ('in_progress', 'awaiting_spare_parts', '{dealership_owner,manufacturer_owner,super_admin}', true, 'dealership'),
  ('in_progress', 'awaiting_warranty_approval', '{dealership_owner,manufacturer_owner,super_admin}', true, 'manufacturer'),
  ('in_progress', 'awaiting_customer_response', '{dealership_owner,manufacturer_owner,super_admin}', true, 'customer'),
  ('in_progress', 'repair_completed', '{dealership_owner,manufacturer_owner,super_admin}', true, 'dealership'),
  ('in_progress', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('in_progress', 'resolved_by_dealership', '{dealership_owner,super_admin}', true, 'customer'),
  -- awaiting customer response
  ('awaiting_customer_response', 'in_progress', '{customer,dealership_owner,manufacturer_owner,super_admin}', true, 'dealership'),
  ('awaiting_customer_response', 'awaiting_spare_parts', '{dealership_owner,super_admin}', true, 'dealership'),
  ('awaiting_customer_response', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('awaiting_customer_response', 'cancelled', '{customer,super_admin}', true, null),
  -- awaiting spare parts
  ('awaiting_spare_parts', 'in_progress', '{dealership_owner,super_admin}', true, 'dealership'),
  ('awaiting_spare_parts', 'repair_completed', '{dealership_owner,super_admin}', true, 'dealership'),
  ('awaiting_spare_parts', 'awaiting_warranty_approval', '{dealership_owner,super_admin}', true, 'manufacturer'),
  ('awaiting_spare_parts', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  -- awaiting warranty approval
  ('awaiting_warranty_approval', 'under_manufacturer_review', '{manufacturer_owner,super_admin}', true, 'manufacturer'),
  ('awaiting_warranty_approval', 'escalated_to_manufacturer', '{dealership_owner,manufacturer_owner,super_admin}', true, 'manufacturer'),
  ('awaiting_warranty_approval', 'in_progress', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('awaiting_warranty_approval', 'manufacturer_approved', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('awaiting_warranty_approval', 'returned_to_dealership', '{manufacturer_owner,super_admin}', true, 'dealership'),
  -- escalated to manufacturer
  ('escalated_to_manufacturer', 'under_manufacturer_review', '{manufacturer_owner,super_admin}', false, 'manufacturer'),
  ('escalated_to_manufacturer', 'returned_to_dealership', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('escalated_to_manufacturer', 'resolved_by_manufacturer', '{manufacturer_owner,super_admin}', true, 'customer'),
  ('escalated_to_manufacturer', 'manufacturer_approved', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('escalated_to_manufacturer', 'cancelled', '{super_admin}', true, null),
  -- under manufacturer review
  ('under_manufacturer_review', 'manufacturer_approved', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('under_manufacturer_review', 'returned_to_dealership', '{manufacturer_owner,super_admin}', true, 'dealership'),
  ('under_manufacturer_review', 'resolved_by_manufacturer', '{manufacturer_owner,super_admin}', true, 'customer'),
  -- manufacturer approved
  ('manufacturer_approved', 'returned_to_dealership', '{manufacturer_owner,super_admin}', false, 'dealership'),
  ('manufacturer_approved', 'repair_completed', '{manufacturer_owner,dealership_owner,super_admin}', true, 'dealership'),
  ('manufacturer_approved', 'resolved_by_manufacturer', '{manufacturer_owner,super_admin}', true, 'customer'),
  -- returned to dealership
  ('returned_to_dealership', 'in_progress', '{dealership_owner,super_admin}', false, 'dealership'),
  ('returned_to_dealership', 'repair_completed', '{dealership_owner,super_admin}', true, 'dealership'),
  ('returned_to_dealership', 'resolved_by_dealership', '{dealership_owner,super_admin}', true, 'customer'),
  ('returned_to_dealership', 'escalated_to_manufacturer', '{dealership_owner,super_admin}', true, 'manufacturer'),
  -- repair completed
  ('repair_completed', 'resolved_by_dealership', '{dealership_owner,super_admin}', true, 'customer'),
  ('repair_completed', 'resolved_by_manufacturer', '{manufacturer_owner,super_admin}', true, 'customer'),
  ('repair_completed', 'awaiting_customer_confirmation', '{dealership_owner,super_admin}', true, 'customer'),
  -- resolved states
  ('resolved_by_dealership', 'closed', '{customer,super_admin}', false, null),
  ('resolved_by_dealership', 'awaiting_customer_confirmation', '{customer}', true, 'customer'),
  ('resolved_by_dealership', 'reopened', '{customer,super_admin}', true, 'dealership'),
  ('resolved_by_manufacturer', 'closed', '{customer,super_admin}', false, null),
  ('resolved_by_manufacturer', 'awaiting_customer_confirmation', '{customer}', true, 'customer'),
  ('resolved_by_manufacturer', 'reopened', '{customer,super_admin}', true, 'manufacturer'),
  ('awaiting_customer_confirmation', 'closed', '{customer,super_admin}', false, null),
  ('awaiting_customer_confirmation', 'reopened', '{customer,super_admin}', true, 'dealership'),
  -- closed
  ('closed', 'reopened', '{customer,super_admin}', true, 'dealership'),
  -- reopened
  ('reopened', 'assigned_to_dealership', '{super_admin}', true, 'dealership'),
  ('reopened', 'acknowledged', '{dealership_owner,super_admin}', false, 'dealership'),
  ('reopened', 'in_progress', '{dealership_owner,manufacturer_owner,super_admin}', false, 'dealership'),
  ('reopened', 'cancelled', '{customer,super_admin}', true, null)
on conflict (from_status, to_status) do update
  set allowed_roles = excluded.allowed_roles,
      requires_remarks = excluded.requires_remarks,
      next_responsible_party = excluded.next_responsible_party,
      is_active = true;

-- -----------------------------------------------------------------------------
-- platform settings & emergency contacts
-- -----------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  description text,
  category text not null default 'general',
  is_secret_ref boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  label text not null,
  description text,
  phone text not null,
  is_24x7 boolean not null default true,
  is_verified boolean not null default false,
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- audit_logs — append-only, immutable
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  actor_role public.app_role,
  actor_org_type public.org_type,
  actor_org_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  changed_fields text[],
  reason text,
  request_id text,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action);

create or replace function private.protect_audit_logs()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Audit logs are immutable.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function private.protect_audit_logs();

-- Generic audit trigger. Sensitive columns are never written in clear text.
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_role public.app_role;
  v_org_type public.org_type;
  v_org_id uuid;
  v_old jsonb;
  v_new jsonb;
  v_entity_id text;
  v_changed text[];
begin
  begin
    v_actor := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  exception when others then
    v_actor := null;
  end;
  if v_actor is null then
    v_actor := auth.uid();
  end if;

  if v_actor is not null then
    select p.primary_role into v_role from public.profiles p where p.id = v_actor;
    select m.org_type,
           coalesce(m.dealership_id, m.manufacturer_id) into v_org_type, v_org_id
    from public.organization_memberships m
    where m.user_id = v_actor and m.status = 'active'
    order by case m.role when 'super_admin' then 4 when 'manufacturer_owner' then 3 when 'dealership_owner' then 2 else 1 end desc
    limit 1;
  end if;

  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_entity_id := coalesce(v_old ->> 'id', v_old ->> 'key');
  elsif tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_entity_id := coalesce(v_new ->> 'id', v_new ->> 'key');
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_entity_id := coalesce(v_new ->> 'id', v_new ->> 'key');
    select array_agg(k) into v_changed
    from jsonb_object_keys(v_new) as k
    where v_new -> k is distinct from v_old -> k;
  end if;

  -- mask sensitive columns before persisting
  if v_new ? 'email' then v_new := jsonb_set(v_new, '{email}', to_jsonb(private.mask_email(v_new ->> 'email'))); end if;
  if v_old ? 'email' then v_old := jsonb_set(v_old, '{email}', to_jsonb(private.mask_email(v_old ->> 'email'))); end if;
  if v_new ? 'phone' then v_new := jsonb_set(v_new, '{phone}', to_jsonb(private.mask_phone(v_new ->> 'phone'))); end if;
  if v_old ? 'phone' then v_old := jsonb_set(v_old, '{phone}', to_jsonb(private.mask_phone(v_old ->> 'phone'))); end if;
  if v_new ? 'chassis_number' then v_new := jsonb_set(v_new, '{chassis_number}', to_jsonb(private.mask_identifier(v_new ->> 'chassis_number'))); end if;
  if v_old ? 'chassis_number' then v_old := jsonb_set(v_old, '{chassis_number}', to_jsonb(private.mask_identifier(v_old ->> 'chassis_number'))); end if;
  if v_new ? 'alt_phone' then v_new := jsonb_set(v_new, '{alt_phone}', to_jsonb(private.mask_phone(v_new ->> 'alt_phone'))); end if;
  if v_old ? 'alt_phone' then v_old := jsonb_set(v_old, '{alt_phone}', to_jsonb(private.mask_phone(v_old ->> 'alt_phone'))); end if;

  insert into public.audit_logs (
    actor_id, actor_role, actor_org_type, actor_org_id, action, entity_type, entity_id,
    before_data, after_data, changed_fields, reason, request_id, user_agent
  ) values (
    v_actor, v_role, v_org_type, v_org_id,
    lower(tg_op) || '_' || tg_table_name,
    tg_table_name,
    v_entity_id,
    case when tg_op in ('UPDATE', 'DELETE') then v_old end,
    case when tg_op in ('INSERT', 'UPDATE') then v_new end,
    v_changed,
    nullif(current_setting('app.audit_reason', true), ''),
    nullif(current_setting('app.request_id', true), ''),
    nullif(current_setting('app.user_agent', true), '')
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'organization_memberships', 'manufacturers', 'dealerships', 'branches',
    'vehicle_models', 'vehicle_variants', 'vehicles', 'roles', 'sla_rules', 'platform_settings',
    'emergency_contacts', 'complaint_categories', 'complaint_status_transitions', 'warranty_claims',
    'spare_parts_requests', 'escalations', 'repair_estimates', 'audit_retention_test'
  ]
  loop
    if t = 'audit_retention_test' then continue; end if;
    execute format('drop trigger if exists trg_%1$s_audit on public.%1$s', t);
    execute format('create trigger trg_%1$s_audit after insert or update or delete on public.%1$s for each row execute function private.audit_row()', t);
  end loop;
end $$;

drop trigger if exists trg_sla_rules_updated on public.sla_rules;
create trigger trg_sla_rules_updated before update on public.sla_rules
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- SLA lookup helper (manufacturer override → global fallback → safe default)
-- -----------------------------------------------------------------------------
create or replace function private.sla_for(p_manufacturer_id uuid, p_priority public.complaint_priority)
returns public.sla_rules
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.*
  from public.sla_rules r
  where r.is_active
    and r.priority = p_priority
    and (r.manufacturer_id = p_manufacturer_id or r.manufacturer_id is null)
  order by (r.manufacturer_id is not null) desc
  limit 1;
$$;

-- -----------------------------------------------------------------------------
-- Notification fan-out helper (called from triggers / RPCs)
-- -----------------------------------------------------------------------------
create or replace function private.notify_user(
  p_user_id uuid, p_kind public.notification_kind, p_title text, p_body text,
  p_complaint_id uuid default null, p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, complaint_id, data)
  values (p_user_id, p_kind, p_title, coalesce(p_body, ''), p_complaint_id, coalesce(p_data, '{}'::jsonb));
end;
$$;

create or replace function private.notify_org_members(
  p_dealership_id uuid, p_manufacturer_id uuid, p_kind public.notification_kind,
  p_title text, p_body text, p_complaint_id uuid default null, p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.notifications (user_id, kind, title, body, complaint_id, data)
  select distinct m.user_id, p_kind, p_title, coalesce(p_body, ''), p_complaint_id, coalesce(p_data, '{}'::jsonb)
  from public.organization_memberships m
  where m.status = 'active'
    and (
      (p_dealership_id is not null and m.dealership_id = p_dealership_id)
      or (p_manufacturer_id is not null and m.manufacturer_id = p_manufacturer_id)
    );
end;
$$;
