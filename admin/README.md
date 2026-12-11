# Terrcatt admin (admin.terrcatt.fr)

Data dashboard for the research team: overview, card results compared with the
study, participants, contact messages and data export (CSV, Excel, JSON).
A separate Vite + React app (not part of the Expo app), in French only.

## How access works

- One shared team password. The browser sends it in an `x-admin-password`
  header on every call and keeps it in `localStorage` until "Se déconnecter".
- Every data call goes through an `admin_*` function in the database
  (`supabase/migrations/0007_admin.sql`). Each one calls `is_admin()`, which
  (since `0008_admin_password.sql`) compares the header with a bcrypt hash in
  `admin_password`. A wrong password waits 1 second before failing.
- The tables keep RLS on with no policies, `admin_password` included. The
  browser only holds the public key, like the game itself. Device secrets and
  raw snapshots never leave the database.
- The email sign-in path of 0007 (`admin_users` + Supabase Auth) still works in
  the database but the app no longer uses it.

## Set up (once)

1. Apply the migrations `supabase/migrations/0007_admin.sql` then
   `0008_admin_password.sql` (SQL editor, or `supabase link` then
   `supabase db push`).
2. Set the password, in the SQL editor:
   ```sql
   insert into admin_password (id, hash)
   values (true, extensions.crypt('<mot de passe>', extensions.gen_salt('bf', 10)))
   on conflict (id) do update set hash = excluded.hash, updated_at = now();
   ```
   Run it again with a new password to change it: everyone is signed out on
   their next visit.
3. Vercel: project with **Root Directory = `admin`**, environment variables
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as
   `EXPO_PUBLIC_SUPABASE_*` in the app), domain `admin.terrcatt.fr`
   (DNS: `CNAME admin →` the target Vercel shows for the domain).

## Local development

```bash
cd admin
cp .env.example .env.local   # fill in the URL and public key
npm install
npm run dev                  # http://localhost:5173
npm run build                # type check + production build
```

## Definitions (also in the export's LISEZ-MOI)

- **Vote**: the last rating (-2 to +2) a participant gave a card within a run.
  The back button lets players change a rating; only the final one counts.
- **Partie terminée**: a run in which all 18 cards have a vote.
- **Taux de complétion**: share of the period's new participants who finished
  at least one run.
- **Période**: participants by arrival date, votes by vote date, events by
  event date. Days are counted in Paris time. The arrows compare with the
  previous period of the same length.
- **Écart**: |participants' mean − study score|, bold from 1 point.

Card names and study scores are copied in `src/cards.ts` from
`context/CardContext.tsx` and `components/results/resultsData.ts`: keep them
in sync.
