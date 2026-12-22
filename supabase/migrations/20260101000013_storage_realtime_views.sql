-- =============================================================================
-- EV CARE 360 — 0013 Private storage, realtime publication, retention controls
-- and security-invoker analytics views
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Storage buckets (all private except avatars)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('vehicle-documents', 'vehicle-documents', false, 26214400,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('complaint-media', 'complaint-media', false, 104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime',
          'video/webm', 'video/3gpp', 'audio/m4a', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/webm',
          'audio/ogg', 'audio/3gpp', 'application/pdf']),
  ('service-reports', 'service-reports', false, 26214400,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- storage.objects policies
-- avatars:        <user_id>/<file>
-- vehicle-docs:   <owner_id>/<vehicle_id>/<file>
-- complaint-media:<complaint_id>/<uploader_id>/<file>
-- service-reports:<complaint_id>/<file>
-- -----------------------------------------------------------------------------
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars_owner_write" on storage.objects;
create policy "avatars_owner_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars_owner_update" on storage.objects;
create policy "avatars_owner_update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars_owner_delete" on storage.objects;
create policy "avatars_owner_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "vehicle_docs_select" on storage.objects;
create policy "vehicle_docs_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'vehicle-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_super_admin())
  );
drop policy if exists "vehicle_docs_insert" on storage.objects;
create policy "vehicle_docs_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'vehicle-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and exists (select 1 from public.vehicles v where v.id = ((storage.foldername(name))[2])::uuid and v.owner_id = auth.uid())
  );
drop policy if exists "vehicle_docs_delete" on storage.objects;
create policy "vehicle_docs_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'vehicle-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_super_admin())
  );

drop policy if exists "complaint_media_select" on storage.objects;
create policy "complaint_media_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'complaint-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.can_access_complaint(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "complaint_media_insert" on storage.objects;
create policy "complaint_media_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'complaint-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.can_access_complaint(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "complaint_media_delete" on storage.objects;
create policy "complaint_media_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'complaint-media'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.is_super_admin())
  );

drop policy if exists "service_reports_select" on storage.objects;
create policy "service_reports_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'service-reports'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.can_access_complaint(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "service_reports_insert" on storage.objects;
create policy "service_reports_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'service-reports'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_staff_for_complaint(((storage.foldername(name))[1])::uuid)
  );

-- -----------------------------------------------------------------------------
-- Realtime publication (live updates for chat, timeline, notifications)
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'complaints', 'complaint_status_history', 'complaint_attachments', 'messages', 'conversations',
      'notifications', 'internal_notes', 'appointments', 'inspections', 'escalations', 'warranty_claims'
    ]
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Data retention: audit logs older than the configured window can be purged by
-- the service role only. Everything else stays immutable.
-- -----------------------------------------------------------------------------
create or replace function private.protect_audit_logs()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('app.retention_purge', true), '') = 'on' then
    return old;
  end if;
  raise exception 'Audit logs are immutable.' using errcode = '42501';
end;
$$;

create or replace function public.purge_expired_data(p_audit_days integer default 730, p_notification_days integer default 180)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_audit integer;
  v_notif integer;
  v_cutoff timestamptz := timezone('utc', now());
begin
  perform set_config('app.retention_purge', 'on', true);

  delete from public.audit_logs where created_at < v_cutoff - make_interval(days => greatest(p_audit_days, 30));
  get diagnostics v_audit = row_count;

  delete from public.notifications where created_at < v_cutoff - make_interval(days => greatest(p_notification_days, 30));
  get diagnostics v_notif = row_count;

  perform set_config('app.retention_purge', 'off', true);

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, reason, after_data)
  values (null, 'super_admin', 'retention_purge', 'system', 'Scheduled retention purge',
          jsonb_build_object('audit_rows', v_audit, 'notification_rows', v_notif, 'ran_at', v_cutoff));

  return jsonb_build_object('audit_rows_deleted', v_audit, 'notification_rows_deleted', v_notif, 'ran_at', v_cutoff);
end;
$$;

revoke all on function public.purge_expired_data(integer, integer) from public, anon, authenticated;
grant execute on function public.purge_expired_data(integer, integer) to service_role;

-- Right-to-erasure helper: anonymises the profile while retaining complaint
-- records required for safety, warranty and legal audits.
create or replace function public.erase_customer_profile(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if v_uid <> p_user_id and not public.is_super_admin() then
    raise exception 'Not authorised to erase this profile.' using errcode = '42501';
  end if;

  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', 'Data erasure request', true);

  update public.profiles
     set full_name = 'Deleted user',
         email = null,
         phone = null,
         alt_phone = null,
         avatar_url = null,
         address_line = null,
         city = null,
         district = null,
         state = null,
         pincode = null,
         is_active = false,
         metadata = jsonb_build_object('erased_at', timezone('utc', now()))
   where id = p_user_id;

  update public.vehicles
     set insurance_policy_number = null,
         insurance_provider = null,
         is_active = false
   where owner_id = p_user_id;

  update public.device_tokens set is_active = false where user_id = p_user_id;

  delete from public.notifications where user_id = p_user_id;

  return jsonb_build_object('erased', true, 'user_id', p_user_id, 'erased_at', timezone('utc', now()));
end;
$$;

revoke all on function public.erase_customer_profile(uuid) from public, anon;
grant execute on function public.erase_customer_profile(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Analytics views (security_invoker so RLS of the querying user always applies)
-- -----------------------------------------------------------------------------
create or replace view public.analytics_complaint_facts
with (security_invoker = true) as
select
  c.id,
  c.complaint_number,
  c.status,
  c.priority,
  c.frequency,
  c.source,
  c.created_at,
  c.submitted_at,
  c.first_acknowledged_at,
  c.first_response_at,
  c.resolved_at,
  c.closed_at,
  c.sla_ack_due_at,
  c.sla_resolve_due_at,
  c.reopened_count,
  c.escalation_level,
  c.resolution_party,
  c.manufacturer_id,
  m.name as manufacturer_name,
  c.current_dealership_id as dealership_id,
  d.name as dealership_name,
  c.current_branch_id as branch_id,
  b.name as branch_name,
  b.city,
  b.district,
  b.state,
  c.category_id,
  cat.name as category_name,
  cat.is_safety_critical,
  c.vehicle_id,
  v.registration_number,
  v.model_id,
  vm.name as model_name,
  v.manufacturer_id as vehicle_manufacturer_id,
  extract(epoch from (c.resolved_at - c.submitted_at)) / 3600.0 as resolution_hours,
  extract(epoch from (c.first_acknowledged_at - c.submitted_at)) / 3600.0 as acknowledgement_hours,
  (c.sla_ack_due_at is not null and c.first_acknowledged_at is null and c.sla_ack_due_at < timezone('utc', now())) as ack_overdue,
  (c.sla_resolve_due_at is not null and c.resolved_at is null and c.sla_resolve_due_at < timezone('utc', now())) as resolve_overdue,
  (c.reopened_count > 0) as is_repeat,
  f.rating as satisfaction_rating,
  s.label as status_label,
  s.tone as status_tone,
  s.is_open,
  s.is_resolved
from public.complaints c
left join public.manufacturers m on m.id = c.manufacturer_id
left join public.dealerships d on d.id = c.current_dealership_id
left join public.branches b on b.id = c.current_branch_id
left join public.complaint_categories cat on cat.id = c.category_id
left join public.vehicles v on v.id = c.vehicle_id
left join public.vehicle_models vm on vm.id = v.model_id
left join public.complaint_status_meta s on s.status = c.status
left join public.feedback f on f.complaint_id = c.id;

create or replace view public.analytics_dealership_performance
with (security_invoker = true) as
select
  d.id as dealership_id,
  d.name as dealership_name,
  d.manufacturer_id,
  count(c.id) as total_complaints,
  count(c.id) filter (where c.status not in ('closed', 'cancelled', 'draft')) as open_complaints,
  count(c.id) filter (where c.priority in ('critical', 'emergency')) as critical_complaints,
  count(c.id) filter (where c.status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'closed')) as resolved_complaints,
  round(avg(extract(epoch from (c.resolved_at - c.submitted_at)) / 3600.0)::numeric, 2) as avg_resolution_hours,
  round(avg(f.rating)::numeric, 2) as avg_satisfaction,
  count(c.id) filter (where c.sla_ack_due_at is not null and c.first_acknowledged_at is null and c.sla_ack_due_at < timezone('utc', now())) as ack_overdue,
  count(c.id) filter (where c.escalation_level > 0) as escalated_complaints
from public.dealerships d
left join public.complaints c on c.current_dealership_id = d.id
left join public.feedback f on f.complaint_id = c.id
group by d.id, d.name, d.manufacturer_id;

-- -----------------------------------------------------------------------------
-- Scheduled jobs (enable pg_cron + pg_net in the Supabase dashboard first).
-- The edge function `sla-sweep` is the preferred scheduler entrypoint.
-- -----------------------------------------------------------------------------
comment on function public.track_sla_sweep() is
  'Run every 5 minutes via pg_cron or the sla-sweep edge function. Marks overdue reminders, auto-escalates and auto-closes.';
