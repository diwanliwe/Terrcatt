-- 0007: read access for the admin panel (admin.terrcatt.fr).
--
-- The panel signs the research team in with Supabase Auth (email link). Being
-- signed in is NOT enough: the public key also lets anyone create an auth
-- user, so every admin function checks an explicit allowlist of addresses
-- (admin_users) and that the address was confirmed by clicking the link.
--
-- The tables keep RLS on with no policies: the panel never reads them
-- directly, only through the admin_* functions below. They are security
-- definer, start with admin_assert(), and are granted to `authenticated` only.
-- secret_hash and the raw snapshot never leave the database.
--
-- One-time setup after applying this migration (SQL editor, as postgres):
--   insert into admin_users (email) values ('prenom.nom@sorbonne-universite.fr');
-- then, in Authentication → URL Configuration, add https://admin.terrcatt.fr
-- (and http://localhost:5173 for local dev) to the redirect URLs.
--
-- Definitions used everywhere (and shown in the panel):
--   vote           the last rating a participant gave a card within a run
--                  (the back button lets them change it; only the final one counts)
--   finished run   a run in which all 18 cards have a vote
--   period         participants: created_at; votes / runs: time of the vote;
--                  events: time of the event; messages: created_at.
--                  Days are counted in Europe/Paris time.

-- ---------------------------------------------------------------------------
-- Allowlist
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  email    text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
-- No policies: managed from the SQL editor only.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
      from auth.users u
      join public.admin_users a on a.email = lower(u.email)
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;

create or replace function public.admin_assert()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.admin_assert() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal building blocks (not callable by any API role)
-- ---------------------------------------------------------------------------

-- Final vote per (participant, run, card).
create or replace function public.admin_final_ratings()
returns table (user_id uuid, run integer, card_id integer, value integer, at timestamptz)
language sql
stable
set search_path = public
as $$
  select distinct on (e.user_id, e.run, e.card_id)
         e.user_id, e.run, e.card_id, e.value, e.at
    from events e
   where e.type = 'rate' and e.card_id is not null and e.value is not null
   order by e.user_id, e.run, e.card_id, e.idx desc;
$$;
revoke all on function public.admin_final_ratings() from public, anon, authenticated;

-- One row per run that has at least one vote.
create or replace function public.admin_runs()
returns table (user_id uuid, run integer, cards integer, started_at timestamptz,
               last_at timestamptz, finished boolean)
language sql
stable
set search_path = public
as $$
  select f.user_id, f.run, count(*)::int, min(f.at), max(f.at), count(*) >= 18
    from public.admin_final_ratings() f
   group by f.user_id, f.run;
$$;
revoke all on function public.admin_runs() from public, anon, authenticated;

-- Participants matching the profile / language filters (null = all).
create or replace function public.admin_people(p_role text, p_language text)
returns table (user_id uuid, created_at timestamptz, onboarded_at timestamptz, roles text[],
               territory_link text, source text, source_other text, language text)
language sql
stable
set search_path = public
as $$
  select p.user_id, p.created_at, p.onboarded_at, p.roles,
         p.territory_link, p.source, p.source_other, p.language
    from participants p
   where (p_role is null or p_role = any (p.roles))
     and (p_language is null or p.language = p_language);
$$;
revoke all on function public.admin_people(text, text) from public, anon, authenticated;

-- Headline numbers for one window.
create or replace function public.admin_kpis(p_from timestamptz, p_to timestamptz, p_role text)
returns jsonb
language sql
stable
set search_path = public
as $$
  with people as (select * from public.admin_people(p_role, null)),
       cohort as (select * from people where created_at >= p_from and created_at < p_to),
       runs   as (select r.* from public.admin_runs() r join people using (user_id))
  select jsonb_build_object(
    'participants', (select count(*) from cohort),
    'finished_runs', (select count(*) from runs
                       where finished and last_at >= p_from and last_at < p_to),
    'votes', (select count(*) from public.admin_final_ratings() f join people using (user_id)
               where f.at >= p_from and f.at < p_to),
    'completion', (select case when count(*) = 0 then null
                          else round(count(*) filter (where exists (
                                 select 1 from runs r where r.user_id = c.user_id and r.finished
                               ))::numeric / count(*), 4) end
                     from cohort c)
  );
$$;
revoke all on function public.admin_kpis(timestamptz, timestamptz, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Panel API (authenticated + allowlisted only)
-- ---------------------------------------------------------------------------

-- Vue d'ensemble. p_from null = since the first participant.
create or replace function public.admin_overview(
  p_from timestamptz default null,
  p_to   timestamptz default null,
  p_role text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_to   timestamptz := coalesce(p_to, now());
  v_from timestamptz;
  v_series jsonb;
  v_breakdowns jsonb;
begin
  perform public.admin_assert();
  v_from := coalesce(p_from, (select min(created_at) from participants), v_to);

  with people as (
         select * from public.admin_people(p_role, null)
          where created_at >= v_from and created_at < v_to
       ),
       days as (
         select d::date as day
           from generate_series((v_from at time zone 'Europe/Paris')::date,
                                (v_to at time zone 'Europe/Paris')::date,
                                interval '1 day') d
       )
  select jsonb_agg(jsonb_build_object('day', days.day, 'participants', coalesce(n.c, 0))
                   order by days.day)
    into v_series
    from days
    left join (select (created_at at time zone 'Europe/Paris')::date as day, count(*) as c
                 from people group by 1) n using (day);

  with people as (
         select * from public.admin_people(p_role, null)
          where created_at >= v_from and created_at < v_to
       )
  select jsonb_build_object(
    'roles', coalesce((select jsonb_object_agg(k, c) from (
               select coalesce(r, 'none') as k, count(*) as c
                 from people left join lateral unnest(people.roles) r on true
                group by 1) x), '{}'::jsonb),
    'source', coalesce((select jsonb_object_agg(k, c) from (
               select coalesce(source, 'none') as k, count(*) as c from people group by 1) x), '{}'::jsonb),
    'language', coalesce((select jsonb_object_agg(k, c) from (
               select coalesce(language, 'none') as k, count(*) as c from people group by 1) x), '{}'::jsonb),
    'territory', coalesce((select jsonb_object_agg(k, c) from (
               select coalesce(territory_link, 'none') as k, count(*) as c from people group by 1) x), '{}'::jsonb)
  ) into v_breakdowns;

  return jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'kpis', public.admin_kpis(v_from, v_to, p_role),
    -- Same-length window just before, for the « ↑ 18 % » deltas. None for « Tout ».
    'previous', case when p_from is null then null
                     else public.admin_kpis(v_from - (v_to - v_from), v_from, p_role) end,
    'series', coalesce(v_series, '[]'::jsonb),
    'breakdowns', v_breakdowns
  );
end;
$$;
revoke all on function public.admin_overview(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_overview(timestamptz, timestamptz, text) to authenticated;

-- Cartes: vote distribution per card (votes cast in the window).
create or replace function public.admin_cards(
  p_from timestamptz default null,
  p_to   timestamptz default null,
  p_role text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  perform public.admin_assert();
  select coalesce(jsonb_agg(jsonb_build_object(
           'card_id', card_id,
           'votes', n,
           'mean', mean,
           'counts', jsonb_build_object('-2', m2, '-1', m1, '0', z, '1', p1, '2', p2)
         ) order by card_id), '[]'::jsonb)
    into result
    from (
      select f.card_id,
             count(*) as n,
             round(avg(f.value), 3) as mean,
             count(*) filter (where f.value = -2) as m2,
             count(*) filter (where f.value = -1) as m1,
             count(*) filter (where f.value = 0)  as z,
             count(*) filter (where f.value = 1)  as p1,
             count(*) filter (where f.value = 2)  as p2
        from public.admin_final_ratings() f
        join public.admin_people(p_role, null) using (user_id)
       where (p_from is null or f.at >= p_from)
         and (p_to is null or f.at < p_to)
       group by f.card_id
    ) s;
  return result;
end;
$$;
revoke all on function public.admin_cards(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_cards(timestamptz, timestamptz, text) to authenticated;

-- Participants: one row per participant created in the window, newest first.
create or replace function public.admin_participants(
  p_from timestamptz default null,
  p_to   timestamptz default null,
  p_role text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  perform public.admin_assert();
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
    into result
    from (
      select p.user_id, p.created_at, p.onboarded_at, p.roles, p.territory_link,
             p.source, p.source_other, p.language,
             coalesce(r.runs, 0) as runs,
             coalesce(r.finished_runs, 0) as finished_runs,
             coalesce(r.best_cards, 0) as best_cards,
             r.last_vote_at
        from public.admin_people(p_role, null) p
        left join (
          select user_id, count(*) as runs, count(*) filter (where finished) as finished_runs,
                 max(cards) as best_cards, max(last_at) as last_vote_at
            from public.admin_runs() group by user_id
        ) r using (user_id)
       where (p_from is null or p.created_at >= p_from)
         and (p_to is null or p.created_at < p_to)
    ) x;
  return result;
end;
$$;
revoke all on function public.admin_participants(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_participants(timestamptz, timestamptz, text) to authenticated;

-- Messages from the in-app contact page, newest first.
create or replace function public.admin_messages(
  p_from timestamptz default null,
  p_to   timestamptz default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  perform public.admin_assert();
  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc), '[]'::jsonb)
    into result
    from (select id, created_at, name, email, message, language, user_id
            from messages
           where (p_from is null or created_at >= p_from)
             and (p_to is null or created_at < p_to)) m;
  return result;
end;
$$;
revoke all on function public.admin_messages(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_messages(timestamptz, timestamptz) to authenticated;

-- Export: raw rows of one dataset, with the filters of the Export page.
-- Returned as one jsonb array (not a set) so PostgREST's row cap doesn't apply.
--   p_dataset: 'votes' | 'participants' | 'events' | 'messages'
--   p_finished_only: votes and events of finished runs only; participants
--                    with at least one finished run.
-- (« Synthèse par carte » is computed in the browser from 'votes'.)
create or replace function public.admin_export(
  p_dataset       text,
  p_from          timestamptz default null,
  p_to            timestamptz default null,
  p_role          text default null,
  p_language      text default null,
  p_finished_only boolean default false,
  p_count_only    boolean default false
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  perform public.admin_assert();

  if p_dataset = 'votes' then
    with rows as (
      select f.user_id, f.run, f.card_id, f.value, f.at as voted_at,
             array_to_string(p.roles, '|') as roles, p.territory_link, p.source, p.language
        from public.admin_final_ratings() f
        join public.admin_people(p_role, p_language) p using (user_id)
       where (p_from is null or f.at >= p_from)
         and (p_to is null or f.at < p_to)
         and (not p_finished_only or exists (
               select 1 from public.admin_runs() r
                where r.user_id = f.user_id and r.run = f.run and r.finished))
    )
    select case when p_count_only then to_jsonb((select count(*) from rows))
                else coalesce((select jsonb_agg(to_jsonb(rows) order by user_id, run, card_id) from rows), '[]'::jsonb)
           end into result;

  elsif p_dataset = 'participants' then
    with runs as (
      select user_id, count(*) as runs, count(*) filter (where finished) as finished_runs
        from public.admin_runs() group by user_id
    ),
    rows as (
      select p.user_id, p.created_at, p.onboarded_at, array_to_string(p.roles, '|') as roles,
             p.territory_link, p.source, p.source_other, p.language,
             coalesce(r.runs, 0) as runs, coalesce(r.finished_runs, 0) as finished_runs
        from public.admin_people(p_role, p_language) p
        left join runs r using (user_id)
       where (p_from is null or p.created_at >= p_from)
         and (p_to is null or p.created_at < p_to)
         and (not p_finished_only or coalesce(r.finished_runs, 0) > 0)
    )
    select case when p_count_only then to_jsonb((select count(*) from rows))
                else coalesce((select jsonb_agg(to_jsonb(rows) order by created_at) from rows), '[]'::jsonb)
           end into result;

  elsif p_dataset = 'events' then
    with rows as (
      select e.user_id, e.idx, e.run, e.type, e.card_id, e.value, e.other_id, e.at
        from events e
        join public.admin_people(p_role, p_language) p using (user_id)
       where (p_from is null or e.at >= p_from)
         and (p_to is null or e.at < p_to)
         and (not p_finished_only or exists (
               select 1 from public.admin_runs() r
                where r.user_id = e.user_id and r.run = e.run and r.finished))
    )
    select case when p_count_only then to_jsonb((select count(*) from rows))
                else coalesce((select jsonb_agg(to_jsonb(rows) order by user_id, idx) from rows), '[]'::jsonb)
           end into result;

  elsif p_dataset = 'messages' then
    with rows as (
      select m.id, m.created_at, m.name, m.email, m.message, m.language, m.user_id
        from messages m
        join public.admin_people(p_role, p_language) p using (user_id)
       where (p_from is null or m.created_at >= p_from)
         and (p_to is null or m.created_at < p_to)
    )
    select case when p_count_only then to_jsonb((select count(*) from rows))
                else coalesce((select jsonb_agg(to_jsonb(rows) order by created_at) from rows), '[]'::jsonb)
           end into result;

  else
    raise exception 'unknown dataset %', p_dataset;
  end if;

  return result;
end;
$$;
revoke all on function public.admin_export(text, timestamptz, timestamptz, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.admin_export(text, timestamptz, timestamptz, text, text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Fix for 0004: Supabase grants EXECUTE on new public functions to anon and
-- authenticated explicitly, so `revoke ... from public` alone left the cron
-- functions callable through the API. Only pg_cron (postgres) needs them.
-- ---------------------------------------------------------------------------
revoke all on function public.record_daily_stats(date) from anon, authenticated;
revoke all on function public.keep_alive() from anon, authenticated;
