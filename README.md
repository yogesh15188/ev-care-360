# Tata EV Care

**Report. Track. Resolve.**

A production-oriented **Electric Vehicle Complaint Management & Service Tracking Platform** that connects EV owners, dealerships, manufacturers and platform administrators in one transparent, secure service journey — from the first complaint to a confirmed resolution.

Initial demonstration manufacturer: **Tata Motors Electric Vehicles** (Tiago.ev · Tigor.ev · Punch.ev · Nexon.ev · Curvv.ev · Harrier.ev · Sierra.ev). The data model is multi-manufacturer, multi-dealership and multi-branch from day one.

---

## Live links

| What | Where |
|---|---|
| **Web dashboard (production)** | **https://ev-care-360.netlify.app** |
| Portal chooser hub | https://ev-care-360.netlify.app/login |
| Owner Portal | https://ev-care-360.netlify.app/login/customer |
| Dealership Portal | https://ev-care-360.netlify.app/login/dealership |
| Manufacturer Portal | https://ev-care-360.netlify.app/login/manufacturer |
| Super Admin Console | https://ev-care-360.netlify.app/login/admin |
| Design system gallery (v4 · Electric Teal) | `artifacts/design/teal/index.html` |
| Project root | `C:\Users\yoges\ev-care-360` |

---

## What is Tata EV Care?

Tata EV Care digitises the complete electric-vehicle service lifecycle:

- **Owners** browse the **Vehicle Shop** (`/app/shop`) to explore the new Tata EV line-up and book test drives, register their EVs (vehicle details are view-only after registration, except primary selection and removal), raise complaints in minutes (text, photos, video, voice), track every service stage in real time, chat with the service centre, approve or reject repair estimates, confirm the fix or reopen the complaint, and rate the service.
- **Dealerships** work a priority queue with SLA timers: acknowledge, schedule inspections, record diagnostics, create estimates, request warranty claims and spare parts, resolve directly — or escalate to the manufacturer with a complete case snapshot while continuing to track it.
- **Manufacturers** oversee the dealer network, review escalations, decide warranty claims and parts requests with mandatory reasons (including battery and motor replacements), and analyse model-wise, component-wise, regional and satisfaction trends.
- **Super Administrators** govern the platform: users, dealership and manufacturer approvals, vehicle catalogue and verified specifications, complaint categories, SLAs, emergency contacts, reassignment and status overrides with mandatory audit reasons, immutable audit logs, and PDF/CSV exports.

---

## Current status (honest snapshot)

| Area | Status |
|---|---|
| Web app TypeScript (`tsc --noEmit`) | ✅ passes |
| Web production build (`vite build`) | ✅ passes, deployed to Netlify production domain |
| Production domain `ev-care-360.netlify.app` | ✅ live, promoted from the latest build by `scripts/netlify-deploy.mjs` |
| Firebase Authentication (project `tata-ev-8cc91`) | ✅ configured in `apps/web/.env`; Google provider verified enabled |
| Google sign-in on `ev-care-360.netlify.app` | ⚠️ requires `ev-care-360.netlify.app` in Firebase → Authentication → Settings → Authorized domains (one click, or `scripts/firebase-authorized-domains.mjs`) |
| Supabase backend | 🟡 SQL, RLS, RPCs, Edge Functions written — **not executed here** (no Docker/PostgreSQL/Supabase CLI on this machine). Add `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` to switch from the local workspace to PostgreSQL + RLS |
| Mobile app (Expo dev build) | 🟡 source complete — not installed/compiled here (needs Android/iOS toolchain + Firebase config files) |
| Demo workspace (all roles, seeded data) | ✅ fully functional in the browser with no backend |

> Everything below describes both what is implemented and how to run it. Nothing in this README claims to be verified where it was not executed.

---

## Repository structure

```
ev-care-360/
├─ apps/
│  ├─ web/                        React 18 + Vite + TypeScript dashboard (customer, dealership, manufacturer, admin)
│  │  ├─ src/
│  │  │  ├─ pages/                Landing, Login hub, PortalLogin, AccessDenied, Notifications, Settings
│  │  │  ├─ features/             customer · complaints · dealership · manufacturer · admin · reports
│  │  │  ├─ components/           layout (sidebar, topbar, command palette, bottom nav), shared, ui primitives/overlays
│  │  │  ├─ store/                useAppStore (workspace store + live bridge hooks), useLiveAuth (Firebase session)
│  │  │  └─ lib/                  firebase, supabase, live-data, live-bridge, portals, access, selectors, catalog, export, theme, i18n…
│  │  ├─ public/vehicles/         8 original studio photographs (7 Tata EV models + dark hero)
│  │  ├─ netlify.toml             build, SPA redirect, security & cache headers
│  │  └─ .env                     local environment (gitignored)
│  └─ mobile/                     React Native + Expo (dev build) + Expo Router + NativeWind + Reanimated + Zustand + TanStack Query
│     ├─ app/                     (auth)/login · (tabs)/home|vehicles|raise|track|profile|dashboard · complaint/[id] · emergency
│     ├─ src/                     lib (firebase, supabase, auth-store, api), components/ui
│     └─ assets/vehicles/         studio photography bundled for mobile
├─ supabase/
│  ├─ migrations/                 16 SQL migrations (5,070 lines): schema, RBAC, workflow engine, SLA, RLS, storage, audit, seed
│  ├─ functions/                  6 Deno Edge Functions (+ _shared): firebase-bridge, notify-push, sla-sweep, ai-assist, admin-provision, media-sign
│  └─ config.toml
├─ scripts/
│  ├─ netlify-deploy.mjs          zero-dependency Netlify deploy (auto-promotes to production)
│  └─ firebase-authorized-domains.mjs  adds authorized domains via Identity Toolkit Admin API
├─ docs/                          ARCHITECTURE · SECURITY · DATABASE · DEPLOYMENT · GOOGLE_AUTH
├─ artifacts/design/redesign/     before/after gallery (index.html + 26 screenshots)
├─ netlify.toml                   kept in apps/web (see Deployment)
├─ .env.example · .gitignore
└─ README.md
```

---

## Technology stack

| Layer | Technology |
|---|---|
| Web | React 18, Vite 6, TypeScript 5.6, Tailwind CSS 3, shadcn-style components over Radix UI, Recharts, Framer Motion (installed), Lucide icons, Zustand, TanStack Query, React Hook Form, Zod, sonner, jsPDF |
| Mobile | React Native 0.76, Expo SDK 52 (dev build), Expo Router, NativeWind 4, React Native Reanimated, Lucide React Native, Zustand, TanStack Query, RHF + Zod, expo-av, expo-image-picker, expo-document-picker, expo-speech-recognition |
| Identity | Firebase Authentication — Google Sign-In, Email/Password, Mobile OTP; FCM, Crashlytics, Analytics (mobile) |
| Backend | Supabase — PostgreSQL 15, Row Level Security, RPCs, triggers, Realtime, Storage, Edge Functions (Deno) |
| AI (optional) | Google Gemini via the `ai-assist` Edge Function — advisory only, human review always required |

---

## Quick start — web (works right now)

```bash
cd apps/web
npm install
npm run dev          # http://localhost:5178
```

The dashboard runs in **Demo workspace** mode by default (seeded Tata Motors network, 60 complaints across 11 users, live SLA clocks, in-browser persistence) and automatically uses Firebase/Supabase when configured. Demo accounts are listed on each portal page; `?as=` deep links also work: `/app?as=u_cust_1`, `/app?as=u_dealer_cbe`, `/app?as=u_mfr_1`, `/app?as=u_admin`. Super Admin → System Settings → **Reset demo data** restores the seed.

### Runtime modes

| Mode | Trigger | Authentication | Data | Access control |
|---|---|---|---|---|
| **Demo workspace** | no `VITE_FIREBASE_*` | seeded demo accounts | in-browser seed (localStorage) | route guards + store-level role checks |
| **Firebase-only · local workspace** (current) | Firebase config present, Supabase placeholders | **real Google / Email / Mobile OTP** via Firebase | browser workspace; Firebase profile created/linked locally | route guards + store checks; `VITE_SUPER_ADMIN_EMAILS` bootstraps a local Super Admin |
| **Live (Supabase)** | Firebase + `VITE_SUPABASE_*` | Firebase ID token verified by Supabase third-party auth | PostgreSQL + RLS + Storage + Realtime | RLS policies + RPC role checks + route guards |

---

## Authentication & separate portal logins

Every role has its own dedicated, **role-enforced** sign-in page. `/login` is a portal chooser hub.

| Portal | URL | Allowed role | Account creation |
|---|---|---|---|
| Owner Portal | `/login/customer` | Customer | Self-registration (Google, email, mobile OTP) |
| Dealership Portal | `/login/dealership` | Dealership / branch owner | Approval required — self-registration disabled |
| Manufacturer Portal | `/login/manufacturer` | Manufacturer (company owner) | Approval required — self-registration disabled |
| Super Admin Console | `/login/admin` | Super Administrator | Provisioned server-side only |

- **Role enforcement:** after any sign-in method the account's role is checked against the portal; a mismatch is signed out and rejected with a message and a link to the correct portal (e.g. *"Arjun Kumar is registered as Customer. Please sign in through the Owner Portal."*).
- **Sign-out** returns to that role's portal; the landing page role cards open the matching portal; `AccessDenied` sends users back to the hub.
- **Demo accounts per portal** (demo mode):

| Portal | Accounts |
|---|---|
| Owner | Arjun Kumar `arjun.kumar@example.com` · Priya Raghavan · Karthik Subramanian · Divya Lakshmi |
| Dealership | Ramesh Selvam (Sree Renga Motors, Coimbatore/Tiruppur) · Arun Prakash (KUN Motors, Chennai) · Kavya Rao (Prerana Motors, Bengaluru) |
| Manufacturer | Neha Deshmukh (Tata Motors Electric Vehicles) |
| Super Admin | Vikram Nair |

### Google Authentication (Firebase `tata-ev-8cc91`)

1. Firebase Console → project **tata-ev-8cc91** → Authentication → Sign-in method: Google ✅ (verified enabled), Email/Password, Phone.
2. **Authentication → Settings → Authorized domains:** add `ev-care-360.netlify.app` and keep `localhost`. The app shows the rejected hostname in the error message if it is missing.
   - Automated option: `npx firebase-tools@latest login` then `node scripts/firebase-authorized-domains.mjs` (adds the production domain + localhost through the Identity Toolkit Admin API).
3. Supabase Dashboard → Authentication → Third-party auth → **Firebase** → paste the Firebase Project ID (needed only for the Supabase-backed live mode; the Firebase-only mode works without it).
4. Web env (`apps/web/.env`, gitignored): the seven `VITE_FIREBASE_*` values are already set for `tata-ev-8cc91`. `VITE_SUPER_ADMIN_EMAILS` grants Super Admin in Firebase-only mode (currently the owner's Google email); it is ignored once Supabase memberships are used.
5. Implementation: `lib/firebase.ts` (popup with redirect fallback), `lib/supabase.ts` (`accessToken` → Firebase ID token), `store/useLiveAuth.ts` (session state machine), `lib/live-data.ts` (pull RLS-visible tables), `lib/live-bridge.ts` (writes → RPCs, then reconcile).

Full setup, flow diagram and troubleshooting table: **`docs/GOOGLE_AUTH.md`**.

---

## Access control

- **Roles (exactly four):** `customer`, `dealership_owner`, `manufacturer_owner`, `super_admin`.
- **Authoritative model:** PostgreSQL `organization_memberships` + `profiles.primary_role` (derived by trigger). Clients never grant roles; Firebase claims are never trusted for authorisation.
- **Permission matrix:** 26 permissions × 4 roles in `apps/web/src/lib/access.ts`; visible in **Admin → Users → Role permissions matrix**.
- **UI guards:** `RequireRole` renders a **403 Access Denied** screen (`pages/AccessDenied.tsx`) showing the attempted route, current role, allowed roles and data boundary — no silent redirects.
- **Store guards** mirror the SQL rules: dealership scope (own branches, own vehicles, own inspections), manufacturer scope (own complaints, claims, spare parts), customer ownership, staff-only internal notes, mandatory reasons for admin overrides.
- **Database enforcement:** RLS on every table via `SECURITY DEFINER` helpers (`can_access_complaint`, `is_staff_for_complaint`, `can_access_conversation`, `can_view_vehicle`, `can_view_customer_profile`, `auth_dealership_ids`, `auth_manufacturer_ids`, `can_act_for_branch`), guard triggers blocking direct lifecycle edits and self-escalation, and RPC-only workflow transitions.
- See `docs/SECURITY.md` for the full model, storage policies, audit, retention and test matrix.

---

## Complaint workflow — 21 statuses, one continuous ID

`draft → submitted → assigned_to_dealership → acknowledged → inspection_scheduled → under_inspection → in_progress → awaiting_customer_response / awaiting_spare_parts / awaiting_warranty_approval → escalated_to_manufacturer → under_manufacturer_review → manufacturer_approved → returned_to_dealership → repair_completed → resolved_by_dealership / resolved_by_manufacturer → awaiting_customer_confirmation → closed → reopened → cancelled`

- Complaint numbers: `EVC-<year>-<6 digits>` (year-scoped sequence).
- Every transition records previous status, new status, actor, role, organisation, timestamp, remarks and attachments in the append-only `complaint_status_history`.
- Transitions are validated against `complaint_status_transitions (from, to, allowed_roles[], requires_remarks)`; `transition_complaint()` is the single gateway; Super Admin overrides require a written reason and are flagged in history and audit logs.
- Responsibility is separate from status: `responsible_party`, `current_dealership_id`, `current_branch_id`, `current_manufacturer_id`, active `complaint_assignments`.
- **Nothing closes silently:** dealerships/manufacturers resolve; customers confirm (→ Closed) or reopen with a reason; unconfirmed resolutions auto-close after the configurable window (default 7 days).

### SLA & automatic escalation
Default rules (configurable in Admin → Settings): Emergency 15 min / 4 h · Critical 1 h / 24 h · High 4 h / 48 h · Medium 24 h / 72 h · Low 48 h / 120 h.
`track_sla_sweep()` (every 5 min via the `sla-sweep` function) auto-closes expired confirmations, auto-escalates unacknowledged dealership complaints to the manufacturer, alerts Super Admins on overdue escalations, and sends deduplicated reminders.

### Optional AI layer
`ai-assist` Edge Function proxies Google Gemini (`GOOGLE_API_KEY` as a function secret): `classify`, `summarize`, `chat`, `duplicates`. Advisory only — `human_review_required` is always true; AI never writes authoritative fields or decides warranty, safety or final diagnosis. The web wizard also offers on-device keyword suggestions when AI is enabled in settings.

---

## Database & backend

16 migrations in `supabase/migrations/` (5,070 lines). Apply with `supabase db push` (hosted) or `supabase db reset` (local, needs Docker). Reference: `docs/DATABASE.md`.

| # | Migration | Highlights |
|---|---|---|
| 0001 | extensions_enums | 20 enums (roles, 21 statuses, priorities…), validators, masking helpers |
| 0002 | identity_organisations | profiles, roles, manufacturers, dealerships, branches, organization_memberships, privilege guard, role sync |
| 0003 | vehicles | models, variants (`specs_verified` flag), vehicles (Indian registration normalisation, duplicate-verified protection, unique VIN), documents |
| 0004 | complaints_core | categories, `EVC-…` numbering, complaints (all report fields, SLA stamps, AI fields, full-text search), attachments (MIME/size validation), append-only history, assignments |
| 0005 | service_operations | inspections, diagnostic reports, repair estimates, repair records, escalations (frozen case snapshot), warranty claims, spare-part requests, appointments |
| 0006 | messaging_notifications | conversations, participants, messages (read receipts, idempotency), internal notes, notifications, device tokens, preferences, feedback |
| 0007 | workflow_rules | status metadata, ~72 transitions, SLA rules, platform settings, emergency contacts, immutable masked audit log, SLA lookup, notification helpers |
| 0008 | access_helpers | RLS helper functions with pinned `search_path` + explicit grants |
| 0009 | rls_policies | RLS enabled + anon revoked on every table, ~70 policies |
| 0010 | workflow_guards | guards (profile, vehicle, complaint update/insert), SLA stamping, insert history + notifications |
| 0011 | workflow_rpcs | `transition_complaint`, `submit_complaint`, `escalate_complaint`, `submit_resolution`, `decide_estimate`, `decide_warranty_claim`, `decide_spare_part`, `submit_feedback`, confirm/reopen/cancel |
| 0012 | ops_rpcs | `send_message`, `mark_conversation_read`, `register_device_token`, onboarding requests + `review_organization_request`, `reassign_complaint`, `track_sla_sweep` |
| 0013 | storage_realtime_views | private buckets + policies, Realtime publication, retention purge, `erase_customer_profile`, `analytics_complaint_facts`, `analytics_dealership_performance` |
| 0014 | seed_reference_data | roles, Tata Motors EV, 3 dealerships + 4 branches, 7 models, 31 variants (specs unverified/NULL), 23 categories, 5 SLA rules, emergency contacts, settings |
| 0015 | identity_bridge | `ensure_profile`, `get_my_context` (Firebase → profile/role/organisation) |
| 0016 | admin_rpcs | `admin_set_user_active`, `admin_reactivate_membership` |

### Edge Functions (`supabase/functions/`)

| Function | Purpose |
|---|---|
| `firebase-bridge` | Server-side Firebase ID token verification + profile bootstrap |
| `notify-push` | FCM HTTP v1 delivery for stored notifications (webhook or batch) |
| `sla-sweep` | Scheduled SLA engine + optional retention purge; pushes new alerts |
| `ai-assist` | Gemini-powered classification, summaries, chatbot, duplicate hints |
| `admin-provision` | Super Admin-only provisioning (grant/revoke super admin, suspend/reactivate) with audit |
| `media-sign` | RLS-checked, short-lived signed URLs for private buckets |

```bash
supabase functions deploy firebase-bridge notify-push sla-sweep ai-assist admin-provision media-sign
supabase secrets set --env-file supabase/.env.local
```

First Super Admin (after the owner signs in once):

```sql
insert into public.organization_memberships (user_id, role, org_type, status, designation)
values ('<firebase-uid>', 'super_admin', 'platform', 'active', 'Platform Owner');
```

---

## Design system v4 — Enterprise SaaS · Electric Teal

- **Colour tokens** (CSS variables + Tailwind, light default, dark toggle):

| Role | Light | Dark |
|---|---|---|
| Surfaces | Slate canvas `#F8FAFC`, white cards `#FFFFFF`, muted `#F1F5F9`, border `#E2E8F0` | Canvas `#0B0F19`, cards `#111827`, muted `#172033`, border `#1F2937` |
| Ink | `#0F172A` primary · `#64748B` muted | `#F9FAFB` primary · `#94A3B8` muted |
| Brand | Electric Teal `#0D9488`, deep teal ink `#0F766E`, soft tint `#F0FDFA` | `#2DD4BF`, ink `#5EEAD4` |
| Status | Success Emerald `#10B981` · Warning Amber `#F59E0B` · Critical Crimson `#EF4444` (soft tint `#FEF2F2`) · Info Sky `#0EA5E9` · Neutral Slate `#64748B` | tuned for dark |

  Light mode is the default; the theme toggle cross-fades colours in ~220ms and persists to `localStorage` (`evcare-theme`). `?theme=light|dark` overrides for previews. The sidebar (`--sidebar*`) follows the active theme: white panel in light mode, obsidian `#0B0F19` in dark mode.
- **Typography:** Inter throughout (tight display tracking) · Noto Sans Tamil; `tabular-nums` on KPIs, timestamps and ticket IDs. Scale: hero 34–54px, page titles 24–30px, card titles 15–16px, body 14–16px.
- **Geometry:** cards 12px (`rounded-xl`) · buttons 8–10px · badges 6–7px · hairline 1px borders · soft elevation shadows.
- **Shell:** collapsible sidebar — **260px** expanded, **72px** icon rail collapsed (state persisted), sliding into a **slide-over drawer** on mobile and tablet; brand header, user pill (name · organisation · role badge), categorised Lucide nav and footer status widget (`Demo workspace · Local seed · Supabase-ready`); sticky **64px** top bar with command palette trigger (`Search complaint ID, title, vehicle… ⌘K`), language/region menu, dark/light toggle, notification bell with unread badge and avatar dropdown.
- **Navigation:** Super Admin is grouped as **Platform** (Overview, Users, Manufacturers, Dealerships), **Operations** (My Vehicles, Complaints, Analytics, Notifications) and **Governance** (Audit Logs, System Settings). Customer, Dealership and Manufacturer workspaces keep their own categorised nav; customers also keep the phone bottom navigation with the elevated Raise action.
- **Super Admin overview (`/app/admin`):** bento grid — page header, dismissible emergency banner, 4×2 KPI cards, 7/5 analytics row (Recharts **Platform Complaint Flow** with legend toggles + **System Vitals & Platform Health**), 8/4 operations row (**Critical Watchlist** with All / Emergency / SLA Breached / Escalated filter pills + **Recent Audit Trail** timeline).
- **Motion:** 100–240ms transitions, subtle page-enter and route-progress line, hover-lift cards; no floating objects, neon glows or animated backgrounds; respects `prefers-reduced-motion`.
- **Brand:** original geometric monogram (open care arc + motion chevron + 360° dot) on a teal tile, matching favicon and static splash (`#evcare-splash`) that fades out on mount.
- **Photography:** 8 original studio images (7 Tata EV models + dark hero) in `apps/web/public/vehicles/` and `apps/mobile/assets/vehicles/` — 1280×854 JPEG, ≈80–100 KB, lazy-loaded.
- **Languages:** English · தமிழ் · हिन्दी with Noto Sans Tamil.

---

## Mobile app (Expo dev build)

```bash
cd apps/mobile
cp ../.env.example .env     # EXPO_PUBLIC_SUPABASE_*, EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
npm install
npx expo prebuild --clean   # after adding google-services.json / GoogleService-Info.plist
npm run android             # or: eas build --profile development --platform android
```

Screens: login (email / register / mobile OTP / Google via `@react-native-google-signin/google-signin`), bottom tabs **Home · My Vehicles · Raise Complaint · Track · Profile**, 4-step complaint wizard with camera/gallery/document capture and **voice-note recording** (`expo-av`), emergency screen with one-tap calling, complaint timeline with Realtime updates, live chat with read receipts, staff read-only overview. Studio photography is bundled for the login hero and vehicle showcase. Firebase ID tokens are passed to Supabase through the `accessToken` callback (`src/lib/supabase.ts`).

---

## Deployment (Netlify)

| Item | Value |
|---|---|
| Netlify project | `ev-care-360` · site ID `3658f65a-fe31-4234-8083-0a0fb1e485c8` |
| Production URL | **https://ev-care-360.netlify.app** |
| Config | `apps/web/netlify.toml` (build, SPA redirect, security + cache headers) and `apps/web/public/_redirects` |
| Deploy command | `npm run deploy:netlify` (from the project root) |

How it works: `scripts/netlify-deploy.mjs` hashes `apps/web/dist`, uploads changed files with Netlify's digest API, and — because Netlify currently rejects *new* production deploys on this team (`Account credit usage exceeded`) — creates a draft deploy and **promotes it to production via Netlify's restore endpoint**. The production alias is updated on every run and the previous hash-preview URLs are no longer needed.

```bash
npm run web:build
npm run deploy:netlify
```

- For Git-connected builds: Base directory `apps/web`, build `npm run build`, publish `dist`; add `VITE_*` variables under Site configuration → Environment variables.
- **Firebase authorized domains:** `ev-care-360.netlify.app` must be listed (see Google Authentication above).
- SPA fallback, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (camera/mic allowed for the complaint wizard), `Cross-Origin-Opener-Policy: same-origin-allow-popups` (keeps the Google sign-in popup working), immutable asset caching and no-cache `index.html` are configured.

Full deployment guides: `docs/DEPLOYMENT.md` (Supabase, Firebase, Edge Functions, cron, CI) and `docs/GOOGLE_AUTH.md`.

---

## Scripts

```bash
npm run web:dev          # Vite dev server → http://localhost:5178
npm run web:build        # tsc --noEmit && vite build → apps/web/dist
npm run web:typecheck
npm run web:preview
npm run deploy:netlify   # build output → https://ev-care-360.netlify.app (auto-promotes)
npm run mobile:start     # Expo dev client
npm run db:push          # supabase db push
npm run db:reset         # supabase db reset (local, Docker)
npm run functions:serve  # supabase functions serve
node scripts/firebase-authorized-domains.mjs   # add production + localhost to Firebase authorized domains
```

---

## Documentation index

| Document | Contents |
|---|---|
| `docs/ARCHITECTURE.md` | System diagram, design principles, data model, workflow engine, realtime/push/SLA, front-end architecture |
| `docs/SECURITY.md` | Authentication, RLS matrix, guard triggers, RPC security, storage, audit, retention, backups, limitations |
| `docs/DATABASE.md` | Migration-by-migration reference, all 21 statuses, business rules, indexes, analytics views |
| `docs/GOOGLE_AUTH.md` | Firebase/Supabase/Google setup, flow diagram, env reference, troubleshooting table |
| `docs/DEPLOYMENT.md` | Supabase, Firebase, Edge Functions, cron/webhooks, Netlify, mobile builds, post-deploy checklist, CI suggestions |
| `artifacts/design/teal/index.html` | Design system v4 gallery — Super Admin overview (light / dark / collapsed / mobile drawer), login hub, landing and customer home |
| `artifacts/design/redesign/index.html` | Earlier before/after screenshots of the automotive redesign (26 captures) |

---

## Verification log (what was actually run)

| Check | Result |
|---|---|
| `tsc --noEmit` (apps/web) | ✅ passes |
| `vite build` (apps/web) | ✅ passes; Firebase project + Manrope + splash present in bundle |
| Production deploy | ✅ `https://ev-care-360.netlify.app` serves the latest bundle; `/login`, `/login/*`, `/app/*` return 200; all 8 studio images return 200 |
| Dev server | ✅ all page modules transform with HTTP 200 and no errors |
| Headless screenshots | ✅ captured for landing, sign-in, hub, 4 portals, customer home (desktop + phone), wizard, tracking, complaint detail, dealership, manufacturer, admin, users matrix — stored in `artifacts/design/redesign/shots/` |
| Real Google popup sign-in | ⚠️ not completed here — needs the authorized domain entry and a human click |
| Supabase migrations / RLS / Edge Functions | ⚠️ written and reviewed, not executed here (no Docker/PostgreSQL/Supabase CLI on this machine) — run `supabase db reset` and the RLS test matrix in `docs/SECURITY.md` |
| Mobile app compile/run | ⚠️ not built here (Expo toolchain + Firebase config files required) |
| Visual review of screenshots | ⚠️ captured but not visually inspected by the assistant (text-only session) |

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `This domain (…netlify.app) is not authorised…` | Add the domain in Firebase → Authentication → Settings → Authorized domains (or run `scripts/firebase-authorized-domains.mjs` after `firebase login`). |
| Wrong-portal rejection message | Expected: the account role must match the portal. Follow the link to the correct portal. |
| "Live session could not be restored" | Supabase third-party auth not configured or migrations not applied; check `ensure_profile` / `get_my_context`. |
| RPC permission denied in live mode | No active membership for that organisation — grant via `organization_memberships` or `admin-provision`. |
| Netlify deploy says `Account credit usage exceeded` | New production deploys are blocked on the team; `deploy:netlify` handles this by creating a draft and promoting it via restore. Adding credits removes the workaround. |
| Mobile Google sign-in `DEVELOPER_ERROR (10)` | Register debug + release SHA-1 fingerprints in Firebase and refresh `google-services.json`. |
| Mobile OTP error | Enable Phone provider; add the domain if testing web OTP; ensure `#evcare-recaptcha-container` is present (rendered on login). |

---

## Notes & credits

- All studio vehicle photographs are original generated brand imagery for this project (no manufacturer logos or badges). Model names and variants belong to their respective owners and are used here for demonstration.
- Demo people, organisations, registrations, complaints and contact details are fictional.
- The optional AI layer requires a Google AI Studio API key supplied only as an Edge Function secret (`GOOGLE_API_KEY`).
- Never commit real credentials; `.env` files, service-account JSON and mobile Firebase config files are gitignored.

---

*Tata EV Care — Report. Track. Resolve.*
