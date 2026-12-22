/**
 * sla-sweep — scheduled SLA & escalation engine.
 * Recommended schedule (Supabase Cron / pg_cron): every 5 minutes.
 *
 * POST /functions/v1/sla-sweep
 * Headers: x-cron-secret: <EDGE_HOOK_SECRET>
 * Body: { purge?: boolean }
 *
 * Calls public.track_sla_sweep() (SECURITY DEFINER) and pushes any newly
 * generated notifications through FCM.
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { fcmConfigured, sendPushToTokens } from '../_shared/fcm.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  const expected = Deno.env.get('EDGE_HOOK_SECRET') ?? '';
  const provided = req.headers.get('x-cron-secret') ?? '';
  if (!expected || provided !== expected) return errorResponse('Invalid scheduler secret', 401, 'unauthorised');

  try {
    const admin = serviceClient();
    const startedAt = new Date().toISOString();

    const { data: summary, error } = await admin.rpc('track_sla_sweep');
    if (error) throw error;

    let purge: unknown = null;
    const body = await req.json().catch(() => ({}));
    if (body?.purge === true) {
      const { data } = await admin.rpc('purge_expired_data', { p_audit_days: 730, p_notification_days: 180 });
      purge = data;
    }

    // Fan out push notifications created by this sweep
    let push = { attempted: 0, sent: 0 };
    if (fcmConfigured()) {
      const { data: fresh } = await admin
        .from('notifications')
        .select('id, user_id, title, body, kind, complaint_id, created_at')
        .gte('created_at', startedAt)
        .in('kind', ['sla_breach', 'sla_warning', 'manufacturer_escalation', 'complaint_resolved'])
        .eq('is_read', false)
        .limit(200);

      const rows = (fresh ?? []) as Array<{ id: string; user_id: string; title: string; body: string; kind: string; complaint_id: string | null }>;
      const byUser = new Map<string, typeof rows>();
      for (const row of rows) {
        const list = byUser.get(row.user_id) ?? [];
        list.push(row);
        byUser.set(row.user_id, list);
      }

      for (const [userId, items] of byUser) {
        const { data: devices } = await admin.from('device_tokens').select('token').eq('user_id', userId).eq('is_active', true);
        const tokens = (devices ?? []).map((d: { token: string }) => d.token);
        if (tokens.length === 0) continue;
        for (const item of items.slice(0, 3)) {
          push.attempted += 1;
          const result = await sendPushToTokens(tokens, {
            title: item.title,
            body: item.body ?? '',
            data: { kind: item.kind, notification_id: item.id, complaint_id: item.complaint_id ?? '' },
          });
          push.sent += result.sent;
        }
      }
    }

    return json({ ok: true, ran_at: startedAt, summary, purge, push });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'SLA sweep failed', 500);
  }
});
