import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

/**
 * Service-role client. NEVER expose this key to the mobile app or browser.
 * Only available inside Edge Functions (SUPABASE_SERVICE_ROLE_KEY is injected by Supabase).
 */
export function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Supabase service credentials are not configured');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-application-name': 'ev-care-360-edge' } },
  });
}

/**
 * User-scoped client. Resolves the caller from the Authorization header using the
 * project's configured third-party (Firebase) auth integration and enforces RLS.
 */
export async function userClient(req: Request): Promise<{ client: SupabaseClient; user: User } | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = req.headers.get('Authorization');
  if (!url || !anon || !authorization) return null;

  const client = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return { client, user: data.user };
}

export async function requireSuperAdmin(req: Request): Promise<{ client: SupabaseClient; user: User } | null> {
  const ctx = await userClient(req);
  if (!ctx) return null;
  const { data, error } = await ctx.client.rpc('is_super_admin');
  if (error || data !== true) return null;
  return ctx;
}

export function clientIp(req: Request): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
}

export function userAgent(req: Request): string | null {
  return req.headers.get('user-agent');
}
