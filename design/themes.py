"""The picture themes: one friend each, with their own colours.

    elephant  Ellie, lilac-grey with a pink inner ear (the default)
    lion      Leo, a blue lion with a scalloped mane
    bear      Honey, a yellow bear

A theme is a face drawn on the 512 master (centred on (256, 262), head radius
about 118, eyes at (214, 244) and (298, 244)), day and night colours for the
scenes, a head and colours for the stickers, a "treat" for the confetti,
the two caregiver avatars, two line icons and the app icon. design/make_theme.py
draws everything from it. To add one, copy LION below and see
.claude/skills/new-theme/SKILL.md.
"""
import math
from dataclasses import dataclass, field
from typing import Callable

import stickers as st
from illustrations import DAY, NIGHT, INK, ellie, star4

PINK = '#FFC2D6'   # the inner ear every friend shares
CHEEK = '#FF8DB8'


# ── the face pieces every friend shares ─────────────────────────────────────
def eyes_svg(eyes):
    if eyes == 'closed':
        return f'<path d="M196 248 q18 -16 36 0 M280 248 q18 -16 36 0" stroke="{INK}" stroke-width="12" stroke-linecap="round" fill="none"/>'
    return (f'<circle cx="214" cy="244" r="17" fill="{INK}"/><circle cx="298" cy="244" r="17" fill="{INK}"/>'
            '<circle cx="220" cy="238" r="6" fill="#FFFFFF"/><circle cx="304" cy="238" r="6" fill="#FFFFFF"/>')


def brows_svg():
    return f'<path d="M190 214 l42 -14 M322 214 l-42 -14" stroke="{INK}" stroke-width="10" stroke-linecap="round"/>'


def heart_svg():
    return '<path d="M342 360 C306 340 320 312 342 330 C364 312 378 340 342 360 Z" fill="#FF6FA5"/>'


def bow_svg(x=378, y=150):
    return (f'<path d="M{x} {y} l-30 -20 v40 Z M{x} {y} l30 -20 v40 Z" fill="#D9487F" stroke="#B8336A" stroke-width="7" stroke-linejoin="round"/>'
            f'<circle cx="{x}" cy="{y}" r="10" fill="#B8336A"/>')


def snout_mouth(mouth, trunk, y, nose):
    """The mouth under a nose at height y: a little 'w' always, a smile, an open
    mouth, or a tongue out (what the elephant's raised trunk means elsewhere)."""
    w = f'<path d="M256 {y} v12 M232 {y + 14} q12 12 24 -2 q12 14 24 2" stroke="{nose}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
    if mouth == 'open':
        return (f'<path d="M256 {y} v8" stroke="{nose}" stroke-width="8" stroke-linecap="round"/>'
                f'<path d="M228 {y + 14} q28 8 56 0 q-4 40 -28 40 q-24 0 -28 -40 Z" fill="#7A2E52"/>'
                f'<path d="M240 {y + 42} q16 -10 32 0 q-16 12 -32 0 Z" fill="{CHEEK}"/>')
    if trunk == 'up':
        return w + f'<path d="M244 {y + 18} h24 v12 a12 12 0 0 1 -24 0 Z" fill="{CHEEK}"/>'
    if mouth == 'smile':
        return f'<path d="M256 {y} v10" stroke="{nose}" stroke-width="8" stroke-linecap="round"/><path d="M222 {y + 12} q34 36 68 0" stroke="{nose}" stroke-width="9" stroke-linecap="round" fill="none"/>'
    return w


def place(cx, cy, s, rotate, body):
    rot = f' rotate({rotate} 256 262)' if rotate else ''
    return f'<g transform="translate({cx - 256 * s:.2f} {cy - 262 * s:.2f}) scale({s}){rot}">{body}</g>'


# ── Leo, the blue lion ──────────────────────────────────────────────────────
LEO = {'mane': '#5E8DD6', 'mane2': '#4777C2', 'face': '#BCD4F4', 'muzzle': '#EAF2FD', 'nose': '#33406A'}


def leo(cx, cy, s, eyes='closed', heart=False, bow=True, worried=False, rotate=0, mouth=None, trunk='down', hide_eyes=False):
    c = LEO
    petals = ''.join(
        f'<circle cx="{256 + 166 * math.cos(math.radians(a)):.1f}" cy="{262 + 166 * math.sin(math.radians(a)):.1f}" r="52" fill="{c["mane"] if i % 2 else c["mane2"]}"/>'
        for i, a in enumerate(range(0, 360, 30)))
    body = (f'<circle cx="256" cy="262" r="176" fill="{c["mane2"]}"/>{petals}'
            f'<circle cx="178" cy="160" r="36" fill="{c["face"]}"/><circle cx="180" cy="164" r="19" fill="{PINK}"/>'
            f'<circle cx="334" cy="160" r="36" fill="{c["face"]}"/><circle cx="332" cy="164" r="19" fill="{PINK}"/>'
            f'<circle cx="256" cy="262" r="118" fill="{c["face"]}"/>'
            f'<path d="M226 152 q30 -26 60 0 q-14 -4 -30 10 q-16 -14 -30 -10 Z" fill="{c["mane"]}"/>'
            + ('' if hide_eyes else eyes_svg(eyes)) + (brows_svg() if worried else '')
            + f'<circle cx="174" cy="298" r="17" fill="{CHEEK}" opacity=".7"/><circle cx="338" cy="298" r="17" fill="{CHEEK}" opacity=".7"/>'
            f'<ellipse cx="230" cy="304" rx="32" ry="25" fill="{c["muzzle"]}"/><ellipse cx="282" cy="304" rx="32" ry="25" fill="{c["muzzle"]}"/>'
            + ''.join(f'<circle cx="{x}" cy="{y}" r="4.5" fill="{c["nose"]}" opacity=".45"/>' for x, y in ((216, 300), (226, 314), (296, 300), (286, 314)))
            + f'<path d="M234 276 q22 -10 44 0 q-6 22 -22 24 q-16 -2 -22 -24 Z" fill="{c["nose"]}"/>'
            + snout_mouth(mouth, trunk, 298, c['nose'])
            + (heart_svg() if heart else '') + (bow_svg(392, 128) if bow else ''))
    return place(cx, cy, s, rotate, body)


# ── Honey, the yellow bear ──────────────────────────────────────────────────
HONEY = {'face': '#F2C14E', 'ear': '#E3A93A', 'muzzle': '#FFF0C9', 'nose': '#5A3E2B'}


def honey(cx, cy, s, eyes='closed', heart=False, bow=True, worried=False, rotate=0, mouth=None, trunk='down', hide_eyes=False):
    c = HONEY
    body = (f'<circle cx="160" cy="166" r="54" fill="{c["ear"]}"/><circle cx="166" cy="172" r="29" fill="{PINK}"/>'
            f'<circle cx="352" cy="166" r="54" fill="{c["ear"]}"/><circle cx="346" cy="172" r="29" fill="{PINK}"/>'
            f'<circle cx="256" cy="262" r="124" fill="{c["face"]}"/>'
            + ('' if hide_eyes else eyes_svg(eyes)) + (brows_svg() if worried else '')
            + f'<circle cx="172" cy="300" r="17" fill="{CHEEK}" opacity=".7"/><circle cx="340" cy="300" r="17" fill="{CHEEK}" opacity=".7"/>'
            f'<ellipse cx="256" cy="312" rx="62" ry="46" fill="{c["muzzle"]}"/>'
            f'<ellipse cx="256" cy="288" rx="24" ry="16" fill="{c["nose"]}"/><ellipse cx="249" cy="283" rx="7" ry="4" fill="#FFFFFF" opacity=".55"/>'
            + snout_mouth(mouth, trunk, 302, c['nose'])
            + (heart_svg() if heart else '') + (bow_svg(378, 148) if bow else ''))
    return place(cx, cy, s, rotate, body)


# ── the sticker heads (design/stickers.py) ──────────────────────────────────
# Centred on (0, 0) with a head radius of about 43, eyes near y -3. mouth is
# grin (open), smile, o (cooing) or tongue (a raspberry).
def snout(s, mouth, y, nose, dx=0):
    """The nose and the mouth under it, for friends with a muzzle."""
    line = nose
    if mouth in ('grin', 'o'):
        if mouth == 'grin':
            s.fill(f'M-15 {y + 8}Q0 {y + 13} 15 {y + 8}C15 {y + 24} 7 {y + 28} 0 {y + 28}C-7 {y + 28} -15 {y + 24} -15 {y + 8}Z', st.MOUTH)
            s.fill(f'M-9 {y + 23}C-5 {y + 17} 5 {y + 17} 9 {y + 23}C5 {y + 28.5} -5 {y + 28.5} -9 {y + 23}Z', st.TONGUE)
        else:
            s.fill(st.ell(0, y + 17, 7, 8), st.MOUTH)
            s.fill(st.ell(0, y + 21, 4.4, 3.2), st.TONGUE)
        s.line(f'M0 {y + 2}L0 {y + 9}', line, 3)
    else:
        if mouth == 'tongue':
            s.solid(f'M-7 {y + 11}C-8 {y + 26} -5 {y + 31} 0 {y + 31}C5 {y + 31} 8 {y + 26} 7 {y + 11}Z', st.TONGUE, '#EE6890', '#B93A70')
        s.line(f'M0 {y + 2}L0 {y + 9}M-12 {y + 9}Q-6 {y + 17} 0 {y + 9}Q6 {y + 17} 12 {y + 9}', line, 3.4)
    s.fill(f'M-9 {y - 5}C-5 {y - 8} 5 {y - 8} 9 {y - 5}C11 {y - 1} 4 {y + 5} 0 {y + 5}C-4 {y + 5} -11 {y - 1} -9 {y - 5}Z', nose)
    s.fill(st.ell(-3, y - 3.5, 3, 1.5), st.WHITE, .55)


def leo_head(s, eyes='open', mouth='grin'):
    f, n, r = s.f, 11, 53
    pts = [(r * math.cos(math.radians(a)), 1 + r * math.sin(math.radians(a))) for a in (360 / n * i - 90 - 180 / n for i in range(n + 1))]
    mane = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(n):                                       # one scallop per lock
        a0, a1 = (math.radians(360 / n * (i + k) - 90 - 180 / n) for k in (.08, .92))
        mane += (f'C{74 * math.cos(a0):.1f} {1 + 74 * math.sin(a0):.1f} {74 * math.cos(a1):.1f} {1 + 74 * math.sin(a1):.1f} '
                 f'{pts[i + 1][0]:.1f} {pts[i + 1][1]:.1f}')
    s.solid(mane + 'Z', '#6F9CE0', '#5583CB', '#3C62A3')
    for x in (-30, 30):
        s.solid(st.ell(x, -33, 13), f.skin, f.shade, f.line)
        s.fill(st.ell(x, -32, 7), PINK)
    s.solid(st.ell(0, 1, 42, 39), f.skin, f.shade, f.line)
    s.solid('M-13 -37C-10 -50 -3 -45 0 -54C3 -45 10 -50 13 -37C7 -40 4 -36 0 -28C-4 -36 -7 -40 -13 -37Z', '#6F9CE0', '#5583CB', '#3C62A3', 2.6)
    s.cheeks(30, 12, .85)
    s.fill(st.ell(-9, 14, 13, 10.5), '#F1F6FE')
    s.fill(st.ell(9, 14, 13, 10.5), '#F1F6FE')
    snout(s, mouth, 8, '#3F4C7C')
    s.eyes(eyes, 18, .95)
    s.hair_bow(35, -44)


def honey_head(s, eyes='open', mouth='grin'):
    f = s.f
    for x in (-34, 34):
        s.solid(st.ell(x, -31, 18), f.far, f.far_shade, f.line)
        s.fill(st.ell(x, -30, 10), PINK)
    s.solid('M0 -44C30 -44 49 -24 48 3C47 27 27 38 0 38C-27 38 -47 27 -48 3C-49 -24 -30 -44 0 -44Z', f.skin, f.shade, f.line)
    s.cheeks(34, 13, .95)
    s.fill(st.ell(0, 16, 22, 16.5), '#FFF3D3')
    snout(s, mouth, 9, '#5A3E2B')
    s.eyes(eyes, 20)
    s.hair_bow(32, -41)


ELLIE_STICKER = st.ELLIE
LEO_STICKER = st.Friend(skin='#C3D9F8', shade='#A3C1EC', far='#AFCAF2', far_shade='#92B3E4', belly='#E9F2FE', pad=PINK, line='#5276B4',
                        prop=('#F3D59B', '#E2BC74', '#AD8238'), head=leo_head)
HONEY_STICKER = st.Friend(skin='#F9D16F', shade='#ECB848', far='#F0C25A', far_shade='#DFA83A', belly='#FFF0C9', pad='#FFF0C9', line='#AE7820',
                          prop=('#A9D3C8', '#86BBAE', '#4F8C7E'), head=honey_head)


# ── line icons (24 × 24, 2 px round strokes, currentColor) ──────────────────
def line_icon(inner):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{inner}</svg>')


def scallops(cx, cy, r, n, bulge=0.62):
    pts = [(cx + r * math.cos(2 * math.pi * i / n - math.pi / 2), cy + r * math.sin(2 * math.pi * i / n - math.pi / 2)) for i in range(n + 1)]
    chord = math.dist(pts[0], pts[1])
    d = f'M{pts[0][0]:.2f} {pts[0][1]:.2f} ' + ' '.join(f'A{chord * bulge:.2f} {chord * bulge:.2f} 0 0 1 {x:.2f} {y:.2f}' for x, y in pts[1:]) + ' Z'
    return f'<path d="{d}"/>'


LION_FACE_ICON = line_icon(scallops(12, 12, 8.4, 10) + '<circle cx="12" cy="12.4" r="4.6"/>'
                           '<path d="M10.4 11.4 h0 M13.6 11.4 h0" stroke-width="2.4"/>')
BEAR_FACE_ICON = line_icon('<path d="M7.2 7.6 A2.9 2.9 0 1 1 9.8 5.6 M16.8 7.6 A2.9 2.9 0 1 0 14.2 5.6"/>'
                           '<circle cx="12" cy="13" r="7.4"/><path d="M9.2 12 h0 M14.8 12 h0" stroke-width="2.6"/>'
                           '<path d="M10.6 16 q1.4 1.3 2.8 0"/>')


# ── confetti treats (48 × 48) ───────────────────────────────────────────────
def svg48(inner):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">{inner}</svg>'


PAW = svg48('<g transform="rotate(-14 24 24)" fill="#5E8DD6"><path d="M24 22 C31 22 36 28 35 33 C34 38 29 38 24 36.5 C19 38 14 38 13 33 C12 28 17 22 24 22 Z"/>'
            '<ellipse cx="12" cy="18" rx="4" ry="5"/><ellipse cx="19.5" cy="11" rx="4" ry="5"/><ellipse cx="28.5" cy="11" rx="4" ry="5"/><ellipse cx="36" cy="18" rx="4" ry="5"/></g>')
HONEY_POT = svg48('<path d="M13 17 C8 24 9 38 16 41 H32 C39 38 40 24 35 17 Z" fill="#EDA100"/>'
                  '<rect x="11" y="10" width="26" height="8" rx="4" fill="#C98500"/>'
                  '<path d="M18 17 v5 a2.5 2.5 0 0 0 5 0 v-2 a2 2 0 0 1 4 0 v6 a2.5 2.5 0 0 0 5 0 V17 Z" fill="#FFD66B"/>'
                  '<path d="M16 27 q1 7 5 10" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".55"/>')


@dataclass
class Theme:
    id: str
    name: str                     # what the app calls them: "Ellie"
    animal: str
    head: Callable[..., str]
    day: dict
    night: dict
    sticker: st.Friend            # the sticker colours and head
    treat: str = ''               # celebrate/treat.svg
    face_icon: str = ''           # tabs/today.svg and settings/profile.svg
    icon_bg: tuple = ('#F2EDFB', '#E3DBF6')   # the app icon's square and circle
    avatar_bow_y: float = 14
    # Files drawn by hand for this theme, which make_theme.py leaves alone.
    hand_made: set = field(default_factory=set)


ELEPHANT = Theme('elephant', 'Ellie', 'elephant', ellie, DAY, NIGHT,
                 sticker=ELLIE_STICKER,
                 # Ellie came first: her avatars, mascot, line icons and app icon were drawn by hand.
                 hand_made={'avatars', 'mascot', 'icons', 'app-icon'})

LION = Theme('lion', 'Leo', 'lion', leo,
             day={**DAY, 'sky': '#E3EEFB', 'sky2': '#F3F8FE', 'hill': '#D2E2F6', 'hill2': '#C3D7F2', 'trees': '#A9C3EA',
                  'stone': '#C8D3E4', 'stone2': '#A3B3CC', 'city': '#B4C9EA', 'house': '#FBEBCB', 'house2': '#EFCB8A',
                  'roof': '#5E86C4', 'platform': '#D6E2F2'},
             night={**NIGHT, 'sky': '#1E2A4E', 'sky2': '#151E3A', 'hill': '#253660', 'hill2': '#2B3E70', 'trees': '#344C86',
                    'stone': '#4A5E8A', 'stone2': '#3D4F78', 'city': '#3A5088', 'house': '#5E5A7E', 'house2': '#4E4A6E',
                    'roof': '#2F4478', 'platform': '#334670'},
             sticker=LEO_STICKER,
             treat=PAW, face_icon=LION_FACE_ICON, icon_bg=('#EAF2FD', '#D3E3F8'), avatar_bow_y=8.5)

BEAR = Theme('bear', 'Honey', 'bear', honey,
             day={**DAY, 'sky': '#FDF1CF', 'sky2': '#FFFAEC', 'hill': '#F6E3B0', 'hill2': '#EFD69A', 'trees': '#E2C27A',
                  'stone': '#E0D4B8', 'stone2': '#C2B08A', 'city': '#EAD39C', 'house': '#FBE0D0', 'house2': '#F2B89A',
                  'roof': '#B98A30', 'platform': '#EEE2C6'},
             night={**NIGHT, 'sky': '#2E2716', 'sky2': '#1F1A0F', 'hill': '#3C3320', 'hill2': '#463B24', 'trees': '#52452A',
                    'stone': '#5E5440', 'stone2': '#4E4636', 'city': '#54482C', 'house': '#6A5040', 'house2': '#5A4236',
                    'roof': '#4C3D1E', 'platform': '#463C28'},
             sticker=HONEY_STICKER,
             treat=HONEY_POT, face_icon=BEAR_FACE_ICON, icon_bg=('#FFF7E0', '#FBE7B0'), avatar_bow_y=13)

THEMES = {t.id: t for t in (ELEPHANT, LION, BEAR)}


# ── pieces built from a theme ───────────────────────────────────────────────
SPARKLES = ('<path d="M104 92 C109.6 114.4 109.6 114.4 132 120 C109.6 125.6 109.6 125.6 104 148 C98.4 125.6 98.4 125.6 76 120 C98.4 114.4 98.4 114.4 104 92 Z" fill="#FFD66B"/>'
            '<circle cx="418" cy="128" r="12" fill="#9EE6CF"/><circle cx="412" cy="440" r="11" fill="#FFD66B"/>'
            + star4(452, 314, 14, '#FFFFFF'))


def no_bow(head):
    """The same face with the bow always off: the boy's version of the art
    (the bow is the girl's)."""
    return lambda *a, **k: head(*a, **{**k, 'bow': False})


def strip_bow(svg):
    """Ellie's hand-drawn files with the bow taken out (it is these two elements)."""
    bow = ('<path d="M378 150 l-30 -20 v40 Z M378 150 l30 -20 v40 Z" fill="#D9487F" stroke="#B8336A" stroke-width="7" stroke-linejoin="round"/>',
           '<circle cx="378" cy="150" r="10" fill="#B8336A"/>')
    assert all(b in svg for b in bow), 'the bow is no longer where strip_bow expects it'
    for b in bow:
        svg = svg.replace(b + '\n', '').replace(b, '')
    return svg


def mascot_svg(t, bow=True):
    """The friend on their own (illustrations/mascot): Welcome, Baby, the recap."""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{SPARKLES}{t.head(256, 262, 1, eyes="closed", heart=True, bow=bow)}</svg>'


def app_icon_svg(t, bow=True):
    sq, circle = t.icon_bg
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="{sq}"/>'
            f'<circle cx="256" cy="282" r="176" fill="{circle}"/>{SPARKLES}{t.head(256, 270, 0.92, eyes="closed", heart=True, bow=bow)}</svg>')


def avatar_svg(t, role):
    """A caregiver: the friend's face on a rose (a) or teal (b) disc; a has a bow
    and lashes, b has round glasses."""
    s, cx, cy = 0.085, 24, 24.5
    ex = [cx + (x - 256) * s for x in (214, 298)]
    ey = cy + (244 - 262) * s
    disc = '#D9487F' if role == 'a' else '#3E9C86'
    face = t.head(cx, cy, s, eyes='open', bow=False)
    if role == 'a':
        y = t.avatar_bow_y
        extra = (''.join(f'<path d="M{x + d * 2.2:.2f} {ey - 1.8:.2f} l{d * 1} -.9 M{x + d * 1.2:.2f} {ey - 2.5:.2f} l{d * .5} -1.1" stroke="{INK}" stroke-width=".9" stroke-linecap="round"/>'
                         for x, d in ((ex[0], -1), (ex[1], 1)))
                 + f'<path d="M24 {y} L17.5 {y - 4} V{y + 4} Z M24 {y} L30.5 {y - 4} V{y + 4} Z" fill="#FFD66B" stroke="{INK}" stroke-width="1.1" stroke-linejoin="round"/>'
                 + f'<circle cx="24" cy="{y}" r="2.2" fill="#FFD66B" stroke="{INK}" stroke-width="1.1"/>')
    else:
        extra = (''.join(f'<circle cx="{x:.2f}" cy="{ey:.2f}" r="3.4" fill="none" stroke="{INK}" stroke-width="1.4"/>' for x in ex)
                 + f'<path d="M{ex[0] + 3.4:.2f} {ey - .4:.2f} H{ex[1] - 3.4:.2f}" stroke="{INK}" stroke-width="1.4" stroke-linecap="round"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><clipPath id="d"><circle cx="24" cy="24" r="20.5"/></clipPath></defs>'
            f'<circle cx="24" cy="24" r="23" fill="#FFFFFF"/><circle cx="24" cy="24" r="20.5" fill="{disc}"/>'
            f'<g clip-path="url(#d)">{face}</g>{extra}</svg>')
