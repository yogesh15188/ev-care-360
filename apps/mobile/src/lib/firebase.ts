import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import analytics from '@react-native-firebase/analytics';
import crashlytics from '@react-native-firebase/crashlytics';
import messaging from '@react-native-firebase/messaging';
import { Platform } from 'react-native';
import { isDemoMode, supabase } from './supabase';

export type AuthUser = FirebaseAuthTypes.User;

export async function signInWithEmail(email: string, password: string) {
  const cred = await auth().signInWithEmailAndPassword(email.trim(), password);
  await ensureProfile(cred.user);
  return cred.user;
}

export async function registerWithEmail(name: string, email: string, password: string) {
  const cred = await auth().createUserWithEmailAndPassword(email.trim(), password);
  await cred.user.updateProfile({ displayName: name });
  await ensureProfile(cred.user, name);
  return cred.user;
}

export async function sendPasswordReset(email: string) {
  await auth().sendPasswordResetEmail(email.trim());
}

/** Google Sign-In via Firebase (native module configured in dev build). */
export async function signInWithGoogle(idToken: string, accessToken?: string | null) {
  const credential = auth.GoogleAuthProvider.credential(idToken, accessToken ?? undefined);
  const result = await auth().signInWithCredential(credential);
  // In demo builds Supabase is not configured: keep the real Firebase identity and map it locally.
  if (!isDemoMode) await ensureProfile(result.user);
  return result.user;
}

export async function sendPhoneOtp(phoneE164: string) {
  return auth().signInWithPhoneNumber(phoneE164);
}

export async function confirmPhoneOtp(confirmation: FirebaseAuthTypes.ConfirmationResult, code: string) {
  const cred = await confirmation.confirm(code);
  if (!cred) throw new Error('Invalid OTP');
  await ensureProfile(cred.user);
  return cred.user;
}

export async function signOut() {
  await auth().signOut();
}

/** Bootstraps the PostgreSQL profile (role is NEVER taken from client claims). */
export async function ensureProfile(user: AuthUser, fullName?: string) {
  const { data, error } = await supabase.rpc('ensure_profile', {
    p_full_name: fullName ?? user.displayName ?? null,
    p_email: user.email ?? null,
    p_phone: user.phoneNumber ?? null,
    p_avatar_url: user.photoURL ?? null,
  });
  if (error) throw error;
  return data;
}

export interface AppContext {
  role: 'customer' | 'dealership_owner' | 'manufacturer_owner' | 'super_admin';
  profile: Record<string, unknown> | null;
  organization: Record<string, unknown> | null;
  membership: Record<string, unknown> | null;
  pending_membership?: Record<string, unknown> | null;
}

export async function getMyContext(): Promise<AppContext | null> {
  const { data, error } = await supabase.rpc('get_my_context');
  if (error) throw error;
  return data as AppContext | null;
}

/** Registers the FCM device token and wires foreground/background handlers. */
export async function registerPushNotifications(userId: string) {
  try {
    const permission = await messaging().requestPermission();
    const enabled = permission === messaging.AuthorizationStatus.AUTHORIZED || permission === messaging.AuthorizationStatus.PROVISIONAL;
    if (!enabled) return;
    const token = await messaging().getToken();
    await supabase.rpc('register_device_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
      p_device_name: `${Platform.OS} device`,
      p_app_version: '1.0.0',
    });
    messaging().onTokenRefresh(async (next) => {
      await supabase.rpc('register_device_token', { p_token: next, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    });
    messaging().onMessage(async (remote) => {
      void analytics().logEvent('push_received', { kind: remote.data?.kind, user_id: userId });
    });
  } catch (err) {
    crashlytics().recordError(err as Error);
  }
}

export function trackScreen(name: string) {
  void analytics().logScreenView({ screen_name: name, screen_class: name });
  crashlytics().log(`screen:${name}`);
}
