/**
 * admin-provision — controlled Super Admin operations that require the service role.
 * Every action is verified server-side (caller must hold an ACTIVE super_admin
 * membership) and written to the immutable audit log with a mandatory reason.
 *
 * POST /functions/v1/admin-provision
 * Authorization: Bearer <super-admin JWT>
 * Body: { action, ...params, reason }
 */
import { preflight, json, errorResponse } from '../_shared/cors.ts';
import { requireSuperAdmin, serviceClient, clientIp, userAgent } from '../_shared/supabase.ts';

async function audit(
  admin: ReturnType<typeof serviceClient>,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  before: unknown,
  after: unknown,
  reason: string,
  req: Request,
  requestId: string | null,
) {
  await admin.from('audit_logs').insert({
    actor_id: actorId,
    actor_role: 'super_admin',
    actor_org_type: 'platform',
    action,
    entity_type: entityType,
    entity_id: entityId,
    before_data: before,
    after_data: after,
    reason,
    request_id: requestId,
    ip_address: clientIp(req),
    user_agent: userAgent(req),
  });
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  const ctx = await requireSuperAdmin(req);
  if (!ctx) return errorResponse('Super Administrator access required', 403, 'forbidden');

  const requestId = req.headers.get('x-request-id');
  const body = await req.json().catch(() => ({}));
  const action: string = body.action ?? '';
  const reason: string = (body.reason ?? '').trim();
  const admin = serviceClient();
  const actorId = ctx.user.id;

  if (!reason || reason.length < 5) {
    return errorResponse('A reason of at least 5 characters is mandatory for privileged actions', 400, 'reason_required');
  }

  try {
    switch (action) {
      case 'grant_super_admin': {
        const userId: string = body.user_id;
        if (!userId) return errorResponse('user_id is required', 400);
        const { data: profile } = await admin.from('profiles').select('id, email, full_name').eq('id', userId).maybeSingle();
        if (!profile) return errorResponse('User profile not found', 404, 'not_found');
        if (userId === actorId) return errorResponse('You cannot grant Super Admin to yourself', 400, 'self_grant');

        const { data: existing } = await admin
          .from('organization_memberships')
          .select('id')
          .eq('user_id', userId)
          .eq('role', 'super_admin')
          .in('status', ['active', 'pending'])
          .maybeSingle();
        if (existing) return errorResponse('User already holds a Super Admin membership', 409, 'conflict');

        const { data: created, error } = await admin
          .from('organization_memberships')
          .insert({
            user_id: userId,
            role: 'super_admin',
            org_type: 'platform',
            status: 'active',
            approved_by: actorId,
            approved_at: new Date().toISOString(),
            designation: 'Super Administrator',
            request_note: reason,
          })
          .select('*')
          .single();
        if (error) throw error;

        await audit(admin, actorId, 'grant_super_admin', 'organization_memberships', created.id, null, created, reason, req, requestId);

        // Notify the new super admin
        await admin.from('notifications').insert({
          user_id: userId,
          kind: 'account',
          title: 'Super Administrator access granted',
          body: 'You now have platform-wide oversight. Privileged actions are audited and MFA is mandatory.',
        });

        return json({ ok: true, membership: created });
      }

      case 'revoke_super_admin': {
        const membershipId: string = body.membership_id;
        if (!membershipId) return errorResponse('membership_id is required', 400);
        const { data: membership } = await admin.from('organization_memberships').select('*').eq('id', membershipId).maybeSingle();
        if (!membership) return errorResponse('Membership not found', 404, 'not_found');
        if (membership.user_id === actorId) return errorResponse('You cannot revoke your own Super Admin access', 400, 'self_revoke');
        if (membership.role !== 'super_admin') return errorResponse('Membership is not a Super Admin membership', 400);

        const { data: updated, error } = await admin
          .from('organization_memberships')
          .update({ status: 'revoked', rejected_reason: reason })
          .eq('id', membershipId)
          .select('*')
          .single();
        if (error) throw error;

        await audit(admin, actorId, 'revoke_super_admin', 'organization_memberships', membershipId, membership, updated, reason, req, requestId);
        return json({ ok: true, membership: updated });
      }

      case 'suspend_user':
      case 'reactivate_user': {
        const userId: string = body.user_id;
        if (!userId) return errorResponse('user_id is required', 400);
        if (userId === actorId) return errorResponse('You cannot change your own account status', 400);
        const active = action === 'reactivate_user';

        const { data: before } = await admin.from('profiles').select('id, is_active, primary_role').eq('id', userId).maybeSingle();
        if (!before) return errorResponse('User not found', 404, 'not_found');

        const { data: updated, error } = await admin.rpc('admin_set_user_active', {
          p_user_id: userId,
          p_active: active,
          p_reason: reason,
        });
        if (error) throw error;

        await audit(admin, actorId, action, 'profiles', userId, before, updated, reason, req, requestId);
        return json({ ok: true, user: updated });
      }

      case 'review_organisation': {
        const { data, error } = await ctx.client.rpc('review_organization_request', {
          p_membership_id: body.membership_id,
          p_approve: Boolean(body.approve),
          p_reason: reason,
        });
        if (error) throw error;
        return json({ ok: true, membership: data });
      }

      default:
        return errorResponse(`Unknown action: ${action}`, 400);
    }
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Admin action failed', 400);
  }
});
