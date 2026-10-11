-- 0005: in-app contact messages + two new qualification columns.
--
-- Messages sent from the in-app contact page (« Nous contacter »): a free-text
-- note, plus an optional email address if the sender wants an answer.
-- Replaces the mailto: link, which opened the device's mail client (Outlook…)
-- and confused players.
--
-- Same security model as events: anon can neither read nor write the table;
-- the RPC checks the device secret, so a message is always tied to a real
-- participant. Deleting the participant (« Supprimer mes données ») deletes
-- their messages too (on delete cascade).
--
-- Read them in the dashboard: select * from messages order by created_at desc;

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.participants(user_id) on delete cascade,
  message    text not null,
  email      text,
  language   text,
  created_at timestamptz not null default now()
);

create index if not exists messages_created_at_idx on public.messages (created_at desc);

alter table public.messages enable row level security;
-- No policies on purpose: writes go through the RPC below, reads are for the
-- team via the dashboard / service role.

create or replace function public.send_message(
  p_user_id uuid,
  p_secret text,
  p_message text,
  p_email text,
  p_language text
) returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  existing_hash text;
  clean_message text := btrim(coalesce(p_message, ''));
  clean_email text := nullif(btrim(coalesce(p_email, '')), '');
begin
  select secret_hash into existing_hash from participants where user_id = p_user_id;
  if existing_hash is null or existing_hash <> crypt(p_secret, existing_hash) then
    raise exception 'not owner';
  end if;

  if length(clean_message) = 0 or length(clean_message) > 4000 then
    raise exception 'invalid message';
  end if;
  if clean_email is not null and length(clean_email) > 254 then
    raise exception 'invalid email';
  end if;

  -- Basic flood guard: 20 messages per participant per day is plenty.
  if (select count(*) from messages
       where user_id = p_user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many messages';
  end if;

  insert into messages (user_id, message, email, language)
  values (p_user_id, clean_message, clean_email, left(p_language, 8));
end;
$$;

revoke all on function public.send_message(uuid, text, text, text, text) from public;
grant execute on function public.send_message(uuid, text, text, text, text) to anon;

-- Two more qualification columns, promoted from the snapshot like those of 0003:
--   source_other: free text typed when « Comment avez-vous découvert Terrcatt ? » = « Autre »
--   language:     language the participant played in (fr / en / it)
alter table public.participants
  add column if not exists source_other text,
  add column if not exists language     text;

create or replace function public.upsert_participant(
  p_user_id uuid,
  p_secret text,
  p_schema_version integer,
  p_snapshot jsonb
) returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  existing_hash text;
  v_roles text[];
  v_territory text;
  v_source text;
  v_source_other text;
  v_language text;
  v_onboarded timestamptz;
begin
  if p_user_id is null or p_secret is null or length(p_secret) < 16 then
    raise exception 'invalid participant';
  end if;

  select array_agg(x) into v_roles
    from jsonb_array_elements_text(coalesce(p_snapshot->'profile'->'roles', '[]'::jsonb)) x;
  v_territory    := p_snapshot->'profile'->>'territoryLink';
  v_source       := p_snapshot->'profile'->>'source';
  v_source_other := left(p_snapshot->'profile'->>'sourceOther', 500);
  v_language     := left(p_snapshot->>'language', 8);
  v_onboarded := case
    when p_snapshot->>'onboardingCompletedAt' is not null
    then to_timestamp((p_snapshot->>'onboardingCompletedAt')::bigint / 1000.0)
  end;

  select secret_hash into existing_hash from participants where user_id = p_user_id;

  if existing_hash is null then
    insert into participants (user_id, secret_hash, schema_version, snapshot,
                              roles, territory_link, source, source_other, language, onboarded_at)
    values (p_user_id, crypt(p_secret, gen_salt('bf')), p_schema_version, p_snapshot,
            v_roles, v_territory, v_source, v_source_other, v_language, v_onboarded);
  elsif existing_hash = crypt(p_secret, existing_hash) then
    update participants
       set schema_version = p_schema_version,
           snapshot = p_snapshot,
           roles = v_roles,
           territory_link = v_territory,
           source = v_source,
           source_other = v_source_other,
           language = v_language,
           onboarded_at = v_onboarded,
           updated_at = now()
     where user_id = p_user_id;
  else
    raise exception 'not owner';
  end if;
end;
$$;

revoke all on function public.upsert_participant(uuid, text, integer, jsonb) from public;
grant execute on function public.upsert_participant(uuid, text, integer, jsonb) to anon;

-- Backfill the new columns for participants already synced.
update public.participants
   set source_other = left(snapshot->'profile'->>'sourceOther', 500),
       language     = coalesce(left(snapshot->>'language', 8), 'fr');
