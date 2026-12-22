-- =============================================================================
-- EV CARE 360 — 0016 Super Admin account controls
-- =============================================================================

create or replace function public.admin_set_user_active(
  p_user_id uuid,
  p_active boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_profile public.profiles;
begin
  if v_uid is null or not public.is_super_admin() then
    raise exception 'Only a Super Administrator can change account status.' using errcode = '42501';
  end if;
  if v_uid = p_user_id then
    raise exception 'You cannot change your own account status.' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;

  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', v_reason, true);

  update public.profiles
     set is_active = p_active
   where id = p_user_id
   returning * into v_profile;

  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;

  if not p_active then
    -- Suspending an account also suspends active organisation memberships so
    -- privileged dashboards lose access immediately.
    update public.organization_memberships
       set status = 'suspended', rejected_reason = v_reason
     where user_id = p_user_id and status = 'active';
  end if;

  insert into public.notifications (user_id, kind, title, body)
  values (
    p_user_id, 'account',
    case when p_active then 'Account reactivated' else 'Account suspended' end,
    case when p_active then 'Your EV Care 360 account has been reactivated.' else 'Your account has been suspended. Reason: ' || v_reason end
  );

  return to_jsonb(v_profile);
end;
$$;

revoke all on function public.admin_set_user_active(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_active(uuid, boolean, text) to authenticated, service_role;

-- Re-activating a suspended member is a Super Admin membership update (RLS: memberships_admin_update).
-- This helper restores both the profile flag and the suspended memberships in one transaction.
create or replace function public.admin_reactivate_membership(p_membership_id uuid, p_reason text default null)
returns public.organization_memberships
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mem public.organization_memberships;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only a Super Administrator can reactivate memberships.' using errcode = '42501';
  end if;
  perform set_config('app.workflow_bypass', 'on', true);
  perform set_config('app.audit_reason', coalesce(p_reason, 'Membership reactivated'), true);

  update public.organization_memberships
     set status = 'active', rejected_reason = null
   where id = p_membership_id and status in ('suspended', 'revoked')
   returning * into v_mem;

  if not found then
    raise exception 'Membership not found or not suspended.' using errcode = 'P0002';
  end if;

  update public.profiles set is_active = true where id = v_mem.user_id;

  return v_mem;
end;
$$;

revoke all on function public.admin_reactivate_membership(uuid, text) from public, anon;
grant execute on function public.admin_reactivate_membership(uuid, text) to authenticated, service_role;
