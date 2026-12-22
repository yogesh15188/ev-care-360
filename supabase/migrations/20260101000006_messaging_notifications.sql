-- =============================================================================
-- EV CARE 360 — 0006 Messaging, internal notes, notifications, feedback
-- =============================================================================

-- -----------------------------------------------------------------------------
-- conversations — one per complaint per scope
-- -----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  scope public.conversation_scope not null,
  is_archived boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint conversations_scope_uidx unique (complaint_id, scope)
);

create index if not exists conversations_complaint_idx on public.conversations (complaint_id);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (conversation_id, user_id)
);

-- -----------------------------------------------------------------------------
-- messages
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  kind public.message_kind not null default 'text',
  body text not null default '' check (char_length(body) <= 6000),
  attachments jsonb not null default '[]'::jsonb,
  read_by jsonb not null default '{}'::jsonb,
  client_id text,
  created_at timestamptz not null default timezone('utc', now()),
  edited_at timestamptz,
  deleted_at timestamptz
);

create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create unique index if not exists messages_client_id_uidx on public.messages (conversation_id, client_id) where client_id is not null;

-- -----------------------------------------------------------------------------
-- internal_notes — staff-only notes, never visible to customers
-- -----------------------------------------------------------------------------
create table if not exists public.internal_notes (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict,
  org_type public.org_type not null,
  dealership_id uuid references public.dealerships (id) on delete cascade,
  manufacturer_id uuid references public.manufacturers (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists internal_notes_complaint_idx on public.internal_notes (complaint_id, created_at desc);

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null,
  body text not null default '',
  complaint_id uuid references public.complaints (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- -----------------------------------------------------------------------------
-- device_tokens — FCM registration tokens (one row per device)
-- -----------------------------------------------------------------------------
create table if not exists public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android', 'ios', 'web')),
  device_name text,
  app_version text,
  is_active boolean not null default true,
  last_seen_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists device_tokens_user_idx on public.device_tokens (user_id) where is_active;

-- -----------------------------------------------------------------------------
-- notification_preferences
-- -----------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  push_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  primary key (user_id, kind)
);

-- -----------------------------------------------------------------------------
-- feedback — one service rating per complaint
-- -----------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  resolution_satisfied boolean,
  nps smallint check (nps is null or nps between 0 and 10),
  comments text check (comments is null or char_length(comments) <= 2000),
  tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  constraint feedback_one_per_complaint unique (complaint_id)
);

create index if not exists feedback_customer_idx on public.feedback (customer_id, created_at desc);

drop trigger if exists trg_conversations_updated on public.conversations;
create trigger trg_conversations_updated before update on public.conversations
  for each row execute function private.set_updated_at();
