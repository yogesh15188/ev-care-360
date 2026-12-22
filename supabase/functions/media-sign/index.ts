/**
 * media-sign — short-lived signed URLs for private buckets.
 * The caller's JWT + RLS decide whether a path is visible; only then is a
 * signed URL minted with the service role. URLs expire after 300 seconds by default.
 *
 * POST /functions/v1/media-sign
 * Body: { items: [{ bucket: 'complaint-media'|'vehicle-documents'|'service-reports'|'avatars', path: string }] }
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { userClient, serviceClient } from '../_shared/supabase.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED = new Set(['complaint-media', 'vehicle-documents', 'service-reports', 'avatars']);

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  const ctx = await userClient(req);
  if (!ctx) return errorResponse('Authentication required', 401, 'unauthenticated');

  try {
    const { items } = await req.json();
    if (!Array.isArray(items) || items.length === 0) return errorResponse('items[] is required', 400);
    if (items.length > 30) return errorResponse('Too many items in one request (max 30)', 400);

    const admin = serviceClient();
    const { data: isAdmin } = await ctx.client.rpc('is_super_admin');
    const { data: setting } = await admin.from('platform_settings').select('value').eq('key', 'security').maybeSingle();
    const expiry: number = Number(setting?.value?.signed_url_expiry_seconds ?? 300);

    const results = await Promise.all(
      items.map(async (item: { bucket?: string; path?: string }) => {
        const bucket = String(item?.bucket ?? '');
        const path = String(item?.path ?? '');
        if (!ALLOWED.has(bucket) || !path || path.includes('..')) {
          return { path, url: null, error: 'invalid_request' };
        }

        const segments = path.split('/');
        let allowed = Boolean(isAdmin);

        if (!allowed && bucket === 'avatars') allowed = true;
        if (!allowed && bucket === 'vehicle-documents') allowed = segments[0] === ctx.user.id;
        if (!allowed && (bucket === 'complaint-media' || bucket === 'service-reports')) {
          if (UUID_RE.test(segments[0])) {
            const { data } = await ctx.client.rpc('can_access_complaint', { p_complaint_id: segments[0] });
            allowed = data === true;
          }
        }

        if (!allowed) return { path, url: null, error: 'forbidden' };

        if (bucket === 'avatars') {
          const { data } = admin.storage.from(bucket).getPublicUrl(path);
          return { path, url: data.publicUrl, expires_in: null };
        }

        const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, expiry);
        if (error) return { path, url: null, error: 'not_found' };
        return { path, url: data.signedUrl, expires_in: expiry };
      }),
    );

    return json({ items: results });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Unable to sign URLs', 500);
  }
});
