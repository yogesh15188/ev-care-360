-- =============================================================================
-- EV CARE 360 — 0010 Workflow guards, SLA stamping and lifecycle triggers
-- =============================================================================

create or replace function private.is_bypass()
returns boolean
language sql
stable
as $$
  select coalesce(current_setting('app.workflow_bypass', true), '') = 'on'
      or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
$$;

-- -----------------------------------------------------------------------------
-- Profiles: users may edit their own details but never their role or status
-- -----------------------------------------------------------------------------
create or replace function private.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if private.is_bypass() or public.is_super_admin() or session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if new.primary_role is distinct from old.primary_role
     or new.is_active is distinct from old.is_active
     or new.mfa_enrolled is distinct from old.mfa_enrolled then
    raise exception 'Role and account status can only be changed by a platform administrator.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- -----------------------------------------------------------------------------
-- Vehicles: owners cannot self-verify or transfer ownership
-- -----------------------------------------------------------------------------
create or replace function private.guard_vehicle_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if private.is_bypass() or public.is_super_admin() or session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if new.owner_id is distinct from old.owner_id
     or new.verification_status is distinct from old.verification_status
     or new.verified_by is distinct from old.verified_by
     or new.verified_at is distinct from old.verified_at then
    raise exception 'Vehicle ownership and verification can only be changed by an authorised reviewer.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_vehicles_guard on public.vehicles;
create trigger trg_vehicles_guard
  before update on public.vehicles
  for each row execute function private.guard_vehicle_update();

-- -----------------------------------------------------------------------------
-- Complaints: lifecycle fields are writable only through vetted RPCs
-- -----------------------------------------------------------------------------
create or replace function private.guard_complaint_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if private.is_bypass() or session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if new.status is distinct from old.status then
    raise exception 'Complaint status can only be changed through the workflow engine (transition_complaint).'
      using errcode = '42501';
  end if;

  if new.complaint_number is distinct from old.complaint_number
     or new.customer_id is distinct from old.customer_id
     or new.vehicle_id is distinct from old.vehicle_id
     or new.manufacturer_id is distinct from old.manufacturer_id
     or new.current_dealership_id is distinct from old.current_dealership_id
     or new.current_branch_id is distinct from old.current_branch_id
     or new.responsible_party is distinct from old.responsible_party
     or new.resolution_party is distinct from old.resolution_party
     or new.resolution_summary is distinct from old.resolution_summary
     or new.reopened_count is distinct from old.reopened_count
     or new.escalation_level is distinct from old.escalation_level
     or new.sla_ack_due_at is distinct from old.sla_ack_due_at
     or new.sla_resolve_due_at is distinct from old.sla_resolve_due_at
     or new.sla_confirm_due_at is distinct from old.sla_confirm_due_at
     or new.first_acknowledged_at is distinct from old.first_acknowledged_at
     or new.resolved_at is distinct from old.resolved_at
     or new.closed_at is distinct from old.closed_at
     or new.submitted_at is distinct from old.submitted_at
     or new.assigned_technician_id is distinct from old.assigned_technician_id then
    raise exception 'This complaint field is managed by the workflow engine and cannot be edited directly.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_complaints_guard on public.complaints;
create trigger trg_complaints_guard
  before update on public.complaints
  for each row execute function private.guard_complaint_update();

-- -----------------------------------------------------------------------------
-- SLA stamping on submission (runs after trg_complaints_prepare)
-- -----------------------------------------------------------------------------
create or replace function private.stamp_sla_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rule public.sla_rules;
begin
  if new.status = 'submitted' then
    v_rule := private.sla_for(new.manufacturer_id, new.priority);
    new.submitted_at := coalesce(new.submitted_at, timezone('utc', now()));
    if v_rule.id is not null then
      new.sla_ack_due_at := new.submitted_at + make_interval(mins => v_rule.ack_minutes);
      new.sla_resolve_due_at := new.submitted_at + make_interval(mins => v_rule.resolve_minutes);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_complaints_z_sla on public.complaints;
create trigger trg_complaints_z_sla
  before insert on public.complaints
  for each row execute function private.stamp_sla_before_insert();

-- -----------------------------------------------------------------------------
-- Append history + notifications whenever a complaint row is created
-- -----------------------------------------------------------------------------
create or replace function private.record_complaint_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.app_role := 'customer';
  v_actor uuid := auth.uid();
  v_dept text;
begin
  if v_actor is not null then
    select coalesce((select m.role from public.organization_memberships m
                     where m.user_id = v_actor and m.status = 'active'
                     order by case m.role when 'super_admin' then 4 when 'manufacturer_owner' then 3 when 'dealership_owner' then 2 else 1 end desc
                     limit 1), 'customer') into v_role;
  end if;

  insert into public.complaint_status_history (
    complaint_id, from_status, to_status, changed_by, changed_by_role, remarks, metadata
  ) values (
    new.id, null, new.status, v_actor, v_role,
    case when new.status = 'draft' then 'Draft created' else 'Complaint submitted' end,
    jsonb_build_object('source', new.source, 'priority', new.priority, 'channel', 'insert')
  );

  if new.status <> 'draft' then
    perform private.notify_user(
      new.customer_id, 'complaint_submitted',
      'Complaint ' || new.complaint_number || ' submitted',
      'We have received your complaint and notified the service centre.',
      new.id, jsonb_build_object('complaint_number', new.complaint_number, 'status', new.status)
    );

    if new.current_dealership_id is not null then
      perform private.notify_org_members(
        new.current_dealership_id, null, 'complaint_submitted',
        'New complaint ' || new.complaint_number,
        left(new.title, 140),
        new.id, jsonb_build_object('complaint_number', new.complaint_number, 'priority', new.priority)
      );
    end if;

    if new.priority = 'emergency' then
      perform private.notify_org_members(
        null, new.manufacturer_id, 'sla_breach',
        'EMERGENCY complaint ' || new.complaint_number,
        left(new.title, 140),
        new.id, jsonb_build_object('complaint_number', new.complaint_number, 'priority', 'emergency')
      );
      insert into public.notifications (user_id, kind, title, body, complaint_id, data)
      select m.user_id, 'sla_breach', 'EMERGENCY complaint ' || new.complaint_number, left(new.title, 140),
             new.id, jsonb_build_object('complaint_number', new.complaint_number)
      from public.organization_memberships m
      where m.role = 'super_admin' and m.status = 'active';
    end if;

    select b.name || ', ' || b.city into v_dept
    from public.branches b where b.id = new.current_branch_id;

    if v_dept is not null then
      perform private.notify_user(
        new.customer_id, 'status_changed',
        'Assigned to ' || v_dept,
        'Your complaint ' || new.complaint_number || ' has been routed to the service centre.',
        new.id, jsonb_build_object('complaint_number', new.complaint_number)
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_complaints_after_insert on public.complaints;
create trigger trg_complaints_after_insert
  after insert on public.complaints
  for each row execute function private.record_complaint_insert();

-- -----------------------------------------------------------------------------
-- Guard: customers can only insert complaints for their own vehicles (defence in depth)
-- -----------------------------------------------------------------------------
create or replace function private.guard_complaint_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if private.is_bypass() or session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  if new.customer_id <> auth.uid() then
    raise exception 'You can only create complaints for yourself.' using errcode = '42501';
  end if;
  if new.priority = 'emergency' then
    raise exception 'Emergency complaints must be submitted through the emergency workflow.' using errcode = '42501';
  end if;
  if new.complaint_number is null then
    new.complaint_number := private.next_complaint_number();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_complaints_guard_insert on public.complaints;
create trigger trg_complaints_guard_insert
  before insert on public.complaints
  for each row execute function private.guard_complaint_insert();
