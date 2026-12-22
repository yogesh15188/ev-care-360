import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';

const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined,
};

const placeholder = (v?: string) => !v || v.includes('YOUR-') || v.includes('xxxx');

/** True when a real Firebase Web App config is present (VITE_FIREBASE_*). */
export const isFirebaseConfigured = Boolean(
  !placeholder(firebaseConfig.apiKey) &&
    !placeholder(firebaseConfig.authDomain) &&
    !placeholder(firebaseConfig.projectId) &&
    !placeholder(firebaseConfig.appId),
);

let cachedAuth: Auth | null = null;

/** Lazily initialises Firebase; returns null when the project is not configured (demo mode). */
export function getFirebaseAuth(): Auth | null {
  if (!isFirebaseConfigured) return null;
  if (!cachedAuth) {
    let app: FirebaseApp;
    if (getApps().length > 0) {
      app = getApps()[0];
    } else {
      app = initializeApp({
        apiKey: firebaseConfig.apiKey,
        authDomain: firebaseConfig.authDomain,
        projectId: firebaseConfig.projectId,
        storageBucket: firebaseConfig.storageBucket,
        messagingSenderId: firebaseConfig.messagingSenderId,
        appId: firebaseConfig.appId,
        measurementId: firebaseConfig.measurementId,
      });
    }
    cachedAuth = getAuth(app);
    // Use the browser language for OTP / reset emails when available.
    try {
      cachedAuth.useDeviceLanguage();
    } catch {
      /* not supported in this environment */
    }
  }
  return cachedAuth;
}

function requireAuth(): Auth {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured. Add VITE_FIREBASE_* values to apps/web/.env and restart the dev server.');
  return auth;
}

/** Maps Firebase error codes into actionable messages for the UI. */
export function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
    'auth/cancelled-popup-request': 'Google sign-in was cancelled.',
    'auth/popup-blocked': 'Your browser blocked the Google popup. Redirecting you to sign in…',
    'auth/unauthorized-domain': `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current host'}) is not authorised in Firebase Authentication → Settings → Authorized domains.`,
    'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase Console.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/user-not-found': 'No account exists for this email.',
    'auth/email-already-in-use': 'An account already exists with this email. Try signing in instead.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-phone-number': 'Enter the mobile number in international format, e.g. +919876543210.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'Network error. Check your connection and try again.',
    'auth/account-exists-with-different-credential': 'This email is linked to a different sign-in method. Use that method instead.',
    'auth/invalid-verification-code': 'The OTP you entered is incorrect.',
    'auth/code-expired': 'The OTP has expired. Please request a new one.',
    'auth/missing-phone-number': 'Enter your mobile number.',
    'auth/quota-exceeded': 'SMS quota exceeded for this project. Try again later.',
  };
  if (code && map[code]) return map[code];
  if (err instanceof Error && err.message) return err.message;
  return 'Sign-in failed. Please try again.';
}

export function isRedirectFallbackError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(code);
}

// ---------------------------------------------------------------- Google
const googleProvider = () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
};

/**
 * Google Sign-In.
 * Tries the popup first; if the browser blocks popups the user is redirected
 * instead and `completeGoogleRedirect()` finishes the sign-in on return.
 */
export async function signInWithGoogle(): Promise<User | null> {
  const auth = requireAuth();
  try {
    const result = await signInWithPopup(auth, googleProvider());
    return result.user;
  } catch (err) {
    if (isRedirectFallbackError(err)) {
      await signInWithRedirect(auth, googleProvider());
      return null; // page navigates away
    }
    throw err;
  }
}

/** Completes a Google redirect sign-in when the popup fallback was used. */
export async function completeGoogleRedirect(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ Email / password
export async function signInEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  return cred.user;
}

export async function registerEmail(name: string, email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
  if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
  return cred.user;
}

export async function sendResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(requireAuth(), email.trim());
}

// ------------------------------------------------------------------ Phone OTP
/** Creates an invisible reCAPTCHA bound to the container element id. */
export function createPhoneVerifier(containerId: string): RecaptchaVerifier {
  const auth = requireAuth();
  const existing = (window as unknown as { __evcareRecaptcha?: RecaptchaVerifier }).__evcareRecaptcha;
  if (existing) {
    try {
      existing.clear();
    } catch {
      /* ignore */
    }
  }
  const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  (window as unknown as { __evcareRecaptcha?: RecaptchaVerifier }).__evcareRecaptcha = verifier;
  return verifier;
}

export async function sendPhoneCode(phoneE164: string, containerId: string): Promise<ConfirmationResult> {
  const auth = requireAuth();
  const verifier = createPhoneVerifier(containerId);
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

// -------------------------------------------------------- Session utilities
export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) await firebaseSignOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(auth, callback);
}

/** Fresh Firebase ID token for Supabase third-party auth. */
export async function getIdToken(forceRefresh = false): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export type { ConfirmationResult, User };
