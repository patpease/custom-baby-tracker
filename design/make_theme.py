"""Draws every picture for one or more themes (design/themes.py).

    python3 design/make_theme.py            # all themes
    python3 design/make_theme.py lion bear  # just these

The default theme (Ellie) writes to src/icons/<group>/; any other theme to
src/icons/themes/<id>/<group>/, which the app reads first and falls back from
(src/icons.tsx). Its app icon goes to design/app-icons/<id>/icon.svg, for a
build with APP_ICON=<id> (npm run icons makes the PNGs).

Per theme: illustrations/mascot, the five scenes with night twins, the
milestone stickers, avatars/a and avatars/b, celebrate/treat, and the face
line icon as tabs/today and settings/profile. The bow is the girl's: every
picture of the friend (mascot, scenes, stickers) is also drawn without it
into a no-bow/ folder beside the theme's files, which the app uses when the
baby's profile says boy or isn't set (src/icons.tsx). The app icon gets a
no-bow/ twin too, for APP_ICON_BOW=false builds. Star, heart and leaf confetti
and the recap pieces are shared by every theme and stay in src/icons/.
"""
import sys
from pathlib import Path

import illustrations as il
import stickers as st
from themes import THEMES, ELEPHANT, mascot_svg, app_icon_svg, avatar_svg, no_bow, strip_bow

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / 'src' / 'icons'


def out_dir(t):
    return ICONS if t is ELEPHANT else ICONS / 'themes' / t.id


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def friend_art(t, head, out, bow=True):
    """Every picture that shows the friend: scenes, day and night, and stickers."""
    for name, scene in il.SCENES.items():
        write(out / 'illustrations' / f'{name}.svg', il.frame(name, t.day, scene(t.day, False, head)))
        write(out / 'illustrations' / f'{name}-dark.svg', il.frame(name, t.night, scene(t.night, True, head)))
    return st.draw_all(t.sticker, out / 'stickers', bow)


def make(t):
    out = out_dir(t)
    n = friend_art(t, t.head, out)
    friend_art(t, no_bow(t.head), out / 'no-bow', bow=False)
    # Confetti: the shared pieces live with the default theme only.
    if t is ELEPHANT:
        for name, svg in il.CONFETTI.items():
            write(out / 'celebrate' / f'{name}.svg', svg)
    else:
        write(out / 'celebrate' / 'treat.svg', t.treat)
    if 'mascot' not in t.hand_made:
        write(out / 'illustrations' / 'mascot.svg', mascot_svg(t))
        write(out / 'no-bow' / 'illustrations' / 'mascot.svg', mascot_svg(t, bow=False))
    else:
        write(out / 'no-bow' / 'illustrations' / 'mascot.svg', strip_bow((out / 'illustrations' / 'mascot.svg').read_text()))
    if 'avatars' not in t.hand_made:
        for role in ('a', 'b'):
            write(out / 'avatars' / f'{role}.svg', avatar_svg(t, role))
    if 'icons' not in t.hand_made:
        write(out / 'tabs' / 'today.svg', t.face_icon)
        write(out / 'settings' / 'profile.svg', t.face_icon)
    icons = ROOT / 'design' / 'app-icons' / t.id
    if 'app-icon' not in t.hand_made:
        write(icons / 'icon.svg', app_icon_svg(t))
        write(icons / 'no-bow' / 'icon.svg', app_icon_svg(t, bow=False))
    else:
        write(icons / 'no-bow' / 'icon.svg', strip_bow((ROOT / 'public' / 'icon.svg').read_text()))
    print(f'{t.id}: {n} stickers, {len(il.SCENES)} scenes written to {out.relative_to(ROOT)}')


if __name__ == '__main__':
    names = sys.argv[1:] or list(THEMES)
    unknown = [n for n in names if n not in THEMES]
    assert not unknown, f'no such theme: {unknown} (themes: {list(THEMES)})'
    for n in names:
        make(THEMES[n])
