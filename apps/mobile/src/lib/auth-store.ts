import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import auth from '@react-native-firebase/auth';
import { getMyContext, registerPushNotifications, signOut as firebaseSignOut, type AppContext } from './firebase';
import { isDemoMode, supabase } from './supabase';
import { demoContext } from './demo';

export type Role = AppContext['role'];

const DEMO_KEY = 'evcare360.mobile.demo.uid';

interface AuthState {
  ready: boolean;
  uid: string | null;
  context: AppContext | null;
  bootstrap: () => () => void;
  refreshContext: () => Promise<void>;
  logout: () => Promise<void>;
  /** Offline demo sign-in — only available when backend settings are not configured. */
  signInDemo: (uid: string) => Promise<void>;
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
          const ctx = saved ? (demoContext(saved) as unknown as AppContext | null) : null;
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
    } catch {
      /* session still works in memory */
    }
    set({ uid, context: ctx, ready: true });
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
