import { create } from 'zustand';
import { toast } from 'sonner';
import {
  completeGoogleRedirect,
  friendlyAuthError,
  isFirebaseConfigured,
  registerEmail,
  sendPhoneCode,
  sendResetEmail,
  signInEmail,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
  type ConfirmationResult,
  type User,
} from '@/lib/firebase';
import { callRpc, isSupabaseConfigured } from '@/lib/supabase';
import { ctxFromLiveContext, fetchLiveDb } from '@/lib/live-data';
import { installLiveBridge, uninstallLiveBridge } from '@/lib/live-bridge';
import { useAppStore } from './useAppStore';
import type { Role } from '@/lib/types';

/** Shape returned by the public.get_my_context() RPC. */
export interface LiveContext {
  role: Role;
  profile: Record<string, unknown> | null;
  organization: Record<string, unknown> | null;
  membership?: Record<string, unknown> | null;
  pending_membership?: Record<string, unknown> | null;
}

export interface LiveUser {
  uid: string;
  email: string | null;
  name: string | null;
  phone: string | null;
  photoURL: string | null;
  provider: string;
}

export type LiveAuthStatus = 'disabled' | 'loading' | 'signed_out' | 'signing_in' | 'signed_in' | 'error';

interface LiveAuthState {
  /** True when a Firebase Web config is present (Google / Email / OTP sign-in enabled). */
  configured: boolean;
  /** 'supabase' = Firebase + Supabase backend (PostgreSQL RLS); 'local' = Firebase auth with the in-browser workspace. */
  backend: 'supabase' | 'local';
  status: LiveAuthStatus;
  user: LiveUser | null;
  context: LiveContext | null;
  error: string | null;
  bootstrap: () => () => void;
  signInGoogle: () => Promise<boolean>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (name: string, email: string, password: string) => Promise<void>;
  sendOtp: (phoneE164: string, recaptchaContainerId: string) => Promise<void>;
  verifyOtp: (code: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshContext: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const liveConfigured = isFirebaseConfigured;
const backendMode: 'supabase' | 'local' = isSupabaseConfigured ? 'supabase' : 'local';

let pendingConfirmation: ConfirmationResult | null = null;

function toLiveUser(u: User): LiveUser {
  return {
    uid: u.uid,
    email: u.email,
    name: u.displayName,
    phone: u.phoneNumber,
    photoURL: u.photoURL,
    provider: u.providerData[0]?.providerId ?? 'password',
  };
}

/** Normalises an Indian or international number into E.164 for Firebase Phone Auth. */
export function toE164(input: string): string {
  const raw = input.trim();
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

/**
 * Full sign-in handshake:
 *   1. Firebase has already authenticated the user (Google / email / phone).
 *   2. A fresh Firebase ID token is minted; supabase-js sends it on every request.
 *   3. `ensure_profile()` bootstraps the PostgreSQL profile (role is never taken from claims).
 *   4. `get_my_context()` returns the authoritative role + organisation.
 *   5. All RLS-visible tables are fetched into the store (live mode).
 */
async function enterLiveSession(user: User): Promise<LiveContext> {
  await user.getIdToken(true);

  // ---------------------------------------------------------------- local workspace mode
  // Firebase auth is active but Supabase env is not configured yet: keep data in the
  // browser workspace (persisted locally) and apply the same role rules in the store.
  if (!isSupabaseConfigured) {
    uninstallLiveBridge();
    const ctx = useAppStore.getState().enterFirebaseLocal({
      uid: user.uid,
      email: user.email,
      name: user.displayName,
      phone: user.phoneNumber,
      photoURL: user.photoURL,
    });
    return { role: ctx.role, profile: ctx.profile as unknown as Record<string, unknown>, organization: null, membership: null };
  }

  await callRpc('ensure_profile', {
    p_full_name: user.displayName ?? null,
    p_email: user.email ?? null,
    p_phone: user.phoneNumber ?? null,
    p_avatar_url: user.photoURL ?? null,
  });
  const context = await callRpc<LiveContext | null>('get_my_context');
  if (!context || !context.profile) throw new Error('Your profile could not be loaded. Ask the platform administrator to check your account.');

  installLiveBridge();
  const db = await fetchLiveDb();
  const ctx = ctxFromLiveContext(context, user.uid);
  useAppStore.getState().hydrateLive(db, user.uid, ctx);
  return context;
}

export const useLiveAuth = create<LiveAuthState>((set, get) => ({
  configured: liveConfigured,
  backend: backendMode,
  status: liveConfigured ? 'loading' : 'disabled',
  user: null,
  context: null,
  error: null,

  bootstrap: () => {
    if (!liveConfigured) {
      set({ configured: false, status: 'disabled' });
      return () => undefined;
    }
    set({ configured: true, status: 'loading' });
    // Complete a redirect-based Google sign-in if the popup was blocked earlier.
    void completeGoogleRedirect().catch(() => null);

    const unsubscribe = subscribeAuth((fbUser) => {
      void (async () => {
        if (!fbUser) {
          uninstallLiveBridge();
          if (useAppStore.getState().mode === 'live') useAppStore.getState().exitLive();
          set({ status: 'signed_out', user: null, context: null });
          return;
        }
        try {
          set({ status: 'signing_in', error: null });
          const context = await enterLiveSession(fbUser);
          set({ status: 'signed_in', user: toLiveUser(fbUser), context, error: null });
        } catch (err) {
          const message = friendlyAuthError(err);
          set({ status: 'error', error: message });
          toast.error(message, { duration: 7000 });
        }
      })();
    });
    return unsubscribe;
  },

  signInGoogle: async () => {
    if (!liveConfigured) return false;
    set({ status: 'signing_in', error: null });
    try {
      const user = await signInWithGoogle();
      if (!user) return false; // redirecting to Google
      const context = await enterLiveSession(user);
      set({ status: 'signed_in', user: toLiveUser(user), context, error: null });
      return Boolean(context);
    } catch (err) {
      const message = friendlyAuthError(err);
      set({ status: 'signed_out', error: message });
      throw new Error(message);
    }
  },

  signInWithPassword: async (email, password) => {
    set({ status: 'signing_in', error: null });
    try {
      const user = await signInEmail(email, password);
      const context = await enterLiveSession(user);
      set({ status: 'signed_in', user: toLiveUser(user), context, error: null });
    } catch (err) {
      const message = friendlyAuthError(err);
      set({ status: 'signed_out', error: message });
      throw new Error(message);
    }
  },

  signUpWithPassword: async (name, email, password) => {
    set({ status: 'signing_in', error: null });
    try {
      const user = await registerEmail(name, email, password);
      const context = await enterLiveSession(user);
      set({ status: 'signed_in', user: toLiveUser(user), context, error: null });
    } catch (err) {
      const message = friendlyAuthError(err);
      set({ status: 'signed_out', error: message });
      throw new Error(message);
    }
  },

  sendOtp: async (phoneE164, recaptchaContainerId) => {
    try {
      pendingConfirmation = await sendPhoneCode(phoneE164, recaptchaContainerId);
      set({ error: null });
    } catch (err) {
      const message = friendlyAuthError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  verifyOtp: async (code) => {
    if (!pendingConfirmation) throw new Error('Request an OTP first.');
    set({ status: 'signing_in', error: null });
    try {
      const cred = await pendingConfirmation.confirm(code.trim());
      pendingConfirmation = null;
      if (!cred?.user) throw new Error('The OTP could not be verified.');
      const context = await enterLiveSession(cred.user);
      set({ status: 'signed_in', user: toLiveUser(cred.user), context, error: null });
    } catch (err) {
      const message = friendlyAuthError(err);
      set({ status: 'signed_out', error: message });
      throw new Error(message);
    }
  },

  resetPassword: async (email) => {
    try {
      await sendResetEmail(email);
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  },

  refreshContext: async () => {
    const user = get().user;
    if (!user) return;
    const context = await callRpc<LiveContext | null>('get_my_context');
    set({ context });
  },

  signOut: async () => {
    try {
      await signOutFirebase();
    } finally {
      uninstallLiveBridge();
      if (useAppStore.getState().mode === 'live') useAppStore.getState().exitLive();
      pendingConfirmation = null;
      set({ status: 'signed_out', user: null, context: null, error: null });
    }
  },

  clearError: () => set({ error: null }),
}));

/** Role-based landing route for the live session. */
export function liveRoleHome(role: Role | undefined | null): string {
  if (role === 'dealership_owner') return '/app/dealership';
  if (role === 'manufacturer_owner') return '/app/manufacturer';
  if (role === 'super_admin') return '/app/admin';
  return '/app/home';
}
