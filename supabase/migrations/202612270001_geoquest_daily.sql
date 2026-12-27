-- GeoQuest Daily schema for Supabase Postgres.
-- Run once in the Supabase SQL editor, or with `supabase db push`.
-- No user data is seeded. RLS is enabled on every table with NO policies for
-- anon/authenticated roles, so browsers cannot read or write tables directly.
-- Only the geoquest-api Edge Function (DATABASE_URL secret) accesses data.

create table if not exists public.results (
  id serial primary key,
  visitor_id text not null,
  mode text not null,
  date_key text not null,
  score integer not null,
  total integer not null,
  detail text not null default '',
  client_event_id text,
  created_at timestamptz not null default now()
);
create index if not exists results_visitor_idx on public.results (visitor_id, mode);
create index if not exists results_visitor_date_idx on public.results (visitor_id, date_key);
create unique index if not exists results_client_event_idx on public.results (client_event_id);
create unique index if not exists results_daily_once_idx
  on public.results (visitor_id, mode, date_key)
  where mode in ('daily', 'trio');

create table if not exists public.stamps (
  id serial primary key,
  visitor_id text not null,
  code3 text not null,
  source text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists stamps_visitor_code_idx on public.stamps (visitor_id, code3);

create table if not exists public.badge_unlocks (
  id serial primary key,
  visitor_id text not null,
  badge_id text not null,
  unlocked_at timestamptz,
  celebrated integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists badge_unlocks_visitor_badge_idx
  on public.badge_unlocks (visitor_id, badge_id);

create table if not exists public.badge_pins (
  id serial primary key,
  visitor_id text not null,
  badge_id text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists badge_pins_visitor_badge_idx
  on public.badge_pins (visitor_id, badge_id);

create table if not exists public.users (
  id serial primary key,
  username text not null,
  username_lower text not null,
  display_name text not null,
  password_hash text not null,
  password_salt text not null,
  data_visitor_id text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists users_username_lower_idx on public.users (username_lower);
create unique index if not exists users_data_visitor_idx on public.users (data_visitor_id);

create table if not exists public.sessions (
  id serial primary key,
  token_hash text not null,
  user_id integer not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index if not exists sessions_token_hash_idx on public.sessions (token_hash);
create index if not exists sessions_user_idx on public.sessions (user_id);

create table if not exists public.auth_guard (
  id serial primary key,
  kind text not null,
  token_hash text not null,
  answer_hash text,
  used integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index if not exists auth_guard_token_hash_idx on public.auth_guard (token_hash);
create index if not exists auth_guard_kind_idx on public.auth_guard (kind, created_at);

create table if not exists public.auth_attempts (
  id serial primary key,
  scope text not null,
  key_hash text not null,
  success integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists auth_attempts_scope_key_idx
  on public.auth_attempts (scope, key_hash, created_at);

create table if not exists public.challenges (
  id serial primary key,
  code text not null,
  seed integer not null,
  creator_visitor_id text not null,
  creator_name text not null,
  creator_score integer not null,
  total integer not null default 5,
  opponent_visitor_id text,
  opponent_name text,
  opponent_score integer,
  client_event_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create unique index if not exists challenges_code_idx on public.challenges (code);
create unique index if not exists challenges_client_event_idx on public.challenges (client_event_id);
create index if not exists challenges_creator_idx on public.challenges (creator_visitor_id);
create index if not exists challenges_opponent_idx on public.challenges (opponent_visitor_id);

create table if not exists public.name_reports (
  id serial primary key,
  reporter_hash text not null,
  target_username_lower text not null,
  target_display_name text not null,
  reason text not null,
  details text not null default '',
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index if not exists name_reports_target_idx
  on public.name_reports (target_username_lower, created_at);
create index if not exists name_reports_reporter_idx
  on public.name_reports (reporter_hash, created_at);

create table if not exists public.contact_messages (
  id serial primary key,
  sender_hash text not null,
  username_lower text,
  category text not null,
  message text not null,
  reply_to text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_sender_idx
  on public.contact_messages (sender_hash, created_at);
create index if not exists contact_messages_username_idx
  on public.contact_messages (username_lower, created_at);

-- Lock every table down: no direct browser access at all.
alter table public.results enable row level security;
alter table public.stamps enable row level security;
alter table public.badge_unlocks enable row level security;
alter table public.badge_pins enable row level security;
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.auth_guard enable row level security;
alter table public.auth_attempts enable row level security;
alter table public.challenges enable row level security;
alter table public.name_reports enable row level security;
alter table public.contact_messages enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
