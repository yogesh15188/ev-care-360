-- =============================================================================
-- EV CARE 360 — 0012 Messaging, onboarding approvals, reassignment, devices,
-- and the SLA sweep job
-- =============================================================================

-- -----------------------------------------------------------------------------
-- send_message — scope-aware chat with automatic conversation creation
-- -----------------------------------------------------------------------------
create or replace function public.send_message(
  p_complaint_id uuid,
  p_scope public.conversation_scope,
  p_body text,
  p_kind public.message_kind default 'text',
  p_attachments jsonb default '[]'::jsonb,
  p_client_id text default null
)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_actor record;
  v_c public.complaints;
  v_conv uuid;
  v_msg public.messages;
  v_body text := btrim(coalesce(p_body, ''));
  v_is_dealer boolean;
  v_is_mfr boolean;
  v_is_customer boolean;
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_actor from private.actor_context();
  select * into v_c from public.complaints where id = p_complaint_id;
  if not found then raise exception 'Complaint not found.' using errcode = 'P0002'; end if;

  if v_body = '' and coalesce(jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)), 0) = 0 then
    raise exception 'A message cannot be empty.' using errcode = '22023';
  end if;

  v_is_customer := v_c.customer_id = v_uid;
  v_is_dealer := v_actor.role = 'dealership_owner'
                 and (v_c.current_dealership_id = v_actor.org_id
                      or exists (select 1 from public.complaint_assignments a
                                 where a.complaint_id = v_c.id and a.is_active and a.dealership_id = v_actor.org_id));
  v_is_mfr := v_actor.role = 'manufacturer_owner' and v_c.manufacturer_id = v_actor.org_id;

  if not (
    public.is_super_admin()
    or (p_scope = 'customer_dealership' and (v_is_customer or v_is_dealer))
    or (p_scope = 'dealership_manufacturer' and (v_is_dealer or v_is_mfr))
    or (p_scope = 'customer_manufacturer' and (v_is_customer or v_is_mfr))
  ) then
    raise exception 'You are not a participant in this conversation.' using errcode = '42501';
  end if;

  insert into public.conversations (complaint_id, scope, created_by)
  values (p_complaint_id, p_scope, v_uid)
  on conflict (complaint_id, scope) do update set updated_at = timezone('utc', now())
  returning id into v_conv;

  insert into public.messages (conversation_id, sender_id, kind, body, attachments, client_id)
  values (v_conv, v_uid, coalesce(p_kind, 'text'), v_body, coalesce(p_attachments, '[]'::jsonb), p_client_id)
  on conflict (conversation_id, client_id) where client_id is not null do nothing
  returning * into v_msg;

  if v_msg.id is null then
    select * into v_msg from public.messages
    where conversation_id = v_conv and client_id = p_client_id;
    return v_msg;
  end if;

  insert into public.conversation_participants (conversation_id, user_id, last_read_at)
  values (v_conv, v_uid, timezone('utc', now()))
  on conflict (conversation_id, user_id) do update set last_read_at = timezone('utc', now());

  -- Notify the other side
  if p_scope = 'customer_dealership' then
    if v_is_customer then
      perform private.notify_org_members(v_c.current_dealership_id, null, 'new_message',
        'New message on ' || v_c.complaint_number, left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    else
      perform private.notify_user(v_c.customer_id, 'new_message',
        'New message from the service centre', left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    end if;
  elsif p_scope = 'dealership_manufacturer' then
    if v_is_dealer then
      perform private.notify_org_members(null, v_c.manufacturer_id, 'new_message',
        'New message from dealership on ' || v_c.complaint_number, left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    else
      perform private.notify_org_members(v_c.current_dealership_id, null, 'new_message',
        'New message from manufacturer on ' || v_c.complaint_number, left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    end if;
  else
    if v_is_customer then
      perform private.notify_org_members(null, v_c.manufacturer_id, 'new_message',
        'New message from customer on ' || v_c.complaint_number, left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    else
      perform private.notify_user(v_c.customer_id, 'new_message',
        'New message from the manufacturer', left(v_body, 160), v_c.id,
        jsonb_build_object('conversation_id', v_conv, 'scope', p_scope));
    end if;
  end if;

  return v_msg;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'Conversation not accessible.' using errcode = '42501';
  end if;

  insert into public.conversation_participants (conversation_id, user_id, last_read_at)
  values (p_conversation_id, v_uid, timezone('utc', now()))
  on conflict (conversation_id, user_id) do update set last_read_at = timezone('utc', now());

  update public.messages
     set read_by = read_by || jsonb_build_object(v_uid::text, to_char(timezone('utc', now()), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
   where conversation_id = p_conversation_id
     and (sender_id is null or sender_id <> v_uid)
     and not (read_by ? v_uid::text);
end;
$$;

-- -----------------------------------------------------------------------------
-- Device registration (FCM)
-- -----------------------------------------------------------------------------
create or replace function public.register_device_token(
  p_token text,
  p_platform text,
  p_device_name text default null,
  p_app_version text default null
)
returns public.device_tokens
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.device_tokens;
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if p_platform not in ('android', 'ios', 'web') then
    raise exception 'Unsupported platform.' using errcode = '22023';
  end if;

  insert into public.device_tokens (user_id, token, platform, device_name, app_version)
  values (v_uid, p_token, p_platform, p_device_name, p_app_version)
  on conflict (token) do update
    set user_id = v_uid, platform = excluded.platform, device_name = excluded.device_name,
        app_version = excluded.app_version, is_active = true, last_seen_at = timezone('utc', now())
  returning * into v_row;
  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- Organisation onboarding requests (dealers & manufacturers need Super Admin approval)
-- -----------------------------------------------------------------------------
create or replace function private.slugify(p_value text)
returns text
language sql
volatile
as $$
  select coalesce(nullif(trim(both '-' from lower(regexp_replace(coalesce(p_value, 'x'), '[^a-zA-Z0-9]+', '-', 'g'))) || '-' || substr(md5(p_value || clock_timestamp()::text), 1, 6), ''), 'org');
$$;

create or replace function public.request_manufacturer_onboarding(
  p_name text,
  p_legal_name text default null,
  p_website text default null,
  p_contact_phone text default null,
  p_note text default null
)
returns public.organization_memberships
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_mfr uuid;
  v_mem public.organization_memberships;
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'Organisation name is required.' using errcode = '22023';
  end if;
  if exists (select 1 from public.organization_memberships m where m.user_id = v_uid and m.status in ('pending', 'active')) then
    raise exception 'You already have an organisation membership or a pending request.' using errcode = '23505';
  end if;

  insert into public.manufacturers (name, slug, legal_name, website, support_phone, status, created_by)
  values (btrim(p_name), private.slugify(p_name), nullif(btrim(coalesce(p_legal_name, '')), ''),
          nullif(btrim(coalesce(p_website, '')), ''), nullif(btrim(coalesce(p_contact_phone, '')), ''),
          'pending_approval', v_uid)
  returning id into v_mfr;

  insert into public.organization_memberships (user_id, role, org_type, manufacturer_id, status, designation, request_note)
  values (v_uid, 'manufacturer_owner', 'manufacturer', v_mfr, 'pending', 'Owner', nullif(btrim(coalesce(p_note, '')), ''))
  returning * into v_mem;

  insert into public.notifications (user_id, kind, title, body, data)
  select m.user_id, 'account', 'New manufacturer registration request', btrim(p_name) || ' is awaiting approval.',
         jsonb_build_object('membership_id', v_mem.id)
  from public.organization_memberships m
  where m.role = 'super_admin' and m.status = 'active';

  return v_mem;
end;
$$;

create or replace function public.request_dealership_onboarding(
  p_manufacturer_id uuid,
  p_name text,
  p_legal_name text default null,
  p_address_line text default null,
  p_city text default null,
  p_district text default null,
  p_state text default null,
  p_pincode text default null,
  p_phone text default null,
  p_note text default null
)
returns public.organization_memberships
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_dealer uuid;
  v_mem public.organization_memberships;
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'Dealership name is required.' using errcode = '22023';
  end if;
  if p_city is null or p_state is null then
    raise exception 'City and state are required for a dealership branch.' using errcode = '22023';
  end if;
  if p_pincode is not null and not private.is_valid_pin_code(p_pincode) then
    raise exception 'PIN code must be a valid 6-digit Indian PIN code.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.manufacturers m where m.id = p_manufacturer_id and m.status = 'active') then
    raise exception 'Selected manufacturer is not active.' using errcode = '22023';
  end if;
  if exists (select 1 from public.organization_memberships m where m.user_id = v_uid and m.status in ('pending', 'active')) then
    raise exception 'You already have an organisation membership or a pending request.' using errcode = '23505';
  end if;

  insert into public.dealerships (manufacturer_id, name, legal_name, code, phone, status)
  values (p_manufacturer_id, btrim(p_name), nullif(btrim(coalesce(p_legal_name, '')), ''),
          'DLR-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
          nullif(btrim(coalesce(p_phone, '')), ''), 'pending_approval')
  returning id into v_dealer;

  insert into public.branches (dealership_id, name, code, address_line, city, district, state, pincode, phone, status)
  values (v_dealer, btrim(p_name) || ' — Main Service Centre', 'MAIN',
          nullif(btrim(coalesce(p_address_line, '')), ''), btrim(p_city), btrim(coalesce(p_district, p_city)),
          btrim(p_state), nullif(btrim(coalesce(p_pincode, '')), ''), nullif(btrim(coalesce(p_phone, '')), ''), 'pending_approval');

  insert into public.organization_memberships (user_id, role, org_type, dealership_id, status, designation, request_note)
  values (v_uid, 'dealership_owner', 'dealership', v_dealer, 'pending', 'Owner', nullif(btrim(coalesce(p_note, '')), ''))
  returning * into v_mem;

  insert into public.notifications (user_id, kind, title, body, data)
  select m.user_id, 'account', 'New dealership registration request', btrim(p_name) || ' is awaiting approval.',
         jsonb_build_object('membership_id', v_mem.id)
  from public.organization_memberships m
  where m.role = 'super_admin' and m.status = 'active';

  return v_mem;
end;
$$;

-- Super Admin approves or rejects pending memberships / organisations
create or replace function public.review_organization_request(
  p_membership_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns public.organization_memberships
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mem public.organization_memberships;
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_super_admin() then
    raise exception 'Only a Super Administrator can review organisation requests.' using errcode = '42501';
  end if;

  select * into v_mem from public.organization_memberships where id = p_membership_id for update;
  if not found then raise exception 'Membership request not found.' using errcode = 'P0002'; end if;
  if v_mem.status <> 'pending' then
    raise exception 'This request has already been reviewed.' using errcode = '22023';
  end if;
  if v_mem.role = 'super_admin' then
    raise exception 'Super Admin memberships cannot be granted through onboarding.' using errcode = '42501';
  end if;

  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', coalesce(p_reason, ''), true);

  if p_approve then
    update public.organization_memberships
       set status = 'active', approved_by = v_uid, approved_at = timezone('utc', now())
     where id = p_membership_id returning * into v_mem;

    if v_mem.manufacturer_id is not null then
      update public.manufacturers
         set status = 'active', approved_by = v_uid, approved_at = timezone('utc', now())
       where id = v_mem.manufacturer_id and status in ('pending_approval', 'inactive');
    end if;

    if v_mem.dealership_id is not null then
      update public.dealerships
         set status = 'active', approved_by = v_uid, approved_at = timezone('utc', now()),
             onboarded_at = coalesce(onboarded_at, timezone('utc', now()))
       where id = v_mem.dealership_id and status in ('pending_approval', 'inactive');
      update public.branches set status = 'active'
       where dealership_id = v_mem.dealership_id and status = 'pending_approval';
    end if;

    perform private.notify_user(v_mem.user_id, 'account', 'Organisation approved',
      'Your organisation has been approved. You can now access your dashboard.', null,
      jsonb_build_object('membership_id', v_mem.id));
  else
    update public.organization_memberships
       set status = 'rejected', rejected_reason = coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Not approved'),
           approved_by = v_uid, approved_at = timezone('utc', now())
     where id = p_membership_id returning * into v_mem;

    if v_mem.manufacturer_id is not null then
      update public.manufacturers set status = 'inactive' where id = v_mem.manufacturer_id and status = 'pending_approval';
    end if;
    if v_mem.dealership_id is not null then
      update public.dealerships set status = 'inactive' where id = v_mem.dealership_id and status = 'pending_approval';
      update public.branches set status = 'inactive' where dealership_id = v_mem.dealership_id and status = 'pending_approval';
    end if;

    perform private.notify_user(v_mem.user_id, 'account', 'Organisation request not approved',
      coalesce(v_mem.rejected_reason, 'Please contact platform support.'), null,
      jsonb_build_object('membership_id', v_mem.id));
  end if;

  return v_mem;
end;
$$;

-- -----------------------------------------------------------------------------
-- Super Admin reassigns a complaint to another branch (mandatory audit reason)
-- -----------------------------------------------------------------------------
create or replace function public.reassign_complaint(
  p_complaint_id uuid,
  p_branch_id uuid,
  p_reason text
)
returns public.complaints
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.complaints;
  v_branch public.branches;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_updated public.complaints;
begin
  if v_uid is null or not public.is_super_admin() then
    raise exception 'Only a Super Administrator can reassign complaints.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 5 then
    raise exception 'A mandatory audit reason (at least 5 characters) is required.' using errcode = '22023';
  end if;

  select * into v_c from public.complaints where id = p_complaint_id for update;
  if not found then raise exception 'Complaint not found.' using errcode = 'P0002'; end if;
  if v_c.status in ('draft', 'closed', 'cancelled') then
    raise exception 'Closed, cancelled or draft complaints cannot be reassigned.' using errcode = '22023';
  end if;

  select * into v_branch from public.branches b
  where b.id = p_branch_id and b.is_service_centre and b.status = 'active'
    and b.dealership_id in (select d.id from public.dealerships d where d.manufacturer_id = v_c.manufacturer_id);
  if not found then
    raise exception 'Target branch must be an active service centre of the same manufacturer.' using errcode = '22023';
  end if;

  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', v_reason, true);

  update public.complaints
     set current_branch_id = v_branch.id,
         current_dealership_id = v_branch.dealership_id,
         responsible_party = 'dealership'
   where id = p_complaint_id
   returning * into v_updated;

  update public.complaint_assignments
     set is_active = false, ended_at = timezone('utc', now())
   where complaint_id = p_complaint_id and target_type = 'dealership' and is_active;

  insert into public.complaint_assignments (complaint_id, target_type, dealership_id, branch_id, assigned_by, reason)
  values (p_complaint_id, 'dealership', v_branch.dealership_id, v_branch.id, v_uid, v_reason);

  insert into public.complaint_status_history (
    complaint_id, from_status, to_status, changed_by, changed_by_role, actor_org_type, remarks, metadata
  ) values (
    p_complaint_id, v_c.status, v_c.status, v_uid, 'super_admin', 'platform', v_reason,
    jsonb_build_object('reassigned', true, 'from_branch_id', v_c.current_branch_id, 'to_branch_id', v_branch.id)
  );

  insert into public.audit_logs (actor_id, actor_role, actor_org_type, action, entity_type, entity_id, before_data, after_data, reason)
  values (v_uid, 'super_admin', 'platform', 'reassign_complaint', 'complaints', p_complaint_id::text,
          jsonb_build_object('branch_id', v_c.current_branch_id, 'dealership_id', v_c.current_dealership_id),
          jsonb_build_object('branch_id', v_branch.id, 'dealership_id', v_branch.dealership_id), v_reason);

  perform private.notify_org_members(v_branch.dealership_id, null, 'status_changed',
    'Complaint ' || v_c.complaint_number || ' assigned to your branch',
    'Reassigned by platform administrator: ' || v_reason, p_complaint_id,
    jsonb_build_object('branch_id', v_branch.id));
  perform private.notify_user(v_c.customer_id, 'status_changed',
    'Complaint ' || v_c.complaint_number || ' reassigned',
    'Your complaint has been reassigned to ' || v_branch.name || '.', p_complaint_id,
    jsonb_build_object('branch_id', v_branch.id));

  return v_updated;
end;
$$;

-- -----------------------------------------------------------------------------
-- SLA sweep — invoked by Supabase Cron (pg_cron) or the sla-sweep edge function
-- -----------------------------------------------------------------------------
create or replace function public.track_sla_sweep()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_rec public.complaints;
  v_sla public.sla_rules;
  v_auto_closed integer := 0;
  v_auto_escalated integer := 0;
  v_super_alerts integer := 0;
  v_reminders integer := 0;
begin
  perform set_config('app.workflow_bypass', 'on', true);

  -- 1) Auto-close resolved complaints whose confirmation window expired
  for v_rec in
    select c.* from public.complaints c
    where c.status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation')
      and c.sla_confirm_due_at is not null and c.sla_confirm_due_at < v_now
    for update skip locked
  loop
    update public.complaints
       set status = 'closed', closed_at = v_now, sla_confirm_due_at = null
     where id = v_rec.id;

    insert into public.complaint_status_history (complaint_id, from_status, to_status, changed_by, changed_by_role, remarks, metadata)
    values (v_rec.id, v_rec.status, 'closed', null, 'super_admin',
            'Auto-closed after the customer confirmation window expired',
            jsonb_build_object('system', true, 'job', 'sla_sweep'));

    perform private.notify_user(v_rec.customer_id, 'complaint_resolved',
      'Complaint ' || v_rec.complaint_number || ' closed',
      'The complaint was closed after the confirmation window. You can still reopen it from the app.', v_rec.id,
      jsonb_build_object('auto_closed', true));
    v_auto_closed := v_auto_closed + 1;
  end loop;

  -- 2) Unacknowledged complaints past the acknowledgement SLA
  for v_rec in
    select c.* from public.complaints c
    where c.first_acknowledged_at is null
      and c.status in ('submitted', 'assigned_to_dealership')
      and c.sla_ack_due_at is not null and c.sla_ack_due_at < v_now
      and not exists (
        select 1 from public.escalations e
        where e.complaint_id = c.id and e.status in ('open', 'acknowledged', 'approved')
      )
    for update skip locked
  loop
    perform private.notify_org_members(v_rec.current_dealership_id, null, 'sla_breach',
      'SLA breached: acknowledge ' || v_rec.complaint_number,
      'This ' || v_rec.priority || ' priority complaint is past its acknowledgement deadline.',
      v_rec.id, jsonb_build_object('sla_ack_due_at', v_rec.sla_ack_due_at));

    if v_rec.escalation_level = 0 and v_rec.current_dealership_id is not null then
      v_sla := private.sla_for(v_rec.manufacturer_id, v_rec.priority);

      insert into public.escalations (
        complaint_id, from_dealership_id, from_branch_id, to_manufacturer_id,
        reason, requested_assistance, priority, status, snapshot, requested_by
      ) values (
        v_rec.id, v_rec.current_dealership_id, v_rec.current_branch_id, v_rec.manufacturer_id,
        'Auto-escalated: dealership did not acknowledge the complaint within the SLA window.',
        'Manufacturer intervention required — dealership acknowledgement SLA breached.',
        v_rec.priority, 'open',
        jsonb_build_object('system', true, 'auto', true, 'complaint_number', v_rec.complaint_number, 'captured_at', v_now),
        null
      );

      update public.complaints
         set status = 'escalated_to_manufacturer',
             responsible_party = 'manufacturer',
             escalation_level = escalation_level + 1,
             sla_ack_due_at = v_now + make_interval(mins => coalesce(v_sla.ack_minutes, 240))
       where id = v_rec.id;

      insert into public.complaint_status_history (complaint_id, from_status, to_status, changed_by, changed_by_role, remarks, metadata)
      values (v_rec.id, v_rec.status, 'escalated_to_manufacturer', null, 'super_admin',
              'Auto-escalated: acknowledgement SLA breached',
              jsonb_build_object('system', true, 'job', 'sla_sweep'));

      insert into public.complaint_assignments (complaint_id, target_type, manufacturer_id, reason)
      values (v_rec.id, 'manufacturer', v_rec.manufacturer_id, 'Auto-escalated due to SLA breach')
      on conflict do nothing;

      perform private.notify_org_members(null, v_rec.manufacturer_id, 'manufacturer_escalation',
        'Auto-escalated complaint ' || v_rec.complaint_number,
        'Dealership acknowledgement SLA breached. Immediate review required.', v_rec.id,
        jsonb_build_object('priority', v_rec.priority, 'auto', true));
      v_auto_escalated := v_auto_escalated + 1;
    end if;
  end loop;

  -- 3) Manufacturer overdue on escalated complaints → alert Super Admins (once per stage)
  for v_rec in
    select c.* from public.complaints c
    where c.status in ('escalated_to_manufacturer', 'under_manufacturer_review')
      and c.sla_ack_due_at is not null and c.sla_ack_due_at < v_now
      and c.escalation_level = 1
    for update skip locked
  loop
    update public.complaints set escalation_level = 2 where id = v_rec.id;

    insert into public.notifications (user_id, kind, title, body, complaint_id, data)
    select m.user_id, 'sla_breach',
           'Unresolved escalated complaint ' || v_rec.complaint_number,
           'Manufacturer has not responded within the SLA window (' || v_rec.priority || ' priority).',
           v_rec.id, jsonb_build_object('escalation_level', 2)
    from public.organization_memberships m
    where m.role = 'super_admin' and m.status = 'active';
    v_super_alerts := v_super_alerts + 1;
  end loop;

  -- 4) Reminders for open complaints approaching or past the resolution deadline
  for v_rec in
    select c.* from public.complaints c
    where c.status not in ('draft', 'closed', 'cancelled', 'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation')
      and c.sla_resolve_due_at is not null
      and c.sla_resolve_due_at < v_now + interval '4 hours'
    for update skip locked
  loop
    if not exists (
      select 1 from public.notifications n
      where n.complaint_id = v_rec.id and n.kind = 'sla_warning' and n.created_at > v_now - interval '6 hours'
    ) then
      perform private.notify_org_members(v_rec.current_dealership_id, null, 'sla_warning',
        (case when v_rec.sla_resolve_due_at < v_now then 'SLA overdue: ' else 'SLA due soon: ' end) || v_rec.complaint_number,
        'Resolution is due ' || to_char(v_rec.sla_resolve_due_at at time zone 'UTC', 'DD Mon YYYY HH24:MI') || ' UTC.',
        v_rec.id, jsonb_build_object('sla_resolve_due_at', v_rec.sla_resolve_due_at));

      if v_rec.status in ('escalated_to_manufacturer', 'under_manufacturer_review') then
        perform private.notify_org_members(null, v_rec.manufacturer_id, 'sla_warning',
          (case when v_rec.sla_resolve_due_at < v_now then 'SLA overdue: ' else 'SLA due soon: ' end) || v_rec.complaint_number,
          'Resolution is due ' || to_char(v_rec.sla_resolve_due_at at time zone 'UTC', 'DD Mon YYYY HH24:MI') || ' UTC.',
          v_rec.id, jsonb_build_object('sla_resolve_due_at', v_rec.sla_resolve_due_at));
      end if;
      v_reminders := v_reminders + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ran_at', v_now, 'auto_closed', v_auto_closed, 'auto_escalated', v_auto_escalated,
    'super_admin_alerts', v_super_alerts, 'reminders', v_reminders
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke all on function public.track_sla_sweep() from public, anon, authenticated;
grant execute on function public.track_sla_sweep() to service_role;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.send_message(uuid, public.conversation_scope, text, public.message_kind, jsonb, text)',
    'public.mark_conversation_read(uuid)',
    'public.register_device_token(text, text, text, text)',
    'public.request_manufacturer_onboarding(text, text, text, text, text)',
    'public.request_dealership_onboarding(uuid, text, text, text, text, text, text, text, text, text)',
    'public.review_organization_request(uuid, boolean, text)',
    'public.reassign_complaint(uuid, uuid, text)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end $$;
