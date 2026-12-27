# Icon inventory

The Ellie set, drawn by Claude and reviewed in batches on a contact sheet in light and dark mode. The
app loads them through `src/icons.tsx` (`<Icon>` for UI icons, `<Art>` for
full-colour art). `tests/icons.test.ts` checks every name used in the code and
every ✅ file below exists.

## Themes

Ellie (the elephant) is the default theme and owns every file listed below.
Two more friends come with the app: **Leo**, a blue lion, and **Honey**, a
yellow bear. Each draws its own copy of the animal-specific files under
`src/icons/themes/<id>/` (the list is `themedArt` in `shared/themes.ts`):

- `illustrations/mascot` and the five scenes with their `-dark` twins
- every milestone sticker
- `avatars/a` and `avatars/b`
- `celebrate/treat` (Ellie's peanut, Leo's paw print, Honey's honey pot)
- `tabs/today` and `settings/profile` (the friend's face as a line icon)

Everything else is shared. `src/icons.tsx` looks a name up in the current
theme's folder first and falls back to `src/icons/`.

The bow is the girl's. Every picture of the friend (`bowArt` in
`shared/themes.ts`: mascot, scenes, stickers) has a bow-less twin in a
`no-bow/` folder (`src/icons/no-bow/` for Ellie, `src/icons/themes/<id>/no-bow/`
for the others), shown when the baby's profile says boy or isn't set. The
generator draws both; the caregiver-1 avatar's bow is the grown-up's and
stays. Every friend is drawn by `design/make_theme.py` from `design/themes.py`;
Leo's and Honey's app icons are in `design/app-icons/<id>/`, Ellie's in `public/`. Adding a friend:
`.claude/skills/new-theme/SKILL.md`.

## How the files are made

| Kind | Canvas | Colour |
|---|---|---|
| **UI icons** (tabs, actions, settings, options) | `viewBox="0 0 24 24"`, 2 px margin | One colour, `currentColor`. Stroke 2 px, round caps and joins. Closed shapes are filled with the same colour at 20% (`fill-opacity=".2"`); plain signs (arrows, plus, check) stay lines. |
| **Art** (Ellie, illustrations, milestone stickers, avatars) | 200 × 200 (stickers, mascot, avatars), 240 × 180 (scenes, recap), 72 × 72 (confetti) or 512 × 512 (app icon) | Full colour from the palette; must read on lilac cream `#F7F4FC` and night `#17152A`. |

Plain SVG only: no raster images, text, scripts, links or external fonts.
Palette: Ellie `#C1B7EE`, her outline `#6F60AE`, lilac cream `#F7F4FC`, inner
ear `#FFC2D6`, rose `#B8336A`, butter `#FFD66B`, mint `#9EE6CF`, ink `#2E2A4A`,
night `#17152A`.

## Phase 1 (done)

| | File | Where |
|---|---|---|
| ✅ | `tabs/today.svg` | Today tab (Ellie's face) |
| ✅ | `tabs/reports.svg` | Reports tab |
| ✅ | `tabs/baby.svg` | Baby tab (bodysuit) |
| ✅ | `tabs/settings.svg` | Settings tab |
| ✅ | `actions/close.svg` | Close a sheet |
| ✅ | `actions/plus.svg` | Stepper, add |
| ✅ | `actions/minus.svg` | Stepper |
| ✅ | `actions/check.svg` | Done |
| ✅ | `settings/phone.svg` | Connected phones |
| ✅ | `settings/add-phone.svg` | Add a phone |
| ✅ | `settings/caregivers.svg` | This phone, names |
| ✅ | `settings/units.svg` | Units for reports |
| ✅ | `settings/profile.svg` | Baby profile |
| ✅ | `illustrations/mascot.svg` | Pairing, empty states, Baby page |

App icon: `public/icon.svg` (master), PNGs from `npm run icons`.

## Batch 1: log and actions

| | File | Where |
|---|---|---|
| ✅ | `log/bottle.svg` | Log a bottle (activity colour: amber) |
| ✅ | `log/pump.svg` | Log pumping (violet) |
| ✅ | `log/nurse.svg` | Log nursing (pink) |
| ✅ | `log/diaper.svg` | Log a diaper (teal) |
| ✅ | `log/stash.svg` | Milk stash (bag with a drop) |
| ✅ | `log/activity.svg` | Activities (toy blocks) |
| ✅ | `actions/start.svg` | Start a timer |
| ✅ | `actions/pause.svg` | Pause a timer |
| ✅ | `actions/stop.svg` | Stop a timer |
| ✅ | `actions/switch-side.svg` | Switch nursing side |
| ✅ | `actions/timer.svg` | Optional live timer |
| ✅ | `actions/back-date.svg` | Change when it happened |
| ✅ | `actions/edit.svg` | Edit an entry |
| ✅ | `actions/undo.svg` | Undo toast |
| ✅ | `actions/delete.svg` | Delete an entry |
| ✅ | `actions/note.svg` | Add a note |
| ✅ | `actions/photo.svg` | Add a photo (milestones) |
| ✅ | `actions/back.svg` | Back |
| ✅ | `actions/chevron.svg` | Row disclosure |
| ✅ | `actions/more.svg` | More options |

Review sheet: `node scripts/contact-sheet.mjs sheet.png log actions` (set
`CHROMIUM_PATH` if Playwright's browser isn't found).

## Batch 2: options

| | File | Where |
|---|---|---|
| ✅ | `options/side-left.svg` | Nursing / pumping side: left |
| ✅ | `options/side-right.svg` | Right |
| ✅ | `options/side-both.svg` | Both |
| ✅ | `options/diaper-wet.svg` | Diaper: wet |
| ✅ | `options/diaper-dirty.svg` | Dirty |
| ✅ | `options/diaper-both.svg` | Wet and dirty |
| ✅ | `options/watery.svg` | Consistency: watery |
| ✅ | `options/seedy.svg` | Seedy |
| ✅ | `options/soft.svg` | Soft |
| ✅ | `options/formed.svg` | Formed |
| ✅ | `options/hard.svg` | Hard |
| ✅ | `options/flag.svg` | Worth a call to the pediatrician (black after the first days, red, white/grey) |
| ✅ | `options/fridge.svg` | Stash: fridge |
| ✅ | `options/freezer.svg` | Stash: freezer |
| ✅ | `options/chilling.svg` | Stash: chilling, just pumped and cooling (v1.3) |
| ✅ | `options/thawing.svg` | Stash: a frozen bag thawing in the fridge (v1.3) |
| ✅ | `options/home.svg` | Measured at home |
| ✅ | `options/doctor.svg` | Measured at the doctor |
| ✅ | `options/tummy-time.svg` | Activity: tummy time |
| ✅ | `options/bath.svg` | Bath |
| ✅ | `options/outside.svg` | Outside time |
| ✅ | `options/reading.svg` | Reading |

Stool colours are not icons: they are real-colour swatches (`.stool-swatch`)
filled from the `--stool-*` tokens in `src/styles.css` (yellow, mustard, green,
brown, black, red, white/grey), the same in both themes, with a theme edge.

## Batch 3: avatars

| | File | Where |
|---|---|---|
| ✅ | `avatars/a.svg` | Caregiver 1: rose disc, butter bow, lashes |
| ✅ | `avatars/b.svg` | Caregiver 2: teal disc, round glasses |

Round badges (white ring, same disc colours in every theme) with a grown-up
version of the theme's friend. `viewBox="0 0 200 200"`;
shown at 44 px in lists and 26 px on entries. `avatarName(role)` in
`src/icons.tsx` picks the file.

## Batch 4: scene illustrations and confetti

Scenes are 240 × 180, drawn by `design/pictures.py` (regenerate with
`python3 design/make_theme.py`). The friend is the same one as in the
stickers. What is near has a tinted outline and one shade; sky, hills and far
trees are flat, so the friend stands out. The mascot and the app icon have the
stickers' white edge; confetti has the outline and no edge. Each scene has a `-dark` night twin that
`<Art>` swaps in under dark mode.

| | File | Where |
|---|---|---|
| ✅ | `illustrations/pond.svg` | Today, nothing logged yet: Ellie asleep by a pond, a duckling on the water (and `-dark`) |
| ✅ | `illustrations/hilltop.svg` | Gallery: Ellie on a hilltop under a big tree (and `-dark`) |
| ✅ | `illustrations/home.svg` | Pairing: a little gabled cottage with a porch (and `-dark`) |
| ✅ | `illustrations/platform.svg` | Offline (Phase 2): waiting on a commuter-rail platform, purple train (and `-dark`) |
| ✅ | `illustrations/spilled-milk.svg` | Something went wrong (Phase 2): a tipped bottle under a maple (and `-dark`) |
| ✅ | `celebrate/star.svg` | Celebration burst |
| ✅ | `celebrate/heart.svg` | Celebration burst |
| ✅ | `celebrate/treat.svg` | Celebration burst: the theme's own piece (Ellie's peanut) |
| ✅ | `celebrate/leaf.svg` | Celebration burst (New England maple) |

## Batch 5: milestone stickers

Thirty-one 200 × 200 cut-out stickers (the Newborn cord sticker added in v1.6.3), one per milestone in `shared/stickers.ts`
(from the CDC "Learn the Signs. Act Early." checklists), drawn by
`design/stickers.py` (run by `design/make_theme.py`) in the soft cut-out style: the friend with a big
head and a small body plus a prop, tinted outlines, a patch
of colour for the age, and a white edge cut around the shape that makes them
read on both themes, so they have no night twins.

The rules, so new ones match:

- The friend fills the sticker; the pose shows the milestone, then one prop.
- Arms are the same length in every picture (about 40 to 50 on the 200 canvas):
  move the head or the prop, never stretch an arm.
- Outlines are a deeper shade of each part's own colour, never black. Only
  the eyes are dark.
- One soft shade per shape, along the lower right. No gradients or filters.
- Anything outside the patch is drawn with `solid()`, so the white edge
  follows it.
- No text elements: speech bubbles hold hearts, pictures or drawn letters.

| | File | Milestone |
|---|---|---|
| ✅ | `stickers/cord.svg` | Newborn: Cord falls off (the clamp tossed away, a new belly button) |
| ✅ | `stickers/smiles.svg` | 2 months: Smiles at you |
| ✅ | `stickers/head-up.svg` | 2 months: Holds head up on tummy |
| ✅ | `stickers/coos.svg` | 4 months: Coos and makes sounds back |
| ✅ | `stickers/holds-toy.svg` | 4 months: Holds a toy |
| ✅ | `stickers/pushes-up.svg` | 4 months: Pushes up on elbows |
| ✅ | `stickers/hands-to-mouth.svg` | 4 months: Brings hands to mouth |
| ✅ | `stickers/laughs.svg` | 6 months: Laughs |
| ✅ | `stickers/raspberries.svg` | 6 months: Blows raspberries |
| ✅ | `stickers/rolls-over.svg` | 6 months: Rolls from tummy to back |
| ✅ | `stickers/mirror.svg` | 6 months: Likes the mirror |
| ✅ | `stickers/sits.svg` | 9 months: Sits without support |
| ✅ | `stickers/peekaboo.svg` | 9 months: Plays peek-a-boo |
| ✅ | `stickers/babbles.svg` | 9 months: Babbles “mamama”, “bababa” |
| ✅ | `stickers/arms-up.svg` | 9 months: Lifts arms to be picked up |
| ✅ | `stickers/waves.svg` | 12 months: Waves bye-bye |
| ✅ | `stickers/mama-dada.svg` | 12 months: Calls you “mama” or “dada” |
| ✅ | `stickers/pulls-up.svg` | 12 months: Pulls up to stand |
| ✅ | `stickers/pincer.svg` | 12 months: Picks up with thumb and finger |
| ✅ | `stickers/first-steps.svg` | 15 months: Takes a few steps |
| ✅ | `stickers/claps.svg` | 15 months: Claps when excited |
| ✅ | `stickers/points.svg` | 15 months: Points to ask or show |
| ✅ | `stickers/stacks.svg` | 15 months: Stacks two blocks |
| ✅ | `stickers/scribbles.svg` | 18 months: Scribbles |
| ✅ | `stickers/books.svg` | 18 months: Looks at a book with you |
| ✅ | `stickers/spoon.svg` | 18 months: Tries to use a spoon |
| ✅ | `stickers/climbs.svg` | 18 months: Climbs on the couch |
| ✅ | `stickers/kicks-ball.svg` | 2 years: Kicks a ball |
| ✅ | `stickers/runs.svg` | 2 years: Runs |
| ✅ | `stickers/two-words.svg` | 2 years: Says two words together |
| ✅ | `stickers/stairs.svg` | 2 years: Walks up a few stairs |
| ✅ | `settings/gallery.svg` | Settings → Ellie's picture book |
| ✅ | `settings/backup.svg` | Settings → Backups (Phase 6) |
| ✅ | `settings/import.svg` | Settings → Import from Huckleberry (Phase 6) |
| ✅ | `settings/reminders.svg` | Settings → Reminders (Phase 7) |
| ✅ | `settings/siri.svg` | Settings → Siri Shortcuts, and a Shortcuts key under Connected phones (Phase 7) |

## v2: Health

| | File | Where |
|---|---|---|
| ✅ | `log/medicine.svg` | A dropper: medicine cards on Today, Baby → Health, the Reports calendar, Siri |
| ✅ | `log/temp.svg` | Thermometer: Temp on Today, Health → Sick, fever alerts (health part 2) |
| ✅ | `log/visit.svg` | Doctor's bag: Health → Visits, the visit card on Today |
| ✅ | `log/vaccine.svg` | Syringe: Health → Vaccines |

## v2: Sleep

| | File | Where |
|---|---|---|
| ✅ | `log/sleep.svg` | Crescent moon and a small z: Sleep button, the Sleep row while the baby's asleep, the sleep timer, Reports, Settings → Sleep |
| ✅ | `options/awake.svg` | A small sun: the Sleep row on Today while the baby's awake |
| ✅ | `options/bassinet.svg` | Bassinet: an oval basket on legs with a hood: where the baby slept |
| ✅ | `options/crib.svg` | Crib: where the baby slept |
| ✅ | `options/held.svg` | Two arms cradling: where the baby slept |
| ✅ | `options/car-seat.svg` | Car seat with handle: where the baby slept |
| ✅ | `options/stroller.svg` | Stroller with hood: where the baby slept |
| ✅ | `options/back-to-sleep.svg` | Baby lying on its back on a flat line: the safe-sleep note |

## Monthly recap

Art for the recap slides, 240 × 180, drawn in the palette. The slides use
existing art too: Ellie, the avatars, the stickers and the confetti pieces.

| | File | Where |
|---|---|---|
| ✅ | `recap/crown.svg` | A small gold crown: on the winner of each caregiver-vs-caregiver row |
| ✅ | `recap/bottles.svg` | Three baby bottles standing together: the Fed and Hungriest-day slides |
| ✅ | `recap/diapers.svg` | A stack of folded diapers: the Diapers slides |

New art goes in this file first, then
`design/` (scenes, stickers) or `src/icons/` (UI icons). Art that shows the
friend needs a version in every theme (add its name to `themedArt`).
