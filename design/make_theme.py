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


def sticker_keys():
    src = (ROOT / 'shared' / 'stickers.ts').read_text()
    return [line.split("key: '")[1].split("'")[0] for line in src.splitlines() if "key: '" in line]


def friend_art(t, head, out):
    """Every picture that shows the friend: scenes, day and night, and stickers."""
    for name, scene in il.SCENES.items():
        write(out / 'illustrations' / f'{name}.svg', il.frame(name, t.day, scene(t.day, False, head)))
        write(out / 'illustrations' / f'{name}-dark.svg', il.frame(name, t.night, scene(t.night, True, head)))
    # Stickers: swap the sticker module's colours and face for this theme's.
    st.HEAD, st.BODY, st.LIMB, st.PAD, st.DEEP, st.PROP, st.PROP2 = head, t.body, t.limb, t.pad, t.deep, t.prop, t.prop2
    S = st.build()
    keys = sticker_keys()
    missing, extra = [k for k in keys if k not in S], [k for k in S if k not in keys]
    assert not missing and not extra, f'stickers out of step with shared/stickers.ts: missing {missing}, extra {extra}'
    for key, (months, inner) in S.items():
        write(out / 'stickers' / f'{key}.svg', st.sticker(months, inner))
    return S


def make(t):
    out = out_dir(t)
    S = friend_art(t, t.head, out)
    friend_art(t, no_bow(t.head), out / 'no-bow')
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
    print(f'{t.id}: {len(S)} stickers, {len(il.SCENES)} scenes written to {out.relative_to(ROOT)}')


if __name__ == '__main__':
    names = sys.argv[1:] or list(THEMES)
    unknown = [n for n in names if n not in THEMES]
    assert not unknown, f'no such theme: {unknown} (themes: {list(THEMES)})'
    for n in names:
        make(THEMES[n])
