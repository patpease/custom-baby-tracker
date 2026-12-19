# Custom Baby Tracker 🐘

A private baby tracker for your family, from newborn to toddler: feeds,
pumping and the milk stash, diapers, sleep, growth on the WHO curves, CDC
milestones with photos, medicines, temperatures, doctor visits and vaccines.
It is a home-screen web app for iPhone that you host yourself on Cloudflare's
free tier. Your data lives in your own Cloudflare account, not on a company's
servers.

It was built by one family with [Claude Code](https://claude.com/claude-code)
and is shared so other families can run their own copy and shape it to fit.

> **Not medical advice.** The fever thresholds, safe-sleep notes, well-child
> visit schedule and vaccine schedule follow published AAP, CDC and WHO
> guidance (as of 2026) to help you keep records. Your pediatrician's advice
> comes first.

<p align="center">
  <img src="docs/screenshots/today.png" width="200" alt="Today: time since the last feed, amount fed against the daily target, pumping, diapers, milk in the fridge and sleep">
  <img src="docs/screenshots/charts.png" width="200" alt="Reports: pumping by time of day and diapers per day charts">
  <img src="docs/screenshots/growth.png" width="200" alt="Growth on the WHO percentile curves, doctor and home measurements">
  <img src="docs/screenshots/today-dark.png" width="200" alt="Today in dark mode, for night feeds">
</p>
<p align="center">
  <img src="docs/screenshots/milestones.png" width="200" alt="CDC milestone checklists with stickers">
  <img src="docs/screenshots/recap.png" width="200" alt="The monthly recap, shareable as a GIF">
</p>
<p align="center"><sub>Screenshots use made-up demo data.</sub></p>

## What's in it

| Area | What you get |
|---|---|
| **Today** | Time since the last feed, amount fed against a daily target, diapers, pumped today, a live timer card, the next checkup, and a fever alert if needed. |
| **Logging** | Bottles (breast milk or formula), nursing (sides, optional timer), pumping (left/right/both), diapers (colour, consistency), sleep (nap or night, where), activities. Two taps for most entries. Everything works offline and syncs later. |
| **Milk stash** | Fridge and freezer milk tracked as it's added, frozen, thawed and drunk, with CDC time limits and "use this first" warnings. |
| **Reports** | Day, Week and Month views, trend charts with a table view, and a Wrapped-style monthly recap you can share as a GIF. |
| **Baby** | Profile, growth on the WHO percentile curves, CDC milestone checklists with dates, notes and photos, and Health: medicines, sick days, doctor visits and vaccines. |
| **Two phones** | Each caregiver pairs a phone, and entries appear on the other phone within about 15 seconds. |
| **Reminders** | Optional push notifications for feeds, pumping, medicines and the monthly recap (iOS 16.4 or later). |
| **Siri** | "Hey Siri, log a bottle", "How's Ava?", and more, through Shortcuts. |
| **Backups** | A nightly copy to a private GitHub repository, a download button, and import from Huckleberry. |

Each family sets these when the app is first opened, and can change them later:

- The baby's name, and whether the app says **she, he or they**.
- What the two caregivers are called (Mom, Dad, Mama, Papa, Grandma, a first
  name…).
- **Who pumps and nurses**: one caregiver, or "either" to pick on each entry.
- A **theme**: Ellie the elephant (lilac), Leo the lion (blue) or Honey the
  bear (yellow). See [Themes](#themes).
- Units (oz or ml, lb or kg, in or cm), the night hours for sleep, a daily
  feeding target, and whether nursing and sleep tracking are shown at all.

## What you need

- **Two iPhones** (it works on one) with Safari. The app is built for iOS
  home-screen mode. Android and desktop browsers mostly work but aren't
  tested.
- A free **Cloudflare** account. The app runs on Pages, D1 (the database), R2
  (milestone photos) and one small scheduled Worker (reminders), all within
  the free tier for one family.
- A free **GitHub** account, to keep your copy of the code and deploy it.
- A computer with **Node.js 22** and **git**, for the one-time setup.
- Optional: a domain you already manage in Cloudflare (for example
  `tracker.yourname.com`). Without one, the app lives at
  `your-project.pages.dev`.

## Set it up (about 30 minutes)

### 1. Make your copy

Click **Use this template** (or fork) on GitHub to make your own repository.
It can be public or private: the code holds no family data. Then clone it:

```bash
git clone https://github.com/YOU/your-tracker.git
cd your-tracker
npm ci
npm test
```

### 2. Make a Cloudflare API token

In the Cloudflare dashboard, go to **My Profile → API Tokens → Create Token →
Custom token**, and give it these permissions:

| Scope | Permission |
|---|---|
| Account · Cloudflare Pages | Edit |
| Account · D1 | Edit |
| Account · Workers R2 Storage | Edit |
| Account · Workers Scripts | Edit |
| Zone · DNS | Edit (only if you use your own domain) |
| Zone · Zone | Read (only if you use your own domain) |

Copy the token, and your **Account ID** from the dashboard's home page (right
sidebar). Keep both in your password manager. Never commit them or paste them
into a chat.

### 3. Choose names (privacy matters here)

- **`PROJECT`**: a short lowercase name such as `smith-tracker`. It becomes
  `smith-tracker.pages.dev`, so it must be unique across Cloudflare.
- **`DOMAIN`** (optional): for example `tracker.example.com`.
- **`APP_NAME`** (optional): the name under the home-screen icon, such as
  `Ava’s Tracker`. It defaults to **Baby Tracker**.
- **`APP_ICON`** (optional): the friend on the home-screen icon, `elephant`
  (the default), `lion` or `bear`, and **`APP_ICON_BOW`** = `false` to draw
  it without the bow. See [Themes](#themes).

The project name and domain show up in public certificate logs, and the app
name is in the page that anyone with the address can load (the data is not).
The original family kept the baby's name and the word "baby" out of the
address for that reason. The app also sends `noindex` on every response and
blocks all crawlers in `robots.txt`.

### 4. Run the setup script

```bash
export CLOUDFLARE_API_TOKEN=…   # from step 2
export CLOUDFLARE_ACCOUNT_ID=…
PROJECT=smith-tracker DOMAIN=tracker.example.com APP_NAME="Ava’s Tracker" npm run setup
```

`scripts/setup.sh` creates the D1 database and runs the migrations. It then
creates the photo bucket and the Pages project, and makes a **setup code**,
saved in `.setup-secrets.txt` (git ignores it). Finally it deploys the app and
the reminders Worker and, if you gave a domain, attaches it. It's safe to run
again.

Then commit the two config files it filled in, so deploys from GitHub use
them:

```bash
git add wrangler.toml cron/wrangler.toml
git commit -m "Point at my Cloudflare project"
git push
```

### 5. Turn on deploys from GitHub (recommended)

In your repository, under **Settings → Secrets and variables → Actions**:

- **Secrets:** `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- **Variables:** `DEPLOY` = `true`, and `APP_NAME`, `APP_ICON` and
  `APP_ICON_BOW` if you chose them.

From now on, every push to `main` runs the tests, applies new database
migrations, and deploys the app and the reminders Worker
(`.github/workflows/deploy.yml`). To redeploy without a code change, use
**Actions → Deploy → Run workflow**.

### 6. Put it on the phones

1. On the first iPhone, open **Safari** and go to your app's address.
2. Tap **Share → Add to Home Screen → Add**.
3. Open the app **from the new icon**, not from Safari.
4. Pick **Caregiver 1** or **Caregiver 2**, and type the setup code from
   `.setup-secrets.txt`. It only works while no phone is connected.
5. Fill in the **Welcome** screen: pick a friend (the theme), then the baby's
   name, birth date, pronouns, what you're each called, and who pumps and
   nurses.
6. On the second iPhone, do steps 1–3. On the first phone, go to **Settings →
   Show a pairing code**, and type that code on the second phone. It works
   once, for 10 minutes.

A lost phone can be disconnected under **Settings → Connected phones**.

### 7. Optional extras

- **Reminders:** on each phone, **Settings → Reminders**. Each phone picks
  its own feed and pumping hours. They need iOS 16.4 or later and the app
  opened from the home screen.
- **Siri:** **Settings → Siri Shortcuts** makes a key that can only log
  entries and read a status, and walks you through building each Shortcut.
- **Nightly backups:** see [Backups](#backups).
- **Coming from Huckleberry:** see [Importing from Huckleberry](#importing-from-huckleberry).

## Themes

The tracker comes with three themes. Each has its own friend in the scenes,
the 31 milestone stickers, the caregiver avatars, the celebration confetti,
the Today tab icon and the app's colours, in light and dark mode.

| Theme | Friend | Colours | Confetti treat |
|---|---|---|---|
| `elephant` (default) | Ellie | Lilac-grey, pink inner ear | Peanut |
| `lion` | Leo | Blue, with a scalloped mane | Paw print |
| `bear` | Honey | Yellow | Honey pot |

![The milestone stickers in each theme: Ellie the elephant, Leo the lion and Honey the bear](docs/screenshots/themes.png)

Pick one on the Welcome screen or in **Settings → Theme**. It's a family
setting, so both phones change together, and **Settings → picture book**
shows every piece of art in the current theme.

The friend wears a **bow for a girl** and none for a boy (or when it isn't
set), following **Baby → Profile → Growth charts for**. Every scene, sticker
and picture of the friend changes with it, in all three themes.

The **home-screen icon** is the one thing a setting can't change, because
an iPhone keeps the icon it was given. Choose it when you build with
`APP_ICON` (`elephant`, `lion` or `bear`): pass it to `npm run setup`, or set
it as an Actions variable for GitHub deploys. The icon wears the bow too;
add `APP_ICON_BOW=false` for one without it. To switch later, change it,
redeploy, then remove the app from the home screen and add it again. Your
data is kept, but a re-added app has to be paired again, so do one phone at a
time and pair it with a code from the other (**Settings → Show a pairing
code**).

### Make your own theme

Every picture is drawn in code (`design/themes.py`, `design/make_theme.py`),
so a new friend is a few hundred lines of Python, not a design job. The repo
includes a Claude Code skill for it,
[`.claude/skills/new-theme/SKILL.md`](.claude/skills/new-theme/SKILL.md).
Open your copy in Claude Code and type `/new-theme`, or ask for "a fox theme
in orange called Pip". Claude asks what it needs, draws the friend, its
stickers, scenes, avatars and icons, adds its colours, and checks it with the
tests and screenshots. The same file is a written guide to the framework if
you'd rather do it yourself.

## Backups

The [`backup-repo/`](backup-repo/) folder is a ready-made private backup.
Copy it into a **new private repository** and follow its README. Every night
a GitHub Action saves `tracker.json` (every entry, measurement, milestone,
the profile and settings) and the milestone photos, and commits only what
changed. It uses a `BACKUP_TOKEN` secret, set to the same value on the Pages
project and on that repository. The token can only export, fetch photos for
the backup, and restore into an empty tracker.

On a phone, **Settings → Download a backup** saves the same `tracker.json`
(without photos) to Files.

### Restoring from a backup

Restore only works into an **empty** tracker (no entries, stash, measurements
or milestones), so it can never overwrite real data. Into a fresh database:

```bash
npm run db:migrate
BACKUP_TOKEN=… node scripts/restore.mjs ../your-backup-repo https://your-app-address
# or a downloaded file:  node scripts/restore.mjs ~/Downloads/baby-tracker-2026-01-31.json
```

Then pair a phone with the setup code (it works again because no phones are
connected) and the other phone from Settings.

### Importing from Huckleberry

In Huckleberry, export your data as CSV and save it to Files. Then, on either
phone, go to **Settings → Import from Huckleberry**. It shows what it found
before adding anything, including any rows it left out and why. Bottles,
pumping and diapers come across. Importing a newer export later only adds
the new rows.

## How it's built

| Piece | What |
|---|---|
| Front end | Preact and Vite, installed as a home-screen web app |
| API | Cloudflare Pages Functions, one hand-rolled router in `functions/api/[[route]].ts` |
| Database | Cloudflare D1. Schema in `migrations/`; amounts stored in metric with the typed unit kept |
| Photos | A private R2 bucket, served only to paired phones |
| Who can get in | Paired phones only. Each phone holds a random token, and the database keeps only its hash. No accounts, no passwords, no third-party sign-in. |
| Live updates | Every write adds a row to `changes`; open phones ask what changed every 15 s (about 5 s while a timer runs) |
| Offline | Every change goes through a queue in IndexedDB, shows at once, and is sent in order when there's a connection |
| Reminders | Web Push from a scheduled Worker (`cron/`) every 5 minutes; the signing key is made on first use and kept in D1 |

```
functions/api/[[route]].ts   every /api route
server/                      the API's handlers: pairing, log, stash, health, push, backups
shared/                      rules used by both the phone and the server (tested in tests/)
src/                         the app (pages/, components/, recap/, styles.css)
src/icons/                   the icon set (docs/ICONS.md); themes/<id>/ holds Leo's and Honey's art
design/                      scripts that draw the art (make_theme.py) and build the WHO tables
migrations/                  D1 schema
cron/                        the reminders Worker
scripts/setup.sh             one-time Cloudflare setup and first deploy
scripts/restore.mjs          restore a backup into an empty tracker
backup-repo/                 a template for your private nightly backup
```

## Developing

```bash
npm ci
npm test
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run pages:dev           # app, API and local D1 on http://localhost:8788
```

Pair the local app with the `SETUP_CODE` from `.dev.vars`. UI changes should
be checked at 390 px wide in both light and dark mode.

### Making it yours with Claude

The app was built with Claude Code, and [`CLAUDE.md`](CLAUDE.md) explains how
the code fits together and the rules it follows: privacy, units, offline,
icons, backups. Open your copy in Claude Code and ask for what your family
needs. Examples: "add a bath log", "track tummy time", "make a green frog
theme" (see [Make your own theme](#make-your-own-theme)), "add a third
caregiver". Ask it to run `npm test && npm run build`
before you push.

What's built, what's planned and what's only an idea is in
[`docs/PLAN.md`](docs/PLAN.md). Pull requests are welcome and are reviewed
before they reach `main`: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

A tip if you use Claude Code in the cloud: deploying from a cloud session may
not work, because its network proxy can replace the short-lived upload pass
Pages uses for files. Push to GitHub and let the Deploy workflow do it.

## Credits

The Ellie, Leo and Honey art, icons and scenes were drawn in code by Claude (`design/`,
`docs/ICONS.md`). Growth curves use the WHO Child Growth Standards.
Milestones follow the CDC's "Learn the Signs. Act Early." checklists. Health
schedules follow the AAP.

## License

[MIT](LICENSE). Use it, change it, share it.
