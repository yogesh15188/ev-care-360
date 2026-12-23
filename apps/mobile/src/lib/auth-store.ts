import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import auth from '@react-native-firebase/auth';
import { getMyContext, registerPushNotifications, signOut as firebaseSignOut, type AppContext } from './firebase';
import { isDemoMode, supabase } from './supabase';
import { demoContext } from './demo';

export type Role = AppContext['role'];

const DEMO_KEY = 'evcare360.mobile.demo.uid';
const DEMO_GOOGLE_KEY = 'evcare360.mobile.demo.google';

interface AuthState {
  ready: boolean;
  uid: string | null;
  context: AppContext | null;
  bootstrap: () => () => void;
  refreshContext: () => Promise<void>;
  logout: () => Promise<void>;
  /** Offline demo sign-in — only available when backend settings are not configured. */
  signInDemo: (uid: string) => Promise<void>;
  /** Real Firebase Google identity mapped onto the offline demo customer workspace (Supabase not configured). */
  signInLocalGoogle: (user: { uid: string; displayName?: string | null; email?: string | null }) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ready: false,
  uid: null,
  context: null,
  bootstrap: () => {
    if (isDemoMode) {
      let cancelled = false;
      (async () => {
        try {
          const saved = await AsyncStorage.getItem(DEMO_KEY);
          let ctx = saved ? (demoContext(saved) as unknown as AppContext | null) : null;
          if (ctx) {
            const g = await AsyncStorage.getItem(DEMO_GOOGLE_KEY);
            if (g) {
              const p = JSON.parse(g) as { full_name?: string; email?: string; uid?: string };
              ctx = {
                ...ctx,
                profile: { ...(ctx.profile ?? {}), full_name: p.full_name ?? ctx.profile?.full_name, email: p.email ?? ctx.profile?.email, id: p.uid ?? ctx.profile?.id },
              } as unknown as AppContext;
            }
          }
          if (!cancelled) set({ ready: true, uid: ctx ? saved : null, context: ctx });
        } catch {
          if (!cancelled) set({ ready: true, uid: null, context: null });
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = auth().onAuthStateChanged(async (user) => {
      if (!user) {
        set({ ready: true, uid: null, context: null });
        return;
      }
      try {
        // Trigger token-refresh so Supabase always receives a valid Firebase ID token.
        await user.getIdToken(true);
        const context = await getMyContext();
        set({ ready: true, uid: user.uid, context });
        await registerPushNotifications(user.uid);
      } catch {
        set({ ready: true, uid: user.uid, context: null });
      }
    });
    return unsubscribe;
  },
  signInDemo: async (uid) => {
    const ctx = demoContext(uid) as unknown as AppContext | null;
    if (!ctx) throw new Error('Unknown demo account');
    try {
      await AsyncStorage.setItem(DEMO_KEY, uid);
      await AsyncStorage.removeItem(DEMO_GOOGLE_KEY);
    } catch {
      /* session still works in memory */
    }
    set({ uid, context: ctx, ready: true });
  },
  signInLocalGoogle: async (user) => {
    const base = demoContext('demo_cust_1') as unknown as AppContext | null;
    if (!base) throw new Error('Demo seed unavailable');
    const ctx = {
      ...base,
      profile: { ...(base.profile ?? {}), id: user.uid, full_name: user.displayName || 'Google User', email: user.email || 'google.user@example.com' },
    } as unknown as AppContext;
    try {
      await AsyncStorage.setItem(DEMO_KEY, 'demo_cust_1');
      await AsyncStorage.setItem(DEMO_GOOGLE_KEY, JSON.stringify({ uid: user.uid, full_name: ctx.profile?.full_name, email: ctx.profile?.email }));
    } catch {
      /* session still works in memory */
    }
    set({ uid: 'demo_cust_1', context: ctx, ready: true });
  },
  refreshContext: async () => {
    if (isDemoMode) {
      const ctx = demoContext(get().uid) as unknown as AppContext | null;
      set({ context: ctx });
      return;
    }
    const context = await getMyContext();
    set({ context });
  },
  logout: async () => {
    if (isDemoMode) {
      try {
        await AsyncStorage.removeItem(DEMO_KEY);
        await AsyncStorage.removeItem(DEMO_GOOGLE_KEY);
      } catch {
        /* ignore */
      }
      set({ uid: null, context: null });
      return;
    }
    await firebaseSignOut();
    await supabase.auth.signOut().catch(() => undefined);
    set({ uid: null, context: null });
  },
}));

export function roleHome(role: Role | undefined): string {
  if (role === 'dealership_owner') return '/(tabs)/dashboard';
  if (role === 'manufacturer_owner') return '/(tabs)/dashboard';
  if (role === 'super_admin') return '/(tabs)/dashboard';
  return '/(tabs)/home';
}
