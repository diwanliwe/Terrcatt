# Improvements backlog — reflection notes

Running list of things to improve across the app, captured before designing each one.
Deeper specs live next to their feature (e.g. `docs/onboarding/CLAUDE.md`); this file
is the entry point. Items are roughly in game-flow order, not priority order.

## 1. Progress indicator on the Rate screen

Current: plain text `1/15` at the top. It works, but it's the least we could do.

Ideas to explore:
- A thin progress bar (accent `#C4956A`) filling as cards are rated — instant read,
  no counting.
- A row of 15 tiny dots/ticks that take the color of the rating given (−2 red …
  +2 green): progress *and* a mini-recap of your answers in one glance.
- Keep the `1/15` text alongside whichever visual we pick; numbers reassure.

## 2. Card flip — explanation on the back

Idea: tapping the card flips it (3D flip animation) to reveal explanatory content.

Open question: what lives on the back? Candidates:
- A one-paragraph definition of the characteristic (what does "TWI" mean? — some
  cards are opaque to non-experts, so this doubles as accessibility of the method).
- A photo caption / where the photo was taken in the Roya valley.
- Later: what the science says about this characteristic (but NOT before the user
  has rated it — it would bias the answer; maybe the back changes after rating).

Content needs to come from Prof. Cohen's material; the mechanism (flip + per-card
text in `CARDS`) is straightforward.

## 3. Rating transition animation + end-of-game handoff — ✅ DONE (2026-08-21)

Implemented in `components/RateMode.tsx`:
- **a. Card-to-card transition**: card flies off toward the verdict side (left =
  negative, right = positive, slight rotation; neutral shrinks and fades in place),
  next card fades/scales in. Double-taps guarded during the animation.
- **b. End of game**: celebratory completion view (🎉 + message, FadeInDown) with a
  single big « Voir mes résultats » button → `router.push('/results')`. Chose the
  button over auto-navigation: gives a completion beat and keeps control with the
  user.
- Still possible later: color flash of the chosen button, haptics (see item 5).

## 4. Results page — full redesign — ✅ DONE (2026-08-21)

Implemented in `app/(tabs)/results.tsx` + `components/results/`:
- **Reveal only after completion** (locked state with progress + CTA before), so
  the study's view can't bias remaining ratings.
- **Perspective framing, not right/wrong**: per card, *Vous* vs *L'étude* scores;
  cards classified by score gap into *Regard différent* (≥2) / *Regard proche* (1)
  / *Même regard* (0), with a neutral violet/blue/teal palette. "Vérité terrain"
  never appears in the UI. Headline: « Vous partagez le regard de l'étude sur N
  cartes sur 15 ».
- **Carousel only** (2026-08-22): one centred card, neighbours peeking, dots
  tracking the focused card. The *Groupes* grid and the header view selector were
  tried and removed; the tab header is hidden (same as Jeu) so the page is the
  headline + carousel.
- Unified type scale (24/15/13) and 8/16/24 spacing in `components/results/theme.ts`.
- Entrance choreography on both views (title → hint → cards → dots), replayed on
  revisit, with an **Animations** toggle in Paramètres. ⚠️ Web constraint: only
  Reanimated presets or shared-value animations — custom `Keyframe` entering
  animations break on web (see `components/results/Reveal.tsx` comments).
- Ground-truth data is still a **placeholder** in `components/results/resultsData.ts`.
- Email capture ("recevoir les résultats de l'étude") not done yet — belongs here,
  post-value; do it with item 6 / 9.

## 5. Settings page — make it real

- Rework the whole page (structure + design), not just add items. Now also hosts
  the *Animations* toggle (section « Affichage »).
- Improve overall layout/design.
- Add the basic legitimacy items:
  - Send feedback (mailto or simple form).
  - Legal / privacy page (required anyway per the GDPR notes in the onboarding
    spec).
  - ~~"Delete my data"~~ ✅ DONE (2026-08-25): « Supprimer mes données » in
    Paramètres (two-step confirm) → `resetAll()`: deletes the server row
    (`delete_participant`), wipes local storage, mints a new participant →
    gate sends them through onboarding as a fresh user. Also the dev tool for
    clearing stale local state.
- Toggle for haptic feedback on game-loop interactions (rating buttons etc.) —
  and actually add the haptics themselves to the core loop.

## 6. Data: anonymous user + storing all interactions — ✅ DONE (2026-08-25, backend live + verified)

Decision already documented in `docs/onboarding/CLAUDE.md` → "Data storage & sync".
Summary: anonymous UUID created at first launch (no name, no account), offline-first
local persistence of everything (onboarding profile + every game interaction),
idempotent snapshot sync to a managed backend later. Even before any backend
exists, the app should create the user ID and persist onboarding + game data
locally — that's the first implementation step when we start this work.

Done (local half): `context/persistence.ts` (AsyncStorage, versioned envelope
`{schemaVersion, state}`, `expo-crypto` UUID) + `CardContext`: `userId`,
`createdAt`, and an ordered `events` log (`rate`/`swipe1`/`swipe2`/`compare`/
`profile`/`comment`, epoch-ms timestamps) alongside the existing score maps.
Hydrates before first render (splash hides after hydration), saves debounced
250 ms on every change, `resetAll()` wipes storage and mints a new participant
(for item 5's "Supprimer mes données"). Nothing is sent anywhere yet.

Sync half (2026-08-22) — **Supabase, EU region** (decided: EU storage is a
requirement, Convex cloud is US-hosted). `lib/supabase.ts` (null client when
`EXPO_PUBLIC_SUPABASE_*` env vars are absent → app runs fully offline),
`context/sync.ts` (`pushSnapshot` / `deleteSnapshot`, never throw),
`supabase/migrations/0001_participants.sql`. Model: one `participants` row per
local UUID with the full snapshot as jsonb; RLS on with **no policies** — all
writes go through `upsert_participant` (security definer). Ownership without
accounts: a per-device random secret, bcrypt-hashed on first insert, required
on every later write/delete — the public anon key alone can't overwrite or
read anyone's data. Triggers: debounced 1.5 s after every logged interaction
+ app-foreground when dirty. `resetAll()` deletes the server row then local.

Relational events (2026-08-25): migration `0002_events.sql` adds
`events` — one row per interaction (`user_id, idx, run, type,
card_id, value, at`), append-only via `append_events` RPC (same device-secret
ownership check), idempotent on `(user_id, idx)`, cascade-deleted with the
participant. Events live ONLY here — the snapshot pushed
to `participants` excludes the local event log (profile + current-run scores).

Backend live 2026-08-25: Supabase project `gcnxupyqnjryrjzeuqyr` (EU), migration
0001 applied (note: RPC `search_path` must include `extensions` — pgcrypto lives
there on Supabase). Verified by direct REST probe: upsert + update own row OK,
wrong-secret overwrite rejected (`not owner`), anon reads blocked by RLS,
delete idempotent. `.env` holds the bare project URL + `sb_publishable_` key
(NOT the `/rest/v1/` URL, NOT `sb_secret_`). Still to do with item 9: same two
env vars in Vercel. Research export: dashboard → `participants` → CSV/JSON, or
SQL over `snapshot -> 'events'`.

## 6bis. Onboarding gate + qualification columns — ✅ DONE (2026-08-25)

New participants are locked out of the tabs until the qualification onboarding
is finished: `app/(tabs)/_layout.tsx` redirects to `/onboarding` while
`onboardingCompletedAt` is null; the flow's last step calls
`completeOnboarding()` (logged as an `onboarding` event) and unlocks. Revisits
from Paramètres behave as before. Migration `0003_qualification.sql` promotes
the qualification to real columns on `participants` (`roles text[]`,
`territory_link`, `source`, `onboarded_at`), filled by `upsert_participant`
from the snapshot on every sync.

## 7. Game page after completion — avoid the permanent dead end

Interim (2026-08-25): the completion screen has a « Recommencer une partie »
text button → `startNewRun()`: same participant, `runIndex` increments, game
progress + comments cleared, identity and event history kept. Every event is
tagged with its `run` so playthroughs never mix in analysis. Keep or restyle
this button when designing the real post-completion state below.

The game is one-shot by design (no reset button in the finished version), but that
creates a problem: once you've rated the 15 cards, the Jeu tab is stuck on the
completion screen forever. The app becomes single-use. To think through:

- What does the Jeu tab *become* after completion? Ideas: a "contribution recorded"
  state with your summary + entry to results; a gallery to revisit the 15 cards
  (pairs well with the card-flip idea, item 2); revise-my-answers mode (allowed or
  not? — research implications); share/invite ("faites jouer votre entourage" —
  serves the lead-magnet goal).
- Related tension to settle: one-shot for data integrity vs. replayability for
  engagement. Maybe ratings stay final but the tab stays *alive* (explore, learn,
  share) rather than replayable.

## 8. Card detail — page instead of modal — ✅ DONE (2026-08-22)

Current: tapping a result card opens a bottom-sheet modal (`components/results/
GroundTruthModal.tsx`) with the two scores, the study's explanation and a
comment/voice-note capture. Not convinced by the modal: once there is real
content per card (definition, photo context, what the study observed, why
perspectives differ, maybe several paragraphs and visuals) a sheet is too
cramped and scrolls awkwardly.

To explore:
- A dedicated **detail page** (`/card/[id]`, native push on mobile, route on web)
  with room for long-form content. Can be reused from the Jeu tab later (item 7,
  gallery) and from the card-flip idea (item 2).
- **Drop comments and voice notes for now**: unknown engagement, and they add
  audio permissions + storage complexity. Keep the reducer shape (`comments`) so
  they can come back once the data layer (item 6) exists and we know people
  actually read the detail pages.
- Reuse the results vocabulary: *Votre regard* / *Regard de l'étude*, perspective
  colour as accent, same type scale.

Implemented: `app/card/[id].tsx` (stack route, own back row, no native header),
pushed from the carousel. Hero image framed in the perspective colour, title,
perspective badge + one-line description, *Votre regard* / *Regard de l'étude*
score columns, « Ce que l'étude a observé », and a prev/next pager that follows
the carousel order. Deep links before completion show a locked message.
Score/entry derivation moved to `components/results/useResultEntries.ts`, shared
with the Résultats tab. `GroundTruthModal` and the comment/voice UI are gone; the
`comments` reducer slice stays. `expo-av` is now unused — drop it when item 6 lands
if voice notes don't come back.

## 9. Hosting + first client review wave — 🔜 groundwork

- Deploy the web build to **Vercel** (Expo web export, static). Needs: a build
  script, `app.json` web config check, a stable URL to share.
- Once items 6 (data) and 8 are in: send to the client for a first wave of
  feedback. Before that, a lightweight "preview" deploy is fine for the visual
  pass (results page, onboarding).
- Open question: do we gate the preview (simple password / unlisted URL)? Decide
  with the client.

## Daily stats + keep-alive (2026-09-25)

Migration `0004_daily_stats.sql`: `daily_stats` table (one row per day:
participants total/new/onboarded/active, events, ratings, runs started, new
participants by role and by source), `record_daily_stats(day)` and
`keep_alive()`, scheduled by pg_cron every day at 00:15 UTC as
`terrcatt-daily`. The keep-alive is one pg_net GET to the project's own REST
root (Free plan pauses after ~7 days without *API* requests; DB-only activity
and pg_cron do not count, and a paused project stops pg_cron). Vault secrets
`project_url` and `anon_key` must be created once in the SQL editor; without
them the stats still run and the keep-alive logs a notice. Read the summary
with `select * from daily_stats order by day desc;`, force a recompute with
`select record_daily_stats('2026-09-24');`, check the job with
`select * from cron.job_run_details order by start_time desc limit 10;`.

## Expert mode, title-less cards, entry photographs (2026-10-02)

From the client's 30 Sept mail (cards with and without title + two landscape
photographs) and the reply that promised the changes for the week.

- **Title-less artwork**: `assets/cards/untitled/<slug>.jpg`, same crop/size as
  the titled set (script kept in the session scratchpad; crop = inside the drawn
  border, square, 1024 px JPG). `CardData.imageUntitled`, `Card` takes
  `untitled`. The titled files resent on 30 Sept are byte-identical to the Sept
  batch except « oliveraie fleurie », which is a 923 px re-export of the same
  design: the higher-resolution Sept version was kept.
- **Mode expert** (test option, « En savoir plus » → Préférences): the Rate
  screen shows the card without its title, with a « Mode expert » badge and an
  optional text field « Quel titre donneriez-vous à cette carte ? ». The title
  is stored in `cardTitles[cardId]` (snapshot, cleared on « Recommencer »), the
  toggle and each title are logged as `expert` (value 1/0) / `title` events so
  runs can be told apart in analysis. The card detail page shows « Votre titre »
  under the real one. No migration needed (`events.type` is free text). Decide
  with the client after testing whether it stays, and whether some cards should
  stay fully « blanches » (the client's idea).
- **Photographs**: `assets/images/roya-terrasses.jpg` (onboarding hook, card
  detail « Pour aller plus loin ») and `roya-oliviers.jpg` (banner on « En savoir
  plus »). EXIF stripped (phone photos), 1200 px. Photographer credit is
  generic (« l'équipe du projet ») until confirmed.
- **Key phrase** on the landing screen and in the web/PWA descriptions.
- **Not done**: the banner (« Projet Banderole.jpg ») and the drone orthophoto
  wait for the rights answer (Barbara / association, GDPR for the drone image).
  English and Italian versions: the title-less artwork is the groundwork; the
  app still needs an i18n layer and the translated titles/explanations from the
  team.

## Onboarding rework after the client call (2026-10-04)

Feedback from the call: the first page should be positive (no storm), set the scene
and make the app's name obvious; the explanation of the game at the end was confusing.

- **Welcome screen**: two candidates kept for the client to choose, shown one after
  the other with a « Version A / B » badge (`HOOK_VERSIONS`, steps `hook` and
  `hookPhoto` in `app/onboarding.tsx`). A = photo full screen, text on top; B = photo
  on the top half, text below. Same text in both, in this order: « Terrcatt », what it
  is (« Un jeu de partage des connaissances… »), the valley (« Dans la vallée de la
  Roya… 23 000 terrasses en pierre sèche… UNESCO »). Once chosen, delete the other
  step, the badges and `HOOK_VERSIONS`.
- **Photo**: `assets/images/roya-vallee.jpg`, Breil-sur-Roya from the Arpette summit
  (Horizon06, Wikimedia Commons, CC BY-SA 4.0, contrast retouched), credited with a
  link in « En savoir plus ». The client's photos stay on « En savoir plus » and the
  card detail page.
- **How it works**: the single « À vous de jouer » page became three pages (cards go
  by one after another / the -2…+2 question / no wrong answer and comparison with the
  study). Spec in `docs/onboarding/CLAUDE.md` §S5.
- Key words in onboarding paragraphs are bold (`Strong`) for diagonal reading.
- **Not on screen any more**: the client's key phrase « Les terrasses de culture, un
  patrimoine paysager face au changement climatique » (removed by choice for a shorter
  screen; still in the PWA description), to confirm with the client.

## English and Italian versions (2026-10-04)

- `i18n/`: `fr.ts` (reference), `en.ts`, `it.ts`, `useT()`, `<Rich>` for bold key
  words, `LanguageSwitcher` (FR / EN / IT) on the welcome screens and in « En savoir
  plus ». Detected language for new participants, choice stored in the snapshot and
  logged (`language` event) so the analysis can split answers by language.
- Cards: English and Italian draw the translated title on the title-less artwork
  (top band, Arial bold like the designer's titles, smaller font for long titles).
- **To review by the team before going live**: the English and Italian texts are a
  first draft, in particular the 18 card titles and the study explanations
  (`cards` in `i18n/en.ts` and `i18n/it.ts`). Italian uses « tu », French « vous ».
- French typography fixed on the way: non-breaking spaces before `: ! ?` and inside
  « » (e.g. « Toutes les cartes sont notées ! » no longer leaves the « ! » alone).
- Welcome screen: Version C added (Version B layout with Marianne Cohen's terraces
  photograph) for the client's comparison.

## Feedback from Marianne Cohen, 4 Oct 2026 (evening)

- Welcome screen: **version A** kept, B and C removed. The Roya line is replaced by
  the research question « Comment préserver le patrimoine des terrasses de culture et
  les adapter au changement climatique ? » (her proposal; the Roya facts stay in « En
  savoir plus »). The FR / EN / IT switch on the photo is now discreet (text only).
- « Comment avez-vous découvert Terrcatt ? »: « Autre » shows an optional text field
  (`profile.sourceOther`).
- « Nous contacter » opens an in-app page (`app/contact.tsx`): message + optional
  email, stored in the `messages` table (migration 0005, RPC `send_message`), instead
  of a mailto: link that opened Outlook. Read them with
  `select * from messages order by created_at desc;`.
- Migration 0005 also promotes `source_other` and `language` to columns on
  `participants` (and backfills them).
- Publications in « En savoir plus » now look like links (accent colour, underline,
  address shown); second title updated to « Do Terraced Landscapes Effectively Reduce
  Erosion? ».

## Rest of the 4 Oct feedback, done on 11 Oct 2026

- Onboarding: new step `language` right after the welcome image (Français / English /
  Italiano) and new step `preferences` after the three profile questions (classic or
  expert mode, animations). Both stay editable in « En savoir plus ».
- Back navigation on a phone: « ← Retour » in the game (`RateMode`): previous card
  (`PREVIOUS_RATING_CARD`, the card can be rated again and the new score replaces the
  old one). Not shown on the first card.
- « En savoir plus » banner: height follows the photo's 16:9 ratio (max 460) instead of
  a fixed 200px, which was a thin strip on a computer. Card page photo shown in full (4:3).
- Welcome photo: version A (valley view) kept. Trials of the same full-screen layout
  with the version C photo and with the terraces photo sent by SMS are in
  `docs/welcome-trials/accueil-essais-photos.png`: close-ups read less well behind the
  text than the wide view.
- Waiting for the client: her comment texts for each card (expert mode), then
  Occitan / Catalan / Spanish (one `i18n/<code>.ts` file each, plus `LANGUAGES`).

## Review with Diwan, 11 Oct 2026

- Welcome screen on wide screens (width >= 700): title, question, dots and button form
  one vertically centred group instead of the button being pinned to the bottom edge.
  Phones unchanged.
- Welcome photo preview for the client comparison: `/onboarding?photo=genets` (photo
  sent by SMS) or `?photo=terrasses` (version C photo). Remove once the photo is settled.
- « En savoir plus » reordered top-down: photo and project name, preferences, contact
  call to action, then the explanations, all open (research, team, publications,
  credits, data).
- Contact page: name field added; name, email and message all mandatory, without
  « obligatoire » / « facultatif » labels (migration 0006, `messages.name`).
