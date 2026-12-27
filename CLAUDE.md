# Custom Baby Tracker

A family-only baby tracker, newborn to toddler: a Preact home-screen web app
on Cloudflare Pages with a D1 database, self-hosted by each family. Two
caregivers (named by the family; slots `a` and `b`), on two iPhones, in
Safari standalone mode. The roadmap is `docs/PLAN.md`; the README covers
setup and deploys.

## Verify a change

```bash
npm test && npm run build          # build includes tsc
npm run db:migrate:local && npm run pages:dev   # then open :8788
```

UI changes: look at them at 390 px wide in **both** light and dark mode, and
in more than one theme if colours or art are involved. Dark mode follows the
OS (`prefers-color-scheme`); every colour is a token in `src/styles.css`
`:root`, overridden in the one dark media block. The default palette is
Ellie's (lilac-grey elephant, pink inner ear, rose and butter); each other
theme overrides the same tokens in a `:root[data-theme]` block, light and dark.

## How the log works

- `shared/log.ts` is the source of truth for entries: what each kind holds
  (`validateEvent`), timers (`applyTimer`), stash links, the Today numbers
  (`summarize`) and offline replay (`applyOps`). The API and the phones both
  use it, and `tests/log.test.ts` covers it.
- Entries and stash bags are named by a `client_id` made on the phone. Every
  change goes through the queue in `src/logStore.ts` (kept in IndexedDB, not
  localStorage), shows at once, and is sent in order; each request is safe to
  send twice. Timer steps state what they want ("switch *to* right").
- Deletes are soft (`deleted = 1`) so Undo can restore.
- A stopped nursing or sleep timer can be restarted: the timer
  step `restart`, from the toast after Stop or the entry for 30 minutes, only
  while it's the latest of its kind with no other timer of that kind running
  (`canRestart`, checked on the server too). Nursing skips the minutes in
  between; sleep is one span, so it runs on.
- Times are start times: forms ask when it started ("Just
  finished" works it out from the duration), lists show start and length,
  and "last fed", "last pumped" and their reminders count from the start.
  The stash still ages milk from when pumping ended.
- Pumping and nursing belong to the caregiver in Settings → Who pumps and
  nurses (`feeding_parent`: `a`, `b` or `any`). Unless it's `any`, the form
  hides "Who" and the server tags them to that caregiver (`withOwner` in
  `server/log.ts`), whoever logs them.
- Nursing stores the side it started on (`start_side`) and where it
  finished (`last_side`); minutes are optional. `nurseSides` says whether
  both sides were used, and the next feed starts on the side this one didn't
  start on (`nextSideAfter`). A nursing entry can carry an optional estimate
  (`amount_ml`) that counts toward Fed everywhere, shown with "~"
  and as a textured segment on the Fed chart.
- A bottle is breast milk or formula (`formula`; breast milk by
  default, no mixed bottles). Formula never takes from the stash
  (`validateEvent` clears `from_stash`/`stash_cid`), counts toward Fed and the
  target, and is dotted on the Fed chart (`formulaMl` in `DayTotals`).
- The daily feeding target (`shared/target.ts`, tested): their own number
  (`feed_target_ml` in Settings) or, if none, 2.5 oz per lb of the latest
  weight, to the half ounce, at most 32 oz. Today shows progress and a pace
  word against an even spread from midnight, hidden before 6 AM; the Fed
  chart shows the target line and the full days that met it. Crossing the
  target with Today open sets off the confetti (`useTargetBurst`),
  once a day per phone; the first reading after load is only remembered.
- The milk stash is four pools (`shared/stash.ts`, tested): Chilling (pumped
  under an hour ago) → Chilled (the pitcher), Frozen → Thawing → Chilled.
  Pool amounts are never stored: `stashNow` replays the whole history of
  stash rows (milk added, tosses, freezer bags poured from the pitcher, thaw
  times) and bottles with `from_stash` in time order, oldest-limit first. It
  runs on the server (`GET /api/stash`, read by `src/useStash.ts`), never on a
  window of recent rows: a partial replay lets milk that older bottles drank
  look untouched. Limits follow the CDC (fresh 4 days, thawed 24
  hours, frozen 6–12 months); milk past its limit stays counted, with a
  warning, until it's used or tossed. Nothing drops out on its own.
- Each freezer bag has a `purpose`: feed (the default), bath, sick (pumped
  while the nursing parent was sick, kept for when the baby has the same
  thing; the note says what, e.g. "cold") or other. Only feeding milk is the freezer
  total; the rest is `aside`. Bath and other milk is never drinkable: it can't
  be thawed, and "Used" sets `spent_at`. Sick milk thaws like any other.
- Sleep is a log kind (`kind = 'sleep'`), timed like nursing, with rules in
  `shared/sleep.ts` (tested in `tests/sleep.test.ts`). Nap or night is set from
  the start time and the night hours in Settings (`night_start`/`night_end`,
  7 PM to 7 AM by default) and can be changed per entry. `sleep_where` (bassinet,
  crib, held, car seat, stroller) shows the AAP safe-sleep note for anything
  but the bassinet or crib. Totals are computed: a night across midnight counts on each
  day by its minutes (`dailyTotals`). A sleep timer doesn't keep the screen
  on, and there are no sleep reminders. Siri: `what: "asleep"` starts
  a sleep timer, `what: "woke"` stops it. Settings → Show sleep (`show_sleep`,
  off by default, like `show_nursing`) hides sleep from Today, Reports and the
  Siri steps until the family starts tracking it; `logKinds` in `src/kinds.ts` lists
  the Log buttons.
- History from Huckleberry comes in through `shared/import.ts` (parsed on
  the phone, previewed, then `POST /api/import`). Imported ids start `hb-`
  and are made from the row's contents, so re-importing a file adds nothing;
  the server also skips rows matching an entry already logged in the app
  (same kind, same minute). `tests/import.test.ts` uses the real export's shape.

## Charts

- Built with the dataviz skill's rules: thin marks, recessive grid, numbers
  in text colours (never the series colour), tap a mark for its value, a
  table view on every chart. Code: `src/components/Charts.tsx`, numbers in
  `shared/charts.ts`.
- The seven kind colours (`--k-*` in `styles.css`) were validated as a set
  with the skill's palette checker in both themes, in this order: bottle →
  pump → nurse → stash → diaper → activity → sleep (each neighbour ≥ 8
  colour-blind ΔE and ≥ 15 normal). Change them only by re-running it. Where
  kinds share one view (the week strip), shape carries kind as well as
  colour: sleep is a thin rail down the left edge.
- Growth uses the WHO Child Growth Standards (`shared/who.ts`, tables in
  `shared/who-data.ts`, generated by `design/who_tables.py`, which checks
  them against WHO's published medians). A Both / Doctor / Home switch
  filters by `source` (remembered per phone as `ct.growth.where`);
  home points are rings, so shape carries it too. `CurveChart` pinch-zooms
  the time axis with its own touch handlers (`touch-action:
  pan-y`, so the page still scrolls); zoomed, y fits the points in view.

## Health

- Medicines and doses: `medicines` and `doses`, both soft-deleted for Undo
  (a removed medicine's doses are hidden with it), rules in `shared/health.ts` (tested).
  Each active medicine gets its own card on Today; Baby → Health holds the
  list and history; Reports shows doses in Day, Week and Month.
- A medicine's plan (`planOf`): set times each day (`times`), every N hours
  (`every_hours`, from the last dose) or as needed. A dose counts on its own
  local day (`doseDay`) and toward the nearest set time not yet given
  (`slotsOn`). Reminders come at each dose time and once more an hour later
  if it's still not given (`dueMedReminder`; `sent_med` keeps the keys sent).
  Siri logs a dose with `what: "medicine"` and a `name`.
- Health part 2 (`shared/care.ts`, tested): temperatures (stored in °C, with
  the unit and method typed; `feverAdvice` uses the AAP thresholds by method,
  and any fever under 3 months means "call now"), doctor visits (the AAP
  well-child schedule, `wellPlan`; a finished visit's measurements become a
  Growth entry, its screenings and shots are kept with it), and vaccine doses
  against the AAP 2026 schedule (`vaccinePlan`). API: `/api/care/{temps,
  visits,vaccine_doses}`. Baby → Health has tabs: Medicines, Sick, Visits,
  Vaccines; Today shows a fever alert and the next checkup.

## Monthly recap

- Wrapped-style slides for each month of the baby's life. Periods run
  between month-birthdays (`recapPeriod` in `shared/recap.ts`, tested); a
  month is ready the day it ends. `buildRecap` makes every number from the
  log, growth and milestones; nothing is stored. `GET /api/recap/:n`
  (`server/recap.ts`) gathers the rows; the stash total is `stashNow` as of
  the period's end.
- `src/recap/`: `slides.ts` draws each slide on a canvas (a slide with no
  data is skipped), `RecapViewer.tsx` plays them (tap, hold to pause, no
  fade or auto-advance under Reduce Motion), `gif.ts` makes a 720 × 1280 GIF
  on the phone with gifenc (a lazy chunk) and hands it to the share sheet.
  `RecapCard` sits at the top of Reports; `#/reports?recap=N` opens one.
- The `--recap-*` colours are the same in both themes on purpose: a shared
  GIF shouldn't depend on the phone's mode.
- The push (`dueRecap`) comes at 9 AM home time on the month-birthday, once
  (`sent_recap`), unless `recap_alert` is off in Reminders.

## Reminders and Siri

- Push reminders: rules in `shared/reminders.ts` (tested), Web Push
  encryption and VAPID in `shared/push.ts` (WebCrypto only; tested by
  decrypting as the phone would). The scheduled Worker in `cron/` runs
  `runReminders` every 5 minutes. The signing key lives in D1 (`push_key`),
  never in a secret, chat or the repo. Push endpoints are allow-listed
  (`isPushEndpoint`), so the server never posts to an arbitrary URL.
- Siri Shortcuts keys are `devices` rows with `kind = 'shortcut'`; the
  router lets them reach only `/api/quick`. Keep it that way.

## Themes

- A theme is a friend (elephant Ellie, the default; lion Leo, blue; bear
  Honey, yellow) plus the app's colours. The list is `THEMES` in
  `shared/themes.ts`; the choice is the `theme` setting (family-wide,
  validated with `isTheme`), cached on the phone as `ct.theme` so the first
  paint is right. `applyTheme` in `src/icons.tsx` sets `data-theme` on
  `<html>`, the status-bar colour and the art.
- Art lookup: `Art`, `Icon` and `artUrl` try `src/icons/themes/<id>/<name>`
  first, then `src/icons/<name>`. A theme draws exactly the files in
  `themedArt()` (mascot, scenes with `-dark` twins, stickers, avatars,
  `celebrate/treat`, `tabs/today`, `settings/profile`); everything else is
  shared. Other themes' art is never inlined into the bundle
  (`assetsInlineLimit` in `vite.config.ts`).
- The bow is the girl's: with `sex = 'girl'` (`wearsBow`) the friend wears
  it; for a boy or no sex set, every picture of the friend (`bowArt()`) comes
  from a `no-bow/` folder first (`src/icons/no-bow/`,
  `src/icons/themes/<id>/no-bow/`). Remembered on the phone as `ct.bow`.
  The home-screen icon drops it with `APP_ICON_BOW=false`.
- In text, name the friend with `useFriend()` (`friend.name`), never
  "Ellie". Art names are generic: `illustrations/mascot`, `celebrate/treat`.
- All art is one style, the soft cut-out (thin tinted outlines, never black;
  rules in `docs/ICONS.md`), drawn by `design/make_theme.py` from
  `design/themes.py` (heads, palettes), `design/stickers.py` (stickers) and
  `design/pictures.py` (mascot, scenes, avatars, confetti, recap, app icon).
  Don't edit the SVGs. The other UI icons are drawn by hand. The home-screen icon is build-time
  (`APP_ICON`, `design/app-icons/<id>/`).
- Theme colour blocks never touch `--k-*` or `--recap-*`, and each dark block
  sets every token its light block does. `tests/themes.test.ts` checks this
  and that every theme's set of files is complete.
- A new theme: follow `.claude/skills/new-theme/SKILL.md`. Friends are
  original animals, never a copy of an existing character.

## Pronouns, names and the first run

- How the app talks about the baby comes from the profile: `pronouns`
  (she / he / they), or from `sex` if not set (`pronounsOf` in
  `shared/pronouns.ts`, tested). Any text that mentions the baby is written in
  the "they" form with tokens, `{they}`, `{them}`, `{their}`, `{themself}`,
  `{they VERB}` (e.g. `{they seem}`), `{name}` and `{name’s}`, and filled by
  `say()`: `<Say t="…" />` or `useSay()` in the app, `say()` on the server.
  Never write she/he/her/his in UI text.
- Caregivers are two fixed slots, `role` `a` and `b`, with names the family
  sets. Their avatars are `avatars/a` (rose) and `avatars/b` (teal). Never
  write "Mom" or "Dad" in UI text; use the caregiver's name.
- The app's name is set at build time (`APP_NAME`, `src/appName.ts`,
  `vite.config.ts` writes it into `index.html` and the manifest), default
  "Baby Tracker". In the app, use the baby's name from the profile.
- A fresh database has an empty baby name; `WelcomePage` asks for the
  details before anything else.

## Rules

- **Target is iOS Safari standalone.** No `BarcodeDetector`, no Vibration API,
  no Web Share Target, and redirects to another origin break out of the app
  (hence device pairing, not Cloudflare Access).
- **The CSP is strict** (`public/_headers`): images, fonts and scripts come
  from our own origin only.
- **Private by design.** `noindex` on every response, `robots.txt` disallows
  all, and the README advises keeping the baby's name out of the hostname
  (certificate logs are public). Never log or send family data anywhere but
  the family's own Cloudflare account.
- **Totals are computed** (oz today, diapers today, side to start next, age),
  never stored.
- **Units:** amounts are stored in metric (ml, grams, mm) at full precision,
  with the unit they were typed in kept alongside. Inputs let you pick the
  unit; reports convert to the defaults in Settings. All conversion is in
  `shared/units.ts`.
- **Schema changes are new files** in `migrations/`, never edits to applied
  ones. Writable columns are whitelisted in the API (`BABY_FIELDS` and
  friends); check export still round-trips when adding one.
- **Every write records a change** (`touch()` in `server/changes.ts`, batched
  with the write) so the other phone picks it up within ~15 s.
- **Every entry is tagged with a caregiver.** Each phone belongs to one of
  the two caregivers (set at pairing, changeable in Settings); entries default to the phone's
  owner and can be changed.
- **Restore only runs on an empty database.** A new table goes in
  `BACKUP_TABLES` (`shared/backup.ts`); `tests/backup.test.ts` fails until it
  does, and round-trips every table through export and restore.
- **localStorage goes through `src/storage.ts`** (try/catch). It holds only
  the device token and view preferences.
- **Motion:** short and celebratory only, and none under Reduce Motion.
- **Icons** are the custom set listed in `docs/ICONS.md`, in
  `src/icons/` (per-theme art in `src/icons/themes/`). UI icons are `currentColor` SVGs (24 × 24, 2 px round strokes)
  via the `Icon` component, never an icon font or a remote file. A new icon
  goes in `ICONS.md` first.
- **Roadmap:** what's next, in order, is the table in `docs/PLAN.md` (iron,
  teeth, solids and allergens), based on AAP guidance.
- **Secrets** (Cloudflare token, setup code, backup token) never go in chat,
  commits or the client bundle.
- **Medical content** (fever thresholds, safe sleep, schedules) follows
  published AAP, CDC and WHO guidance; cite the source in code comments and
  keep the "pediatrician's advice comes first" notes.
