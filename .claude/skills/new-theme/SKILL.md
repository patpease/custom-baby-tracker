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
| Drawing | `design/themes.py` | The head function, the friend's and the scenes' colours, treat, line icon, app-icon colours. |
| Poses and scenes | `design/stickers.py`, `design/pictures.py` | The stickers; the mascot, scenes, avatars, confetti and app icon. Shared by every friend. |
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
the friend with `bow=False`, and `s.hair_bow` then draws nothing.

## Steps

Use an id that is one lowercase word, such as `fox`.

### 1. Register it

Add an entry to `THEMES` in `shared/themes.ts`:

```ts
{ id: 'fox', name: 'Pip', animal: 'fox', treat: 'Acorn', bg: ['#FDF5F0', '#1E1411'] },
```

`bg` must equal the `--bg` you choose in step 4 (light, dark). The test checks.

### 2. Draw the head

One head is used everywhere: stickers, scenes, mascot, avatars and app icon.
The bodies and poses are shared. In `design/themes.py`, write a head function
modelled on `leo_head()` and `honey_head()`:

```python
def pip_head(s, eyes='open', mouth='smile'):
```

- Centre it on **(0, 0)**, radius about 43, everything inside about ±75.
- `eyes` and `mouth` (`grin`, `smile`, `o`, `tongue`) come from the poses. Use
  `s.eyes(eyes)` so every friend has the same expressions.
- Draw in this order: back shapes (mane, ears), head, cheeks, muzzle, nose,
  mouth, eyes, bow.
- Draw every outlined shape with `s.solid(...)`: a fill, a soft shade and a
  thin outline in a deeper shade of the same colour, never black. The style
  rules are under Batch 5 in `docs/ICONS.md`.
- End with `s.hair_bow(x, y)` on the head's top right. It draws the bow only
  when the friend wears one. Nothing else may depend on it or use its
  colours: the tests find the bow by them. The head must look finished
  without it.

### 3. Fill in the theme

Still in `design/themes.py`, add an `st.Friend(...)` like `LEO`, then a
`Theme(...)` like `LION`, and add it to `THEMES`:

- `friend`: `skin` and `shade` are the body and its soft shade; `far` and
  `far_shade` the limbs on the far side (a little darker); `belly`, `pad`;
  `line` the outline, a deep shade of the friend's own colour; `prop` the
  furniture (fill, shade, line) in a colour that stands apart from the friend.
- `treat`: a function like `paw()` in `design/pictures.py`, drawn on 48 × 48
  with `s.solid(...)`. One or two colours, simple.
- `face_icon`: the face as a UI line icon via `line_icon(...)`: 24 × 24, 2 px
  round strokes, `currentColor` only, closed shapes tinted with `TINT`. It must
  read at 24 px as this animal (ears or mane carry it).
- `day` and `night`: start from `{**DAY, ...}` and `{**NIGHT, ...}` and change
  the sky, glow, hills, house, roof, path, platform and train toward the
  friend's colour. Three colours together are (fill, shade, line). Keep grass
  and water greens and blues. Night colours are dark and low in saturation,
  for night feeds.
- `icon_bg`: the app icon's square and patch, two pale tints of the colour.
- `dark`: the caregiver-2 avatar's glasses, a deep shade of the friend.
- `avatar_bow_y` and `avatar_scale`: the top of the head, where the caregiver-1
  avatar's bow sits, and the head's size in the badge.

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

`python3 design/make_theme.py` with no names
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
Don't edit the SVGs: the next run replaces them.

## The home-screen icon

The theme is a family setting that changes in the app, but an iPhone keeps
the home-screen icon it was given. The icon follows the `APP_ICON` build
variable (`elephant` by default). For GitHub deploys, set the Actions
variable `APP_ICON` to the theme id. After a change, remove the app from the
home screen and add it again to pick up the new icon. The icon wears the
bow unless the build sets `APP_ICON_BOW=false` (it uses
`design/app-icons/<id>/no-bow/`).
