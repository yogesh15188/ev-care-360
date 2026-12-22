# Tata EV Care — Deployment Guide

## Prerequisites
- Node 20+ (tested on Node 26), npm
- Supabase CLI + Docker (for local stack) or a hosted Supabase project
- Firebase project (Web + Android + iOS apps)
- Expo/EAS account + Android Studio / Xcode for the mobile dev build

## 1. Supabase (database, RLS, storage, realtime)
```bash
supabase login
supabase link --project-ref <project-ref>
supabase db push                 # applies supabase/migrations/*.sql in order
# or fully local:
supabase start && supabase db reset
```
Migrations create 40+ tables, enums, triggers, RPCs, RLS policies, storage buckets + policies, realtime publication, analytics views and seeded Tata Motors reference data.

### Enable Firebase as third-party auth
Supabase Dashboard → **Authentication → Sign In / Providers → Third-party auth → Add provider → Firebase**, paste the Firebase **Project ID**. Supabase then verifies Firebase ID tokens directly; `auth.uid()` is the Firebase UID.

### Edge Function secrets & deploy
```bash
# supabase/.env.local (never commit)
SUPABASE_URL=...                 # injected automatically in hosted runtime
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
FIREBASE_PROJECT_ID=...
FIREBASE_SERVICE_ACCOUNT={...}   # service account JSON with FCM API enabled
EDGE_HOOK_SECRET=...             # shared secret for webhooks / cron
GOOGLE_API_KEY=...               # Gemini key (optional AI layer)
APP_ORIGIN=https://your-dashboard.example

supabase secrets set --env-file supabase/.env.local
supabase functions deploy firebase-bridge notify-push sla-sweep ai-assist admin-provision media-sign
```

### Scheduling & webhooks
- **SLA sweep:** schedule `POST /functions/v1/sla-sweep` every 5 minutes with header `x-cron-secret: <EDGE_HOOK_SECRET>`; include `{"purge": true}` once daily for retention.
- **Push:** Database Webhook on `public.notifications` (INSERT) → `notify-push` with the same secret header, or let the sweep batch newly created notifications (already implemented).
- **Realtime:** already published for complaints/history/messages/notifications etc.

### Bootstrap the first Super Admin
After the owner signs in once (profile created):
```sql
insert into public.organization_memberships (user_id, role, org_type, status, designation)
values ('<firebase-uid>', 'super_admin', 'platform', 'active', 'Platform Owner');
```
Subsequent Super Admins are granted via `admin-provision` (`action: grant_super_admin`) by an existing Super Admin — every action requires a reason and is audited.

## 2. Firebase
1. Create project; enable **Google**, **Email/Password**, **Phone** sign-in; enable MFA for privileged users (Identity Platform).
2. Add a **Web app** (for the dashboard) and copy the config to `apps/web/.env`.
3. Add **Android** (`google-services.json` → `apps/mobile/`) and **iOS** (`GoogleService-Info.plist` → `apps/mobile/`) apps; bundle ids `com.evcare360.app`.
4. Create a service account with *Firebase Cloud Messaging API* enabled → paste JSON into `FIREBASE_SERVICE_ACCOUNT`.
5. Cloud Messaging: upload APNs key for iOS; on Android the `evcare_updates` channel is referenced by `notify-push`.

## 3. Web dashboard (`apps/web`)
```bash
cd apps/web
npm install
npm run build                   # tsc --noEmit && vite build → dist/
```
Host `dist/` on Vercel / Netlify / Cloudflare Pages / Firebase Hosting with SPA rewrite (`/* → /index.html`). Set environment variables for live mode:
```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_APP_ID=...
```
**Demo mode (default):** with no env or `VITE_DEMO_MODE=true`, the dashboard runs against the in-browser seeded store — ideal for evaluation. To go live, replace the demo store calls with Supabase queries/RPCs (`supabase.from(...)`, `supabase.rpc('transition_complaint', ...)`) and initialise Firebase in `src/lib/firebase.ts`; the RPC/schema contract is complete in `supabase/migrations`. `src/lib/supabase.ts` already implements the Firebase-token `accessToken` bridge.

## 4. Mobile app (`apps/mobile`)
```bash
cd apps/mobile
cp ../.env.example .env    # EXPO_PUBLIC_SUPABASE_URL / ANON_KEY / GOOGLE_WEB_CLIENT_ID
npm install
npx expo prebuild --clean  # requires google-services.json + GoogleService-Info.plist
npm run android            # local dev build
# or cloud builds:
npx eas build --profile development --platform android
npx eas build --profile production --platform android
```
The module `@react-native-firebase/*` requires an Expo **Development Build** (not Expo Go) — the project is configured for that (`expo-dev-client`, config plugins, `expo-build-properties`). Store builds via `eas submit`.

## 5. Post-deploy checklist
- [ ] RLS matrix tests executed as different JWTs (customer A/B, dealer A/B, manufacturer A/B, super admin, anon)
- [ ] `transition_complaint` rejects unauthorised role/transition and direct UPDATEs fail
- [ ] Signed storage URLs expire; private buckets are not public
- [ ] Push notifications delivered for status change, message, escalation, warranty decision
- [ ] SLA sweep running every 5 min; auto-escalation verified with a test complaint
- [ ] `ai-assist` disabled or keyed; human-review gates verified
- [ ] Backups + PITR enabled; restore drill scheduled; audit retention job running
- [ ] Firebase App Check / API rate limits enabled
- [ ] Emergency contacts verified (unverified manufacturer contact must be confirmed or removed)
- [ ] Variant specifications verified by the manufacturer before relying on them (shipped as unverified/NULL)

## 6. Reporting & exports
Web dashboards generate PDF (jsPDF) and CSV client-side for dealership, manufacturer and super admin scopes. In production the same datasets can be produced server-side from `analytics_complaint_facts` / `analytics_dealership_performance` views (security invoker, so RLS applies).

## 7. CI/CD suggestions
- GitHub Actions: `npm ci && npm run typecheck && npm run build` for web; `supabase db diff`/`db push` on main; `eas build` on tags; SQL RLS test suite against a throwaway Supabase branch; Deno lint for Edge Functions.
