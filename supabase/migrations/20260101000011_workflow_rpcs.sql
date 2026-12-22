-- =============================================================================
-- EV CARE 360 — 0011 Workflow RPCs (customer submission, transitions, escalations,
-- resolutions, estimates, warranty claims, spare parts, feedback)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- The single gateway for every complaint status change
-- -----------------------------------------------------------------------------
create or replace function public.transition_complaint(
  p_complaint_id uuid,
  p_to_status public.complaint_status,
  p_remarks text default null,
  p_attachments jsonb default '[]'::jsonb,
  p_metadata jsonb default '{}'::jsonb
)
returns public.complaints
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.complaints;
  v_actor record;
  v_rule public.complaint_status_transitions;
  v_updated public.complaints;
  v_remarks text := nullif(btrim(coalesce(p_remarks, '')), '');
  v_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
  v_sla public.sla_rules;
  v_now timestamptz := timezone('utc', now());
  v_override boolean := false;
  v_target_branch uuid;
  v_target_dealership uuid;
  v_tech uuid;
  v_notify_kind public.notification_kind := 'status_changed';
  v_label text;
  v_actor_org_type public.org_type;
  v_actor_org_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_actor from private.actor_context();

  select * into v_c from public.complaints where id = p_complaint_id for update;
  if not found then
    raise exception 'Complaint not found.' using errcode = 'P0002';
  end if;

  -- Authorisation: role + organisation scope
  if v_actor.role = 'customer' then
    if v_c.customer_id <> v_actor.user_id then
      raise exception 'You can only act on your own complaints.' using errcode = '42501';
    end if;
  elsif v_actor.role = 'dealership_owner' then
    if v_c.current_dealership_id is distinct from v_actor.org_id
       and not exists (
         select 1 from public.complaint_assignments a
         where a.complaint_id = v_c.id and a.is_active and a.dealership_id = v_actor.org_id
       ) then
      raise exception 'This complaint is not assigned to your dealership.' using errcode = '42501';
    end if;
    if v_actor.branch_id is not null and v_c.current_branch_id is distinct from v_actor.branch_id then
      raise exception 'This complaint is outside your authorised branch.' using errcode = '42501';
    end if;
  elsif v_actor.role = 'manufacturer_owner' then
    if v_c.manufacturer_id is distinct from v_actor.org_id then
      raise exception 'This complaint belongs to another manufacturer.' using errcode = '42501';
    end if;
  end if;

  select * into v_rule
  from public.complaint_status_transitions
  where from_status = v_c.status and to_status = p_to_status and is_active;
  if not found then
    raise exception 'Transition from "%" to "%" is not permitted.', v_c.status, p_to_status using errcode = '22023';
  end if;

  if not (v_actor.role = any (v_rule.allowed_roles)) then
    if v_actor.role = 'super_admin' then
      v_override := true;
    else
      raise exception 'Your role (%) cannot move this complaint from "%" to "%".', v_actor.role, v_c.status, p_to_status
        using errcode = '42501';
    end if;
  end if;

  if (v_rule.requires_remarks or v_override) and v_remarks is null then
    raise exception 'A remark is required for this action.' using errcode = '22023';
  end if;

  -- Optional reassignment metadata (super admin or dealership scheduling at another branch)
  if v_meta ? 'branch_id' and nullif(v_meta ->> 'branch_id', '') is not null then
    select b.id, b.dealership_id into v_target_branch, v_target_dealership
    from public.branches b where b.id = (v_meta ->> 'branch_id')::uuid and b.is_service_centre and b.status = 'active';
    if v_target_branch is null then
      raise exception 'Selected service branch is not active.' using errcode = '22023';
    end if;
  end if;

  if nullif(v_meta ->> 'assigned_technician_id', '') is not null then
    v_tech := (v_meta ->> 'assigned_technician_id')::uuid;
  end if;

  select * into v_sla from private.sla_for(v_c.manufacturer_id, v_c.priority);

  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', coalesce(v_remarks, ''), true);

  update public.complaints c
     set status = p_to_status,
         responsible_party = coalesce(v_rule.next_responsible_party, c.responsible_party),
         current_branch_id = coalesce(v_target_branch, c.current_branch_id),
         current_dealership_id = coalesce(v_target_dealership, c.current_dealership_id),
         assigned_technician_id = coalesce(v_tech, c.assigned_technician_id),
         first_response_at = case
           when p_to_status in ('acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress',
                                'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval',
                                'escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved',
                                'returned_to_dealership', 'repair_completed', 'resolved_by_dealership',
                                'resolved_by_manufacturer')
           then coalesce(c.first_response_at, v_now)
           else c.first_response_at end,
         first_acknowledged_at = case
           when p_to_status = 'acknowledged' then coalesce(c.first_acknowledged_at, v_now)
           else c.first_acknowledged_at end,
         resolved_at = case
           when p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer') then v_now
           when p_to_status = 'reopened' then null
           else c.resolved_at end,
         resolution_party = case
           when p_to_status = 'resolved_by_dealership' then 'dealership'::public.responsible_party
           when p_to_status = 'resolved_by_manufacturer' then 'manufacturer'::public.responsible_party
           when p_to_status in ('reopened', 'cancelled') then null::public.responsible_party
           else c.resolution_party end,
         resolution_summary = case
           when p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer')
             then coalesce(nullif(v_meta ->> 'resolution_summary', ''), v_remarks, c.resolution_summary)
           else c.resolution_summary end,
         closed_at = case
           when p_to_status = 'closed' then v_now
           when p_to_status = 'reopened' then null
           else c.closed_at end,
         reopened_count = case when p_to_status = 'reopened' then c.reopened_count + 1 else c.reopened_count end,
         escalation_level = case when p_to_status = 'escalated_to_manufacturer' then c.escalation_level + 1 else c.escalation_level end,
         sla_confirm_due_at = case
           when p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer')
             then v_now + make_interval(days => coalesce(v_sla.auto_close_after_days, 7))
           when p_to_status = 'awaiting_customer_confirmation'
             then coalesce(c.sla_confirm_due_at, v_now + make_interval(days => coalesce(v_sla.auto_close_after_days, 7)))
           when p_to_status in ('closed', 'reopened', 'cancelled') then null
           else c.sla_confirm_due_at end,
         sla_ack_due_at = case
           when p_to_status = 'escalated_to_manufacturer' then v_now + make_interval(mins => coalesce(v_sla.ack_minutes, 240))
           when p_to_status in ('reopened', 'assigned_to_dealership') then v_now + make_interval(mins => coalesce(v_sla.ack_minutes, 240))
           when p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'closed', 'cancelled') then null
           else c.sla_ack_due_at end,
         sla_resolve_due_at = case
           when p_to_status = 'reopened' then v_now + make_interval(mins => coalesce(v_sla.resolve_minutes, 4320))
           when p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'closed', 'cancelled') then null
           else c.sla_resolve_due_at end
   where c.id = p_complaint_id
   returning c.* into v_updated;

  -- Append the immutable status history row
  insert into public.complaint_status_history (
    complaint_id, from_status, to_status, changed_by, changed_by_role,
    actor_org_type, actor_org_id, remarks, attachments, metadata
  ) values (
    v_c.id, v_c.status, p_to_status, v_actor.user_id, v_actor.role,
    v_actor.org_type, v_actor.org_id, v_remarks, coalesce(p_attachments, '[]'::jsonb),
    v_meta || jsonb_build_object('override', v_override)
  );

  -- Assignment bookkeeping
  if p_to_status = 'escalated_to_manufacturer' then
    insert into public.complaint_assignments (complaint_id, target_type, manufacturer_id, assigned_by, reason)
    values (v_c.id, 'manufacturer', v_c.manufacturer_id, v_actor.user_id, v_remarks)
    on conflict do nothing;
  elsif p_to_status in ('returned_to_dealership', 'resolved_by_manufacturer', 'closed') then
    update public.complaint_assignments
       set is_active = false, ended_at = v_now
     where complaint_id = v_c.id and target_type = 'manufacturer' and is_active;
  end if;

  if p_to_status in ('assigned_to_dealership', 'reopened') and v_updated.current_branch_id is not null then
    insert into public.complaint_assignments (complaint_id, target_type, dealership_id, branch_id, assigned_by, reason)
    values (v_c.id, 'dealership', v_updated.current_dealership_id, v_updated.current_branch_id, v_actor.user_id, v_remarks)
    on conflict do nothing;
  end if;

  if p_to_status = 'acknowledged' and v_updated.current_branch_id is not null then
    insert into public.complaint_assignments (complaint_id, target_type, dealership_id, branch_id, assigned_by, reason)
    values (v_c.id, 'dealership', v_updated.current_dealership_id, v_updated.current_branch_id, v_actor.user_id, 'Acknowledged')
    on conflict do nothing;
  end if;

  -- Keep the escalation record in step with the complaint status
  if p_to_status in ('escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved') then
    update public.escalations
       set status = case when p_to_status = 'escalated_to_manufacturer' then 'open'::public.escalation_status
                         when p_to_status = 'under_manufacturer_review' then 'acknowledged'::public.escalation_status
                         else 'approved'::public.escalation_status end,
           acknowledged_by = case when p_to_status = 'under_manufacturer_review' then coalesce(acknowledged_by, v_actor.user_id) else acknowledged_by end,
           acknowledged_at = case when p_to_status = 'under_manufacturer_review' then coalesce(acknowledged_at, v_now) else acknowledged_at end
     where complaint_id = v_c.id and status in ('open', 'acknowledged');
  elsif p_to_status in ('returned_to_dealership', 'resolved_by_manufacturer', 'closed', 'cancelled') then
    update public.escalations
       set status = case when p_to_status = 'returned_to_dealership' then 'returned'::public.escalation_status
                         when p_to_status = 'resolved_by_manufacturer' then 'resolved'::public.escalation_status
                         else 'withdrawn'::public.escalation_status end,
           responded_by = v_actor.user_id, responded_at = v_now,
           response_notes = coalesce(v_remarks, response_notes)
     where complaint_id = v_c.id and status in ('open', 'acknowledged', 'approved');
  end if;

  -- Notifications
  v_label := coalesce((select label from public.complaint_status_meta where status = p_to_status), p_to_status::text);

  if p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'closed') then
    v_notify_kind := 'complaint_resolved';
  elsif p_to_status = 'inspection_scheduled' then
    v_notify_kind := 'inspection_scheduled';
  elsif p_to_status = 'escalated_to_manufacturer' then
    v_notify_kind := 'manufacturer_escalation';
  elsif p_to_status = 'repair_completed' then
    v_notify_kind := 'repair_completed';
  end if;

  if v_actor.user_id is distinct from v_c.customer_id then
    perform private.notify_user(
      v_c.customer_id, v_notify_kind,
      'Complaint ' || v_c.complaint_number || ': ' || v_label,
      coalesce(v_remarks, 'Your complaint status has been updated to ' || v_label || '.'),
      v_c.id, jsonb_build_object('status', p_to_status, 'from', v_c.status)
    );
    if p_to_status in ('resolved_by_dealership', 'resolved_by_manufacturer') then
      perform private.notify_user(
        v_c.customer_id, 'feedback_request',
        'How was your service experience?',
        'Please confirm the resolution or reopen the complaint if the issue persists.',
        v_c.id, jsonb_build_object('status', p_to_status)
      );
    end if;
  end if;

  if v_updated.current_dealership_id is not null and v_actor.org_id is distinct from v_updated.current_dealership_id then
    perform private.notify_org_members(
      v_updated.current_dealership_id, null, v_notify_kind,
      'Complaint ' || v_c.complaint_number || ': ' || v_label,
      coalesce(v_remarks, 'Status updated to ' || v_label || '.'),
      v_c.id, jsonb_build_object('status', p_to_status, 'from', v_c.status)
    );
  end if;

  if p_to_status in ('escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved',
                     'returned_to_dealership', 'resolved_by_manufacturer') then
    perform private.notify_org_members(
      null, v_c.manufacturer_id, v_notify_kind,
      'Complaint ' || v_c.complaint_number || ': ' || v_label,
      coalesce(v_remarks, 'Status updated to ' || v_label || '.'),
      v_c.id, jsonb_build_object('status', p_to_status, 'from', v_c.status)
    );
  end if;

  if p_to_status = 'escalated_to_manufacturer' then
    insert into public.notifications (user_id, kind, title, body, complaint_id, data)
    select m.user_id, 'manufacturer_escalation',
           'Escalation on ' || v_c.complaint_number,
           left(coalesce(v_remarks, ''), 160), v_c.id,
           jsonb_build_object('status', p_to_status, 'priority', v_c.priority)
    from public.organization_memberships m
    where m.role = 'super_admin' and m.status = 'active';
  end if;

  return v_updated;
end;
$$;

-- -----------------------------------------------------------------------------
-- Customer complaint submission (multi-channel payload)
-- -----------------------------------------------------------------------------
create or replace function public.submit_complaint(
  p_payload jsonb,
  p_attachments jsonb default '[]'::jsonb
)
returns public.complaints
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.complaints;
  v_branch uuid;
  v_dealership uuid;
  v_branch_ok boolean := false;
  v_att jsonb;
  v_count integer := 0;
  v_warnings text[];
  v_priority public.complaint_priority;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.is_active_user() then
    raise exception 'Your account is inactive. Please contact support.' using errcode = '42501';
  end if;

  if nullif(p_payload ->> 'branch_id', '') is not null then
    select b.id, b.dealership_id, (b.is_service_centre and b.status = 'active')
      into v_branch, v_dealership, v_branch_ok
    from public.branches b where b.id = (p_payload ->> 'branch_id')::uuid;
    if not coalesce(v_branch_ok, false) then
      raise exception 'Selected service centre is not active.' using errcode = '22023';
    end if;
  end if;

  if jsonb_typeof(p_payload -> 'warning_messages') = 'array' then
    select coalesce(array_agg(value), '{}') into v_warnings
    from jsonb_array_elements_text(p_payload -> 'warning_messages') as value;
  elsif nullif(p_payload ->> 'warning_messages', '') is not null then
    v_warnings := array[p_payload ->> 'warning_messages'];
  else
    v_warnings := '{}';
  end if;

  v_priority := coalesce(nullif(p_payload ->> 'priority', '')::public.complaint_priority, 'medium');

  perform set_config('app.workflow_bypass', 'on', true);

  insert into public.complaints (
    customer_id, vehicle_id, category_id, title, description, incident_at, frequency,
    location_lat, location_lng, location_address, location_city, location_state, location_consent,
    odometer_km, battery_percentage, estimated_range_km, warning_messages, charging_conditions,
    vehicle_condition, previous_occurrence, previous_repair_details, preferred_service_date,
    preferred_contact_method, priority, status, source, language, current_branch_id,
    ai_summary, ai_suggested_priority, ai_language, ai_category_confidence
  ) values (
    v_uid,
    (p_payload ->> 'vehicle_id')::uuid,
    (p_payload ->> 'category_id')::uuid,
    p_payload ->> 'title',
    coalesce(p_payload ->> 'description', ''),
    nullif(p_payload ->> 'incident_at', '')::timestamptz,
    coalesce(nullif(p_payload ->> 'frequency', '')::public.complaint_frequency, 'once'),
    nullif(p_payload ->> 'location_lat', '')::numeric,
    nullif(p_payload ->> 'location_lng', '')::numeric,
    nullif(p_payload ->> 'location_address', ''),
    nullif(p_payload ->> 'location_city', ''),
    nullif(p_payload ->> 'location_state', ''),
    coalesce((p_payload ->> 'location_consent')::boolean, false),
    nullif(p_payload ->> 'odometer_km', '')::integer,
    nullif(p_payload ->> 'battery_percentage', '')::smallint,
    nullif(p_payload ->> 'estimated_range_km', '')::integer,
    v_warnings,
    nullif(p_payload ->> 'charging_conditions', ''),
    nullif(p_payload ->> 'vehicle_condition', ''),
    coalesce((p_payload ->> 'previous_occurrence')::boolean, false),
    nullif(p_payload ->> 'previous_repair_details', ''),
    nullif(p_payload ->> 'preferred_service_date', '')::date,
    coalesce(p_payload ->> 'preferred_contact_method', 'app'),
    v_priority,
    'submitted'::public.complaint_status,
    coalesce(nullif(p_payload ->> 'source', '')::public.complaint_source, 'mobile_app'),
    coalesce(p_payload ->> 'language', 'en'),
    v_branch,
    nullif(p_payload -> 'ai' ->> 'summary', ''),
    nullif(p_payload -> 'ai' ->> 'suggested_priority', '')::public.complaint_priority,
    nullif(p_payload -> 'ai' ->> 'language', ''),
    nullif(p_payload -> 'ai' ->> 'category_confidence', '')::numeric
  )
  returning * into v_c;

  -- Attachments: evidence uploaded during the wizard
  if jsonb_typeof(p_attachments) = 'array' then
    for v_att in select value from jsonb_array_elements(p_attachments)
    loop
      insert into public.complaint_attachments (
        complaint_id, uploaded_by, kind, storage_path, file_name, mime_type,
        size_bytes, duration_seconds, caption, transcription
      ) values (
        v_c.id, v_uid,
        (v_att ->> 'kind')::public.attachment_kind,
        v_att ->> 'storage_path',
        coalesce(v_att ->> 'file_name', 'evidence'),
        coalesce(v_att ->> 'mime_type', 'application/octet-stream'),
        coalesce((v_att ->> 'size_bytes')::bigint, 1),
        nullif(v_att ->> 'duration_seconds', '')::integer,
        v_att ->> 'caption',
        v_att ->> 'transcription'
      );
      v_count := v_count + 1;
    end loop;
  end if;

  select * into v_c from public.complaints where id = v_c.id;

  -- Auto-route to the service centre so the customer immediately sees an owner
  if v_c.current_dealership_id is not null then
    v_c := public.transition_complaint(
      v_c.id, 'assigned_to_dealership',
      'Auto-assigned to the selected service centre',
      '[]'::jsonb, jsonb_build_object('auto', true)
    );
  end if;

  return v_c;
end;
$$;

-- -----------------------------------------------------------------------------
-- Dealership → Manufacturer escalation with a full case snapshot
-- -----------------------------------------------------------------------------
create or replace function public.escalate_complaint(
  p_complaint_id uuid,
  p_reason text,
  p_requested_assistance text,
  p_diagnostic_report_id uuid default null,
  p_priority public.complaint_priority default null
)
returns public.escalations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_c public.complaints;
  v_esc public.escalations;
  v_snapshot jsonb;
  v_conv uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_actor from private.actor_context();

  select * into v_c from public.complaints where id = p_complaint_id for update;
  if not found then raise exception 'Complaint not found.' using errcode = 'P0002'; end if;

  if v_actor.role <> 'super_admin' then
    if v_actor.role <> 'dealership_owner' or v_c.current_dealership_id is distinct from v_actor.org_id then
      raise exception 'Only the assigned dealership can escalate this complaint.' using errcode = '42501';
    end if;
  end if;

  if v_c.status not in ('acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress',
                        'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval',
                        'reopened', 'returned_to_dealership') then
    raise exception 'Complaint must be acknowledged before escalation (current status: %).', v_c.status using errcode = '22023';
  end if;

  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Please provide a clear escalation reason (at least 10 characters).' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_requested_assistance, ''))) < 5 then
    raise exception 'Please describe the assistance required from the manufacturer.' using errcode = '22023';
  end if;

  -- Full case snapshot stays attached to the escalation forever
  select jsonb_build_object(
    'complaint', to_jsonb(v_c),
    'customer', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'phone', p.phone,
                 'email', p.email, 'city', p.city, 'district', p.district, 'state', p.state)
                 from public.profiles p where p.id = v_c.customer_id),
    'vehicle', (select jsonb_build_object('id', v.id, 'registration_number', v.registration_number,
                 'chassis_number', private.mask_identifier(v.chassis_number), 'battery_serial_number', v.battery_serial_number,
                 'battery_capacity_kwh', v.battery_capacity_kwh, 'odometer_km', v.odometer_km,
                 'warranty_status', v.warranty_status, 'warranty_expiry_date', v.warranty_expiry_date,
                 'model', (select name from public.vehicle_models where id = v.model_id),
                 'variant', (select name from public.vehicle_variants where id = v.variant_id))
                 from public.vehicles v where v.id = v_c.vehicle_id),
    'status_history', (select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at), '[]'::jsonb)
                       from public.complaint_status_history h where h.complaint_id = v_c.id),
    'diagnostic_reports', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at), '[]'::jsonb)
                           from public.diagnostic_reports d where d.complaint_id = v_c.id),
    'attachments', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'file_name', a.file_name,
                   'storage_path', a.storage_path, 'created_at', a.created_at) order by a.created_at), '[]'::jsonb)
                   from public.complaint_attachments a where a.complaint_id = v_c.id),
    'captured_at', timezone('utc', now())
  ) into v_snapshot;

  insert into public.escalations (
    complaint_id, from_dealership_id, from_branch_id, to_manufacturer_id, diagnostic_report_id,
    reason, requested_assistance, priority, snapshot, requested_by
  ) values (
    v_c.id, v_c.current_dealership_id, v_c.current_branch_id, v_c.manufacturer_id, p_diagnostic_report_id,
    btrim(p_reason), btrim(p_requested_assistance), coalesce(p_priority, v_c.priority), v_snapshot, v_uid
  )
  returning * into v_esc;

  if p_priority is not null and p_priority <> v_c.priority then
    perform set_config('app.workflow_bypass', 'on', true);
    update public.complaints set priority = p_priority where id = v_c.id;
  end if;

  perform public.transition_complaint(
    v_c.id, 'escalated_to_manufacturer', btrim(p_reason), '[]'::jsonb,
    jsonb_build_object('escalation_id', v_esc.id, 'requested_assistance', btrim(p_requested_assistance))
  );

  -- Open a dealership ↔ manufacturer conversation for the case
  insert into public.conversations (complaint_id, scope, created_by)
  values (v_c.id, 'dealership_manufacturer', v_uid)
  on conflict (complaint_id, scope) do update set is_archived = false
  returning id into v_conv;

  insert into public.messages (conversation_id, sender_id, kind, body)
  values (v_conv, v_uid, 'system',
          'Case escalated to manufacturer. Requested assistance: ' || btrim(p_requested_assistance));

  return v_esc;
end;
$$;

-- -----------------------------------------------------------------------------
-- Dealership resolution (repair record + resolved_by_dealership)
-- -----------------------------------------------------------------------------
create or replace function public.submit_resolution(
  p_complaint_id uuid,
  p_summary text,
  p_work_performed text,
  p_parts_replaced text default null,
  p_is_warranty boolean default false,
  p_before_attachments jsonb default '[]'::jsonb,
  p_after_attachments jsonb default '[]'::jsonb,
  p_road_test_done boolean default false,
  p_next_service_due date default null
)
returns public.repair_records
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor record;
  v_c public.complaints;
  v_rec public.repair_records;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_actor from private.actor_context();
  select * into v_c from public.complaints where id = p_complaint_id for update;
  if not found then raise exception 'Complaint not found.' using errcode = 'P0002'; end if;

  if v_actor.role <> 'super_admin' and (v_actor.role <> 'dealership_owner' or v_c.current_dealership_id is distinct from v_actor.org_id) then
    raise exception 'Only the assigned dealership can submit a resolution.' using errcode = '42501';
  end if;
  if v_c.status not in ('in_progress', 'repair_completed', 'returned_to_dealership', 'manufacturer_approved', 'awaiting_spare_parts') then
    raise exception 'Resolution cannot be submitted from status "%".', v_c.status using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_summary, ''))) < 10 or char_length(btrim(coalesce(p_work_performed, ''))) < 5 then
    raise exception 'Resolution summary and work performed are required.' using errcode = '22023';
  end if;

  insert into public.repair_records (
    complaint_id, dealership_id, branch_id, technician_id, work_performed, parts_replaced,
    completed_at, before_attachments, after_attachments, is_warranty, road_test_done,
    next_service_due, created_by
  ) values (
    v_c.id, v_c.current_dealership_id, v_c.current_branch_id, v_c.assigned_technician_id,
    btrim(p_work_performed), p_parts_replaced, timezone('utc', now()),
    coalesce(p_before_attachments, '[]'::jsonb), coalesce(p_after_attachments, '[]'::jsonb),
    coalesce(p_is_warranty, false), coalesce(p_road_test_done, false), p_next_service_due, v_uid
  ) returning * into v_rec;

  perform public.transition_complaint(
    v_c.id, 'resolved_by_dealership', btrim(p_summary), '[]'::jsonb,
    jsonb_build_object('resolution_summary', btrim(p_summary), 'repair_record_id', v_rec.id)
  );

  return v_rec;
end;
$$;

-- -----------------------------------------------------------------------------
-- Customer decides on a repair estimate
-- -----------------------------------------------------------------------------
create or replace function public.decide_estimate(
  p_estimate_id uuid,
  p_decision text,
  p_remarks text default null
)
returns public.repair_estimates
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_est public.repair_estimates;
  v_c public.complaints;
  v_uid uuid := auth.uid();
  v_remarks text := nullif(btrim(coalesce(p_remarks, '')), '');
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;

  select * into v_est from public.repair_estimates where id = p_estimate_id for update;
  if not found then raise exception 'Estimate not found.' using errcode = 'P0002'; end if;
  select * into v_c from public.complaints where id = v_est.complaint_id for update;

  if v_c.customer_id <> v_uid and not public.is_super_admin() then
    raise exception 'Only the vehicle owner can decide on this estimate.' using errcode = '42501';
  end if;
  if v_est.status <> 'submitted' then
    raise exception 'This estimate has already been decided.' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and v_remarks is null then
    raise exception 'Please tell us why you are rejecting the estimate.' using errcode = '22023';
  end if;

  update public.repair_estimates
     set status = p_decision::public.estimate_status,
         customer_remarks = v_remarks,
         decided_by = v_uid,
         decided_at = timezone('utc', now())
   where id = p_estimate_id
   returning * into v_est;

  if p_decision = 'approved' then
    if v_c.status = 'awaiting_customer_response' then
      v_c := public.transition_complaint(v_c.id, 'in_progress', 'Customer approved the repair estimate.', '[]'::jsonb,
                                         jsonb_build_object('estimate_id', v_est.id));
    end if;
    perform private.notify_org_members(v_est.dealership_id, null, 'repair_estimate',
      'Estimate ' || v_est.estimate_number || ' approved',
      'The customer approved the estimate for ' || v_c.complaint_number || '.',
      v_c.id, jsonb_build_object('estimate_id', v_est.id));
  else
    insert into public.messages (conversation_id, sender_id, kind, body)
    select conv.id, v_uid, 'text', 'Estimate rejected: ' || v_remarks
    from public.conversations conv where conv.complaint_id = v_c.id and conv.scope = 'customer_dealership'
    limit 1;

    perform private.notify_org_members(v_est.dealership_id, null, 'repair_estimate',
      'Estimate ' || v_est.estimate_number || ' rejected',
      coalesce(v_remarks, 'The customer rejected the estimate.'),
      v_c.id, jsonb_build_object('estimate_id', v_est.id));
    perform private.notify_user(v_uid, 'status_changed', 'Estimate rejected',
      'The service centre will contact you with a revised estimate.', v_c.id,
      jsonb_build_object('estimate_id', v_est.id));
  end if;

  return v_est;
end;
$$;

-- -----------------------------------------------------------------------------
-- Manufacturer decides a warranty claim (human decision with mandatory reason)
-- -----------------------------------------------------------------------------
create or replace function public.decide_warranty_claim(
  p_claim_id uuid,
  p_decision text,
  p_reason text,
  p_approved_amount numeric default null
)
returns public.warranty_claims
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claim public.warranty_claims;
  v_c public.complaints;
  v_actor record;
  v_uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_to public.complaint_status;
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_actor from private.actor_context();
  if p_decision not in ('approved', 'rejected', 'info_requested') then
    raise exception 'Decision must be approved, rejected or info_requested.' using errcode = '22023';
  end if;

  select * into v_claim from public.warranty_claims where id = p_claim_id for update;
  if not found then raise exception 'Warranty claim not found.' using errcode = 'P0002'; end if;
  select * into v_c from public.complaints where id = v_claim.complaint_id for update;

  if v_actor.role <> 'super_admin' and (v_actor.role <> 'manufacturer_owner' or v_c.manufacturer_id is distinct from v_actor.org_id) then
    raise exception 'Only the manufacturer can decide this warranty claim.' using errcode = '42501';
  end if;
  if v_claim.status not in ('pending', 'info_requested') then
    raise exception 'This claim has already been decided.' using errcode = '22023';
  end if;
  if p_decision in ('approved', 'rejected') and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A detailed reason is mandatory for warranty decisions.' using errcode = '22023';
  end if;

  update public.warranty_claims
     set status = case p_decision when 'approved' then 'approved'::public.warranty_claim_status
                                   when 'rejected' then 'rejected'::public.warranty_claim_status
                                   else 'info_requested'::public.warranty_claim_status end,
         decision_by = case when p_decision = 'info_requested' then decision_by else v_uid end,
         decision_reason = v_reason,
         decided_at = case when p_decision = 'info_requested' then decided_at else timezone('utc', now()) end,
         approved_amount = case when p_decision = 'approved' then coalesce(p_approved_amount, requested_amount) else approved_amount end
   where id = p_claim_id
   returning * into v_claim;

  if p_decision = 'approved' then
    if v_c.status in ('awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review') then
      perform public.transition_complaint(v_c.id, 'manufacturer_approved', v_reason, '[]'::jsonb,
        jsonb_build_object('warranty_claim_id', v_claim.id, 'claim_type', v_claim.claim_type));
    end if;
    perform private.notify_user(v_c.customer_id, 'warranty_decision', 'Warranty claim approved',
      'Your warranty claim ' || v_claim.claim_number || ' was approved. ' || v_reason, v_c.id,
      jsonb_build_object('claim_id', v_claim.id));
  elsif p_decision = 'rejected' then
    if v_c.status in ('awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review') then
      perform public.transition_complaint(v_c.id, 'returned_to_dealership', v_reason, '[]'::jsonb,
        jsonb_build_object('warranty_claim_id', v_claim.id, 'claim_type', v_claim.claim_type));
    end if;
    perform private.notify_user(v_c.customer_id, 'warranty_decision', 'Warranty claim not approved',
      'Claim ' || v_claim.claim_number || ': ' || v_reason, v_c.id,
      jsonb_build_object('claim_id', v_claim.id));
  else
    perform private.notify_user(v_c.customer_id, 'warranty_decision', 'More information needed',
      'The manufacturer requested additional information on claim ' || v_claim.claim_number || '.', v_c.id,
      jsonb_build_object('claim_id', v_claim.id));
  end if;

  if v_claim.requested_by_dealership_id is not null then
    perform private.notify_org_members(v_claim.requested_by_dealership_id, null, 'warranty_decision',
      'Warranty claim ' || v_claim.claim_number || ' ' || p_decision,
      coalesce(v_reason, 'Decision recorded.'), v_c.id, jsonb_build_object('claim_id', v_claim.id));
  end if;

  return v_claim;
end;
$$;

-- -----------------------------------------------------------------------------
-- Manufacturer decides a spare parts request
-- -----------------------------------------------------------------------------
create or replace function public.decide_spare_part(
  p_request_id uuid,
  p_decision text,
  p_reason text default null,
  p_expected_delivery date default null
)
returns public.spare_parts_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.spare_parts_requests;
  v_c public.complaints;
  v_actor record;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_actor from private.actor_context();
  if p_decision not in ('approved', 'rejected', 'ordered', 'dispatched', 'delivered') then
    raise exception 'Unsupported decision.' using errcode = '22023';
  end if;

  select * into v_req from public.spare_parts_requests where id = p_request_id for update;
  if not found then raise exception 'Spare parts request not found.' using errcode = 'P0002'; end if;
  select * into v_c from public.complaints where id = v_req.complaint_id;

  if v_actor.role <> 'super_admin' and (v_actor.role <> 'manufacturer_owner' or v_c.manufacturer_id is distinct from v_actor.org_id) then
    raise exception 'Only the manufacturer can decide spare parts requests.' using errcode = '42501';
  end if;
  if p_decision = 'rejected' and nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A rejection reason is required.' using errcode = '22023';
  end if;

  update public.spare_parts_requests
     set status = p_decision::public.spare_part_status,
         approved_by = case when p_decision in ('approved', 'rejected') then v_uid else approved_by end,
         approved_at = case when p_decision in ('approved', 'rejected') then timezone('utc', now()) else approved_at end,
         rejection_reason = case when p_decision = 'rejected' then p_reason else rejection_reason end,
         expected_delivery_date = coalesce(p_expected_delivery, expected_delivery_date)
   where id = p_request_id
   returning * into v_req;

  perform private.notify_org_members(v_req.dealership_id, null, 'status_changed',
    'Spare part request ' || v_req.request_number || ' ' || p_decision,
    coalesce(p_reason, v_req.part_name || ' — ' || p_decision), v_c.id,
    jsonb_build_object('spare_part_request_id', v_req.id));

  perform private.notify_user(v_c.customer_id, 'status_changed',
    'Spare part update for ' || v_c.complaint_number,
    'Your part request is now: ' || p_decision || '.', v_c.id,
    jsonb_build_object('spare_part_request_id', v_req.id));

  return v_req;
end;
$$;

-- -----------------------------------------------------------------------------
-- Customer feedback
-- -----------------------------------------------------------------------------
create or replace function public.submit_feedback(
  p_complaint_id uuid,
  p_rating smallint,
  p_comments text default null,
  p_tags text[] default '{}'
)
returns public.feedback
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.complaints;
  v_fb public.feedback;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  select * into v_c from public.complaints where id = p_complaint_id;
  if not found then raise exception 'Complaint not found.' using errcode = 'P0002'; end if;
  if v_c.customer_id <> v_uid then raise exception 'Only the complaint owner can leave feedback.' using errcode = '42501'; end if;
  if v_c.status not in ('resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed') then
    raise exception 'Feedback is available once the complaint is resolved.' using errcode = '22023';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5.' using errcode = '22023';
  end if;

  insert into public.feedback (complaint_id, customer_id, rating, comments, tags)
  values (p_complaint_id, v_uid, p_rating, p_comments, coalesce(p_tags, '{}'))
  on conflict (complaint_id) do update
    set rating = excluded.rating, comments = excluded.comments, tags = excluded.tags
  returning * into v_fb;

  perform private.notify_org_members(v_c.current_dealership_id, v_c.manufacturer_id, 'feedback_request',
    'New ' || p_rating || '★ feedback on ' || v_c.complaint_number,
    coalesce(left(p_comments, 160), 'Customer submitted feedback.'),
    v_c.id, jsonb_build_object('rating', p_rating));

  return v_fb;
end;
$$;

-- -----------------------------------------------------------------------------
-- Convenience wrappers for customer confirmation / reopening / cancellation
-- -----------------------------------------------------------------------------
create or replace function public.confirm_resolution(p_complaint_id uuid, p_remarks text default null)
returns public.complaints
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.transition_complaint(p_complaint_id, 'closed', coalesce(p_remarks, 'Customer confirmed the resolution'));
$$;

create or replace function public.reopen_complaint(p_complaint_id uuid, p_reason text)
returns public.complaints
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.transition_complaint(p_complaint_id, 'reopened', p_reason);
$$;

create or replace function public.cancel_complaint(p_complaint_id uuid, p_reason text)
returns public.complaints
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.transition_complaint(p_complaint_id, 'cancelled', p_reason);
$$;

-- -----------------------------------------------------------------------------
-- Grants: RPCs are callable by signed-in users, never by anon
-- -----------------------------------------------------------------------------
do $$
declare fn text;
begin
  foreach fn in array array[
    'public.transition_complaint(uuid, public.complaint_status, text, jsonb, jsonb)',
    'public.submit_complaint(jsonb, jsonb)',
    'public.escalate_complaint(uuid, text, text, uuid, public.complaint_priority)',
    'public.submit_resolution(uuid, text, text, text, boolean, jsonb, jsonb, boolean, date)',
    'public.decide_estimate(uuid, text, text)',
    'public.decide_warranty_claim(uuid, text, text, numeric)',
    'public.decide_spare_part(uuid, text, text, date)',
    'public.submit_feedback(uuid, smallint, text, text[])',
    'public.confirm_resolution(uuid, text)',
    'public.reopen_complaint(uuid, text)',
    'public.cancel_complaint(uuid, text)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end $$;
