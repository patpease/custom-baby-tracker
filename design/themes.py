"""The picture themes: one friend each, with their own colours.

    elephant  Ellie, lilac-grey with a pink inner ear (the default)
    lion      Leo, a blue lion with a scalloped mane
    bear      Honey, a yellow bear

A theme is a friend (a head function and body colours, design/stickers.py),
day and night colours for the scenes, a "treat" for the confetti, a face line
icon, and colours for the app icon and avatars. design/make_theme.py draws
everything from it. To add one, copy LION below and see
.claude/skills/new-theme/SKILL.md.
"""
import math
from dataclasses import dataclass
from typing import Callable

import stickers as st
from pictures import DAY, NIGHT, honey_pot, paw, peanut

PINK = '#FFC2D6'   # the inner ear every friend shares


# ── the heads ───────────────────────────────────────────────────────────────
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


LEO = st.Friend(skin='#C3D9F8', shade='#A3C1EC', far='#AFCAF2', far_shade='#92B3E4', belly='#E9F2FE', pad=PINK, line='#5276B4',
                        prop=('#F3D59B', '#E2BC74', '#AD8238'), head=leo_head)
HONEY = st.Friend(skin='#F9D16F', shade='#ECB848', far='#F0C25A', far_shade='#DFA83A', belly='#FFF0C9', pad='#FFF0C9', line='#AE7820',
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


TINT = 'fill="currentColor" fill-opacity=".2"'      # closed shapes in every UI icon

ELEPHANT_FACE_ICON = line_icon(f'<path d="M7.6 8.4 C4.8 6 2 7.6 2 11.2 C2 14.8 5 16.2 7.6 14 M16.4 8.4 C19.2 6 22 7.6 22 11.2 C22 14.8 19 16.2 16.4 14" {TINT}/>'
                               f'<circle cx="12" cy="11.2" r="5" {TINT}/><path d="M12 16.2 C12 19.4 13 21.3 15.4 20.9 C16.8 20.6 16.8 18.9 15.6 18.9"/>'
                               '<path d="M10 10.6 h0 M14 10.6 h0" stroke-width="2.4"/>')
LION_FACE_ICON = line_icon(scallops(12, 12, 8.4, 10).replace('/>', f' {TINT}/>') + '<circle cx="12" cy="12.4" r="4.6"/>'
                           '<path d="M10.4 11.4 h0 M13.6 11.4 h0" stroke-width="2.4"/>')
BEAR_FACE_ICON = line_icon(f'<path d="M7.2 7.6 A2.9 2.9 0 1 1 9.8 5.6 M16.8 7.6 A2.9 2.9 0 1 0 14.2 5.6" {TINT}/>'
                           f'<circle cx="12" cy="13" r="7.4" {TINT}/><path d="M9.2 12 h0 M14.8 12 h0" stroke-width="2.6"/>'
                           '<path d="M10.6 16 q1.4 1.3 2.8 0"/>')


@dataclass
class Theme:
    id: str
    name: str                     # what the app calls them: "Ellie"
    friend: st.Friend             # the head and the body's colours
    treat: Callable               # celebrate/treat.svg, drawn on 48 x 48 (design/pictures.py)
    face_icon: str                # tabs/today.svg and settings/profile.svg
    day: dict                     # scene colours; three together are (fill, shade, line)
    night: dict
    icon_bg: tuple                # the app icon's square and patch
    dark: str                     # the glasses on the b avatar: a deep shade of the friend
    avatar_bow_y: float = -44     # the top of the head, where the a avatar's bow sits
    avatar_scale: float = .97


ELEPHANT = Theme('elephant', 'Ellie', st.ELLIE, peanut, ELEPHANT_FACE_ICON, DAY, NIGHT,
                 icon_bg=('#E4DAFB', '#D3C5F6'), dark='#4C3F86')

LION = Theme('lion', 'Leo', LEO, paw, LION_FACE_ICON,
             day={**DAY, 'sky': '#DCEAFB', 'glow': '#F0F7FF', 'far': '#B9D2F3', 'far2': '#A8C5EC',
                  'stone': ('#D5DFEE', '#B7C6DC', '#7A8DB0'), 'house': ('#FFF0CF', '#F6DCA6', '#B98F4A'), 'turret': ('#F9DDA4', '#EBC47C', '#B98F4A'),
                  'roof': ('#6F9CE0', '#5583CB', '#3C62A3'), 'window': ('#FFFBEA', '#FFE9A8', '#B98F4A'), 'trim': ('#FFFFFF', '#E4EDF8', '#8FA6C8'),
                  'path': ('#E9F0FA', '#D2DFF0', '#93A8C8'), 'platform': ('#D3E0F2', '#B8CAE4', '#7A8DB0'), 'train': ('#6F9CE0', '#5583CB', '#3C62A3')},
             night={**NIGHT, 'sky': '#1B2850', 'glow': '#26386C', 'far': '#2F4680', 'far2': '#273B6E', 'cloud': '#2B3E72',
                    'stone': ('#6C80AB', '#566A95', '#2C3C66'), 'house': ('#8A7C78', '#726560', '#3E3848'), 'turret': ('#7A6C6A', '#645857', '#3E3848'),
                    'roof': ('#4467A6', '#365590', '#1C2F5C'), 'window': ('#FFE08F', '#F6BC48', '#3E3848'), 'trim': ('#9DB2D8', '#8299C2', '#2C3C66'),
                    'path': ('#4A6192', '#3B507E', '#22335C'), 'platform': ('#4A6192', '#3B507E', '#22335C'), 'train': ('#4467A6', '#365590', '#1C2F5C')},
             icon_bg=('#DCEAFB', '#BDD6F6'), dark='#3F4C7C', avatar_bow_y=-58, avatar_scale=.94)

BEAR = Theme('bear', 'Honey', HONEY, honey_pot, BEAR_FACE_ICON,
             day={**DAY, 'sky': '#FFF1CC', 'glow': '#FFFAEA', 'far': '#F3DBA0', 'far2': '#EBCD88',
                  'stone': ('#E8DEC6', '#D0C2A0', '#9A8658'), 'house': ('#FFDCCB', '#F5BFA6', '#BE7A5A'), 'turret': ('#F7C3AA', '#E8A689', '#BE7A5A'),
                  'roof': ('#C98F4E', '#AF7638', '#7A4E1E'), 'window': ('#FFF8DC', '#FFE39A', '#BE7A5A'), 'trim': ('#FFFFFF', '#F3EAD6', '#B9A478'),
                  'path': ('#F6EDD8', '#E6D8B8', '#B9A478'), 'platform': ('#EFE3C8', '#DCCBA2', '#9A8658'), 'train': ('#6CB8A6', '#4F9C8A', '#2F6F61')},
             night={**NIGHT, 'sky': '#2B2415', 'glow': '#3D3420', 'far': '#4E4228', 'far2': '#433820', 'cloud': '#463B24',
                    'stone': ('#7D7156', '#675C45', '#3A3222'), 'house': ('#8C6650', '#745240', '#402B20'), 'turret': ('#7A5744', '#644636', '#402B20'),
                    'roof': ('#6E5128', '#5A411E', '#30220E'), 'window': ('#FFE08F', '#F6BC48', '#402B20'), 'trim': ('#BBAA82', '#9C8C68', '#3A3222'),
                    'path': ('#665A40', '#534932', '#2F2818'), 'platform': ('#665A40', '#534932', '#2F2818'), 'train': ('#3F7A6C', '#316356', '#183A32')},
             icon_bg=('#FFF3D3', '#FFE2A0'), dark='#5A3E2B', avatar_bow_y=-46, avatar_scale=1.1)

THEMES = {t.id: t for t in (ELEPHANT, LION, BEAR)}
