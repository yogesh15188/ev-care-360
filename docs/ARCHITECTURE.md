# Tata EV Care — Architecture

## System overview

```
┌──────────────────────┐        ┌──────────────────────┐
│  Customer mobile app │        │  Web dashboards      │
│  React Native + Expo │        │  React + Vite (SPA)  │
│  Expo Router/NativeW │        │  Customer · Dealer   │
│  Zustand · TanStack  │        │  Manufacturer · Admin│
└─────────┬────────────┘        └──────────┬───────────┘
          │ Firebase ID token              │ Firebase ID token
          ▼                                ▼
┌────────────────────────────────────────────────────────┐
│ Firebase Authentication (Google · Email · Mobile OTP)   │
│ FCM push · Crashlytics · Analytics                      │
└──────────────────────────┬─────────────────────────────┘
                           │ Supabase third-party auth verifies Firebase JWT
                           ▼
┌────────────────────────────────────────────────────────┐
│ Supabase                                                 │
│  PostgreSQL 15 + RLS + RPCs + triggers + views           │
│  Storage (private buckets + signed URLs)                 │
│  Realtime (complaints, history, messages, notifications) │
│  Edge Functions (Deno):                                  │
│    firebase-bridge · notify-push · sla-sweep             │
│    ai-assist · admin-provision · media-sign              │
└──────────────────────────┬─────────────────────────────┘
                           ▼
             Google Gemini (optional AI, advisory only)
             FCM HTTP v1 (push delivery)
```

## Design principles

1. **Identity vs authorisation are separated.** Firebase proves *who* you are. PostgreSQL decides *what* you may do through `organization_memberships` and RLS. Nothing in client claims or metadata can grant a role.
2. **The database is the workflow authority.** The 21-status lifecycle, allowed transitions per role, mandatory remarks, SLA stamping, escalation records and history are enforced by `transition_complaint()` plus guard triggers. Clients only *request* transitions.
3. **One continuous complaint ID, one immutable history.** `complaint_status_history` is append-only (trigger blocks UPDATE/DELETE). Status history is never duplicated per organisation.
4. **Responsibility ≠ status.** `status` describes the lifecycle stage; `responsible_party`, `current_dealership_id`, `current_branch_id`, `current_manufacturer_id` and active `complaint_assignments` describe who acts next. Both dealerships and manufacturers can resolve.
5. **Multi-tenant from day one.** Every complaint → manufacturer; every dealership → manufacturer; every branch → dealership; every membership → organisation. Tata Motors EV is seeded as the first manufacturer; adding another is a Super Admin operation, not a code change.
6. **Catalogue is data, not code.** Models, variants, battery specs (with `specs_verified` flag) and complaint categories are rows managed in Super Admin. Technical specs ship unverified/NULL and display as "pending verification" until confirmed.
7. **Advisory AI.** AI output is stored separately (`ai_*` fields) and never drives safety, warranty or final diagnosis decisions. Human review is always required.
8. **Defence in depth.** RLS on all tables + helper functions pinned with `search_path` + guard triggers + `SECURITY DEFINER` RPCs with `revoke ... from public/anon` + private Storage + masked immutable audit logs.

## Data model (by domain)

- **Identity & org:** `roles`, `profiles`, `organization_memberships`, `manufacturers`, `dealerships`, `branches`
- **Vehicles:** `vehicle_models`, `vehicle_variants`, `vehicles`, `vehicle_documents`
- **Complaints:** `complaint_categories`, `complaints`, `complaint_attachments`, `complaint_status_history`, `complaint_assignments`
- **Service ops:** `inspections`, `diagnostic_reports`, `repair_estimates`, `repair_records`, `escalations`, `warranty_claims`, `spare_parts_requests`, `appointments`
- **Communication:** `conversations`, `conversation_participants`, `messages`, `internal_notes`, `notifications`, `notification_preferences`, `device_tokens`, `feedback`
- **Governance:** `sla_rules`, `complaint_status_meta`, `complaint_status_transitions`, `platform_settings`, `emergency_contacts`, `audit_logs`

Full details in `docs/DATABASE.md`.

## Workflow engine

- `complaint_status_transitions (from_status, to_status, allowed_roles[], requires_remarks, next_responsible_party)` is the single source of truth (seeded with ~70 transitions).
- `public.transition_complaint(p_complaint_id, p_to_status, p_remarks, p_attachments, p_metadata)`:
  1. verifies `auth.uid()` and resolves the actor's role/organisation (`private.actor_context()`);
  2. verifies organisation scope (customer owns it, dealership is assigned/authorised branch, manufacturer owns it, super admin may override with mandatory remarks);
  3. verifies the transition exists and the role is allowed (Super Admin may override only with a mandatory reason);
  4. enforces remarks where required;
  5. stamps lifecycle timestamps, SLA deadlines, escalation level, assignments, escalation record status;
  6. appends the history row;
  7. fans out notifications (customer, dealership org, manufacturer org, super admins).
- Specialist flows are dedicated RPCs that call the same engine: `submit_complaint`, `escalate_complaint` (builds a frozen case snapshot with complaint, customer, vehicle, history, diagnostics, attachments), `submit_resolution`, `decide_estimate`, `decide_warranty_claim`, `decide_spare_part`, `submit_feedback`, `confirm_resolution`, `reopen_complaint`, `cancel_complaint`, `reassign_complaint`, `review_organization_request`, `send_message`, `mark_conversation_read`, `register_device_token`, `track_sla_sweep`.
- Guard trigger `private.guard_complaint_update()` blocks direct UPDATEs of lifecycle columns; `private.guard_profile_update()` blocks role/status self-changes; `private.guard_vehicle_update()` blocks self-verification.

## Realtime, push & SLA

- **Realtime:** publication includes `complaints`, `complaint_status_history`, `complaint_attachments`, `messages`, `conversations`, `notifications`, `internal_notes`, `appointments`, `inspections`, `escalations`, `warranty_claims`. The mobile app subscribes per complaint; RLS scopes the stream.
- **Push:** DB triggers insert `notifications`; the `notify-push` function (webhook or batch) sends FCM HTTP v1 messages using a service account secret; invalid tokens are deactivated.
- **SLA sweep:** `sla-sweep` Edge Function (cron every 5 min) calls `track_sla_sweep()`: auto-closes stale confirmations, auto-escalates unacknowledged complaints to the manufacturer with an escalation record, alerts Super Admins when a manufacturer misses the escalation SLA, and sends deduplicated reminders.

## Storage layout

| Bucket | Access | Path convention |
|---|---|---|
| `avatars` | public read, owner write | `<user_id>/<file>` |
| `vehicle-documents` | private | `<owner_id>/<vehicle_id>/<file>` |
| `complaint-media` | private | `<complaint_id>/<uploader_id>/<file>` |
| `service-reports` | private | `<complaint_id>/<file>` |

## Front-end architecture (web)

- `src/lib/types.ts` mirrors the PostgreSQL schema; `catalog.ts` mirrors seeded status metadata and the transition table; `seed.ts` builds a deterministic demo dataset.
- `src/store/useAppStore.ts` (Zustand) is the demo backend implementing the same rules as the SQL RPCs, persisted to localStorage; each role action validates transitions, scope and reasons and writes history, notifications and audit entries.
- `src/lib/selectors.ts` provides role-scoped selectors, SLA calculations and analytics helpers; `src/lib/export.ts` generates branded PDF (`jspdf`) and CSV reports client-side.
- UI: shadcn-style primitives over Radix (`primitives.tsx`, `overlays.tsx`), shared badges/SLA chips/charts (`shared.tsx`), role layouts (`layout.tsx`), feature folders for customer, dealership, manufacturer, admin, complaints and reports.
- Theming: CSS variables for light/dark (electric blue #2563EB, navy #0F172A, cyan #06B6D4, emerald #10B981, amber #F59E0B, critical red #EF4444, backgrounds #F8FAFC / #020617); Inter, Plus Jakarta Sans and Noto Sans Tamil via Fontsource.
- i18n: English, Tamil, Hindi dictionary (`src/lib/i18n.ts`) with switcher in topbar/profile.

## Front-end architecture (mobile)

Expo Router file-based routes: `(auth)/login`, `(tabs)/home|vehicles|raise|track|profile|dashboard`, `complaint/[id]`, `emergency`. TanStack Query hooks call Supabase RPCs/tables; Realtime channels per complaint; FCM token registration on sign-in; Crashlytics + Analytics hooks. Voice notes via `expo-av`; camera/gallery/documents via `expo-image-picker` / `expo-document-picker`; optional speech-to-text dependency included (`expo-speech-recognition`).

## Extending to new manufacturers & dealers

1. Super Admin (or onboarding request → approval) creates the manufacturer, dealerships and branches.
2. Super Admin adds models/variants under the manufacturer and verifies specs when confirmed.
3. Roles are granted through `organization_memberships` (approved requests), never by client code.
4. All RLS helpers and queries are organisation-scoped, so no schema or code change is needed.
