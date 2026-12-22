-- =============================================================================
-- EV CARE 360 — 0015 Identity bridge
-- Firebase Authentication is the identity provider. Supabase verifies the
-- Firebase ID token through its third-party auth integration and exposes the
-- Firebase UID as auth.uid(). Application roles live ONLY in PostgreSQL.
-- =============================================================================

create or replace function private.sanitize_phone(p_value text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null then null
    when regexp_replace(p_value, '[^0-9+]', '', 'g') ~ '^\+?[0-9]{10,15}$'
      then regexp_replace(p_value, '[^0-9+]', '', 'g')
    when length(regexp_replace(p_value, '[^0-9]', '', 'g')) >= 10
      then right(regexp_replace(p_value, '[^0-9]', '', 'g'), 10)
    else null
  end;
$$;

-- Called by the client immediately after a successful Firebase sign-in.
-- Creates the customer profile on first login and never elevates privileges.
create or replace function public.ensure_profile(
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_avatar_url text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_claims jsonb := coalesce(auth.jwt(), '{}'::jsonb);
  v_meta jsonb := coalesce(v_claims -> 'user_metadata', '{}'::jsonb);
  v_profile public.profiles;
  v_name text;
  v_email text;
  v_phone text;
  v_avatar text;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  v_name := coalesce(
    nullif(btrim(coalesce(p_full_name, '')), ''),
    nullif(btrim(coalesce(v_claims ->> 'name', v_meta ->> 'full_name', v_meta ->> 'name', '')), ''),
    nullif(split_part(coalesce(p_email, v_claims ->> 'email', ''), '@', 1), ''),
    'Customer'
  );
  v_email := coalesce(nullif(btrim(coalesce(p_email, '')), ''), nullif(v_claims ->> 'email', ''));
  v_phone := private.sanitize_phone(coalesce(nullif(btrim(coalesce(p_phone, '')), ''), v_claims ->> 'phone_number', v_meta ->> 'phone'));
  v_avatar := coalesce(nullif(btrim(coalesce(p_avatar_url, '')), ''), nullif(v_claims ->> 'picture', ''), nullif(v_meta ->> 'avatar_url', ''));

  insert into public.profiles (id, full_name, email, phone, avatar_url, primary_role, last_seen_at)
  values (v_uid, v_name, v_email, v_phone, v_avatar, 'customer', timezone('utc', now()))
  on conflict (id) do update
    set full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
        email = coalesce(public.profiles.email, excluded.email),
        phone = coalesce(public.profiles.phone, excluded.phone),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        last_seen_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
  returning * into v_profile;

  return v_profile;
end;
$$;

-- Single call that bootstraps the app shell: profile + authoritative role +
-- organisation context. The client uses this only for UI routing; every
-- permission is still enforced by RLS and the RPCs on the server.
create or replace function public.get_my_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_mem record;
  v_org jsonb;
begin
  if v_uid is null then return null; end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('profile', null, 'role', 'customer');
  end if;

  select m.id, m.role, m.org_type, m.manufacturer_id, m.dealership_id, m.branch_id, m.status
    into v_mem
  from public.organization_memberships m
  where m.user_id = v_uid and m.status = 'active'
  order by case m.role when 'super_admin' then 4 when 'manufacturer_owner' then 3 when 'dealership_owner' then 2 else 1 end desc
  limit 1;

  if v_mem.role is null then
    return jsonb_build_object(
      'profile', to_jsonb(v_profile),
      'role', 'customer',
      'membership', null,
      'organization', null,
      'pending_membership', (
        select to_jsonb(m) from public.organization_memberships m
        where m.user_id = v_uid and m.status = 'pending'
        order by m.created_at desc limit 1
      )
    );
  end if;

  if v_mem.role = 'dealership_owner' then
    select jsonb_build_object(
      'id', d.id, 'name', d.name, 'code', d.code, 'status', d.status,
      'manufacturer_id', d.manufacturer_id,
      'manufacturer_name', (select name from public.manufacturers where id = d.manufacturer_id),
      'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'code', b.code, 'city', b.city,
                                                                 'district', b.district, 'state', b.state, 'status', b.status)
                                                order by b.name), '[]'::jsonb)
                   from public.branches b where b.dealership_id = d.id
                     and (v_mem.branch_id is null or b.id = v_mem.branch_id))
    ) into v_org
    from public.dealerships d where d.id = v_mem.dealership_id;
  elsif v_mem.role = 'manufacturer_owner' then
    select jsonb_build_object('id', m2.id, 'name', m2.name, 'slug', m2.slug, 'status', m2.status)
      into v_org
    from public.manufacturers m2 where m2.id = v_mem.manufacturer_id;
  else
    v_org := jsonb_build_object('id', null, 'name', 'EV Care 360 Platform');
  end if;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'role', v_mem.role,
    'membership', jsonb_build_object('id', v_mem.id, 'org_type', v_mem.org_type, 'status', v_mem.status, 'branch_id', v_mem.branch_id),
    'organization', v_org,
    'permissions', (select permissions from public.roles r where r.key = v_mem.role)
  );
end;
$$;

revoke all on function public.ensure_profile(text, text, text, text) from public, anon;
grant execute on function public.ensure_profile(text, text, text, text) to authenticated, service_role;
revoke all on function public.get_my_context() from public, anon;
grant execute on function public.get_my_context() to authenticated, service_role;
