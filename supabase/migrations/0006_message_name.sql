-- 0006: contact messages carry the sender's name; name and email are mandatory
-- (without them the team cannot answer). Replaces the 0005 version of send_message.

alter table public.messages add column if not exists name text;

drop function if exists public.send_message(uuid, text, text, text, text);

create or replace function public.send_message(
  p_user_id uuid,
  p_secret text,
  p_message text,
  p_email text,
  p_language text,
  p_name text
) returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  existing_hash text;
  clean_message text := btrim(coalesce(p_message, ''));
  clean_email text := btrim(coalesce(p_email, ''));
  clean_name text := btrim(coalesce(p_name, ''));
begin
  select secret_hash into existing_hash from participants where user_id = p_user_id;
  if existing_hash is null or existing_hash <> crypt(p_secret, existing_hash) then
    raise exception 'not owner';
  end if;

  if length(clean_message) = 0 or length(clean_message) > 4000 then
    raise exception 'invalid message';
  end if;
  if clean_email !~ '^\S+@\S+\.\S+$' or length(clean_email) > 254 then
    raise exception 'invalid email';
  end if;
  if length(clean_name) = 0 or length(clean_name) > 120 then
    raise exception 'invalid name';
  end if;

  -- Basic flood guard: 20 messages per participant per day is plenty.
  if (select count(*) from messages
       where user_id = p_user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many messages';
  end if;

  insert into messages (user_id, message, email, name, language)
  values (p_user_id, clean_message, clean_email, clean_name, left(p_language, 8));
end;
$$;

revoke all on function public.send_message(uuid, text, text, text, text, text) from public;
grant execute on function public.send_message(uuid, text, text, text, text, text) to anon;
