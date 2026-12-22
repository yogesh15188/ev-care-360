import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import auth from '@react-native-firebase/auth';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const looksPlaceholder = /YOUR-PROJECT|your-supabase|placeholder/i.test(url + anonKey) || !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url.trim());

export const isSupabaseConfigured = Boolean(url && anonKey) && !looksPlaceholder && anonKey.length > 40;

/** True when only placeholder backend settings are present: run the offline demo workspace. */
export const isDemoMode = !isSupabaseConfigured;

/**
 * Firebase Authentication is the identity provider.
 * Supabase verifies the Firebase ID token through its third-party auth
 * integration (Dashboard → Authentication → Third-party auth → Firebase).
 * `accessToken` hands the current Firebase ID token to supabase-js on every
 * request, so auth.uid() in PostgreSQL is the Firebase UID and RLS applies.
 */
export const supabase = createClient(url || 'https://placeholder.supabase.co', anonKey || 'placeholder-anon-key', {
  accessToken: async () => {
    const user = auth().currentUser;
    if (!user) return null;
    return user.getIdToken(false);
  },
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

/** Uploads a local file to a private bucket and returns the storage path. */
export async function uploadEvidence(bucket: 'complaint-media' | 'vehicle-documents', path: string, uri: string, contentType: string) {
  const response = await fetch(uri);
  const blob = await response.blob();
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

/** Short-lived signed URL for a private object (policy allows the owner/staff). */
export async function signedUrl(bucket: string, path: string, expiresIn = 300) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
