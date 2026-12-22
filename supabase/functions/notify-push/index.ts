/**
 * notify-push
 * Delivers a stored notification as an FCM push message to every active device
 * registered by the recipient. Wire this to a Supabase Database Webhook on
 * `public.notifications` (INSERT) or call it from other Edge Functions.
 *
 * POST /functions/v1/notify-push
 * Headers: x-cron-secret: <EDGE_HOOK_SECRET>   (or a signed-in user's JWT for their own notification)
 * Body: { notification_id?: string, record?: { id: string } }
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { serviceClient, userClient } from '../_shared/supabase.ts';
import { fcmConfigured, sendPushToTokens } from '../_shared/fcm.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  try {
    const body = await req.json().catch(() => ({}));
    const notificationId: string | undefined = body.notification_id ?? body.record?.id;
    if (!notificationId) return errorResponse('notification_id is required', 400);

    const admin = serviceClient();
    const { data: notification, error } = await admin
      .from('notifications')
      .select('id, user_id, title, body, complaint_id, kind, data, is_read')
      .eq('id', notificationId)
      .maybeSingle();
    if (error) throw error;
    if (!notification) return errorResponse('Notification not found', 404, 'not_found');
    if (notification.is_read) return json({ skipped: true, reason: 'already_read' });

    // Either the shared webhook secret or the recipient themselves may trigger delivery.
    const secret = req.headers.get('x-cron-secret') ?? '';
    const hookSecret = Deno.env.get('EDGE_HOOK_SECRET') ?? '';
    const trusted = Boolean(hookSecret) && secret === hookSecret;
    if (!trusted) {
      const ctx = await userClient(req);
      if (!ctx || ctx.user.id !== notification.user_id) return errorResponse('Not authorised', 401, 'unauthorised');
    }

    if (!fcmConfigured()) {
      return json({ delivered: false, reason: 'fcm_not_configured' });
    }

    const { data: tokens, error: tokenError } = await admin
      .from('device_tokens')
      .select('token')
      .eq('user_id', notification.user_id)
      .eq('is_active', true);
    if (tokenError) throw tokenError;

    const tokenList = (tokens ?? []).map((t: { token: string }) => t.token);
    if (tokenList.length === 0) return json({ delivered: false, reason: 'no_devices' });

    const result = await sendPushToTokens(tokenList, {
      title: notification.title,
      body: notification.body ?? '',
      data: {
        kind: notification.kind,
        notification_id: notification.id,
        complaint_id: notification.complaint_id ?? '',
      },
    });

    // Deactivate tokens that FCM rejected as unregistered
    if (result.errors.some((e) => e.includes('UNREGISTERED') || e.includes('NOT_FOUND'))) {
      await admin.from('device_tokens').update({ is_active: false }).in('token', tokenList);
    }

    return json({ delivered: result.sent > 0, sent: result.sent, failed: result.failed });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Push delivery failed', 500);
  }
});
