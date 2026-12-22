# Tata EV Care — Security & Compliance

## 1. Authentication & identity

- **Firebase Authentication** is the only identity provider: Google Sign-In, Email/Password (with reset), Mobile OTP.
- **Supabase third-party auth integration (Firebase):** Supabase verifies the Firebase ID token signature, issuer, audience and expiry using Firebase's public keys. `auth.uid()` = Firebase UID (`sub` claim).
- Clients obtain the Firebase ID token (`getIdToken()`) and pass it to Supabase (`accessToken` callback in `apps/web/src/lib/supabase.ts` and `apps/mobile/src/lib/supabase.ts`). No Supabase-issued session or duplicate password store exists.
- **Profile bootstrap:** `public.ensure_profile()` (SECURITY DEFINER) creates/updates a `profiles` row for `auth.uid()` on first login. It never reads a role from metadata or claims — `primary_role` is always initialised to `customer`.
- **Roles are database state:** `organization_memberships` rows (role, organisation, status) drive `profiles.primary_role` through a trigger. Customers have no membership row. The server's `get_my_context()` RPC returns role + organisation for UI routing only; every API call is re-authorised by RLS/RPCs.
- **Privileged account provisioning:** the `guard_privileged_membership` trigger rejects any `super_admin` insert unless performed by `service_role`/`postgres` or an explicit provisioning GUC. Super Admins are created via SQL or the `admin-provision` Edge Function (caller must already be an active Super Admin). `admin-provision` never allows self-grant or self-revoke.
- **Approval workflow:** dealerships and manufacturers self-request through `request_dealership_onboarding` / `request_manufacturer_onboarding` (pending membership + pending organisation + pending branch). Only a Super Admin can approve/reject via `review_organization_request`, which is audited.
- **MFA:** `roles.requires_mfa = true` for dealership, manufacturer and super admin; `profiles.mfa_enrolled` is tracked; the platform policy requires MFA for privileged accounts (enforce with Firebase MFA / Identity Platform in production). Sessions are 60-minute idle (Firebase token expiry + refresh).
- **Secure logout:** `signOut()` clears Firebase session; web demo clears the session key; no tokens are stored in localStorage in live mode.

## 2. Authorisation — Row Level Security

RLS is enabled on every table in `public`; `anon` has all privileges revoked. Policies call `SECURITY DEFINER` helpers with pinned `search_path`:

| Helper | Meaning |
|---|---|
| `is_super_admin()` | active `super_admin` membership for `auth.uid()` |
| `auth_dealership_ids()` | dealership orgs of the current active dealership membership |
| `auth_manufacturer_ids()` | manufacturer orgs of the current active manufacturer membership |
| `can_act_for_branch(uuid)` | dealership membership allows the given branch (branch-level membership restricts to that branch) |
| `can_access_complaint(uuid)` | owner customer, assigned dealership (current or active assignment), owning manufacturer, or Super Admin |
| `is_staff_for_complaint(uuid)` | staff (dealer/mfr/admin) with access — gates internal notes and internal attachments |
| `can_view_vehicle(uuid)` | owner, Super Admin, or staff with a complaint on the vehicle |
| `can_access_conversation(uuid)` | scope-aware chat participation (`customer_dealership`, `dealership_manufacturer`, `customer_manufacturer`) |
| `can_view_customer_profile(uuid)` | self, Super Admin, or staff with a complaint/sale relationship |

Key boundaries enforced:
- Customers can only SELECT/INSERT/UPDATE their own profile, vehicles, complaints (drafts/submitted only), attachments, feedback, notifications, device tokens, preferences.
- Dealerships only see complaints where `current_dealership_id` equals their org or an active assignment exists; branch-level memberships are further restricted in `transition_complaint`.
- Manufacturers only see complaints whose `manufacturer_id` matches their org; warranty claims and spare parts decisions are scoped the same way.
- Super Admins have platform-wide SELECT, but lifecycle mutations still go through `transition_complaint` (override allowed only with a mandatory remark) and are audited.
- Internal notes (`internal_notes`) and `is_internal` attachments are readable only when `is_staff_for_complaint()` is true — customers never see them.
- `audit_logs` are readable only by Super Admins and written only by triggers/definer functions.

### Guard triggers (defence in depth)
- `guard_profile_update` — blocks changing `primary_role`, `is_active`, `mfa_enrolled` unless Super Admin/service role.
- `guard_vehicle_update` — blocks owner self-verification or ownership transfer.
- `guard_complaint_update` — blocks direct UPDATE of status, ownership, routing, responsibility, SLA timestamps, resolution fields, counters. Only `transition_complaint()` sets `app.workflow_bypass = on` for the duration of its own transaction.
- `guard_complaint_insert` — customers can only insert for themselves; emergency priority only through the emergency RPC path.
- `guard_privileged_membership` — Super Admin membership can only be inserted by trusted server roles.
- `protect_history_rows` / `protect_audit_logs` — append-only (UPDATE/DELETE raise), except the retention purge function with an explicit GUC.
- `prepare_vehicle_row` — normalises and validates Indian registration numbers, enforces unique VIN, blocks duplicate verified registrations and duplicate garaging.
- `validate_attachment` — MIME allow-list per kind, size limits, path must include the complaint id.
- `sync_primary_role` — derives `profiles.primary_role` from active memberships (highest privilege wins).

**Test approach (recommended in CI):** run `supabase db reset`, then execute SQL test scripts as different JWTs (`set local request.jwt.claims`) verifying: customer A cannot read customer B's complaint; dealership A cannot read dealership B's complaint; manufacturer A cannot read manufacturer B's complaint; a dealer cannot update another dealer's complaint; direct `UPDATE complaints SET status=...` fails; `transition_complaint` with a role not in `allowed_roles` fails unless Super Admin with remarks; anon access to any table returns zero rows/permission denied. (Migrations are provided but were not executed in this workspace — no Docker/Postgres available here.)

## 3. RPC security

- All workflow RPCs are `SECURITY DEFINER` with `set search_path = public, pg_temp`.
- `EXECUTE` is revoked from `PUBLIC`/`anon` and granted to `authenticated`/`service_role`; `track_sla_sweep`, `purge_expired_data` are `service_role` only.
- Each RPC re-checks `auth.uid()`, role, organisation scope and input constraints — never trusts the caller's role parameter (there is none).
- Direct table writes by clients are limited to low-risk inserts (messages, internal notes, inspections, estimates, claims, parts requests) that are still RLS-scoped; lifecycle fields are RPC-only.
- `transition_complaint` records Super Admin overrides (`metadata.override = true`) and requires remarks.

## 4. Storage security

- Buckets: `avatars` (public read), `vehicle-documents`, `complaint-media`, `service-reports` (private).
- Bucket-level `file_size_limit` and `allowed_mime_types`; object policies verify the path prefix (owner id / complaint id) and call `can_access_complaint` / `is_staff_for_complaint`.
- Clients never receive permanent URLs for private media. `media-sign` Edge Function authorises each path with the caller's JWT (RLS) and mints a signed URL with the service role, expiring after 300 s (`platform_settings.security.signed_url_expiry_seconds`).
- Upload path convention includes the complaint id so the DB `validate_attachment` trigger can verify scope.

## 5. Data protection & audit

- **Immutable audit trail:** triggers on 18 tables write actor, role, organisation, action, entity, masked before/after values, changed fields, reason, request id, user agent. Sensitive values (email, phone, alternate phone, VIN/chassis) are masked in audit payloads via `mask_email`, `mask_phone`, `mask_identifier`.
- **Sensitive data masking in UI:** staff see masked phone/email/VIN until they explicitly reveal; customer contact is only visible to staff with a legitimate relationship.
- **No service-role keys in clients:** `SUPABASE_SERVICE_ROLE_KEY` exists only in Edge Function runtime; repository `.env.example` contains placeholders only.
- **Secrets:** `FIREBASE_SERVICE_ACCOUNT`, `GOOGLE_API_KEY`, `EDGE_HOOK_SECRET` are Supabase Edge Function secrets. Rotate them in the dashboard; never commit `.env*`, `google-services.json` or `GoogleService-Info.plist` (see `.gitignore`).
- **Retention:** `purge_expired_data()` deletes audit entries older than 730 days and notifications older than 180 days (service role only, writes a purge entry). `platform_settings.retention` documents windows.
- **Right to erasure:** `erase_customer_profile()` anonymises name/email/phone/address/insurance, disables the account and device tokens, while retaining complaint records required for safety, warranty and legal audits (linked to "Deleted user").
- **Backups & recovery (production checklist):** enable Supabase daily backups + PITR (Pro plan), schedule `pg_dump` exports to encrypted storage, document RPO/RTO, test restore quarterly, store Firebase service account and Edge secrets in a secrets manager.
- **Transport:** HTTPS/TLS everywhere; Storage signed URLs over TLS; Edge Functions set CORS to `APP_ORIGIN`.

## 6. Input validation & abuse prevention

- Database CHECK constraints (lengths, ranges, enums), Indian registration regex, PIN code regex, phone regex, GIN/trigram indexes for search.
- File MIME/size validation in DB trigger and client; upload limits in `platform_settings.uploads`.
- Emergency keyword detection in client (and expected in server classification) to surface emergency toolkit early.
- AI function: per-user rate limiter (30/min per isolate) plus provider quotas; AI disabled by default flag in settings.
- `notify-push` requires either the shared `EDGE_HOOK_SECRET` or the recipient's own JWT; `sla-sweep` requires `x-cron-secret`.
- Recommended platform-level controls: Supabase API rate limits / Cloudflare in front of Edge Functions, CAPTCHA on customer sign-up (Firebase App Check), log drains to SIEM.

## 7. Known limitations of this delivery

- SQL migrations, RLS policies and Edge Functions were written and reviewed but **not executed** in this environment (no Docker/Postgres/Supabase CLI). Run `supabase db reset` locally and execute the RLS test matrix before production.
- The web demo workspace runs fully client-side (localStorage); in live mode the same store interface must be backed by Supabase queries/RPCs as described in `docs/DEPLOYMENT.md`.
- MFA enforcement, App Check, backups and rate limiting are configuration tasks in Firebase/Supabase, documented above.
