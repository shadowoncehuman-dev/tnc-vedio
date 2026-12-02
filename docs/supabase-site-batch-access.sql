-- Per-batch access control for TNC Nursing site users.
-- Safe to run more than once.
--
-- Semantics:
--   0 rows for a user  -> all batches (default, full access)
--   1+ rows for a user -> restricted to those course/batch row_ids
--
-- Existing approved users are unaffected because they have no rows here.

create table if not exists public.site_access_batches (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  course_row_id  text not null,
  course_name    text not null default '',
  granted_at     timestamptz not null default now(),
  granted_by     text,
  unique (user_id, course_row_id)
);

create index if not exists site_access_batches_user_idx
  on public.site_access_batches (user_id);

create index if not exists site_access_batches_course_idx
  on public.site_access_batches (course_row_id);

alter table public.site_access_batches enable row level security;

-- Server-only table: the API reaches it with the service-role key.
revoke all on table public.site_access_batches from anon, authenticated;
grant all on table public.site_access_batches to service_role;

comment on table public.site_access_batches is
  'Admin-granted batch restrictions. Zero rows = all batches allowed; otherwise the user may access only the listed course row_ids.';
