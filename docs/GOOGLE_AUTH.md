# Tata EV Care — Google Authentication (Firebase → Supabase)

## 0. Current project configuration (tata-ev-8cc91)

- Firebase project **tata-ev-8cc91** is wired into `apps/web/.env` (Web app config) and baked into the production bundle.
- Google sign-in provider verified enabled through the Identity Toolkit API.
- Supabase env is still a placeholder → the app runs in **Firebase-only (local workspace)** mode: real Google/Email/OTP auth, records stored in the browser workspace. Adding `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` switches to PostgreSQL + RLS automatically.
- **Add the domains via API:** sign in once with `npx firebase-tools@latest login`, then run `node scripts/firebase-authorized-domains.mjs` (adds `ev-care-360.netlify.app` and `localhost`).
- **Authorized domains to add** in Firebase Console → Authentication → Settings → Authorized domains (project tata-ev-8cc91):
  - `localhost` (present by default)
  - `ev-care-360.netlify.app` (production dashboard URL)
  - draft preview hosts only if you share one (they change every deploy)
  - your custom domain if you attach one
- `VITE_SUPER_ADMIN_EMAILS` in `apps/web/.env` bootstraps a local Super Admin (currently the owner's Google email). Remove it once Supabase memberships are in use.
- First Google sign-in with an unknown email creates a **Customer** profile; signing in with an email that matches a seeded demo account links to that seeded data.

Google Sign-In is implemented end-to-end on the **web dashboard** (Authorization popup with redirect fallback) and the **mobile app** (native Google Sign-In via the Expo dev build). Firebase Authentication is the identity provider; Supabase verifies the Firebase ID token through its supported third-party auth integration, and PostgreSQL decides the user's role.

```
┌────────────┐  1. tap "Continue with Google"   ┌──────────────────────┐
│  Browser / │ ───────────────────────────────► │ Google OAuth consent │
│  Mobile app│ ◄─────────────────────────────── │ (Firebase handles)   │
└─────┬──────┘  2. Firebase ID token            └──────────────────────┘
      │ 3. supabase-js accessToken → Firebase getIdToken()
      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Supabase Edge (PostgREST / Storage / Realtime)                          │
│  verifies Firebase JWT → auth.uid() = Firebase UID                      │
│  public.ensure_profile()      → creates/updates the profiles row        │
│  public.get_my_context()      → authoritative role + organisation        │
│  RLS policies + RPCs apply for every subsequent request                 │
└─────────────────────────────────────────────────────────────────────────┘
```

## 1. Firebase Console setup
1. Create (or open) the Firebase project. Copy the **Project ID**.
2. **Authentication → Sign-in method**:
   - Enable **Google** (choose a support email).
   - Enable **Email/Password** (used by the Email tab; enable "Email link" only if you want passwordless).
   - Enable **Phone** (used by the Mobile OTP tab) and add a test phone number if you want to test without SMS billing.
3. **Authentication → Settings → Authorized domains**: `localhost` is present by default; add your deployed dashboard domain (e.g. `evcare360.example.com`).
4. **Project settings → General → Your apps**: add a **Web app** (`</>`). Copy the config values into `apps/web/.env`:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=<project-id>
   VITE_FIREBASE_STORAGE_BUCKET=<project-id>.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=1:...:web:...
   ```
5. **Google Cloud Console → APIs & Services → OAuth consent screen**: set app name, support email; add scopes `email`, `profile`, `openid` (defaults). If the app is in "Testing", add tester Google accounts.

> No Google OAuth client secret is used in the browser. Firebase performs the code exchange and returns an ID token.

## 2. Supabase setup
1. Dashboard → **Authentication → Sign-in / Providers → Third-party auth → Add provider → Firebase**, paste the Firebase **Project ID**.
   This enables Supabase to verify Firebase ID tokens directly (signature via Google's public keys, `iss`, `aud`, `exp`) and expose the Firebase UID as `auth.uid()`.
2. Apply migrations (`supabase db push` or `supabase db reset`) — this creates `ensure_profile()`, `get_my_context()`, the `profiles` / `organization_memberships` model and every RLS policy.
3. Add the dashboard URL to **Authentication → URL Configuration → Site URL / Redirect URLs** (used only if you later enable email-link sign-in; Google popup/redirect uses Firebase's own handler `authDomain`).
4. Put the Web config plus Supabase URL/anon key in `apps/web/.env` (see `apps/web/.env.example`).

## 3. Web flow (implemented)
| File | Responsibility |
|---|---|
| `apps/web/src/lib/firebase.ts` | Lazy Firebase init, `GoogleAuthProvider` with `prompt: select_account`, `signInWithPopup` with automatic `signInWithRedirect` fallback, `completeGoogleRedirect()`, email/password, phone OTP (`RecaptchaVerifier`), reset email, friendly error mapping, `subscribeAuth`, `getIdToken()` |
| `apps/web/src/lib/supabase.ts` | `createClient(..., { accessToken: () => getIdToken() })` — every Supabase request carries the Firebase ID token; `isSupabaseConfigured`, `callRpc`, `uploadPrivateFile`, `signedUrl` |
| `apps/web/src/store/useLiveAuth.ts` | Zustand store: `bootstrap()` (onAuthStateChanged + redirect result), `signInGoogle()`, `signInWithPassword()`, `signUpWithPassword()`, `sendOtp()`, `verifyOtp()`, `resetPassword()`, `signOut()`, status machine (`loading / signing_in / signed_in / signed_out / error`) |
| `apps/web/src/lib/live-data.ts` | After sign-in: `ensure_profile` → `get_my_context` → fetch every RLS-visible table into the domain snapshot; maps live context to the app `Ctx` |
| `apps/web/src/lib/live-bridge.ts` | Live write bridge: each store mutation calls the matching Supabase RPC/table write, then refreshes the snapshot (optimistic UI → server reconciliation; errors toast and revert) |
| `apps/web/src/pages/Login.tsx` | Google tab (live popup/redirect or demo simulation), Email + Create account, Mobile OTP with invisible reCAPTCHA (`#evcare-recaptcha-container`), Forgot password, live/demo status banner, restored-session redirect |
| `apps/web/src/App.tsx` | `<LiveAuthBootstrap/>` at startup; `Protected` waits for session restoration before redirecting; demo deep-links (`/app?as=u_admin`) stay demo-only |

**First Google sign-in:** `ensure_profile` creates the profile with `primary_role = 'customer'` — roles are never read from Google or Firebase claims. Privileged access (dealership / manufacturer / Super Admin) requires an approved `organization_memberships` row (see README bootstrap SQL or `admin-provision`).

**New customer registration** is just "Continue with Google" (or Email → Create an account). Phone OTP creates a customer profile on first successful verification.

## 4. Mobile flow (Expo dev build)
- Package: `@react-native-google-signin/google-signin` (config plugin in `app.json`, `iosUrlScheme` = reversed iOS client id).
- `apps/mobile/app/(auth)/login.tsx`: configures `GoogleSignin` with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (and optional `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`), calls `GoogleSignin.hasPlayServices()` + `GoogleSignin.signIn()`, takes `idToken`, and exchanges it with Firebase via `GoogleAuthProvider.credential(idToken)` → `signInWithCredential`.
- Android: register the debug **and** release SHA-1 fingerprints in Firebase project settings (Project settings → Your apps → Android) and re-download `google-services.json`; otherwise Google Sign-In fails with `DEVELOPER_ERROR (10)`.
- iOS: add the reversed client id URL scheme (the config plugin does this) and re-run `npx expo prebuild`.
- After Firebase sign-in, `ensureProfile()` + `getMyContext()` + Supabase requests all use the Firebase ID token (`src/lib/supabase.ts` `accessToken` callback).

## 5. Environment summary
```env
# apps/web/.env
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=...
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project>
VITE_FIREBASE_STORAGE_BUCKET=<project>.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=1:...:web:...
VITE_FIREBASE_MEASUREMENT_ID=G-...        # optional

# apps/mobile/.env
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web client id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<ios client id>.apps.googleusercontent.com   # iOS only
```
When the `VITE_FIREBASE_*` or `VITE_SUPABASE_*` values are missing/placeholders, the dashboard stays in **Demo workspace** mode (seeded accounts) and shows that status on the sign-in page.

## 6. Troubleshooting
| Symptom | Cause / fix |
|---|---|
| `auth/unauthorized-domain` | Add `localhost` and your deployed domain in Firebase → Authentication → Settings → Authorized domains. |
| `auth/operation-not-allowed` | Google provider not enabled in Firebase Authentication → Sign-in method. |
| Popup closes immediately / blocked | The app automatically falls back to `signInWithRedirect`; returning users are completed by `completeGoogleRedirect()` in `bootstrap()`. Ensure `authDomain` is set. |
| Signed in but "profile could not be loaded" or RPC errors | Supabase third-party auth not configured for Firebase (paste Project ID), or migrations not applied (`ensure_profile`, `get_my_context` missing). |
| RPC returns permission denied | The user has no active membership for that organisation; roles come from `organization_memberships`. Provision via README bootstrap or `admin-provision`. |
| `auth/invalid-phone-number` | Use 10-digit Indian number (auto prefixed `+91`) or full E.164 `+<country><number>`. |
| reCAPTCHA error on OTP | Add the domain to Firebase authorized domains; ensure the `#evcare-recaptcha-container` element is present (it is rendered by `Login.tsx`). |
| Google sign-in works but role is Customer for staff | Expected — grant an approved membership to the dealership/manufacturer organisation, then sign out and in (or refresh). |
| Mobile `DEVELOPER_ERROR (10)` | SHA-1 fingerprints missing from the Firebase Android app / stale `google-services.json`. |
| Mobile `SIGN_IN_CANCELLED` | User closed the sheet; ignored silently. |

## 7. Security notes
- ID tokens are short-lived (1 hour); `supabase-js` calls the `accessToken` callback per request, and `enterLiveSession` forces a fresh token via `getIdToken(true)` at sign-in.
- No service-role key exists in browser or mobile bundles.
- Session persistence is handled by the Firebase SDK (IndexedDB on web, secure storage on native); Supabase sessions are not stored.
- Signing out calls Firebase `signOut`, uninstalls the live write bridge and restores the demo workspace snapshot.
- The demo workspace never sends demo identities to Supabase — demo actions stay local.
