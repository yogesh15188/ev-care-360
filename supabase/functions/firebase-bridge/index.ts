/**
 * firebase-bridge
 * Verifies a Firebase ID token server-side and bootstraps the matching profile
 * row using the service role. The mobile app typically relies on Supabase's
 * native Firebase third-party auth integration; this function exists for
 * clients that need an explicit server-verified identity hand-shake (e.g.
 * Android builds before the integration is switched on, or admin tooling).
 *
 * POST /functions/v1/firebase-bridge
 * Authorization: Bearer <firebase-id-token>
 * Response: { uid, email, profile, role, provider }
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { verifyFirebaseIdToken } from '../_shared/firebase.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  try {
    const authorization = req.headers.get('Authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) return errorResponse('Missing Firebase ID token', 401, 'unauthenticated');

    const identity = await verifyFirebaseIdToken(token);
    const admin = serviceClient();

    // Upsert profile: role is always derived from memberships, never from claims.
    const { data: profile, error } = await admin
      .from('profiles')
      .upsert(
        {
          id: identity.uid,
          full_name: identity.name ?? identity.email?.split('@')[0] ?? 'Customer',
          email: identity.email ?? null,
          phone: identity.phone_number ?? null,
          avatar_url: identity.picture ?? null,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: false },
      )
      .select('*')
      .single();
    if (error) throw error;

    const { data: membership } = await admin
      .from('organization_memberships')
      .select('role, org_type, status, manufacturer_id, dealership_id, branch_id')
      .eq('user_id', identity.uid)
      .eq('status', 'active')
      .order('role', { ascending: true })
      .limit(1)
      .maybeSingle();

    return json({
      uid: identity.uid,
      email: identity.email ?? null,
      provider: identity.firebase?.sign_in_provider ?? 'unknown',
      profile,
      role: membership?.role ?? 'customer',
      organization: membership ?? null,
    });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Token verification failed', 401, 'invalid_token');
  }
});
