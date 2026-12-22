-- =============================================================================
-- EV CARE 360 — 0001 Extensions, enums and shared utilities
-- Platform: Report. Track. Resolve.
-- =============================================================================
create extension if not exists "pgcrypto" with schema extensions;
create extension if not exists "pg_trgm" with schema extensions;
create extension if not exists "citext" with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to service_role;

-- -----------------------------------------------------------------------------
-- Enumerated domains
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('customer', 'dealership_owner', 'manufacturer_owner', 'super_admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.org_type as enum ('platform', 'manufacturer', 'dealership');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_status as enum ('pending', 'active', 'suspended', 'rejected', 'revoked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.entity_status as enum ('pending_approval', 'active', 'inactive', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.complaint_priority as enum ('low', 'medium', 'high', 'critical', 'emergency');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.complaint_status as enum (
    'draft', 'submitted', 'assigned_to_dealership', 'acknowledged', 'inspection_scheduled',
    'under_inspection', 'in_progress', 'awaiting_customer_response', 'awaiting_spare_parts',
    'awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review',
    'manufacturer_approved', 'returned_to_dealership', 'repair_completed',
    'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation',
    'closed', 'reopened', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.complaint_frequency as enum ('once', 'intermittent', 'frequent', 'always');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.complaint_source as enum ('mobile_app', 'web', 'voice', 'whatsapp', 'call_centre');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.responsible_party as enum ('customer', 'dealership', 'manufacturer', 'platform');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.attachment_kind as enum ('image', 'video', 'audio', 'document');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.vehicle_doc_type as enum ('rc', 'invoice', 'insurance', 'vehicle_photo', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.assignment_target as enum ('dealership', 'manufacturer', 'platform', 'technician');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.inspection_status as enum ('scheduled', 'in_progress', 'completed', 'cancelled', 'missed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.estimate_status as enum ('submitted', 'approved', 'rejected', 'revised', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.escalation_status as enum ('open', 'acknowledged', 'approved', 'rejected', 'returned', 'resolved', 'withdrawn');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.warranty_claim_status as enum ('pending', 'info_requested', 'approved', 'rejected', 'withdrawn');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.spare_part_status as enum ('requested', 'approved', 'rejected', 'ordered', 'dispatched', 'delivered', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_status as enum ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_type as enum ('inspection', 'repair', 'pickup', 'delivery', 'follow_up');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.conversation_scope as enum ('customer_dealership', 'dealership_manufacturer', 'customer_manufacturer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.message_kind as enum ('text', 'image', 'audio', 'document', 'system');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_kind as enum (
    'complaint_submitted', 'complaint_acknowledged', 'status_changed', 'inspection_scheduled',
    'new_message', 'repair_estimate', 'manufacturer_escalation', 'warranty_decision',
    'repair_completed', 'complaint_resolved', 'feedback_request', 'sla_warning', 'sla_breach', 'account'
  );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- Shared utility: updated_at maintenance
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

-- Normalise text: trim, collapse whitespace
create or replace function private.normalize_text(p_value text)
returns text
language sql
immutable
as $$
  select nullif(regexp_replace(btrim(coalesce(p_value, '')), '\s+', ' ', 'g'), '');
$$;

-- Indian registration number validation & normalisation (e.g. TN 01 AB 1234)
create or replace function private.normalize_registration_number(p_value text)
returns text
language plpgsql
immutable
as $$
declare
  v_clean text;
begin
  v_clean := upper(regexp_replace(coalesce(p_value, ''), '[^A-Za-z0-9]', '', 'g'));
  if v_clean !~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$' then
    return upper(btrim(coalesce(p_value, '')));
  end if;
  -- Store canonical form without spaces: TN01AB1234
  return v_clean;
end;
$$;

create or replace function private.is_valid_indian_registration(p_value text)
returns boolean
language sql
immutable
as $$
  select private.normalize_registration_number(p_value) ~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$';
$$;

-- Indian PIN code validation
create or replace function private.is_valid_pin_code(p_value text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_value, '') ~ '^[1-9][0-9]{5}$';
$$;

-- Mask helpers for sensitive information in audit / notification payloads
create or replace function private.mask_email(p_value text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null or position('@' in p_value) = 0 then p_value
    else left(p_value, 2) || '***' || substring(p_value from position('@' in p_value))
  end;
$$;

create or replace function private.mask_phone(p_value text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null or length(p_value) < 4 then p_value
    else repeat('*', greatest(length(p_value) - 4, 0)) || right(p_value, 4)
  end;
$$;

create or replace function private.mask_identifier(p_value text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null or length(p_value) <= 4 then '****'
    else left(p_value, 2) || repeat('*', length(p_value) - 4) || right(p_value, 2)
  end;
$$;

comment on function private.normalize_registration_number(text) is
  'Canonicalises Indian vehicle registration numbers (strips separators, upper-cases).';
