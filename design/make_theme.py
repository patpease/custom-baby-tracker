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

import pictures as pic
import stickers as st
from themes import ELEPHANT, THEMES

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / 'src' / 'icons'


def out_dir(t):
    return ICONS if t is ELEPHANT else ICONS / 'themes' / t.id


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.rstrip('\n') + '\n')


def friend_art(t, out, bow):
    """Every picture that shows the friend: the mascot, the scenes by day and night, the stickers."""
    write(out / 'illustrations' / 'mascot.svg', pic.mascot(t.friend, bow))
    for name in pic.SCENES:
        write(out / 'illustrations' / f'{name}.svg', pic.scene(name, t.friend, t.day, False, bow))
        write(out / 'illustrations' / f'{name}-dark.svg', pic.scene(name, t.friend, t.night, True, bow))
    return st.draw_all(t.friend, out / 'stickers', bow)


def make(t):
    out = out_dir(t)
    n = friend_art(t, out, True)
    friend_art(t, out / 'no-bow', False)
    for role in ('a', 'b'):
        write(out / 'avatars' / f'{role}.svg', pic.avatar(t.friend, role, t.avatar_bow_y, t.avatar_scale, t.dark))
    write(out / 'celebrate' / 'treat.svg', pic.small(t.treat))
    write(out / 'tabs' / 'today.svg', t.face_icon)
    write(out / 'settings' / 'profile.svg', t.face_icon)
    icons = ROOT / 'design' / 'app-icons' / t.id
    if t is ELEPHANT:                      # her files also hold what every theme shares
        for name, draw in pic.CONFETTI.items():
            write(out / 'celebrate' / f'{name}.svg', pic.small(draw))
        for name in pic.RECAP:
            write(out / 'recap' / f'{name}.svg', pic.recap(name))
        for name in ('icon', 'favicon'):   # the default build's icon
            write(ROOT / 'public' / f'{name}.svg', pic.app_icon(t.friend, t.icon_bg))
    else:
        write(icons / 'icon.svg', pic.app_icon(t.friend, t.icon_bg))
    write(icons / 'no-bow' / 'icon.svg', pic.app_icon(t.friend, t.icon_bg, bow=False))
    print(f'{t.id}: {n} stickers, {len(pic.SCENES)} scenes written to {out.relative_to(ROOT)}')


if __name__ == '__main__':
    names = sys.argv[1:] or list(THEMES)
    unknown = [n for n in names if n not in THEMES]
    assert not unknown, f'no such theme: {unknown} (themes: {list(THEMES)})'
    for n in names:
        make(THEMES[n])
