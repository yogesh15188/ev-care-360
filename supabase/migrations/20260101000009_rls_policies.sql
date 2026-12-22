-- =============================================================================
-- EV CARE 360 — 0009 Row Level Security policies
-- Principle of least privilege: customers see only their own records, dealerships
-- only complaints routed to their organisation, manufacturers only their own
-- organisation's data, Super Admins get controlled platform-wide access.
-- =============================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'roles', 'profiles', 'manufacturers', 'dealerships', 'branches', 'organization_memberships',
    'vehicle_models', 'vehicle_variants', 'vehicles', 'vehicle_documents',
    'complaint_categories', 'complaints', 'complaint_attachments', 'complaint_status_history',
    'complaint_assignments', 'inspections', 'diagnostic_reports', 'repair_estimates', 'repair_records',
    'escalations', 'warranty_claims', 'spare_parts_requests', 'appointments', 'conversations',
    'conversation_participants', 'messages', 'internal_notes', 'notifications', 'device_tokens',
    'notification_preferences', 'feedback', 'sla_rules', 'audit_logs', 'platform_settings',
    'emergency_contacts', 'complaint_status_meta', 'complaint_status_transitions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
  end loop;
end $$;

-- =============================================================================
-- Reference / catalogue tables: readable by authenticated users, writable by Super Admin
-- =============================================================================
create policy roles_select on public.roles for select to authenticated using (true);
create policy roles_admin_all on public.roles for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy status_meta_select on public.complaint_status_meta for select to authenticated using (true);
create policy status_meta_admin on public.complaint_status_meta for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy transitions_select on public.complaint_status_transitions for select to authenticated using (true);
create policy transitions_admin on public.complaint_status_transitions for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy categories_select on public.complaint_categories for select to authenticated using (is_active or public.is_super_admin());
create policy categories_admin on public.complaint_categories for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy manufacturers_select on public.manufacturers for select to authenticated
  using (status = 'active' or public.is_super_admin() or id in (select public.auth_manufacturer_ids()));
create policy manufacturers_admin on public.manufacturers for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy dealerships_select on public.dealerships for select to authenticated
  using (status = 'active' or public.is_super_admin() or id in (select public.auth_dealership_ids())
         or manufacturer_id in (select public.auth_manufacturer_ids()));
create policy dealerships_admin on public.dealerships for all to authenticated
  using (public.is_super_admin() or id in (select public.auth_dealership_ids()))
  with check (public.is_super_admin() or id in (select public.auth_dealership_ids()));

create policy branches_select on public.branches for select to authenticated
  using (status = 'active' or public.is_super_admin() or public.can_access_dealership(dealership_id)
         or dealership_id in (select d.id from public.dealerships d where d.manufacturer_id in (select public.auth_manufacturer_ids())));
create policy branches_admin on public.branches for all to authenticated
  using (public.is_super_admin() or public.can_access_dealership(dealership_id))
  with check (public.is_super_admin() or public.can_access_dealership(dealership_id));

create policy vehicle_models_select on public.vehicle_models for select to authenticated using (is_active or public.is_super_admin());
create policy vehicle_models_admin on public.vehicle_models for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy vehicle_variants_select on public.vehicle_variants for select to authenticated using (is_active or public.is_super_admin());
create policy vehicle_variants_admin on public.vehicle_variants for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy sla_rules_select on public.sla_rules for select to authenticated using (true);
create policy sla_rules_admin on public.sla_rules for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy platform_settings_admin on public.platform_settings for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy emergency_contacts_select on public.emergency_contacts for select to authenticated using (is_active or public.is_super_admin());
create policy emergency_contacts_admin on public.emergency_contacts for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- =============================================================================
-- profiles
-- =============================================================================
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_admin() or public.can_view_customer_profile(id));

create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = auth.uid() and primary_role = 'customer');

create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- =============================================================================
-- organization_memberships (authoritative RBAC records)
-- =============================================================================
create policy memberships_select on public.organization_memberships for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_super_admin()
    or dealership_id in (select public.auth_dealership_ids())
    or manufacturer_id in (select public.auth_manufacturer_ids())
  );
create policy memberships_admin_insert on public.organization_memberships for insert to authenticated
  with check (public.is_super_admin());
create policy memberships_admin_update on public.organization_memberships for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy memberships_admin_delete on public.organization_memberships for delete to authenticated
  using (public.is_super_admin());

-- =============================================================================
-- vehicles & documents
-- =============================================================================
create policy vehicles_select on public.vehicles for select to authenticated
  using (owner_id = auth.uid() or public.is_super_admin() or public.can_view_vehicle(id));

create policy vehicles_insert on public.vehicles for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.is_active_user()
    and verification_status in ('unverified', 'pending')
    and (select status from public.manufacturers m where m.id = manufacturer_id) = 'active'
  );

create policy vehicles_update_own on public.vehicles for update to authenticated
  using (owner_id = auth.uid() or public.is_super_admin())
  with check (owner_id = auth.uid() or public.is_super_admin());

create policy vehicles_delete on public.vehicles for delete to authenticated
  using (
    public.is_super_admin()
    or (owner_id = auth.uid() and not exists (select 1 from public.complaints c where c.vehicle_id = vehicles.id))
  );

create policy vehicle_documents_select on public.vehicle_documents for select to authenticated
  using (owner_id = auth.uid() or public.is_super_admin() or public.can_view_vehicle(vehicle_id));

create policy vehicle_documents_insert on public.vehicle_documents for insert to authenticated
  with check (owner_id = auth.uid() and exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = auth.uid()));

create policy vehicle_documents_delete on public.vehicle_documents for delete to authenticated
  using (owner_id = auth.uid() or public.is_super_admin());

-- =============================================================================
-- complaints
-- =============================================================================
create policy complaints_select on public.complaints for select to authenticated
  using (public.can_access_complaint(id));

create policy complaints_insert_customer on public.complaints for insert to authenticated
  with check (
    customer_id = auth.uid()
    and public.is_active_user()
    and status in ('draft', 'submitted')
    and priority <> 'emergency'
  );

create policy complaints_update_own_draft on public.complaints for update to authenticated
  using (customer_id = auth.uid() and status in ('draft', 'submitted'))
  with check (customer_id = auth.uid());

create policy complaints_delete_own_draft on public.complaints for delete to authenticated
  using ((customer_id = auth.uid() and status = 'draft') or public.is_super_admin());

-- =============================================================================
-- complaint attachments & history
-- =============================================================================
create policy attachments_select on public.complaint_attachments for select to authenticated
  using (
    public.can_access_complaint(complaint_id)
    and (not is_internal or public.is_staff_for_complaint(complaint_id))
  );

create policy attachments_insert on public.complaint_attachments for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and public.can_access_complaint(complaint_id)
    and (not is_internal or public.is_staff_for_complaint(complaint_id))
  );

create policy attachments_delete on public.complaint_attachments for delete to authenticated
  using (
    public.is_super_admin()
    or (uploaded_by = auth.uid() and exists (select 1 from public.complaints c where c.id = complaint_id and c.status = 'draft' and c.customer_id = auth.uid()))
  );

create policy history_select on public.complaint_status_history for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy assignments_select on public.complaint_assignments for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy assignments_admin on public.complaint_assignments for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- =============================================================================
-- inspections, diagnostics, estimates, repairs
-- =============================================================================
create policy inspections_select on public.inspections for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy inspections_insert on public.inspections for insert to authenticated
  with check (
    public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or (public.can_act_for_branch(branch_id) and dealership_id in (select public.auth_dealership_ids())))
  );

create policy inspections_update on public.inspections for update to authenticated
  using (public.is_super_admin() or (public.can_act_for_branch(branch_id) and public.can_access_complaint(complaint_id)))
  with check (public.is_super_admin() or (public.can_act_for_branch(branch_id) and public.can_access_complaint(complaint_id)));

create policy diagnostic_reports_select on public.diagnostic_reports for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy diagnostic_reports_insert on public.diagnostic_reports for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or public.is_staff_for_complaint(complaint_id))
  );

create policy repair_estimates_select on public.repair_estimates for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy repair_estimates_insert on public.repair_estimates for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or (public.can_act_for_branch(branch_id) and dealership_id in (select public.auth_dealership_ids())))
  );

create policy repair_records_select on public.repair_records for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy repair_records_insert on public.repair_records for insert to authenticated
  with check (
    public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or (public.can_act_for_branch(branch_id) and dealership_id in (select public.auth_dealership_ids())))
  );

-- =============================================================================
-- escalations, warranty claims, spare parts
-- =============================================================================
create policy escalations_select on public.escalations for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy warranty_claims_select on public.warranty_claims for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy warranty_claims_insert on public.warranty_claims for insert to authenticated
  with check (
    public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or requested_by_dealership_id in (select public.auth_dealership_ids()))
  );

create policy spare_parts_select on public.spare_parts_requests for select to authenticated
  using (public.can_access_complaint(complaint_id));

create policy spare_parts_insert on public.spare_parts_requests for insert to authenticated
  with check (
    public.can_access_complaint(complaint_id)
    and (public.is_super_admin() or dealership_id in (select public.auth_dealership_ids()))
  );

-- =============================================================================
-- appointments
-- =============================================================================
create policy appointments_select on public.appointments for select to authenticated
  using (customer_id = auth.uid() or public.can_access_complaint(complaint_id) or public.is_super_admin());

create policy appointments_insert on public.appointments for insert to authenticated
  with check (
    public.is_super_admin()
    or (public.can_act_for_branch(branch_id) and public.can_access_complaint(complaint_id))
    or (customer_id = auth.uid() and public.can_access_complaint(complaint_id))
  );

create policy appointments_update on public.appointments for update to authenticated
  using (public.is_super_admin() or (public.can_act_for_branch(branch_id) and public.can_access_complaint(complaint_id)) or customer_id = auth.uid())
  with check (public.is_super_admin() or public.can_act_for_branch(branch_id) or customer_id = auth.uid());

-- =============================================================================
-- conversations, messages, internal notes
-- =============================================================================
create policy conversations_select on public.conversations for select to authenticated
  using (public.can_access_conversation(id));

create policy conversations_insert on public.conversations for insert to authenticated
  with check (public.can_access_complaint(complaint_id) and created_by = auth.uid());

create policy participants_select on public.conversation_participants for select to authenticated
  using (public.can_access_conversation(conversation_id));

create policy participants_update_own on public.conversation_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy messages_select on public.messages for select to authenticated
  using (public.can_access_conversation(conversation_id));

create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_access_conversation(conversation_id));

create policy messages_update_own on public.messages for update to authenticated
  using (sender_id = auth.uid() and created_at > timezone('utc', now()) - interval '15 minutes')
  with check (sender_id = auth.uid());

create policy internal_notes_select on public.internal_notes for select to authenticated
  using (public.is_staff_for_complaint(complaint_id));

create policy internal_notes_insert on public.internal_notes for insert to authenticated
  with check (author_id = auth.uid() and public.is_staff_for_complaint(complaint_id));

-- =============================================================================
-- notifications, devices, preferences, feedback
-- =============================================================================
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy device_tokens_own on public.device_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notification_prefs_own on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy feedback_select on public.feedback for select to authenticated
  using (
    customer_id = auth.uid()
    or public.is_super_admin()
    or (public.is_staff_for_complaint(complaint_id) and exists (
      select 1 from public.complaints c where c.id = complaint_id
        and (c.current_dealership_id in (select public.auth_dealership_ids()) or c.manufacturer_id in (select public.auth_manufacturer_ids()))
    ))
  );

create policy feedback_insert_own on public.feedback for insert to authenticated
  with check (
    customer_id = auth.uid()
    and exists (
      select 1 from public.complaints c
      where c.id = complaint_id and c.customer_id = auth.uid()
        and c.status in ('resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed')
    )
  );

create policy feedback_update_own on public.feedback for update to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());

-- =============================================================================
-- audit logs: read-only for Super Admin, written exclusively by triggers
-- =============================================================================
create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using (public.is_super_admin());
