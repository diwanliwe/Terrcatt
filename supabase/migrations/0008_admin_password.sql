-- 0008: the admin panel signs in with one shared team password instead of
-- Supabase Auth email links (no invites, no redirect URLs, no emails).
--
-- The panel sends the password in an `x-admin-password` header on every
-- request; PostgREST exposes request headers to SQL, so is_admin() checks it
-- against a bcrypt hash, the same way the game's device secret is checked.
-- The admin_* functions of 0007 keep their signatures and their admin_assert()
-- call; they are now also granted to anon, since there is no signed-in user.
-- (A signed-in user on the admin_users allowlist is still accepted.)
--
-- Set or change the password (SQL editor, as postgres). Changing it signs
-- everyone out:
--   insert into admin_password (id, hash) values (true, extensions.crypt('<mot de passe>', extensions.gen_salt('bf', 10)))
--   on conflict (id) do update set hash = excluded.hash, updated_at = now();
--
-- Use a long random password: the public key lets anyone call these
-- functions, so the password is the only barrier. Failed attempts are slowed
-- down (bcrypt + 1 s pause).

create table if not exists public.admin_password (
  id         boolean primary key default true check (id),  -- single row
  hash       text not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_password enable row level security;
-- No policies: managed from the SQL editor only.

create or replace function public.is_admin()
returns boolean
language plpgsql
volatile
security definer
set search_path = public, extensions, auth
as $$
declare
  v_password text := current_setting('request.headers', true)::json ->> 'x-admin-password';
  v_hash text;
begin
  if coalesce(v_password, '') <> '' then
    select hash into v_hash from public.admin_password where id;
    if v_hash is not null and v_hash = crypt(v_password, v_hash) then
      return true;
    end if;
    perform pg_sleep(1);  -- slow down guessing
    return false;
  end if;

  -- 0007 path: a signed-in user whose confirmed email is on the allowlist.
  return exists (
    select 1
      from auth.users u
      join public.admin_users a on a.email = lower(u.email)
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
  );
end;
$$;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- admin_assert() was `stable`; is_admin() now sleeps on failure, so make it volatile too.
alter function public.admin_assert() volatile;

grant execute on function public.admin_overview(timestamptz, timestamptz, text) to anon;
grant execute on function public.admin_cards(timestamptz, timestamptz, text) to anon;
grant execute on function public.admin_participants(timestamptz, timestamptz, text) to anon;
grant execute on function public.admin_messages(timestamptz, timestamptz) to anon;
grant execute on function public.admin_export(text, timestamptz, timestamptz, text, text, boolean, boolean) to anon;
