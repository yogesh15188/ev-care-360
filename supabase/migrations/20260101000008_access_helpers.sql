-- =============================================================================
-- EV CARE 360 — 0008 Access-control helper functions used by RLS and RPCs
-- All helpers are SECURITY DEFINER with a pinned search_path to avoid recursion
-- and search-path hijacking. Execute is granted to authenticated only.
-- =============================================================================

create or replace function public.auth_role()
returns public.app_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select m.role
       from public.organization_memberships m
      where m.user_id = auth.uid() and m.status = 'active'
      order by case m.role when 'super_admin' then 4 when 'manufacturer_owner' then 3 when 'dealership_owner' then 2 else 1 end desc
      limit 1),
    'customer'::public.app_role
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.user_id = auth.uid() and m.role = 'super_admin' and m.status = 'active'
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active);
$$;

-- Dealership organisations the current user is an active member of
create or replace function public.auth_dealership_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.dealership_id
  from public.organization_memberships m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and m.role = 'dealership_owner'
    and m.dealership_id is not null;
$$;

-- Manufacturer organisations the current user is an active member of
create or replace function public.auth_manufacturer_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.manufacturer_id
  from public.organization_memberships m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and m.role = 'manufacturer_owner'
    and m.manufacturer_id is not null;
$$;

-- Branches the current user may operate on (membership.branch_id null = all branches of the dealership)
create or replace function public.can_act_for_branch(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.branches b on b.id = p_branch_id and b.dealership_id = m.dealership_id
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.role = 'dealership_owner'
      and (m.branch_id is null or m.branch_id = p_branch_id)
  );
$$;

create or replace function public.can_access_dealership(p_dealership_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or exists (
        select 1 from public.organization_memberships m
        where m.user_id = auth.uid() and m.status = 'active'
          and m.role = 'dealership_owner' and m.dealership_id = p_dealership_id
      );
$$;

create or replace function public.can_access_manufacturer(p_manufacturer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or exists (
        select 1 from public.organization_memberships m
        where m.user_id = auth.uid() and m.status = 'active'
          and m.role = 'manufacturer_owner' and m.manufacturer_id = p_manufacturer_id
      );
$$;

-- Staff (dealership / manufacturer / super admin) with legitimate access to a complaint
create or replace function public.is_staff_for_complaint(p_complaint_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_super_admin()
      or exists (
        select 1 from public.complaints c
        where c.id = p_complaint_id
          and (
            c.current_dealership_id in (select public.auth_dealership_ids())
            or c.manufacturer_id in (select public.auth_manufacturer_ids())
            or exists (
              select 1 from public.complaint_assignments a
              where a.complaint_id = c.id and a.is_active
                and (a.dealership_id in (select public.auth_dealership_ids())
                     or a.manufacturer_id in (select public.auth_manufacturer_ids()))
            )
          )
      );
$$;

create or replace function public.can_access_complaint(p_complaint_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.complaints c
    where c.id = p_complaint_id
      and (
        c.customer_id = auth.uid()
        or c.current_dealership_id in (select public.auth_dealership_ids())
        or c.manufacturer_id in (select public.auth_manufacturer_ids())
        or public.is_super_admin()
        or exists (
          select 1 from public.complaint_assignments a
          where a.complaint_id = c.id and a.is_active
            and (a.dealership_id in (select public.auth_dealership_ids())
                 or a.manufacturer_id in (select public.auth_manufacturer_ids()))
        )
      )
  );
$$;

create or replace function public.can_view_vehicle(p_vehicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.vehicles v
    where v.id = p_vehicle_id
      and (
        v.owner_id = auth.uid()
        or public.is_super_admin()
        or exists (
          select 1 from public.complaints c
          where c.vehicle_id = v.id and public.can_access_complaint(c.id) and public.is_staff_for_complaint(c.id)
        )
      )
  );
$$;

-- Only dealerships with an assigned complaint, or the selling dealership, can see a customer's contact profile
create or replace function public.can_view_customer_profile(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_customer_id = auth.uid()
      or public.is_super_admin()
      or exists (
        select 1 from public.complaints c
        where c.customer_id = p_customer_id
          and public.is_staff_for_complaint(c.id)
          and (
            c.current_dealership_id in (select public.auth_dealership_ids())
            or c.manufacturer_id in (select public.auth_manufacturer_ids())
          )
      )
      or exists (
        select 1 from public.vehicles v
        where v.owner_id = p_customer_id
          and v.selling_dealership_id in (select public.auth_dealership_ids())
      );
$$;

create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.conversations conv
    join public.complaints c on c.id = conv.complaint_id
    where conv.id = p_conversation_id
      and case conv.scope
        when 'customer_dealership' then
          c.customer_id = auth.uid()
          or c.current_dealership_id in (select public.auth_dealership_ids())
          or public.is_super_admin()
        when 'dealership_manufacturer' then
          c.current_dealership_id in (select public.auth_dealership_ids())
          or c.manufacturer_id in (select public.auth_manufacturer_ids())
          or public.is_super_admin()
        when 'customer_manufacturer' then
          c.customer_id = auth.uid()
          or c.manufacturer_id in (select public.auth_manufacturer_ids())
          or public.is_super_admin()
        else false
      end
  );
$$;

-- Customer-facing profile fields for staff views (contact details masked unless full access is required)
create or replace function public.staff_can_see_complaint_contact(p_complaint_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_staff_for_complaint(p_complaint_id);
$$;

-- Internal-only helper used by triggers to write history without recursive RLS.
create or replace function private.actor_context()
returns table (user_id uuid, role public.app_role, org_type public.org_type, org_id uuid, branch_id uuid)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rec record;
begin
  select m.role, m.org_type, coalesce(m.dealership_id, m.manufacturer_id) as org_id, m.branch_id
    into v_rec
  from public.organization_memberships m
  where m.user_id = v_uid and m.status = 'active'
  order by case m.role when 'super_admin' then 4 when 'manufacturer_owner' then 3 when 'dealership_owner' then 2 else 1 end desc
  limit 1;

  if v_rec.role is null then
    return query select v_uid, 'customer'::public.app_role, null::public.org_type, null::uuid, null::uuid;
  else
    return query select v_uid, v_rec.role, v_rec.org_type, v_rec.org_id, v_rec.branch_id;
  end if;
end;
$$;

-- Explicit grants (functions default to EXECUTE for PUBLIC in PostgreSQL)
do $$
declare fn text;
begin
  foreach fn in array array[
    'public.auth_role()', 'public.is_super_admin()', 'public.is_active_user()',
    'public.auth_dealership_ids()', 'public.auth_manufacturer_ids()', 'public.can_act_for_branch(uuid)',
    'public.can_access_dealership(uuid)', 'public.can_access_manufacturer(uuid)',
    'public.is_staff_for_complaint(uuid)', 'public.can_access_complaint(uuid)', 'public.can_view_vehicle(uuid)',
    'public.can_view_customer_profile(uuid)', 'public.can_access_conversation(uuid)',
    'public.staff_can_see_complaint_contact(uuid)'
  ]
  loop
    execute format('revoke all on function %s from public', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end $$;

grant usage on schema private to authenticated, service_role;
