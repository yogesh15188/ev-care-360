import { create } from 'zustand';
import auth from '@react-native-firebase/auth';
import { getMyContext, registerPushNotifications, signOut as firebaseSignOut, type AppContext } from './firebase';
import { supabase } from './supabase';

export type Role = AppContext['role'];

interface AuthState {
  ready: boolean;
  uid: string | null;
  context: AppContext | null;
  bootstrap: () => () => void;
  refreshContext: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ready: false,
  uid: null,
  context: null,
  bootstrap: () => {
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
  refreshContext: async () => {
    const context = await getMyContext();
    set({ context });
  },
  logout: async () => {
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
