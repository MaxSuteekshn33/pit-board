-- Pit Board: schema, helper functions and Row Level Security.
-- "You raise it. We fix it. Everyone sees it."

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.severity as enum ('urgent', 'routine', 'policy');
create type public.issue_status as enum (
  'open', 'in_progress', 'resolved_pending_confirmation', 'closed', 'reopened', 'declined'
);
create type public.issue_event_type as enum (
  'created', 'assigned', 'status_change', 'comment', 'escalated',
  'reopened', 'confirmed', 'auto_closed', 'declined'
);
create type public.idea_status as enum (
  'collecting', 'under_review', 'accepted', 'in_progress', 'done', 'declined'
);

-- ---------------------------------------------------------------------------
-- Settings (readable by everyone, including the public scoreboard)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into public.settings (key, value) values
  ('ideas_threshold', '22'),            -- 10% of 215 students
  ('idea_decision_days', '30'),
  ('auto_close_hours', '48'),
  ('min_group_size_for_stats', '30'),
  ('daily_issue_limit', '10'),
  -- Keep in step with the ALLOWED_EMAIL_DOMAINS environment variable.
  ('allowed_email_domains', 'iift.edu');

create function public.setting_int(p_key text, p_default int)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from public.settings where key = p_key), p_default)
$$;

-- ---------------------------------------------------------------------------
-- Profiles and roles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  batch text check (batch in ('2025-27', '2026-28')),
  hostel text check (hostel in ('C wing', 'W wing', 'Girls'' hostel', 'Day scholar')),
  room text check (char_length(room) <= 20),
  phone text check (char_length(phone) <= 20),
  role text not null default 'student'
    check (role in ('student', 'owner', 'admin_counterpart', 'gensec', 'superadmin')),
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

create function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.is_gensec()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('gensec', 'superadmin'), false)
$$;

-- Council and staff: anyone who works issues.
create function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('owner', 'admin_counterpart', 'gensec', 'superadmin'), false)
$$;

-- Council members (owners) and GenSec: may decide ideas, cost proposals.
create function public.is_council()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('owner', 'gensec', 'superadmin'), false)
$$;

-- Who may see the reporter of an anonymous issue: owners and GenSec only.
create function public.can_see_reporters()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('owner', 'gensec', 'superadmin'), false)
$$;

-- Names only (no email/phone/room), for showing owners and idea authors.
create view public.people as
  select id, full_name, role from public.profiles;

-- ---------------------------------------------------------------------------
-- Categories and locations
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  owner_id uuid references public.profiles (id) on delete set null,
  admin_counterpart_id uuid references public.profiles (id) on delete set null,
  escalation_1_id uuid references public.profiles (id) on delete set null,
  escalation_2_label text not null default 'Assistant Registrar',
  escalation_3_label text not null default 'Head of Campus',
  active boolean not null default true,
  sort_order int not null default 0
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,30}$'),
  name text not null,
  building text,
  floor int,
  type text not null check (type in ('washroom', 'mess_counter', 'common_room', 'gym', 'other')),
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Issues
-- ---------------------------------------------------------------------------
create sequence public.issue_ref_seq;

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('PB-' || lpad(nextval('public.issue_ref_seq')::text, 4, '0')),
  title text not null check (char_length(title) between 4 and 140),
  description text not null default '' check (char_length(description) <= 4000),
  category_id uuid not null references public.categories (id),
  location_id uuid references public.locations (id),
  severity public.severity not null default 'routine',
  status public.issue_status not null default 'open',
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  is_anonymous boolean not null default false,
  photo_url text,
  source text not null default 'form' check (source in ('form', 'qr')),
  owner_id uuid references public.profiles (id) on delete set null,
  due_at timestamptz not null,            -- set by trigger from severity
  interim_due_at timestamptz,             -- policy issues: interim reply due in 5 days
  interim_replied_at timestamptz,
  interim_notified_at timestamptz,
  escalation_level int not null default 0 check (escalation_level between 0 and 3),
  resolution_note text,
  decline_reason text,
  resolved_at timestamptz,
  confirmed_at timestamptz,
  closed_at timestamptz,
  reopen_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index issues_status_idx on public.issues (status);
create index issues_reporter_idx on public.issues (reporter_id, created_at);
create index issues_owner_idx on public.issues (owner_id);
create index issues_location_idx on public.issues (location_id);
create index issues_created_idx on public.issues (created_at);

create table public.issue_events (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.issues (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type public.issue_event_type not null,
  message text,
  created_at timestamptz not null default now()
);
create index issue_events_issue_idx on public.issue_events (issue_id, created_at);

-- "+1" on an existing issue instead of filing a duplicate.
create table public.issue_supports (
  issue_id uuid not null references public.issues (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (issue_id, user_id)
);

create function public.sla_interval(p_severity public.severity)
returns interval language sql immutable as $$
  select case p_severity
    when 'urgent' then interval '24 hours'
    when 'routine' then interval '72 hours'
    else interval '14 days'
  end
$$;

-- Can the current user work this issue (owner, admin counterpart or GenSec)?
create function public.can_manage_issue(p_issue_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_gensec() or exists (
    select 1 from public.issues i
    join public.categories c on c.id = i.category_id
    where i.id = p_issue_id
      and auth.uid() in (i.owner_id, c.owner_id, c.admin_counterpart_id)
  )
$$;

-- ---------------------------------------------------------------------------
-- Location ratings (QR quick form)
-- ---------------------------------------------------------------------------
create table public.location_ratings (
  id bigint generated always as identity primary key,
  location_id uuid not null references public.locations (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  issue_id uuid references public.issues (id) on delete set null,
  rated_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  unique (location_id, user_id, rated_on)
);

-- ---------------------------------------------------------------------------
-- Ideas lane
-- ---------------------------------------------------------------------------
create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 140),
  problem text not null check (char_length(problem) between 1 and 2000),
  proposed_change text not null check (char_length(proposed_change) between 1 and 2000),
  who_benefits text not null check (char_length(who_benefits) between 1 and 1000),
  needs_money boolean not null default false,
  estimated_cost numeric(12, 2) check (estimated_cost >= 0),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status public.idea_status not null default 'collecting',
  vote_count int not null default 0,
  decision_note text,
  decision_due_at timestamptz,
  reached_threshold_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.idea_votes (
  idea_id uuid not null references public.ideas (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Campus Fund
-- ---------------------------------------------------------------------------
create table public.fund_rounds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  budget numeric(12, 2) not null default 100000 check (budget > 0),
  proposals_open_at timestamptz not null default now(),
  voting_opens_at timestamptz not null,
  voting_closes_at timestamptz not null,
  status text not null default 'active' check (status in ('draft', 'active', 'published')),
  created_at timestamptz not null default now(),
  check (proposals_open_at <= voting_opens_at and voting_opens_at < voting_closes_at)
);

create table public.fund_proposals (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.fund_rounds (id) on delete cascade,
  idea_id uuid references public.ideas (id) on delete set null,
  title text not null check (char_length(title) between 4 and 140),
  description text not null default '',
  cost numeric(12, 2) not null check (cost > 0),
  cost_verified_by uuid references public.profiles (id) on delete set null,
  approved_for_ballot boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (not approved_for_ballot or cost_verified_by is not null)
);

create table public.fund_ballots (
  round_id uuid not null references public.fund_rounds (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rankings jsonb not null,
  submitted_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create function public.fund_voting_open(p_round_id uuid, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.fund_rounds r
    where r.id = p_round_id and r.status = 'active'
      and p_now >= r.voting_opens_at and p_now < r.voting_closes_at
  )
$$;

-- ---------------------------------------------------------------------------
-- Notifications (in-app bell + email outbox)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  send_email boolean not null default false,
  emailed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_outbox_idx on public.notifications (created_at) where send_email and emailed_at is null;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.locations enable row level security;
alter table public.issues enable row level security;
alter table public.issue_events enable row level security;
alter table public.issue_supports enable row level security;
alter table public.location_ratings enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.fund_rounds enable row level security;
alter table public.fund_proposals enable row level security;
alter table public.fund_ballots enable row level security;
alter table public.notifications enable row level security;

-- settings
create policy settings_read on public.settings for select using (true);
create policy settings_write on public.settings for update to authenticated
  using (public.is_gensec()) with check (public.is_gensec());

-- profiles: own row; owners, counterparts and GenSec read all.
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy profiles_insert_self on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_gensec())
  with check (id = auth.uid() or public.is_gensec());

-- categories / locations: everyone signed in reads, GenSec writes.
create policy categories_read on public.categories for select to authenticated using (true);
create policy categories_write on public.categories for all to authenticated
  using (public.is_gensec()) with check (public.is_gensec());
create policy locations_read on public.locations for select to authenticated using (true);
create policy locations_write on public.locations for all to authenticated
  using (public.is_gensec()) with check (public.is_gensec());

-- issues: the base table exposes reporter_id, so only the reporter, owners and
-- GenSec can select rows from it. Everyone else reads through public_issues.
create policy issues_read on public.issues for select to authenticated
  using (reporter_id = auth.uid() or public.can_see_reporters());
create policy issues_insert_own on public.issues for insert to authenticated
  with check (reporter_id = auth.uid());
-- Which transitions each person may make is enforced by the issues_guard trigger.
create policy issues_update on public.issues for update to authenticated
  using (reporter_id = auth.uid() or public.can_manage_issue(id))
  with check (reporter_id = auth.uid() or public.can_manage_issue(id));

-- issue events: read through public_issue_events; written only by functions.
create policy issue_events_read on public.issue_events for select to authenticated
  using (public.can_see_reporters());

create policy issue_supports_read_own on public.issue_supports for select to authenticated
  using (user_id = auth.uid());
create policy issue_supports_insert_own on public.issue_supports for insert to authenticated
  with check (user_id = auth.uid());
create policy issue_supports_delete_own on public.issue_supports for delete to authenticated
  using (user_id = auth.uid());

-- location ratings: own rows only; aggregates come from security-definer functions.
create policy ratings_read_own on public.location_ratings for select to authenticated
  using (user_id = auth.uid() or public.is_gensec());
create policy ratings_insert_own on public.location_ratings for insert to authenticated
  with check (user_id = auth.uid());

-- ideas
create policy ideas_read on public.ideas for select to authenticated using (true);
create policy ideas_insert_own on public.ideas for insert to authenticated
  with check (author_id = auth.uid());
create policy ideas_council_update on public.ideas for update to authenticated
  using (public.is_council()) with check (public.is_council());

-- idea votes: one per user per idea (primary key); vote only while the idea is open.
create policy idea_votes_read_own on public.idea_votes for select to authenticated
  using (user_id = auth.uid());
create policy idea_votes_insert_own on public.idea_votes for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.ideas i where i.id = idea_id and i.status in ('collecting', 'under_review'))
  );
create policy idea_votes_delete_own on public.idea_votes for delete to authenticated
  using (
    user_id = auth.uid()
    and exists (select 1 from public.ideas i where i.id = idea_id and i.status = 'collecting')
  );

-- fund rounds / proposals
create policy fund_rounds_read on public.fund_rounds for select to authenticated
  using (status <> 'draft' or public.is_gensec());
create policy fund_rounds_write on public.fund_rounds for all to authenticated
  using (public.is_gensec()) with check (public.is_gensec());
create policy fund_proposals_read on public.fund_proposals for select to authenticated using (true);
create policy fund_proposals_write on public.fund_proposals for all to authenticated
  using (public.is_council()) with check (public.is_council());

-- fund ballots: own ballot only, and only while voting is open. Nobody reads
-- anyone else's ballot; results come from fund_results() (security definer).
create policy fund_ballots_read_own on public.fund_ballots for select to authenticated
  using (user_id = auth.uid());
create policy fund_ballots_insert_own on public.fund_ballots for insert to authenticated
  with check (user_id = auth.uid() and public.fund_voting_open(round_id));
create policy fund_ballots_update_own on public.fund_ballots for update to authenticated
  using (user_id = auth.uid() and public.fund_voting_open(round_id))
  with check (user_id = auth.uid() and public.fund_voting_open(round_id));

-- notifications: own only; users may only flip read_at.
create policy notifications_read_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Grants (tighten Supabase's broad defaults)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.settings to anon;

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke insert, update, delete on public.issue_events from authenticated;
revoke update, delete on public.location_ratings from authenticated;
revoke delete on public.issues, public.ideas, public.fund_ballots from authenticated;
-- Roles change only through set_user_role(); users edit their own details.
revoke update on public.profiles from authenticated;
grant update (full_name, batch, hostel, room, phone, onboarded_at) on public.profiles to authenticated;

grant select on public.people to authenticated;
