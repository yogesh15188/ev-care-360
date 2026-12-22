# Tata EV Care — Database Reference

PostgreSQL 15 on Supabase. Migrations in `supabase/migrations/` (apply in filename order).

| # | Migration | Contents |
|---|---|---|
| 0001 | `extensions_enums` | Extensions, 20 enums (roles, statuses 21 values, priorities, org types, etc.), `private` schema, `set_updated_at`, text/registration/PIN validators, masking helpers |
| 0002 | `identity_organisations` | `roles`, `profiles`, `manufacturers`, `dealerships`, `branches`, `organization_memberships`, privilege guard trigger, role sync trigger, updated_at |
| 0003 | `vehicles` | `vehicle_models`, `vehicle_variants` (specs verification flag), `vehicles` (registration normalisation, duplicate verified registration protection, unique VIN), `vehicle_documents` |
| 0004 | `complaints_core` | `complaint_categories`, year counters + `next_complaint_number()` (`EVC-2026-000001`), `complaints` (all report fields, SLA/SLA confirm stamps, AI fields, search tsvector), `complaint_attachments` (+ MIME/size validation), append-only `complaint_status_history`, `complaint_assignments` |
| 0005 | `service_operations` | Doc-number generator, `inspections`, `diagnostic_reports`, `repair_estimates` (generated total), `repair_records`, `escalations` (full snapshot JSONB), `warranty_claims` (decision requires reason), `spare_parts_requests`, `appointments` |
| 0006 | `messaging_notifications` | `conversations`, `conversation_participants`, `messages` (read receipts, client idempotency), `internal_notes`, `notifications`, `device_tokens`, `notification_preferences`, `feedback` |
| 0007 | `workflow_rules` | `complaint_status_meta` (21 rows), ~72 `complaint_status_transitions`, `sla_rules`, `platform_settings`, `emergency_contacts`, `audit_logs` (immutable + masking trigger), SLA lookup, notification helpers |
| 0008 | `access_helpers` | `auth_role`, `is_super_admin`, `auth_dealership_ids`, `auth_manufacturer_ids`, `can_act_for_branch`, `can_access_*`, `can_view_vehicle/customer_profile/conversation`, `actor_context`, explicit grants |
| 0009 | `rls_policies` | RLS enabled + revokes for anon on every table; ~70 policies across all tables |
| 0010 | `workflow_guards` | Guard triggers (profile, vehicle, complaint update/insert), SLA stamping on insert, history + notification trigger on complaint creation |
| 0011 | `workflow_rpcs` | `transition_complaint` (the single lifecycle gateway), `submit_complaint`, `escalate_complaint`, `submit_resolution`, `decide_estimate`, `decide_warranty_claim`, `decide_spare_part`, `submit_feedback`, `confirm_resolution`, `reopen_complaint`, `cancel_complaint` |
| 0012 | `ops_rpcs` | `send_message`, `mark_conversation_read`, `register_device_token`, `request_manufacturer_onboarding`, `request_dealership_onboarding`, `review_organization_request`, `reassign_complaint`, `track_sla_sweep` |
| 0013 | `storage_realtime_views` | Private buckets + `storage.objects` policies, Realtime publication, retention purge, `erase_customer_profile`, analytics views |
| 0014 | `seed_reference_data` | Roles, Tata Motors EV manufacturer, 3 dealerships + 4 branches, 7 models, 31 variants (unverified specs NULL), 23 categories, 5 SLA rules, emergency contacts, platform settings |
| 0015 | `identity_bridge` | `ensure_profile`, `get_my_context` (Firebase → profile/role/organisation bootstrap) |
| 0016 | `admin_rpcs` | `admin_set_user_active`, `admin_reactivate_membership` |

## Complaint statuses (21)
`draft · submitted · assigned_to_dealership · acknowledged · inspection_scheduled · under_inspection · in_progress · awaiting_customer_response · awaiting_spare_parts · awaiting_warranty_approval · escalated_to_manufacturer · under_manufacturer_review · manufacturer_approved · returned_to_dealership · repair_completed · resolved_by_dealership · resolved_by_manufacturer · awaiting_customer_confirmation · closed · reopened · cancelled`

## Business rules encoded in the database
- Complaint number format `EVC-YYYY-NNNNNN` (year-scoped counters).
- Priority escalation for safety-critical categories (cannot be low/medium).
- SLA deadlines stamped from `sla_rules` (manufacturer override → global fallback) on submission; re-stamped on reopen/escalation; cleared on resolution/closure.
- Resolution sets `resolved_at`, `resolution_party`, `resolution_summary`, `sla_confirm_due_at` (auto-close window). Customer confirmation → `closed`; reopen with mandatory reason resets clocks and increments `reopened_count`.
- Escalation increments `escalation_level`, keeps dealership assignment active, adds manufacturer assignment, sets escalation record status synced to complaint status, and stores a frozen snapshot (complaint, customer, masked vehicle, history, diagnostics, attachments).
- Warranty decisions require `decision_by` + `decision_reason` (CHECK constraint) and drive the complaint to `manufacturer_approved` / `returned_to_dealership`.
- Spare part lifecycle `requested → approved/ordered → dispatched → delivered` (or rejected with reason).
- Feedback allowed only after resolution/closure, one per complaint.
- `track_sla_sweep()`: auto-close expired confirmations, auto-escalate unacknowledged complaints (level 0) with generated escalation record, alert Super Admins on overdue escalated cases (once), deduplicated reminders 4 h before / after resolve deadline.

## Indexing highlights
- Complaints: customer, vehicle, status, priority, dealership, branch, manufacturer, category, created_at, SLA ack partial index, GIN search vector, trigram title index.
- History: `(complaint_id, created_at)`. Messages: `(conversation_id, created_at)` + unique client id. Notifications: `(user_id, is_read, created_at desc)`.
- Vehicles: owner, registration, unique verified registration (partial), unique VIN, model, branch.
- Audit: entity, actor, created_at, action.

## Analytics views (security_invoker)
- `analytics_complaint_facts` — one row per complaint with model, dealership, branch, state, category, SLA flags, resolution hours, satisfaction.
- `analytics_dealership_performance` — per-dealership totals, open/critical/resolved, avg resolution hours, CSAT, ack overdue, escalated counts.
