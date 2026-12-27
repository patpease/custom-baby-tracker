---
name: new-theme
description: Make a new picture theme for the tracker, a new animal friend with its own colours, stickers, scenes, avatars, icons and app icon, in the framework the elephant (Ellie), lion (Leo) and bear (Honey) themes use. Use when the family asks for a new theme, a different animal or mascot, their own icon set, or to recolour or change an existing friend.
---

# Make a new theme

A theme is a **friend** (an animal drawn in code) plus **colours** for the
app. Three come with the tracker: `elephant` (Ellie, lilac, the default),
`lion` (Leo, blue) and `bear` (Honey, yellow). This guide adds a fourth the
same way. Everything is drawn by Python scripts as plain SVG: no image files,
no downloads, no fonts. Read `CLAUDE.md` (Rules, Charts) and `docs/ICONS.md`
first.

Before you start, ask the family for anything they haven't said:

1. **The animal** and the friend's **name** (a short name the app can use in
   "Pip's picture book").
2. **The main colour** (the friend's colour), plus optional accents.
3. Their **treat**: a small confetti piece that belongs to this friend
   (Ellie's peanut, Leo's paw print, Honey's honey pot).

Keep the friend original: a generic cartoon animal in the house style. Don't
copy a character from a book, film, show or brand (its name, look, clothes or
colours), even if they ask for "something like" one. Offer an original friend
instead.

## How it fits together

| Piece | Where | What it does |
|---|---|---|
| Theme list | `shared/themes.ts` (`THEMES`) | id, name, animal, treat name, page background light/dark. The server accepts only these ids. |
| Drawing | `design/themes.py` | The two face functions (scenes, stickers), scene and sticker colours, treat, line icon, app-icon colours. |
| Generator | `design/make_theme.py` | Draws every file for a theme from `design/themes.py`. |
| Art | `src/icons/themes/<id>/` | The theme's own copies. `src/icons.tsx` looks here first and falls back to `src/icons/`. |
| Colours | `src/styles.css` | `:root[data-theme='<id>']` blocks, one light and one inside the dark media block. |
| App icon | `design/app-icons/<id>/` | Used when the app is built with `APP_ICON=<id>`. |
| Tests | `tests/themes.test.ts` | Fails until the theme is complete and its colours are consistent. |

The files a theme must draw are listed by `themedArt()` in
`shared/themes.ts`: the mascot, five scenes with `-dark` twins, every
milestone sticker, `avatars/a` and `avatars/b`, `celebrate/treat`, and the
face line icon as `tabs/today` and `settings/profile`. Everything else (UI
icons, star, heart and leaf confetti, recap art) is shared.

**The bow is the girl's.** Every picture of the friend (`bowArt()`: the
mascot, the scenes and the stickers) is drawn twice: with the bow, and
without it in a `no-bow/` folder beside the theme's files. The app shows the
bow when the baby's profile says girl (`wearsBow`) and the bow-less set for a
boy or when it isn't set. The caregiver-1 avatar's bow is the grown-up's and
stays either way. You don't draw the twins by hand: `make_theme.py` redraws
the friend with `bow=False` (`no_bow()` in `design/themes.py`), so your face
function only has to honour `bow`.

## Steps

Use an id that is one lowercase word, such as `fox`.

### 1. Register it

Add an entry to `THEMES` in `shared/themes.ts`:

```ts
{ id: 'fox', name: 'Pip', animal: 'fox', treat: 'Acorn', bg: ['#FDF5F0', '#1E1411'] },
```

`bg` must equal the `--bg` you choose in step 4 (light, dark). The test checks.

### 2. Draw the face

In `design/themes.py`, write a face function with **exactly** this signature,
modelled on `leo()` and `honey()`:

```python
def pip(cx, cy, s, eyes='closed', heart=False, bow=True, worried=False, rotate=0, mouth=None, trunk='down', hide_eyes=False):
```

The master is 512 × 512:

- Centre the head on **(256, 262)**, radius about **118 to 124**. Ears, mane
  or other shapes can reach out to about ±210 from the centre.
- Use the shared pieces so every friend has the same expressions:
  `eyes_svg(eyes)` (eyes at (214, 244) and (298, 244)), `brows_svg()` when
  `worried`, `heart_svg()` when `heart`, `bow_svg(x, y)` when `bow` (place it
  on the head's top right), cheeks at about (174, 298) and (338, 298), and
  `snout_mouth(mouth, trunk, y, nose_colour)` for the mouth under the nose.
  `trunk='up'` means "blowing a raspberry"; `snout_mouth` draws a tongue.
- Draw in this order: back shapes (mane, ears), head, eyes, cheeks, muzzle,
  nose, mouth, heart, bow. When `hide_eyes` is true, leave the eyes out.
- Draw the bow **only** with `bow_svg(...)` and **only** when `bow` is true.
  Nothing else in the face may depend on it, and nothing else may use the
  bow's colours (`#D9487F`, `#B8336A`): the tests find the bow by them. The
  face must look finished without it.
- Finish with `return place(cx, cy, s, rotate, body)`.
- Colours: keep `INK` (`#2E2A4A`) for eyes and lines, `PINK` for inner ears,
  `CHEEK` for blush. Put the friend's own colours in a dict, like `LEO`.

### 3. Fill in the theme

Still in `design/themes.py`, add a `Theme(...)` like `LION` or `BEAR` and add
it to `THEMES`:

- `day` and `night`: start from `{**DAY, ...}` and `{**NIGHT, ...}` and change
  the sky, hills, trees, stone, city, house, roof and platform keys toward the
  friend's colour. Keep grass and water greens and blues so scenes stay
  readable. Night colours are dark and low in saturation, for night feeds.
- `sticker`: an `st.Friend(...)` like `LEO_STICKER`. `skin` and `shade` are
  the body and its soft shade; `far` and `far_shade` the limbs on the far side
  (a little darker); `belly`, `pad`; `line` the outline, a deep shade of the
  friend's own colour, never black; `prop` the furniture (fill, shade, line)
  in a colour that stands apart from the friend. `head` is a second face
  function, for the stickers, modelled on `leo_head()` and `honey_head()`:
  centred on (0, 0), radius about 43, inside about ±75. It takes `eyes` and
  `mouth` (`grin`, `smile`, `o`, `tongue`), draws every outlined shape with
  `s.solid(...)`, and ends with `s.eyes(eyes)` and `s.hair_bow(x, y)`. Draw the
  bow only with `hair_bow`. The style rules are under Batch 5 in `docs/ICONS.md`.
- `treat`: a 48 × 48 SVG (use `svg48(...)`), one or two colours, simple.
- `face_icon`: the face as a UI line icon via `line_icon(...)`: 24 × 24, 2 px
  round strokes, `currentColor` only, no fills or fixed colours. It must read
  at 24 px as this animal (ears or mane carry it). Look at `LION_FACE_ICON` and
  `BEAR_FACE_ICON`.
- `icon_bg`: the app icon's square and circle, two pale tints of the colour.
- `avatar_bow_y`: where the caregiver-1 avatar's bow sits (y in 48 × 48,
  just above the head).

### 4. Add the colours

In `src/styles.css`, copy the `:root[data-theme='lion']` block (outside the
media query) and its twin inside `@media (prefers-color-scheme: dark)`.
Rename them to the new id and set every token in **both** blocks: if the dark
block misses one, the light value wins in dark mode (the test catches it).

- Never change `--k-*` (the kind colours were validated as a set) or
  `--recap-*` (the GIF looks the same in every theme). The test refuses both.
- Contrast: `--primary` carries white text in light mode and needs **4.5:1**
  against `#ffffff`. In dark mode `--primary` is light and carries
  `--primary-ink` (the dark background). `--ink-soft` needs 4.5:1 on `--bg`
  and `--card`. Check the numbers (relative luminance), don't guess.
- `--ellie` is the friend's colour (the name stays for history).

### 5. Draw everything

```bash
python3 design/make_theme.py fox    # art into src/icons/themes/fox/ (and its no-bow/) and design/app-icons/fox/
npm run icons                       # the app icon PNGs, with and without the bow (uses the installed Chromium)
```

Leave the other themes alone. `python3 design/make_theme.py` with no names
redraws all of them; run it to check the default theme's files come out
byte-identical (`git status` shows no change under `src/icons/` outside
`themes/`).

### 6. Look at it

Render a contact sheet of the new art and check:

- the face reads at sticker size (84 px, and 44 px in the list) and avatar size (26 px),
- nothing important is cut off at the edges of a scene or sticker,
- the `peekaboo` sticker hides the eyes, and `hands-to-mouth` reaches the mouth,
- the `no-bow/` pictures look finished, with no gap or stray shape where the
  bow was,
- day and night scenes both look right,
- the line icon reads at 24 px in light and dark.

Then run the app (`npm run db:migrate:local && npm run pages:dev`), pick the
theme in **Settings → Theme**, set **Baby → Profile → Growth charts for** to
"A girl" and then "A boy" (the bow comes and goes), and look at Today, Reports, Baby, Settings and
**Settings → picture book** at 390 px wide in **both** light and dark mode.

### 7. Check and finish

```bash
npm test && npm run build
```

`tests/themes.test.ts` checks that the theme has every file and nothing
extra, that every bowed picture has the bow and its `no-bow/` twin doesn't,
that its icons follow the rules, that its app icons exist, and that its
colours are complete and match `bg`. `tests/icons.test.ts` checks the shared
rules. Add a line for the theme to the Themes section of `docs/ICONS.md` and
the README's theme table.

## Changing an existing theme

Edit its entry in `design/themes.py` (or `styles.css` for colours), rerun
`python3 design/make_theme.py <id>` and `npm run icons`, and check as above.
Ellie's avatars, mascot, line icons and app icon were drawn by hand
(`hand_made` in her `Theme`), so the generator leaves them alone; change
those files directly.

## The home-screen icon

The theme is a family setting that changes in the app, but an iPhone keeps
the home-screen icon it was given. The icon follows the `APP_ICON` build
variable (`elephant` by default). For GitHub deploys, set the Actions
variable `APP_ICON` to the theme id. After a change, remove the app from the
home screen and add it again to pick up the new icon. The icon wears the
bow unless the build sets `APP_ICON_BOW=false` (it uses
`design/app-icons/<id>/no-bow/`).
