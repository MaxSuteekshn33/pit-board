-- Pit Board: triggers, issue lifecycle, escalation, ideas, Campus Fund,
-- scoreboard and monthly report.

-- ---------------------------------------------------------------------------
-- Notifications helpers (not callable by clients)
-- ---------------------------------------------------------------------------
create function public.notify(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_link text, p_email boolean default false
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user_id is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, link, send_email)
  values (p_user_id, p_kind, p_title, p_body, p_link, p_email);
end $$;

create function public.notify_gensec(
  p_kind text, p_title text, p_body text, p_link text, p_email boolean default true
) returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.profiles where role in ('gensec', 'superadmin') loop
    perform public.notify(r.id, p_kind, p_title, p_body, p_link, p_email);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Auth: college email domain lock (layer 3 of 3) and profile creation
-- ---------------------------------------------------------------------------
create function public.email_domain_allowed(p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    lower(substring(trim(p_email) from '@([^@]+)$')) = any (
      select lower(trim(d))
      from unnest(string_to_array((select value from public.settings where key = 'allowed_email_domains'), ',')) d
      where trim(d) <> ''
    ), false)
$$;

create function public.enforce_allowed_email_domain()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or not public.email_domain_allowed(new.email) then
    raise exception 'Please use your IIFT email address.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger enforce_allowed_email_domain
  before insert or update of email on auth.users
  for each row execute function public.enforce_allowed_email_domain();

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id, lower(new.email),
    nullif(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only GenSec / superadmin change roles; only a superadmin grants or removes superadmin.
create function public.set_user_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if not public.is_gensec() then
    raise exception 'Only the GenSec can change roles.' using errcode = '42501';
  end if;
  if p_role not in ('student', 'owner', 'admin_counterpart', 'gensec', 'superadmin') then
    raise exception 'Unknown role %', p_role;
  end if;
  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then raise exception 'User not found'; end if;
  if (p_role = 'superadmin' or v_old = 'superadmin') and public.my_role() <> 'superadmin' then
    raise exception 'Only a superadmin can grant or remove superadmin.' using errcode = '42501';
  end if;
  if v_old = 'superadmin' and p_role <> 'superadmin'
     and (select count(*) from public.profiles where role = 'superadmin') <= 1 then
    raise exception 'There must be at least one superadmin.';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
end $$;

-- ---------------------------------------------------------------------------
-- Issues: insert
-- ---------------------------------------------------------------------------
create function public.issues_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cat public.categories;
  v_count int;
  v_limit int;
begin
  select * into v_cat from public.categories where id = new.category_id;
  if not found or not v_cat.active then
    raise exception 'Please choose an active category.';
  end if;

  if v_uid is not null then
    -- Students cannot set lifecycle fields themselves.
    if new.reporter_id is distinct from v_uid then
      raise exception 'You can only raise issues as yourself.' using errcode = '42501';
    end if;
    v_limit := public.setting_int('daily_issue_limit', 10);
    select count(*) into v_count from public.issues
      where reporter_id = v_uid and created_at > now() - interval '24 hours';
    if v_count >= v_limit then
      raise exception 'Daily limit reached: you can raise up to % issues in 24 hours.', v_limit
        using errcode = 'P0001';
    end if;
    new.status := 'open';
    new.created_at := now();
    new.due_at := null;
    new.escalation_level := 0;
    new.resolved_at := null; new.confirmed_at := null; new.closed_at := null;
    new.reopen_count := 0; new.resolution_note := null; new.decline_reason := null;
    new.interim_replied_at := null; new.interim_notified_at := null;
  end if;

  new.owner_id := coalesce(case when v_uid is null then new.owner_id end, v_cat.owner_id);
  new.due_at := coalesce(new.due_at, new.created_at + public.sla_interval(new.severity));
  new.interim_due_at := case when new.severity = 'policy'
    then coalesce(case when v_uid is null then new.interim_due_at end, new.created_at + interval '5 days') end;
  new.updated_at := new.created_at;
  return new;
end $$;

create trigger issues_before_insert before insert on public.issues
  for each row execute function public.issues_before_insert();

create function public.issues_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner text; v_cat public.categories;
begin
  select * into v_cat from public.categories where id = new.category_id;
  insert into public.issue_events (issue_id, actor_id, type, message, created_at)
    values (new.id, new.reporter_id, 'created', null, new.created_at);
  if new.owner_id is not null then
    select full_name into v_owner from public.profiles where id = new.owner_id;
    insert into public.issue_events (issue_id, actor_id, type, message, created_at)
      values (new.id, null, 'assigned', 'Owner: ' || coalesce(v_owner, 'council member'), new.created_at);
    perform public.notify(new.owner_id, 'issue_new', 'New issue ' || new.ref || ': ' || new.title,
      'Deadline ' || to_char(new.due_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST.',
      '/issues/' || new.ref, true);
  end if;
  if v_cat.admin_counterpart_id is not null and v_cat.admin_counterpart_id is distinct from new.owner_id then
    perform public.notify(v_cat.admin_counterpart_id, 'issue_new', 'New issue ' || new.ref || ': ' || new.title,
      null, '/issues/' || new.ref, false);
  end if;
  return null;
end $$;

create trigger issues_after_insert after insert on public.issues
  for each row execute function public.issues_after_insert();

-- ---------------------------------------------------------------------------
-- Issues: update guard. Enforces who may make which transition and writes
-- the timeline event for every change made by a person.
-- ---------------------------------------------------------------------------
create function public.issues_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cat public.categories;
  v_gensec boolean;
  v_owner boolean;
  v_counterpart boolean;
  v_reporter boolean;
  v_name text;
begin
  new.updated_at := now();
  if v_uid is null then
    return new;  -- system jobs (escalation, auto-close) and the service role
  end if;

  select * into v_cat from public.categories where id = old.category_id;
  v_gensec := public.is_gensec();
  v_owner := v_gensec or v_uid = old.owner_id or v_uid = v_cat.owner_id;
  v_counterpart := v_uid = v_cat.admin_counterpart_id;
  v_reporter := v_uid = old.reporter_id;

  -- Fields nobody edits directly.
  if (new.id, new.ref, new.reporter_id, new.created_at, new.is_anonymous, new.source,
      new.title, new.description, new.photo_url, new.location_id)
     is distinct from
     (old.id, old.ref, old.reporter_id, old.created_at, old.is_anonymous, old.source,
      old.title, old.description, old.photo_url, old.location_id) then
    raise exception 'These details cannot be changed after the issue is raised.' using errcode = '42501';
  end if;

  -- Lifecycle bookkeeping is managed here, not by the client.
  if (new.due_at, new.interim_due_at, new.interim_notified_at,
      new.escalation_level, new.resolved_at, new.confirmed_at, new.closed_at, new.reopen_count)
     is distinct from
     (old.due_at, old.interim_due_at, old.interim_notified_at,
      old.escalation_level, old.resolved_at, old.confirmed_at, old.closed_at, old.reopen_count) then
    raise exception 'Deadlines and timestamps are set automatically.' using errcode = '42501';
  end if;
  -- The first staff comment records the interim reply (set by issue_comment).
  if new.interim_replied_at is distinct from old.interim_replied_at
     and not (old.interim_replied_at is null and (v_owner or v_counterpart)) then
    raise exception 'Deadlines and timestamps are set automatically.' using errcode = '42501';
  end if;

  -- Reassignment (category / owner / severity): GenSec only.
  if (new.category_id, new.owner_id, new.severity) is distinct from (old.category_id, old.owner_id, old.severity) then
    if not v_gensec then
      raise exception 'Only the GenSec can reassign an issue.' using errcode = '42501';
    end if;
    if new.category_id is distinct from old.category_id and new.owner_id is not distinct from old.owner_id then
      select owner_id into new.owner_id from public.categories where id = new.category_id;
    end if;
    if new.severity is distinct from old.severity then
      new.due_at := now() + public.sla_interval(new.severity);
      new.escalation_level := 0;
      new.interim_due_at := case when new.severity = 'policy' then now() + interval '5 days' end;
    end if;
    if new.owner_id is distinct from old.owner_id then
      select full_name into v_name from public.profiles where id = new.owner_id;
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'assigned', 'Reassigned to ' || coalesce(v_name, 'no owner'));
      perform public.notify(new.owner_id, 'issue_assigned', 'Assigned to you: ' || new.ref || ' ' || new.title,
        null, '/issues/' || new.ref, true);
    end if;
  end if;

  if new.resolution_note is distinct from old.resolution_note and new.status <> 'resolved_pending_confirmation' then
    raise exception 'A resolution note is added when resolving.';
  end if;
  if new.decline_reason is distinct from old.decline_reason and new.status <> 'declined' then
    raise exception 'A decline reason is added when declining.';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  case new.status
    when 'in_progress' then
      if old.status not in ('open', 'reopened') or not (v_owner or v_counterpart) then
        raise exception 'Only the owner or admin counterpart can start work on an open issue.' using errcode = '42501';
      end if;
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'status_change', 'Work started');

    when 'resolved_pending_confirmation' then
      if old.status not in ('open', 'in_progress', 'reopened') or not v_owner then
        raise exception 'Only the owner can mark an issue resolved.' using errcode = '42501';
      end if;
      new.resolved_at := now();
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'status_change', coalesce('Marked fixed: ' || nullif(trim(new.resolution_note), ''), 'Marked fixed'));
      perform public.notify(old.reporter_id, 'issue_resolved', 'Was this fixed? ' || new.ref || ': ' || new.title,
        'Please confirm the fix, or tell us it is still a problem. It closes automatically in '
          || public.setting_int('auto_close_hours', 48) || ' hours.',
        '/issues/' || new.ref || '?confirm=1', true);

    when 'closed' then
      if old.status <> 'resolved_pending_confirmation' or not v_reporter then
        raise exception 'Only the student who raised the issue can confirm the fix.' using errcode = '42501';
      end if;
      new.confirmed_at := now();
      new.closed_at := now();
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'confirmed', 'Reporter confirmed the fix');

    when 'reopened' then
      if old.status <> 'resolved_pending_confirmation' or not v_reporter then
        raise exception 'Only the student who raised the issue can reopen it.' using errcode = '42501';
      end if;
      new.reopen_count := old.reopen_count + 1;
      new.due_at := now() + public.sla_interval(new.severity);
      new.escalation_level := 0;
      new.resolved_at := null;
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'reopened', 'Still a problem. New deadline '
          || to_char(new.due_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST');
      perform public.notify(new.owner_id, 'issue_reopened', 'Reopened: ' || new.ref || ' ' || new.title,
        'The student says it is still a problem.', '/issues/' || new.ref, true);

    when 'declined' then
      if old.status not in ('open', 'in_progress', 'reopened') or not v_owner then
        raise exception 'Only the owner can decline an issue.' using errcode = '42501';
      end if;
      if char_length(trim(coalesce(new.decline_reason, ''))) < 10 then
        raise exception 'Please give a written reason (at least 10 characters) for declining.';
      end if;
      new.closed_at := now();
      insert into public.issue_events (issue_id, actor_id, type, message)
        values (new.id, v_uid, 'declined', new.decline_reason);
      perform public.notify(old.reporter_id, 'issue_declined', 'We couldn''t fix ' || new.ref || ': ' || new.title,
        new.decline_reason, '/issues/' || new.ref, true);

    else
      raise exception 'That status change is not allowed.' using errcode = '42501';
  end case;

  return new;
end $$;

create trigger issues_guard before update on public.issues
  for each row execute function public.issues_guard();

-- One entry point for status changes from the app. Runs as definer so admin
-- counterparts (who cannot read the base table) can act; issues_guard still
-- checks that the caller is allowed to make the transition.
create function public.issue_transition(p_issue_id uuid, p_status public.issue_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  update public.issues
     set status = p_status,
         resolution_note = case when p_status = 'resolved_pending_confirmation' then nullif(trim(p_note), '') else resolution_note end,
         decline_reason = case when p_status = 'declined' then p_note else decline_reason end
   where id = p_issue_id;
  if not found then raise exception 'Issue not found'; end if;
  -- A reopen reason from the student goes on the timeline as a comment.
  if p_status = 'reopened' and nullif(trim(p_note), '') is not null then
    insert into public.issue_events (issue_id, actor_id, type, message)
      values (p_issue_id, auth.uid(), 'comment', trim(p_note));
  end if;
end $$;

create function public.issue_comment(p_issue_id uuid, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_issue public.issues; v_staff boolean;
begin
  if v_uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_message, ''))) = 0 then raise exception 'Write a comment first.'; end if;
  select * into v_issue from public.issues where id = p_issue_id;
  if not found then raise exception 'Issue not found'; end if;
  v_staff := public.can_manage_issue(p_issue_id);
  if not (v_staff or v_uid = v_issue.reporter_id) then
    raise exception 'Only the reporter and the people working on this issue can comment.' using errcode = '42501';
  end if;
  insert into public.issue_events (issue_id, actor_id, type, message)
    values (p_issue_id, v_uid, 'comment', left(trim(p_message), 2000));
  if v_staff and v_uid <> v_issue.reporter_id then
    update public.issues set interim_replied_at = coalesce(interim_replied_at, now()) where id = p_issue_id;
    perform public.notify(v_issue.reporter_id, 'issue_comment', 'Update on ' || v_issue.ref || ': ' || v_issue.title,
      left(trim(p_message), 200), '/issues/' || v_issue.ref, false);
  elsif v_issue.owner_id is not null then
    perform public.notify(v_issue.owner_id, 'issue_comment', 'Reporter commented on ' || v_issue.ref,
      left(trim(p_message), 200), '/issues/' || v_issue.ref, false);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Public views (reporter hidden for anonymous issues)
-- ---------------------------------------------------------------------------
create view public.public_issues with (security_barrier = true) as
select
  i.id, i.ref, i.title, i.description,
  i.category_id, c.name as category_name, c.admin_counterpart_id, c.owner_id as category_owner_id,
  i.location_id, l.code as location_code, l.name as location_name,
  i.severity, i.status, i.is_anonymous, i.source,
  case when not i.is_anonymous or i.reporter_id = auth.uid() or public.can_see_reporters()
       then i.reporter_id end as reporter_id,
  case when not i.is_anonymous or i.reporter_id = auth.uid() or public.can_see_reporters()
       then rp.full_name else 'Anonymous student' end as reporter_name,
  (i.reporter_id = auth.uid()) as is_mine,
  i.photo_url, i.owner_id, op.full_name as owner_name,
  i.due_at, i.interim_due_at, i.interim_replied_at, i.escalation_level,
  i.resolution_note, i.decline_reason,
  i.resolved_at, i.confirmed_at, i.closed_at, i.reopen_count, i.created_at, i.updated_at,
  (i.status in ('open', 'in_progress', 'reopened') and i.due_at < now()) as is_overdue,
  (i.severity = 'policy' and i.status in ('open', 'in_progress', 'reopened')
     and i.interim_replied_at is null and i.interim_due_at < now()) as interim_overdue,
  (select count(*) from public.issue_supports s where s.issue_id = i.id)::int as support_count
from public.issues i
join public.categories c on c.id = i.category_id
left join public.locations l on l.id = i.location_id
left join public.profiles rp on rp.id = i.reporter_id
left join public.profiles op on op.id = i.owner_id
where auth.uid() is not null;

create view public.public_issue_events with (security_barrier = true) as
select
  e.id, e.issue_id, e.type, e.message, e.created_at,
  case when i.is_anonymous and e.actor_id = i.reporter_id
            and not (i.reporter_id = auth.uid() or public.can_see_reporters())
       then null else e.actor_id end as actor_id,
  case when e.actor_id is null then 'Pit Board'
       when i.is_anonymous and e.actor_id = i.reporter_id
            and not (i.reporter_id = auth.uid() or public.can_see_reporters())
       then 'Anonymous student' else p.full_name end as actor_name
from public.issue_events e
join public.issues i on i.id = e.issue_id
left join public.profiles p on p.id = e.actor_id
where auth.uid() is not null;

revoke all on public.public_issues, public.public_issue_events from anon;
grant select on public.public_issues, public.public_issue_events to authenticated;

-- Similar open issues for the duplicate check while typing a title.
create function public.similar_open_issues(p_title text, p_location_id uuid default null, p_category_id uuid default null)
returns table (id uuid, ref text, title text, status public.issue_status, location_name text, support_count int)
language sql stable security invoker set search_path = public as $$
  with words as (
    select distinct w from regexp_split_to_table(lower(coalesce(p_title, '')), '[^a-z0-9]+') w
    where char_length(w) >= 4
  )
  select pi.id, pi.ref, pi.title, pi.status, pi.location_name, pi.support_count
  from public.public_issues pi
  join words on pi.title ilike '%' || words.w || '%'
  where pi.status in ('open', 'in_progress', 'reopened', 'resolved_pending_confirmation')
    and (
      (p_location_id is not null and pi.location_id = p_location_id)
      or (p_location_id is null and p_category_id is not null and pi.category_id = p_category_id)
      or (p_location_id is null and p_category_id is null)
    )
  group by pi.id, pi.ref, pi.title, pi.status, pi.location_name, pi.support_count, pi.created_at
  order by count(*) desc, pi.created_at desc
  limit 5
$$;

-- ---------------------------------------------------------------------------
-- Scheduled job: escalation, auto-close, interim reply flags.
-- Run every 15 minutes by pg_cron (see 0004_cron.sql). p_now is for tests.
-- ---------------------------------------------------------------------------
create function public.escalation_target(p_severity public.severity, p_due_at timestamptz, p_now timestamptz)
returns int language sql immutable as $$
  select case
    when p_now <= p_due_at then 0
    when p_now <= p_due_at + case when p_severity = 'urgent' then interval '24 hours' else interval '72 hours' end then 1
    when p_now <= p_due_at + case when p_severity = 'urgent' then interval '24 hours' else interval '72 hours' end
                  + interval '48 hours' then 2
    else 3
  end
$$;

create function public.run_sla_jobs(p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_target int;
  v_level int;
  v_msg text;
  v_escalated int := 0;
  v_closed int := 0;
  v_interim int := 0;
  v_auto_close interval := make_interval(hours => public.setting_int('auto_close_hours', 48));
begin
  -- 1. Escalation
  for r in
    select i.*, c.escalation_1_id, c.escalation_2_label, c.escalation_3_label
    from public.issues i join public.categories c on c.id = i.category_id
    where i.status in ('open', 'in_progress', 'reopened') and i.due_at < p_now
    for update of i
  loop
    v_target := public.escalation_target(r.severity, r.due_at, p_now);
    v_level := r.escalation_level;
    continue when v_target <= v_level;
    while v_level < v_target loop
      v_level := v_level + 1;
      v_msg := case v_level
        when 1 then 'Overdue: deadline passed. GenSec notified.'
        when 2 then 'Escalated to ' || r.escalation_2_label
        else 'Escalated to ' || r.escalation_3_label end;
      insert into public.issue_events (issue_id, actor_id, type, message, created_at)
        values (r.id, null, 'escalated', v_msg, p_now);
      perform public.notify_gensec('issue_escalated', r.ref || ' ' || v_msg, r.title, '/issues/' || r.ref, true);
      if r.escalation_1_id is not null
         and not exists (select 1 from public.profiles where id = r.escalation_1_id and role in ('gensec', 'superadmin')) then
        perform public.notify(r.escalation_1_id, 'issue_escalated', r.ref || ' ' || v_msg, r.title, '/issues/' || r.ref, true);
      end if;
      if v_level = 1 then
        perform public.notify(r.owner_id, 'issue_overdue', 'Overdue: ' || r.ref || ' ' || r.title,
          'The deadline has passed and the GenSec has been notified.', '/issues/' || r.ref, true);
      end if;
    end loop;
    update public.issues set escalation_level = v_level where id = r.id;
    v_escalated := v_escalated + 1;
  end loop;

  -- 2. Auto-close fixes the reporter did not answer.
  for r in
    select * from public.issues
    where status = 'resolved_pending_confirmation' and resolved_at + v_auto_close <= p_now
    for update
  loop
    update public.issues set status = 'closed', closed_at = p_now where id = r.id;
    insert into public.issue_events (issue_id, actor_id, type, message, created_at)
      values (r.id, null, 'auto_closed',
        'Closed automatically: no reply within ' || extract(epoch from v_auto_close)::int / 3600 || ' hours', p_now);
    v_closed := v_closed + 1;
  end loop;

  -- 3. Policy issues with no interim reply.
  for r in
    select * from public.issues
    where severity = 'policy' and status in ('open', 'in_progress', 'reopened')
      and interim_replied_at is null and interim_notified_at is null and interim_due_at < p_now
    for update
  loop
    update public.issues set interim_notified_at = p_now where id = r.id;
    perform public.notify(r.owner_id, 'interim_overdue', 'Interim reply overdue: ' || r.ref,
      r.title, '/issues/' || r.ref, true);
    perform public.notify_gensec('interim_overdue', 'Interim reply overdue: ' || r.ref, r.title, '/issues/' || r.ref, false);
    v_interim := v_interim + 1;
  end loop;

  return jsonb_build_object('escalated', v_escalated, 'auto_closed', v_closed, 'interim_flagged', v_interim);
end $$;

-- ---------------------------------------------------------------------------
-- Ideas lane
-- ---------------------------------------------------------------------------
create function public.ideas_before_insert()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then
    new.status := 'collecting';
    new.vote_count := 0;
    new.decision_note := null; new.decision_due_at := null;
    new.reached_threshold_at := null; new.decided_at := null;
    new.created_at := now();
  end if;
  if not new.needs_money then new.estimated_cost := null; end if;
  return new;
end $$;

create trigger ideas_before_insert before insert on public.ideas
  for each row execute function public.ideas_before_insert();

create function public.idea_votes_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_idea public.ideas; v_threshold int := public.setting_int('ideas_threshold', 22);
begin
  if tg_op = 'INSERT' then
    update public.ideas set vote_count = vote_count + 1 where id = new.idea_id returning * into v_idea;
    if v_idea.status = 'collecting' and v_idea.vote_count >= v_threshold then
      update public.ideas
         set status = 'under_review',
             reached_threshold_at = now(),
             decision_due_at = now() + make_interval(days => public.setting_int('idea_decision_days', 30))
       where id = v_idea.id;
      perform public.notify_gensec('idea_threshold', 'Idea reached ' || v_threshold || ' votes: ' || v_idea.title,
        'The council must post a decision within ' || public.setting_int('idea_decision_days', 30) || ' days.',
        '/ideas/' || v_idea.id, true);
      perform public.notify(v_idea.author_id, 'idea_threshold', 'Your idea is under council review',
        v_idea.title, '/ideas/' || v_idea.id, true);
    end if;
  else
    update public.ideas set vote_count = greatest(vote_count - 1, 0) where id = old.idea_id;
  end if;
  return null;
end $$;

create trigger idea_votes_after_change after insert or delete on public.idea_votes
  for each row execute function public.idea_votes_after_change();

create function public.decide_idea(p_idea_id uuid, p_status public.idea_status, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_idea public.ideas; r record;
begin
  if not public.is_council() then
    raise exception 'Only the council can decide ideas.' using errcode = '42501';
  end if;
  if p_status not in ('accepted', 'in_progress', 'done', 'declined') then
    raise exception 'Choose accepted, in progress, done or declined.';
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 10 then
    raise exception 'Please write a decision note (at least 10 characters).';
  end if;
  update public.ideas
     set status = p_status, decision_note = trim(p_note), decided_at = coalesce(decided_at, now())
   where id = p_idea_id returning * into v_idea;
  if not found then raise exception 'Idea not found'; end if;
  perform public.notify(v_idea.author_id, 'idea_decision', 'Decision on your idea: ' || v_idea.title,
    initcap(replace(p_status::text, '_', ' ')) || '. ' || trim(p_note), '/ideas/' || v_idea.id, true);
  for r in select user_id from public.idea_votes where idea_id = p_idea_id and user_id <> v_idea.author_id loop
    perform public.notify(r.user_id, 'idea_decision', 'Decision on an idea you backed: ' || v_idea.title,
      initcap(replace(p_status::text, '_', ' ')) || '. ' || trim(p_note), '/ideas/' || v_idea.id, false);
  end loop;
end $$;

create function public.send_idea_to_fund(p_idea_id uuid, p_round_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_idea public.ideas; v_id uuid;
begin
  if not public.is_council() then
    raise exception 'Only the council can add Campus Fund proposals.' using errcode = '42501';
  end if;
  select * into v_idea from public.ideas where id = p_idea_id;
  if not found then raise exception 'Idea not found'; end if;
  if not v_idea.needs_money or coalesce(v_idea.estimated_cost, 0) <= 0 then
    raise exception 'This idea has no estimated cost.';
  end if;
  if exists (select 1 from public.fund_proposals where idea_id = p_idea_id and round_id = p_round_id) then
    raise exception 'Already sent to this round.';
  end if;
  insert into public.fund_proposals (round_id, idea_id, title, description, cost, created_by)
    values (p_round_id, p_idea_id, v_idea.title,
            v_idea.proposed_change || E'\n\nWho benefits: ' || v_idea.who_benefits,
            v_idea.estimated_cost, auth.uid())
    returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Campus Fund
-- ---------------------------------------------------------------------------
create function public.fund_proposals_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if exists (select 1 from public.fund_rounds r where r.id = new.round_id and now() >= r.voting_opens_at)
     and (tg_op = 'INSERT' or (new.cost, new.approved_for_ballot, new.title) is distinct from (old.cost, old.approved_for_ballot, old.title)) then
    raise exception 'The ballot is fixed once voting opens.';
  end if;
  if tg_op = 'UPDATE' and new.cost is distinct from old.cost then
    new.cost_verified_by := null;
    new.approved_for_ballot := false;
  end if;
  return new;
end $$;

create trigger fund_proposals_guard before insert or update on public.fund_proposals
  for each row execute function public.fund_proposals_guard();

create function public.fund_ballots_validate()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_expected uuid[]; v_given uuid[];
begin
  if jsonb_typeof(new.rankings) <> 'array' then
    raise exception 'Rankings must be a list of proposals.';
  end if;
  select coalesce(array_agg(id order by id), '{}') into v_expected
    from public.fund_proposals where round_id = new.round_id and approved_for_ballot;
  select coalesce(array_agg(x::uuid order by x::uuid), '{}') into v_given
    from jsonb_array_elements_text(new.rankings) x;
  if v_given is distinct from v_expected then
    raise exception 'Please rank every proposal on the ballot exactly once.';
  end if;
  new.submitted_at := now();
  return new;
end $$;

create trigger fund_ballots_validate before insert or update on public.fund_ballots
  for each row execute function public.fund_ballots_validate();

-- Borda count + greedy allocation: fund in order of points, skipping any
-- proposal that no longer fits the remaining budget.
create function public.fund_results(p_round_id uuid)
returns table (proposal_id uuid, title text, cost numeric, points bigint, rank int, funded boolean, budget_left numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_round public.fund_rounds;
  v_remaining numeric;
  v_rank int := 0;
  r record;
begin
  select * into v_round from public.fund_rounds where id = p_round_id;
  if not found then raise exception 'Round not found'; end if;
  if now() < v_round.voting_closes_at and not public.is_gensec() then
    raise exception 'Results are published after voting closes.';
  end if;
  v_remaining := v_round.budget;
  for r in
    with props as (
      select p.id, p.title, p.cost from public.fund_proposals p
      where p.round_id = p_round_id and p.approved_for_ballot
    ),
    n as (select count(*) as n from props),
    pts as (
      select (e.value)::uuid as pid, (select n from n) - (e.ord - 1) as pts
      from public.fund_ballots b,
           jsonb_array_elements_text(b.rankings) with ordinality as e(value, ord)
      where b.round_id = p_round_id
    )
    select p.id, p.title, p.cost, coalesce(sum(pts.pts), 0)::bigint as points
    from props p left join pts on pts.pid = p.id
    group by p.id, p.title, p.cost
    order by points desc, p.cost asc, p.title asc
  loop
    v_rank := v_rank + 1;
    proposal_id := r.id; title := r.title; cost := r.cost; points := r.points; rank := v_rank;
    funded := r.cost <= v_remaining;
    if funded then v_remaining := v_remaining - r.cost; end if;
    budget_left := v_remaining;
    return next;
  end loop;
end $$;

create function public.fund_turnout(p_round_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ballots', (select count(*) from public.fund_ballots where round_id = p_round_id),
    'registered', (select count(*) from public.profiles),
    'turnout_pct', round(100.0 * (select count(*) from public.fund_ballots where round_id = p_round_id)
                     / nullif((select count(*) from public.profiles), 0), 1)
  )
$$;

-- GenSec announcements: voting open / results published (bell + email).
create function public.announce_fund_round(p_round_id uuid, p_kind text)
returns int language plpgsql security definer set search_path = public as $$
declare v_round public.fund_rounds; r record; v_n int := 0;
begin
  if not public.is_gensec() then raise exception 'Only the GenSec can announce.' using errcode = '42501'; end if;
  select * into v_round from public.fund_rounds where id = p_round_id;
  if not found then raise exception 'Round not found'; end if;
  if p_kind = 'voting_open' then
    if not public.fund_voting_open(p_round_id) then raise exception 'Voting is not open yet.'; end if;
  elsif p_kind = 'results' then
    if now() < v_round.voting_closes_at then raise exception 'Voting has not closed yet.'; end if;
    update public.fund_rounds set status = 'published' where id = p_round_id;
  else
    raise exception 'Unknown announcement';
  end if;
  for r in select id from public.profiles loop
    perform public.notify(r.id, 'fund_' || p_kind,
      case when p_kind = 'voting_open' then 'Campus Fund voting is open: ' || v_round.name
           else 'Campus Fund results: ' || v_round.name end,
      case when p_kind = 'voting_open'
           then 'Rank the proposals before ' || to_char(v_round.voting_closes_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST.'
           else 'See which proposals were funded.' end,
      '/fund/' || p_round_id, true);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------------
-- Statistics, scoreboard and monthly report (aggregates only, never names)
-- ---------------------------------------------------------------------------
create function public.issue_stats(p_from timestamptz, p_to timestamptz, p_category_id uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with scope as (
    select * from public.issues where p_category_id is null or category_id = p_category_id
  ),
  closed as (
    select * from scope where status = 'closed' and closed_at >= p_from and closed_at < p_to
  )
  select jsonb_build_object(
    'raised', (select count(*) from scope where created_at >= p_from and created_at < p_to),
    'closed', (select count(*) from closed),
    'declined', (select count(*) from scope where status = 'declined' and closed_at >= p_from and closed_at < p_to),
    'within_deadline_pct', (select round(100.0 * count(*) filter (where coalesce(resolved_at, closed_at) <= due_at)
                                  / nullif(count(*), 0), 0) from closed),
    'median_hours_to_close', (select round((percentile_cont(0.5) within group (
                                  order by extract(epoch from coalesce(resolved_at, closed_at) - created_at) / 3600.0))::numeric, 1)
                              from closed),
    'reopen_rate_pct', (select round(100.0 * count(*) filter (where reopen_count > 0) / nullif(count(*), 0), 0) from closed),
    'overdue_now', (select count(*) from scope where status in ('open', 'in_progress', 'reopened') and due_at < now())
  )
$$;

create function public.month_bounds(p_month date, out p_from timestamptz, out p_to timestamptz)
language sql immutable as $$
  select (date_trunc('month', p_month::timestamp) at time zone 'Asia/Kolkata'),
         ((date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'Asia/Kolkata')
$$;

create function public.location_rating_stats(p_days int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  with agg as (
    select l.id, l.code, l.name, l.type, count(r.id) as n, avg(r.rating) as avg_rating
    from public.locations l
    left join public.location_ratings r on r.location_id = l.id and r.created_at >= now() - make_interval(days => p_days)
    where l.active
    group by l.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', code, 'name', name, 'type', type, 'responses', n,
    'average', case when n >= public.setting_int('min_group_size_for_stats', 30) then round(avg_rating, 2) end
  ) order by name), '[]'::jsonb) from agg
$$;

create function public.you_said_we_did(p_from timestamptz, p_to timestamptz, p_limit int default 10)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'we_did', coalesce((select jsonb_agg(x) from (
        select i.ref, i.title, c.name as category, i.resolution_note as note, i.closed_at as at
        from public.issues i join public.categories c on c.id = i.category_id
        where i.status = 'closed' and i.closed_at >= p_from and i.closed_at < p_to
        order by i.closed_at desc limit p_limit) x), '[]'::jsonb),
    'ideas_decided', coalesce((select jsonb_agg(x) from (
        select id, title, status, decision_note as note, decided_at as at
        from public.ideas
        where status in ('accepted', 'in_progress', 'done') and decided_at >= p_from and decided_at < p_to
        order by decided_at desc limit p_limit) x), '[]'::jsonb),
    'we_couldnt', coalesce((select jsonb_agg(x) from (
        select * from (
          select i.ref, i.title, i.decline_reason as reason, i.closed_at as at, 'issue' as kind
          from public.issues i where i.status = 'declined' and i.closed_at >= p_from and i.closed_at < p_to
          union all
          select null, d.title, d.decision_note, d.decided_at, 'idea'
          from public.ideas d where d.status = 'declined' and d.decided_at >= p_from and d.decided_at < p_to
        ) u order by at desc limit p_limit) x), '[]'::jsonb)
  )
$$;

create function public.scoreboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_from timestamptz; v_to timestamptz;
  v_round public.fund_rounds;
  v_fund jsonb := null;
  v_threshold int := public.setting_int('ideas_threshold', 22);
begin
  select p_from, p_to into v_from, v_to from public.month_bounds((now() at time zone 'Asia/Kolkata')::date);

  select * into v_round from public.fund_rounds where status <> 'draft' order by voting_opens_at desc limit 1;
  if found then
    v_fund := jsonb_build_object(
      'id', v_round.id, 'name', v_round.name, 'budget', v_round.budget,
      'voting_opens_at', v_round.voting_opens_at, 'voting_closes_at', v_round.voting_closes_at,
      'phase', case when now() < v_round.voting_opens_at then 'proposals'
                    when now() < v_round.voting_closes_at then 'voting' else 'closed' end,
      'proposals', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'cost', cost) order by cost)
                    from public.fund_proposals where round_id = v_round.id and approved_for_ballot), '[]'::jsonb),
      'results', case when now() >= v_round.voting_closes_at
                      then (select jsonb_agg(to_jsonb(fr) order by fr.rank) from public.fund_results(v_round.id) fr) end,
      'turnout', case when now() >= v_round.voting_closes_at then public.fund_turnout(v_round.id) end
    );
  end if;

  return jsonb_build_object(
    'month_start', v_from,
    'summary', public.issue_stats(v_from, v_to),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('category', c.name) || public.issue_stats(v_from, v_to, c.id)
                              order by c.sort_order, c.name)
                             from public.categories c where c.active), '[]'::jsonb),
    'locations', public.location_rating_stats(30),
    'min_group_size', public.setting_int('min_group_size_for_stats', 30),
    'feed', public.you_said_we_did(now() - interval '60 days', now() + interval '1 minute', 8),
    'ideas_threshold', v_threshold,
    'ideas_near', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'votes', vote_count) order by vote_count desc)
                   from (select * from public.ideas where status = 'collecting' order by vote_count desc limit 5) i), '[]'::jsonb),
    'fund', v_fund
  );
end $$;

create function public.monthly_report(p_month date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz; v_to timestamptz;
begin
  if not public.is_gensec() then raise exception 'GenSec only.' using errcode = '42501'; end if;
  select p_from, p_to into v_from, v_to from public.month_bounds(p_month);
  return jsonb_build_object(
    'month', to_char(p_month, 'Month YYYY'),
    'from', v_from, 'to', v_to,
    'summary', public.issue_stats(v_from, v_to),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('category', c.name) || public.issue_stats(v_from, v_to, c.id)
                              order by c.sort_order, c.name) from public.categories c), '[]'::jsonb),
    'top_locations', coalesce((select jsonb_agg(x) from (
        select l.code, l.name, count(*) as issues
        from public.issues i join public.locations l on l.id = i.location_id
        where i.created_at >= v_from and i.created_at < v_to
        group by l.code, l.name order by count(*) desc, l.name limit 5) x), '[]'::jsonb),
    'feed', public.you_said_we_did(v_from, v_to, 50)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges: functions are executable by PUBLIC by default.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.my_role(), public.is_gensec(), public.is_staff(), public.is_council(), public.can_see_reporters(),
  public.can_manage_issue(uuid), public.setting_int(text, int), public.sla_interval(public.severity),
  public.fund_voting_open(uuid, timestamptz), public.email_domain_allowed(text),
  public.set_user_role(uuid, text),
  public.issue_transition(uuid, public.issue_status, text), public.issue_comment(uuid, text),
  public.similar_open_issues(text, uuid, uuid),
  public.decide_idea(uuid, public.idea_status, text), public.send_idea_to_fund(uuid, uuid),
  public.fund_results(uuid), public.fund_turnout(uuid), public.announce_fund_round(uuid, text),
  public.monthly_report(date), public.escalation_target(public.severity, timestamptz, timestamptz)
to authenticated;

-- Public scoreboard (no login): aggregates only.
grant execute on function public.scoreboard(), public.setting_int(text, int) to anon, authenticated;

-- Trigger functions run as their owner; grant to the roles that fire them is not needed.
-- run_sla_jobs, notify and notify_gensec stay private to postgres / service_role.
grant execute on function public.run_sla_jobs(timestamptz) to service_role;
