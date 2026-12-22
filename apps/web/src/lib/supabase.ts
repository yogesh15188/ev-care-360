import { createClient } from '@supabase/supabase-js';
import { getIdToken, isFirebaseConfigured } from './firebase';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
const placeholder = (v: string) => !v || v.includes('YOUR-PROJECT') || v.includes('your-supabase');

/**
 * Live backend is available only when both Firebase (identity provider) and
 * Supabase (database / RLS / storage / realtime) are configured.
 */
export const isSupabaseConfigured = Boolean(isFirebaseConfigured && !placeholder(url) && !placeholder(anonKey));

/**
 * Supabase client wired to Firebase Authentication through Supabase's
 * supported third-party auth integration:
 *
 *   Firebase Console  → project with Google / Email / Phone providers
 *   Supabase Dashboard → Authentication → Third-party auth → Firebase (Project ID)
 *
 * On every request supabase-js calls `accessToken`, which returns the current
 * Firebase ID token. Supabase verifies its signature/issuer/audience/expiry and
 * exposes the Firebase UID as auth.uid(), so every RLS policy and RPC applies.
 * No service-role key is ever shipped to the browser.
 */
export const supabase = createClient(url || 'https://placeholder.supabase.co', anonKey || 'placeholder-anon-key', {
  accessToken: async () => {
    try {
      return await getIdToken(false);
    } catch {
      return null;
    }
  },
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

export function isLiveBackendAvailable(): boolean {
  return isSupabaseConfigured;
}

/** Uploads a file to a private storage bucket as the signed-in user (storage RLS applies). */
export async function uploadPrivateFile(
  bucket: 'complaint-media' | 'vehicle-documents' | 'service-reports' | 'avatars',
  path: string,
  content: Blob | File,
  contentType: string,
): Promise<string> {
  const { error } = await supabase.storage.from(bucket).upload(path, content, { contentType, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

/** Creates a short-lived signed URL for a private object (policy allows owner/staff). */
export async function signedUrl(bucket: string, path: string, expiresIn = 300): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

/** Helper to call a workflow RPC and surface a readable error. */
export async function callRpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw new Error(error.message);
  return data as T;
}
