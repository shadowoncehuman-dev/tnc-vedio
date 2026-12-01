-- ============================================================================
-- TNC Nursing — complete Supabase schema
-- Run once in Supabase SQL Editor (Dashboard → SQL Editor → New query → Run).
-- Safe to re-run: every statement is idempotent.
--
-- Covers every table/view/function referenced by the API server:
--   app_users, bot_users, broadcast_logs, bot_settings,
--   mobile_app_users, mobile_app_events,
--   site_access, site_admins, site_admin_audit, site_user_activity,
--   study_sessions, tnc_shared_session
--   + view study_leaderboard
--   + functions record_study_time, record_website_study_time,
--     sync_site_user_activity, claim_bot_comeback_notification,
--     tnc_mobile_admin_stats
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Application student accounts (mobile/email login)
-- ----------------------------------------------------------------------------
create table if not exists public.app_users (
  id            bigint generated always as identity primary key,
  user_id       text not null unique,
  name          text not null,
  mobile        text not null unique,
  email         text,
  college       text,
  state         text,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create index if not exists app_users_mobile_idx on public.app_users (mobile);
create index if not exists app_users_created_idx on public.app_users (created_at desc);

-- ----------------------------------------------------------------------------
-- 2. Telegram bot users + moderation
-- ----------------------------------------------------------------------------
create table if not exists public.bot_users (
  id                  bigint generated always as identity primary key,
  telegram_id         bigint not null unique,
  username            text,
  first_name          text not null default '',
  last_name           text,
  is_banned           boolean not null default false,
  banned_at           timestamptz,
  banned_reason       text,
  first_seen          timestamptz not null default now(),
  last_seen           timestamptz not null default now(),
  total_study_seconds bigint not null default 0,
  created_at          timestamptz not null default now()
);

create index if not exists bot_users_last_seen_idx on public.bot_users (last_seen desc);
create index if not exists bot_users_banned_idx on public.bot_users (is_banned);

-- ----------------------------------------------------------------------------
-- 3. Broadcast audit log
-- ----------------------------------------------------------------------------
create table if not exists public.broadcast_logs (
  id                bigint generated always as identity primary key,
  admin_telegram_id bigint,
  content_type      text not null default 'text',
  message_text      text,
  media_url         text,
  media_type        text check (media_type in ('photo', 'video', 'document', 'mixed')),
  total_recipients  integer not null default 0,
  successful_sends  integer not null default 0,
  failed_sends      integer not null default 0,
  created_at        timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Small key/value settings (used for one-shot notification claims)
-- ----------------------------------------------------------------------------
create table if not exists public.bot_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. Mobile app installs + events
-- ----------------------------------------------------------------------------
create table if not exists public.mobile_app_users (
  install_id     text primary key check (length(install_id) between 6 and 100),
  display_name   text not null default '',
  platform       text not null default 'unknown',
  app_version    text,
  first_seen     timestamptz not null default now(),
  last_seen      timestamptz not null default now(),
  is_blocked     boolean not null default false,
  blocked_at     timestamptz,
  blocked_reason text,
  created_at     timestamptz not null default now()
);

create table if not exists public.mobile_app_events (
  id         bigint generated always as identity primary key,
  install_id text not null references public.mobile_app_users(install_id) on delete cascade,
  event_type text not null check (event_type in ('open', 'lesson_complete')),
  session_id text,
  created_at timestamptz not null default now()
);

create index if not exists mobile_app_users_last_seen_idx
  on public.mobile_app_users (last_seen desc);
create index if not exists mobile_app_events_type_created_idx
  on public.mobile_app_events (event_type, created_at desc);
create index if not exists mobile_app_events_install_created_idx
  on public.mobile_app_events (install_id, created_at desc);
create unique index if not exists mobile_app_events_completed_once_idx
  on public.mobile_app_events (install_id, session_id)
  where event_type = 'lesson_complete' and session_id is not null;

-- ----------------------------------------------------------------------------
-- 6. Google site access requests + admins + audit
-- ----------------------------------------------------------------------------
create table if not exists public.site_access (
  user_id            text primary key,
  email              text not null,
  display_name       text not null default '',
  avatar_url         text,
  status             text not null default 'pending'
                     check (status in ('pending', 'approved', 'denied', 'blocked')),
  requested_at       timestamptz not null default now(),
  approved_until     timestamptz,
  admin_notified_at  timestamptz,
  reviewed_at        timestamptz,
  reviewed_by        text,
  denial_reason      text,
  blocked_until      timestamptz,
  blocked_reason     text,
  status_before_block text check (status_before_block in ('pending', 'approved', 'denied')),
  updated_at         timestamptz not null default now()
);

create index if not exists site_access_status_idx on public.site_access (status);
create index if not exists site_access_email_idx on public.site_access (lower(email));

create table if not exists public.site_admins (
  user_id    text primary key,
  role       text not null default 'admin' check (role in ('admin', 'super_admin')),
  granted_by text,
  granted_at timestamptz not null default now()
);

create table if not exists public.site_admin_audit (
  id             bigint generated always as identity primary key,
  actor_user_id  text not null,
  target_user_id text not null,
  target_email   text,
  action         text not null,
  created_at     timestamptz not null default now()
);

create index if not exists site_admin_audit_created_idx
  on public.site_admin_audit (created_at desc);

-- ----------------------------------------------------------------------------
-- 7. Per-user synced study activity (notes/watch history/favourites snapshot)
-- ----------------------------------------------------------------------------
create table if not exists public.site_user_activity (
  user_id       text primary key,
  watch_history jsonb not null default '{}'::jsonb,
  study_data    jsonb not null default '{}'::jsonb,
  favorites     jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. Study sessions (heartbeat aggregation for the leaderboard)
--    participant_id is either a Telegram id or "web_google_<supabase user id>".
--
--    NOTE: an older deployment may already have a study_sessions table with a
--    different shape (no participant_id). The statements below reconcile it
--    in place instead of assuming a clean database.
--
--    If you would rather start from scratch (this DELETES leaderboard data):
--      -- drop view  if exists public.study_leaderboard cascade;
--      -- drop table if exists public.study_sessions cascade;
-- ----------------------------------------------------------------------------
-- Drop the dependent object first so column changes below are allowed.
-- It may be a view (expected) or a legacy table, so handle both.
do $$
begin
  if exists (select 1 from pg_views where schemaname = 'public' and viewname = 'study_leaderboard') then
    execute 'drop view public.study_leaderboard cascade';
  elsif exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'study_leaderboard') then
    execute 'drop table public.study_leaderboard cascade';
  end if;
end $$;

create table if not exists public.study_sessions (
  id             bigint generated always as identity primary key,
  participant_id text not null,
  telegram_id    text,
  session_id     text not null,
  first_name     text not null default 'Student',
  username       text,
  avatar_url     text,
  seconds        bigint not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Add any columns missing from a pre-existing study_sessions table.
alter table public.study_sessions add column if not exists participant_id text;
alter table public.study_sessions add column if not exists telegram_id    text;
alter table public.study_sessions add column if not exists session_id     text;
alter table public.study_sessions add column if not exists first_name     text;
alter table public.study_sessions add column if not exists username       text;
alter table public.study_sessions add column if not exists avatar_url     text;
alter table public.study_sessions add column if not exists seconds        bigint;
alter table public.study_sessions add column if not exists created_at     timestamptz default now();
alter table public.study_sessions add column if not exists updated_at     timestamptz default now();

-- Normalise legacy column types / constraints so inserts from the API work.
do $$
declare
  col text;
begin
  foreach col in array array['telegram_id', 'participant_id', 'session_id', 'username', 'avatar_url'] loop
    if exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'study_sessions'
         and column_name = col and data_type <> 'text'
    ) then
      execute format('alter table public.study_sessions alter column %I type text using %I::text', col, col);
    end if;
  end loop;

  -- Widen seconds to bigint so long-running totals cannot overflow.
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'study_sessions'
       and column_name = 'seconds' and data_type <> 'bigint'
  ) then
    alter table public.study_sessions alter column seconds type bigint using coalesce(seconds, 0)::bigint;
  end if;
end $$;

alter table public.study_sessions alter column telegram_id drop not null;
alter table public.study_sessions alter column first_name  set default 'Student';
alter table public.study_sessions alter column seconds     set default 0;
alter table public.study_sessions alter column created_at  set default now();
alter table public.study_sessions alter column updated_at  set default now();

-- Backfill participant_id for rows created by the older schema.
update public.study_sessions
   set participant_id = coalesce(nullif(participant_id, ''), nullif(telegram_id, ''), 'legacy_' || ctid::text)
 where participant_id is null or participant_id = '';

update public.study_sessions set first_name = 'Student' where first_name is null;
update public.study_sessions set seconds = 0 where seconds is null;
update public.study_sessions set session_id = 'legacy_' || ctid::text where session_id is null or session_id = '';

alter table public.study_sessions alter column participant_id set not null;
alter table public.study_sessions alter column session_id     set not null;

-- Remove duplicates before adding the unique index the RPCs rely on.
delete from public.study_sessions a
 using public.study_sessions b
 where a.ctid > b.ctid
   and a.participant_id = b.participant_id
   and a.session_id = b.session_id;

create unique index if not exists study_sessions_participant_session_idx
  on public.study_sessions (participant_id, session_id);
create index if not exists study_sessions_participant_idx
  on public.study_sessions (participant_id);
create index if not exists study_sessions_seconds_idx
  on public.study_sessions (seconds desc);

-- ----------------------------------------------------------------------------
-- 9. Shared TNC (CRM) student session token
-- ----------------------------------------------------------------------------
create table if not exists public.tnc_shared_session (
  id         text primary key,
  token      text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 10. Leaderboard view
-- ----------------------------------------------------------------------------
create or replace view public.study_leaderboard as
select
  s.participant_id,
  s.participant_id                                    as telegram_id,
  max(s.first_name)                                   as first_name,
  max(s.username)                                     as username,
  max(s.avatar_url)                                   as avatar_url,
  sum(s.seconds)::bigint                              as seconds,
  count(distinct s.session_id)::bigint                as sessions
from public.study_sessions s
group by s.participant_id;

-- ----------------------------------------------------------------------------
-- 11. RPC: record Telegram study time
-- ----------------------------------------------------------------------------
-- Drop first: an older deployment may have a different signature/return type,
-- and `create or replace` cannot change those.
drop function if exists public.record_study_time(bigint, text, integer);
drop function if exists public.record_study_time(text, text, integer);
drop function if exists public.record_study_time(bigint, text, bigint);
create or replace function public.record_study_time(
  p_telegram_id bigint,
  p_session_id  text,
  p_seconds     integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name     text;
  v_username text;
begin
  if p_seconds is null or p_seconds <= 0 or p_session_id is null then
    return;
  end if;

  select first_name, username
    into v_name, v_username
    from public.bot_users
   where telegram_id = p_telegram_id
   limit 1;

  insert into public.study_sessions
    (participant_id, telegram_id, session_id, first_name, username, seconds)
  values
    (p_telegram_id::text, p_telegram_id::text, p_session_id,
     coalesce(nullif(v_name, ''), 'Student'), v_username, least(p_seconds, 300))
  on conflict (participant_id, session_id) do update
    set seconds    = public.study_sessions.seconds + least(excluded.seconds, 300),
        first_name = excluded.first_name,
        username   = excluded.username,
        updated_at = now();
end;
$$;

-- ----------------------------------------------------------------------------
-- 12. RPC: record website (Google) study time
-- ----------------------------------------------------------------------------
drop function if exists public.record_website_study_time(text, text, text, text, integer);
drop function if exists public.record_website_study_time(text, text, text, text, bigint);
create or replace function public.record_website_study_time(
  p_visitor_id   text,
  p_visitor_name text,
  p_avatar_url   text,
  p_session_id   text,
  p_seconds      integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_seconds is null or p_seconds <= 0 then
    return;
  end if;
  if p_visitor_id is null or length(trim(p_visitor_id)) = 0 then
    return;
  end if;
  if p_session_id is null or length(trim(p_session_id)) = 0 then
    return;
  end if;

  insert into public.study_sessions
    (participant_id, telegram_id, session_id, first_name, avatar_url, seconds)
  values
    (left(trim(p_visitor_id), 120), null, p_session_id,
     coalesce(nullif(left(trim(coalesce(p_visitor_name, '')), 80), ''), 'Student'),
     p_avatar_url, least(p_seconds, 300))
  on conflict (participant_id, session_id) do update
    set seconds    = public.study_sessions.seconds + least(excluded.seconds, 300),
        first_name = excluded.first_name,
        avatar_url = coalesce(excluded.avatar_url, public.study_sessions.avatar_url),
        updated_at = now();
end;
$$;

-- ----------------------------------------------------------------------------
-- 13. RPC: sync per-user study activity snapshot
-- ----------------------------------------------------------------------------
drop function if exists public.sync_site_user_activity(text, jsonb, jsonb, jsonb);
create or replace function public.sync_site_user_activity(
  p_user_id       text,
  p_watch_history jsonb,
  p_study_data    jsonb,
  p_favorites     jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.site_user_activity
    (user_id, watch_history, study_data, favorites, updated_at)
  values
    (p_user_id,
     coalesce(p_watch_history, '{}'::jsonb),
     coalesce(p_study_data, '{}'::jsonb),
     coalesce(p_favorites, '{}'::jsonb),
     now())
  on conflict (user_id) do update
    set watch_history = coalesce(excluded.watch_history, public.site_user_activity.watch_history),
        study_data    = coalesce(excluded.study_data, public.site_user_activity.study_data),
        favorites     = coalesce(excluded.favorites, public.site_user_activity.favorites),
        updated_at    = now();
end;
$$;

-- ----------------------------------------------------------------------------
-- 14. RPC: claim the one-shot "bot is back" notification
-- ----------------------------------------------------------------------------
drop function if exists public.claim_bot_comeback_notification();
create or replace function public.claim_bot_comeback_notification()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
begin
  select (value ->> 'claimed_at')::timestamptz
    into v_last
    from public.bot_settings
   where key = 'comeback_notification';

  -- Allow at most one comeback blast every 12 hours.
  if v_last is not null and v_last > now() - interval '12 hours' then
    return false;
  end if;

  insert into public.bot_settings (key, value, updated_at)
  values ('comeback_notification', jsonb_build_object('claimed_at', now()), now())
  on conflict (key) do update
    set value = jsonb_build_object('claimed_at', now()),
        updated_at = now();

  return true;
end;
$$;

-- ----------------------------------------------------------------------------
-- 15. RPC: mobile admin statistics
-- ----------------------------------------------------------------------------
drop function if exists public.tnc_mobile_admin_stats();
create or replace function public.tnc_mobile_admin_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'installs', (select count(*) from public.mobile_app_users),
    'opensToday', (
      select count(*) from public.mobile_app_events
      where event_type = 'open' and created_at >= date_trunc('day', now())
    ),
    'opensWeek', (
      select count(*) from public.mobile_app_events
      where event_type = 'open' and created_at >= now() - interval '7 days'
    ),
    'opensTotal', (
      select count(*) from public.mobile_app_events where event_type = 'open'
    ),
    'activeToday', (
      select count(distinct install_id) from public.mobile_app_events
      where event_type = 'open' and created_at >= date_trunc('day', now())
    ),
    'lessonsCompleted', (
      select count(*) from public.mobile_app_events where event_type = 'lesson_complete'
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 15b. Reconcile columns on pre-existing tables
--      Older deployments may lack newer columns; add them without data loss.
-- ----------------------------------------------------------------------------
alter table public.app_users          add column if not exists email         text;
alter table public.app_users          add column if not exists college       text;
alter table public.app_users          add column if not exists state         text;
alter table public.app_users          add column if not exists created_at    timestamptz default now();

alter table public.bot_users          add column if not exists last_name           text;
alter table public.bot_users          add column if not exists is_banned           boolean default false;
alter table public.bot_users          add column if not exists banned_at           timestamptz;
alter table public.bot_users          add column if not exists banned_reason       text;
alter table public.bot_users          add column if not exists first_seen          timestamptz default now();
alter table public.bot_users          add column if not exists last_seen           timestamptz default now();
alter table public.bot_users          add column if not exists total_study_seconds bigint default 0;

alter table public.site_access        add column if not exists display_name       text default '';
alter table public.site_access        add column if not exists avatar_url         text;
alter table public.site_access        add column if not exists status             text default 'pending';
alter table public.site_access        add column if not exists requested_at       timestamptz default now();
alter table public.site_access        add column if not exists approved_until     timestamptz;
alter table public.site_access        add column if not exists admin_notified_at  timestamptz;
alter table public.site_access        add column if not exists reviewed_at        timestamptz;
alter table public.site_access        add column if not exists reviewed_by        text;
alter table public.site_access        add column if not exists denial_reason      text;
alter table public.site_access        add column if not exists blocked_until      timestamptz;
alter table public.site_access        add column if not exists blocked_reason     text;
alter table public.site_access        add column if not exists status_before_block text;
alter table public.site_access        add column if not exists updated_at         timestamptz default now();

alter table public.site_admins        add column if not exists role       text default 'admin';
alter table public.site_admins        add column if not exists granted_by text;
alter table public.site_admins        add column if not exists granted_at timestamptz default now();

alter table public.site_user_activity add column if not exists watch_history jsonb default '{}'::jsonb;
alter table public.site_user_activity add column if not exists study_data    jsonb default '{}'::jsonb;
alter table public.site_user_activity add column if not exists favorites     jsonb default '{}'::jsonb;
alter table public.site_user_activity add column if not exists updated_at    timestamptz default now();

alter table public.mobile_app_users   add column if not exists blocked_at     timestamptz;
alter table public.mobile_app_users   add column if not exists blocked_reason text;

alter table public.broadcast_logs     add column if not exists media_url        text;
alter table public.broadcast_logs     add column if not exists media_type       text;
alter table public.broadcast_logs     add column if not exists total_recipients integer default 0;
alter table public.broadcast_logs     add column if not exists successful_sends integer default 0;
alter table public.broadcast_logs     add column if not exists failed_sends     integer default 0;
alter table public.broadcast_logs     add column if not exists created_at       timestamptz default now();

-- ----------------------------------------------------------------------------
-- 16. Lock everything down: server uses the service_role key only.
-- ----------------------------------------------------------------------------
alter table public.app_users            enable row level security;
alter table public.bot_users            enable row level security;
alter table public.broadcast_logs       enable row level security;
alter table public.bot_settings         enable row level security;
alter table public.mobile_app_users     enable row level security;
alter table public.mobile_app_events    enable row level security;
alter table public.site_access          enable row level security;
alter table public.site_admins          enable row level security;
alter table public.site_admin_audit     enable row level security;
alter table public.site_user_activity   enable row level security;
alter table public.study_sessions       enable row level security;
alter table public.tnc_shared_session   enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on public.study_leaderboard from anon, authenticated;

revoke all on function public.record_study_time(bigint, text, integer) from public, anon, authenticated;
revoke all on function public.record_website_study_time(text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.sync_site_user_activity(text, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.claim_bot_comeback_notification() from public, anon, authenticated;
revoke all on function public.tnc_mobile_admin_stats() from public, anon, authenticated;

grant execute on function public.record_study_time(bigint, text, integer) to service_role;
grant execute on function public.record_website_study_time(text, text, text, text, integer) to service_role;
grant execute on function public.sync_site_user_activity(text, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.claim_bot_comeback_notification() to service_role;
grant execute on function public.tnc_mobile_admin_stats() to service_role;

-- ----------------------------------------------------------------------------
-- 17. Seed the super admin (must match ADMIN_EMAIL in routes/site-access.ts)
-- ----------------------------------------------------------------------------
insert into public.site_admins (user_id, role)
select u.id::text, 'super_admin'
  from auth.users u
 where lower(u.email) = 'shashanksv2009@gmail.com'
on conflict (user_id) do update set role = 'super_admin';
