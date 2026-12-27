"""Draws the milestone stickers (a newborn first and 30 from the CDC, shared/stickers.ts).

    python3 design/make_theme.py

draws them for every theme (design/themes.py has the other friends' heads);
run on its own, this file draws only Ellie's. The style is the "soft cut-out": the
friend with a big head and a small round body, thin outlines tinted to match
each part (never black), one soft shade per shape, a patch of colour behind
that stands for the age, and a white edge cut around the whole shape. The
white edge makes them read on both light and dark backgrounds, so they have
no night twins. The rules are in docs/ICONS.md.

Drawn on a 200 x 200 canvas. Every shape is a path of absolute M/L/C/Q
commands, so a transform can be worked into its numbers (class Sticker) and
the white edge can follow every shape.
"""
import math
import re
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

OUT = Path(__file__).resolve().parent.parent / 'src' / 'icons' / 'stickers'

INK = '#3B2D5E'          # eyes only; everything else has a tinted line
WHITE = '#FFFFFF'
CHEEK = '#FF86B0'
MOUTH, TONGUE = '#8E3560', '#FF86A8'
# The patch behind the friend, by age in months.
TINT = {0: '#FBDDB9', 2: '#98E0C6', 4: '#FFE08F', 6: '#F7BCE0', 9: '#D6C6FA', 12: '#A8D5F7', 15: '#FFC192', 18: '#C2E393', 24: '#FFB2CE'}
# Colours for things: (fill, shade, line).
ROSE = ('#FF6F9F', '#E0487F', '#B93A70')
BOW = ('#FF6F9F', '#E0487F', '#B8336A')      # its own line colour: tests/themes looks for it
AMBER = ('#FFD76A', '#F6BC48', '#C98A22')
ORANGE = ('#FF9C5E', '#EC7A3C', '#BF5A28')
SKY = ('#9CCBF5', '#76AEE4', '#4C80B8')
TEAL = ('#6CC9B0', '#4AAE94', '#2F8570')
PAPER = ('#FFFFFF', '#E9E2F7', '#8A78B8')
WOOD = ('#EBCB9E', '#D8AF79', '#A67C46')
BERRY = ('#E8608F', '#C94578', '#9C3263')
STEEL = ('#D9D6E8', '#B9B4D0', '#7D769C')


# ── paths ───────────────────────────────────────────────────────────────────
def num(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.').replace('-0', '0') if abs(v) < 0.05 else f'{v:.1f}'.rstrip('0').rstrip('.')


def ell(x, y, rx, ry=None):
    ry = rx if ry is None else ry
    a, b = rx * .5523, ry * .5523
    return (f'M{x - rx} {y}C{x - rx} {y - b} {x - a} {y - ry} {x} {y - ry}C{x + a} {y - ry} {x + rx} {y - b} {x + rx} {y}'
            f'C{x + rx} {y + b} {x + a} {y + ry} {x} {y + ry}C{x - a} {y + ry} {x - rx} {y + b} {x - rx} {y}Z')


def rect(x, y, w, h, r):
    k, X, Y = r * .45, x + w, y + h
    return (f'M{x + r} {y}L{X - r} {y}C{X - k} {y} {X} {y + k} {X} {y + r}L{X} {Y - r}C{X} {Y - k} {X - k} {Y} {X - r} {Y}'
            f'L{x + r} {Y}C{x + k} {Y} {x} {Y - k} {x} {Y - r}L{x} {y + r}C{x} {y + k} {x + k} {y} {x + r} {y}Z')


def limb(p, w0, w1, n=6):
    """A tapered tube along the cubic p, w0 wide at the start and w1 at the end, round at both."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = p
    left, right = [], []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**3 * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t**3 * dx
        y = u**3 * ay + 3 * u * u * t * by + 3 * u * t * t * cy + t**3 * dy
        vx = 3 * u * u * (bx - ax) + 6 * u * t * (cx - bx) + 3 * t * t * (dx - cx)
        vy = 3 * u * u * (by - ay) + 6 * u * t * (cy - by) + 3 * t * t * (dy - cy)
        m = math.hypot(vx, vy) or 1
        w = (w0 + (w1 - w0) * t) / 2
        left.append((x - vy / m * w, y + vx / m * w))
        right.append((x + vy / m * w, y - vx / m * w))
        if i in (0, n):
            a = math.atan2(vy, vx)
            if i == 0:
                start = [(x + w * math.cos(a - math.pi / 2 - math.pi * k / 5), y + w * math.sin(a - math.pi / 2 - math.pi * k / 5)) for k in range(1, 5)]
            else:
                end = [(x + w * math.cos(a + math.pi / 2 - math.pi * k / 5), y + w * math.sin(a + math.pi / 2 - math.pi * k / 5)) for k in range(1, 5)]
    pts = left + end + right[::-1] + start
    # A smooth closed curve through the points (quadratics between midpoints).
    mid = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(pts, pts[1:] + pts[:1])]
    return f'M{mid[-1][0]} {mid[-1][1]}' + ''.join(f'Q{p[0]} {p[1]} {q[0]} {q[1]}' for p, q in zip(pts, mid)) + 'Z'


def bent(a, b, bend=0):
    """A cubic from a to b that bows out sideways by `bend`."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    m = math.hypot(dx, dy) or 1
    nx, ny = -dy / m * bend, dx / m * bend
    return [a, (a[0] + dx * .33 + nx, a[1] + dy * .33 + ny), (a[0] + dx * .7 + nx, a[1] + dy * .7 + ny), b]


HEART = 'M0 14C-22 0 -16 -17 -6 -15C-2 -14 0 -10 0 -8C0 -10 2 -14 6 -15C16 -17 22 0 0 14Z'
STAR = 'M0 -17C3 -7 7 -3 17 0C7 3 3 7 0 17C-3 7 -7 3 -17 0C-7 -3 -3 -7 0 -17Z'
DROP = 'M0 -10C5 -3 8 1 8 5C8 10 4 13 0 13C-4 13 -8 10 -8 5C-8 1 -5 -3 0 -10Z'
SIT_BODY = 'M100 92C132 92 146 120 144 146C142 168 122 176 100 176C78 176 58 168 56 146C54 120 68 92 100 92Z'
STAND_BODY = 'M98 94C122 94 132 114 130 134C128 154 116 160 98 160C80 160 68 154 66 134C64 114 74 94 98 94Z'
PATCH = 'M20 102C16 50 62 14 104 18C156 16 188 56 183 105C181 158 147 182 100 182C52 182 23 156 20 102Z'

# Transforms are (a, b, c, d, e, f), as in SVG's matrix().
def mul(m, n):
    a, b, c, d, e, f = m
    A, B, C, D, E, F = n
    return (a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f)


def move(x=0, y=0, s=1, rot=0, flip=False, about=(0, 0)):
    r = math.radians(rot)
    c, n = math.cos(r) * s, math.sin(r) * s
    m = (c, n, -n, c, x, y)
    if flip:
        m = mul(m, (-1, 0, 0, 1, 0, 0))
    return mul(m, (1, 0, 0, 1, -about[0], -about[1]))


@dataclass
class Friend:
    """A friend's colours for the stickers, and the function that draws the head."""
    skin: str
    shade: str
    far: str             # the arm or leg on the far side
    far_shade: str
    belly: str
    pad: str
    line: str
    prop: tuple          # furniture: (fill, shade, line)
    head: Callable


class Sticker:
    def __init__(self, friend, months, bow=True):
        self.f, self.bow = friend, bow
        self.m = move(7, 6, .93)
        self.items, self.cut = [], []
        self.months = months
        d = self.bake(PATCH)
        self.cut.append(d)
        self.items.append(f'<path d="{d}" fill="{TINT[months]}"/>')

    @contextmanager
    def at(self, *a, **k):
        old, self.m = self.m, mul(self.m, move(*a, **k))
        yield
        self.m = old

    def bake(self, d):
        a, b, c, e, x0, y0 = self.m
        def one(p):
            x, y = float(p[1]), float(p[2])
            return f'{num(a * x + c * y + x0)} {num(b * x + e * y + y0)}'
        d = re.sub(r'(-?\d*\.?\d+(?:e-?\d+)?)[ ,]+(-?\d*\.?\d+(?:e-?\d+)?)', one, d)
        return re.sub(r'([A-Z]) ', r'\1', d)

    @property
    def scale(self):
        return math.hypot(self.m[0], self.m[1])

    def solid(self, d, fill, shade, line, w=3.3, out=True):
        """A shape with its shade along the lower right, a tinted outline, and a place in the white edge."""
        base = self.bake(d)
        old, k = self.m, self.scale
        self.m = mul((1, 0, 0, 1, -2.8 * min(1, k), -4.6 * min(1, k)), self.m)
        lit = self.bake(d)
        self.m = old
        if out:
            self.cut.append(base)
        i = len(self.items)
        self.items.append(f'<clipPath id="c{i}"><path d="{base}"/></clipPath><path d="{base}" fill="{shade}"/>'
                          f'<path d="{lit}" fill="{fill}" clip-path="url(#c{i})"/>'
                          f'<path d="{base}" fill="none" stroke="{line}" stroke-width="{num(w * max(.72, min(1.05, k)))}" stroke-linejoin="round"/>')

    def fill(self, d, color, op=None):
        self.items.append(f'<path d="{self.bake(d)}" fill="{color}"' + (f' opacity="{op}"' if op else '') + '/>')

    def line(self, d, color, w=3.3, op=None):
        self.items.append(f'<path d="{self.bake(d)}" fill="none" stroke="{color}" stroke-width="{num(w * self.scale)}" stroke-linecap="round" stroke-linejoin="round"'
                          + (f' opacity="{op}"' if op else '') + '/>')

    def svg(self):
        cut = re.sub(r'-?\d+\.\d', lambda m: str(round(float(m[0]))), ''.join(self.cut))     # whole numbers do for the edge
        edge = 'stroke-width="14" stroke-linejoin="round"'
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">'
                f'<path d="{cut}" fill="{INK}" stroke="{INK}" {edge} opacity=".13" transform="translate(0 3)"/>'
                f'<path d="{cut}" fill="{WHITE}" stroke="{WHITE}" {edge}/>' + ''.join(self.items) + '</svg>')

    # ── the friend's body ───────────────────────────────────────────────────
    def arm(self, a, b, bend=0, far=False, w=(21, 16)):
        p = a if b is None else bent(a, b, bend)
        f = self.f
        self.solid(limb(p, *w), f.far if far else f.skin, f.far_shade if far else f.shade, f.line)

    leg = arm

    def foot(self, x, y, rx=19, ry=17):
        self.solid(ell(x, y, rx, ry), self.f.skin, self.f.shade, self.f.line)
        self.fill(ell(x, y + 2, rx * .58, ry * .58), self.f.pad)

    def body(self, d=SIT_BODY, belly=(100, 146, 27, 24)):
        self.solid(d, self.f.skin, self.f.shade, self.f.line)
        self.fill(ell(*belly), self.f.belly)

    def sit(self):
        self.body()
        self.foot(64, 164)
        self.foot(136, 164)

    def stand(self, legs='step'):
        """Standing; legs: still, step (the near foot forward) or run."""
        near = {'still': None, 'step': [(114, 142), (122, 150), (130, 154), (136, 154)], 'run': [(112, 142), (126, 144), (134, 148), (142, 146)]}[legs]
        far = {'still': [(84, 144), (83, 154), (82, 162), (82, 170)], 'step': [(82, 144), (78, 154), (72, 162), (66, 170)],
               'run': [(82, 146), (70, 154), (58, 156), (46, 150)]}[legs]
        self.leg(far, None, far=legs != 'still', w=(27, 25))
        if legs == 'still':
            self.leg([(114, 144), (115, 154), (116, 162), (116, 170)], None, w=(27, 25))
        self.body(STAND_BODY, (100, 136, 19, 18))
        if near:
            self.leg(near, None, w=(27, 25))
            x, y = near[-1]
            self.foot_side(x + 6, y)

    def foot_side(self, x, y):
        self.solid(ell(x, y, 14, 17), self.f.skin, self.f.shade, self.f.line)
        self.fill(ell(x + 3, y, 8.5, 11), self.f.pad)

    def head(self, x=100, y=78, s=.98, rot=0, **face):
        with self.at(x, y, s, rot):
            self.f.head(self, **face)

    def hair_bow(self, x, y, s=1.0):
        if not self.bow:
            return
        with self.at(x, y, s, 18):
            self.solid('M0 0C-6 -12 -20 -14 -22 -8C-23 -2 -23 4 -21 9C-17 13 -6 9 0 0Z', *BOW)
            self.solid('M0 0C6 -12 20 -14 22 -8C23 -2 23 4 21 9C17 13 6 9 0 0Z', *BOW)
            self.solid(ell(0, 0, 6, 7), '#FF9ABD', BOW[1], BOW[2])

    def eyes(self, kind, dx=19, s=1.0):
        """open, happy (closed, smiling), down (looking down, lashes), squeeze (> <), up, or none."""
        if kind == 'none':
            return
        for side in (-1, 1):
            with self.at(side * dx, 0, s):
                if kind == 'happy':
                    self.line('M-8.5 1Q0 -11 8.5 1', INK, 4.4)
                elif kind == 'down':
                    self.line('M-9 -3Q0 8 9 -3', INK, 4.4)
                    self.line(f'M{side * 8} 0L{side * 12} 4', INK, 3.1)
                elif kind == 'squeeze':
                    self.line(f'M{side * 7} -8L{side * -6} -2L{side * 7} 4', INK, 4.4)
                else:
                    gy = -5 if kind == 'up' else -3
                    self.fill(ell(0, -3, 6.6, 8.4), INK)
                    self.fill(ell(2.2, gy - 3.4, 2.7), WHITE)
                    self.fill(ell(-2.4, 1, 1.3), WHITE, .8)

    def cheeks(self, dx=31, y=15, s=1.0):
        for side in (-1, 1):
            self.fill(ell(side * dx, y, 9 * s, 6 * s), CHEEK)

    # ── things ──────────────────────────────────────────────────────────────
    def heart(self, x, y, s=1.0, rot=0, c=ROSE):
        with self.at(x, y, s, rot):
            self.solid(HEART, *c)

    def star(self, x, y, s=1.0):
        with self.at(x, y, s):
            self.solid(STAR, *AMBER)

    @contextmanager
    def bubble(self):
        """A speech bubble at the upper right; draw inside it around (152, 50)."""
        with self.at(27, 3, .86):
            self.solid('M126 22L178 22C188 22 194 28 194 38L194 62C194 72 188 78 178 78L150 78L136 92L137 78L126 78C116 78 110 72 110 62L110 38C110 28 116 22 126 22Z', *PAPER)
            yield

    def block(self, x, y, s, c, mark):
        self.solid(rect(x, y, s, s, 5), *c)
        m = s / 2
        with self.at(x + m, y + m, s / 34):
            self.fill({'heart': 'M0 9C-14 0 -10 -11 -4 -10C-1 -9 0 -6 0 -5C0 -6 1 -9 4 -10C10 -11 14 0 0 9Z', 'dot': ell(0, 0, 8.5)}[mark], WHITE)

    def bowl(self, x, y, c, food=None):
        """A bowl whose rim is centred on (x, y), 52 wide."""
        self.solid(f'M{x - 27} {y}C{x - 27} {y + 20} {x - 14} {y + 27} {x} {y + 27}C{x + 14} {y + 27} {x + 27} {y + 20} {x + 27} {y}Z', *c)
        self.solid(ell(x, y, 27, 7), food or c[0], food or c[1], c[2])


# ── Ellie ───────────────────────────────────────────────────────────────────
EAR = 'M-32 -24C-48 -47 -84 -38 -86 -4C-88 28 -60 44 -36 24C-28 10 -26 -10 -32 -24Z'
EAR_IN = 'M-38 -16C-50 -32 -74 -26 -75 -3C-76 20 -58 30 -42 16C-36 6 -34 -6 -38 -16Z'
ELLIE_HEAD = 'M0 -43C29 -43 45 -24 44 2C43 26 25 37 0 37C-25 37 -43 26 -44 2C-45 -24 -29 -43 0 -43Z'


def ellie_head(s, eyes='open', mouth='grin'):
    """mouth: grin (open), smile, o (cooing), tongue (a raspberry)."""
    f = s.f
    for flip in (False, True):
        with s.at(flip=flip):
            s.solid(EAR, '#A498DA', '#9184CB', f.line)
            s.fill(EAR_IN, '#FFC2D6')
    s.solid(ELLIE_HEAD, f.skin, f.shade, f.line)
    s.cheeks()
    up = mouth != 'smile'
    if mouth == 'grin':
        s.fill('M-21 17C-19 38 2 42 15 30L4 17Z', MOUTH)
        s.fill('M-13 30C-6 25 4 27 8 32C2 37 -8 36 -13 30Z', TONGUE)
    elif mouth == 'o':
        s.fill(ell(-12, 25, 7, 8.5), MOUTH)
        s.fill(ell(-12, 29, 4.4, 3.4), TONGUE)
    elif mouth == 'tongue':
        s.line('M-25 21Q-16 28 -4 24', f.line, 3.6)
        s.solid('M-21 24C-23 38 -17 45 -11 44C-5 43 -4 35 -6 24Z', TONGUE, '#EE6890', '#B93A70')
    else:
        s.line('M-27 20C-24 30 -16 31 -10 27', f.line, 3.6)
    trunk = [(0, 8), (-2, 34), (46, 44), (47, 12)] if up else [(0, 6), (-3, 34), (4, 58), (27, 46)]
    s.solid(limb(trunk, 25, 17), f.skin, f.shade, f.line)
    s.line('M9 28Q4 31 2 36M20 33Q17 37 17 41' if up else 'M-9 24Q-1 27 6 24M-6 34Q2 37 7 33', f.line, 2.5)
    s.fill('M-17 -10L17 -10L17 9L11 9L11 14L-10 14L-10 9L-17 9Z', f.skin)     # the trunk grows out of the face
    s.eyes(eyes)
    s.hair_bow(27, -39)


ELLIE = Friend(skin='#C1B7EE', shade='#A89CDD', far='#B2A7E4', far_shade='#998DD2', belly='#E2DCFA', pad='#FFC2D6', line='#6F60AE',
               prop=('#A9B4EC', '#8D99DB', '#5C68AE'), head=ellie_head)


# ── the stickers ────────────────────────────────────────────────────────────
HUG = (dict(a=[(64, 122), (52, 134), (66, 146), (84, 142)], b=None), dict(a=[(136, 122), (148, 134), (134, 146), (116, 142)], b=None))


def cord(s):
    # The stump falls off: a new belly button, and the clamp tossed away.
    s.arm((66, 118), (30, 98), 8)
    s.arm((134, 118), (170, 98), -8)
    s.sit()
    s.line('M96 146Q101 141 104 146Q104 151 99 151', s.f.line, 3)
    s.head(98, 72, .88, -4, eyes='happy')
    with s.at(171, 52, 1, -35):
        s.solid(rect(-22, -11, 44, 9, 4.5), *SKY)
        s.solid(rect(-22, 1, 44, 9, 4.5), *SKY)
        s.solid(ell(-20, 0, 9), *SKY)
        s.fill(ell(-20, 0, 3), WHITE)
    s.star(26, 62, .7)


def smiles(s):
    s.sit()
    for a in HUG:
        s.arm(**a)
    s.head(eyes='happy')
    s.heart(30, 38, 1.05, -14)
    s.heart(174, 40, .7, 14)


def tummy(s, up=0):
    """On the tummy, facing us, legs trailing behind to the right."""
    s.leg([(148, 146), (160, 152), (168, 154), (176, 150)], None, far=True, w=(24, 22))
    s.solid(f'M70 {126 - up}C100 {108 - up} 150 112 166 134C176 152 162 170 138 172L78 172C58 170 52 {140 - up} 70 {126 - up}Z', s.f.skin, s.f.shade, s.f.line)
    s.foot_side(176, 162)


def head_up(s):
    tummy(s)
    s.arm([(66, 146), (54, 156), (46, 164), (34, 164)], None)
    s.arm([(112, 148), (118, 160), (108, 169), (90, 169)], None)
    s.head(82, 92, .92, -4, eyes='up')
    s.star(166, 74, .95)
    s.star(146, 44, .6)


def pushes_up(s):
    tummy(s, 14)
    s.arm((62, 126), (50, 170), 4, w=(23, 19))
    s.arm((104, 130), (106, 170), -4, w=(23, 19))
    s.head(84, 76, .92, -5, eyes='open')
    s.star(170, 88, .95)
    s.star(158, 52, .6)


def note(s, x, y, k, c):
    with s.at(x, y, k, 8):
        s.solid('M-4 12L-4 -20L18 -26L18 6C18 12 13 15 8 14C3 13 3 6 8 4C10 3 12 3 13 3.5L13 -14L2 -11L2 14C2 20 -3 23 -8 22C-13 21 -13 14 -8 12C-6 11 -5 11.5 -4 12Z', *c, 2.8)


def coos(s):
    s.sit()
    for a in HUG:
        s.arm(**a)
    s.head(104, 80, .94, 5, eyes='open', mouth='o')
    note(s, 26, 44, .95, SKY)
    note(s, 174, 34, .7, ROSE)


def holds_toy(s):
    s.sit()
    s.arm(**HUG[0])
    s.head(92, 80, .92, -5, eyes='open')
    with s.at(166, 78, 1, 22):
        s.solid(limb([(0, 0), (0, 12), (0, 24), (0, 36)], 8, 8), *ROSE)
        s.solid(ell(0, -12, 19), *AMBER)
        s.line('M-16 -14Q0 -4 16 -14', WHITE, 4)
        s.fill(ell(-7, -21, 2.6), WHITE)
        s.fill(ell(4, -23, 2.6), WHITE)
    s.arm([(134, 124), (150, 130), (160, 122), (158, 102)], None)


def hands_to_mouth(s):
    s.sit()
    s.arm(**HUG[1])
    s.head(eyes='happy', mouth='o')
    s.arm([(64, 126), (42, 132), (46, 108), (76, 107)], None, w=(21, 18))


def laughs(s):
    s.sit()
    for a in HUG:
        s.arm(**a)
    s.head(100, 78, .98, -9, eyes='squeeze')
    for x, y, r in ((24, 40, -40), (178, 36, 40)):
        with s.at(x, y, 1, r):
            for dx in (-10, 0, 10):
                s.solid(rect(dx - 3, -10 - (4 if dx == 0 else 0), 6, 16 + (4 if dx == 0 else 0), 3), *AMBER, 2.4)


def raspberries(s):
    s.sit()
    for a in HUG:
        s.arm(**a)
    s.head(104, 76, .96, 4, eyes='squeeze', mouth='tongue')
    for x, y, k, r in ((52, 126, .62, 40), (34, 142, .85, 50), (28, 116, .55, 70)):
        with s.at(x, y, k, r):
            s.solid(DROP, *SKY)


def rolls_over(s):
    # On the back, feet in the air, with an arrow for the turn.
    with s.at(113, 126, .84, -62, about=(100, 128)):
        s.sit()
        s.arm((64, 122), (38, 106), 6)
        s.arm((136, 122), (164, 108), -6)
        s.head(100, 78, .98, 48, eyes='open')
    s.solid('M62 44C86 14 134 12 158 40L166 32L170 62L140 58L149 49C130 28 92 30 73 52C68 56 58 50 62 44Z', *TEAL)


def mirror(s):
    with s.at(-14, 0):
        s.sit()
        s.arm(**HUG[0])
        s.head(98, 80, .9, 4, eyes='open')
    s.solid(limb([(158, 118), (158, 130), (158, 142), (158, 154)], 11, 11), *WOOD)
    s.solid(ell(158, 84, 29, 36), *WOOD)
    s.solid(ell(158, 84, 22, 29), '#DDF0FF', '#C3E1F8', WOOD[2], 2.4)
    with s.at(157, 87, .27):
        s.f.head(s, eyes='happy', mouth='grin')
    s.line('M146 72L152 63', WHITE, 4)
    s.arm([(120, 126), (134, 144), (146, 146), (156, 138)], None)


def sits(s):
    s.solid(ell(100, 172, 72, 13), *ROSE)
    s.sit()
    s.arm((62, 122), (40, 158), 8)
    s.arm((138, 122), (160, 158), -8)
    s.head(eyes='open')
    s.star(28, 40, .85)
    s.star(174, 36, .65)


def peekaboo(s):
    s.sit()
    s.head(100, 90, .92, 0, eyes='none')                      # tucked down, so the arms reach the eyes
    s.arm([(65, 124), (46, 118), (54, 98), (81, 89)], None, w=(21, 19))
    s.arm([(135, 124), (154, 118), (146, 98), (119, 89)], None, w=(21, 19))


def babbles(s):
    with s.at(-6, 20, .9):
        s.sit()
        for a in HUG:
            s.arm(**a)
        s.head(92, 82, .92, -4, eyes='open')
    with s.bubble():
        c = SKY[2]
        s.line('M126 34L126 64M126 56C126 46 144 46 144 56C144 66 126 66 126 56Z', c, 5.5)
        s.line('M176 47L176 64M176 56C176 46 158 46 158 56C158 66 176 66 176 56Z', c, 5.5)


def arms_up(s):
    s.sit()
    s.head(100, 82, .84, 0, eyes='up')
    s.arm([(66, 122), (50, 122), (37, 112), (32, 94)], None)
    s.arm([(134, 122), (150, 122), (163, 112), (168, 94)], None)
    s.heart(100, 26, 1)


def waves(s):
    s.arm((70, 116), (44, 142), -8, far=True, w=(20, 15))
    s.stand('still')
    s.head(92, 74, .86, -6, eyes='open')
    s.arm([(124, 120), (138, 125), (153, 118), (158, 100)], None)
    for x, y, h in ((172, 80, 18), (182, 72, 28)):
        s.solid(limb([(x, y), (x + 5, y + h * .3), (x + 5, y + h * .7), (x + 1, y + h)], 6, 6), *SKY, 2.2)


def mama_dada(s):
    with s.at(-6, 20, .9):
        s.sit()
        for a in HUG:
            s.arm(**a)
        s.head(92, 82, .92, -4, eyes='happy')
    with s.bubble():
        s.heart(134, 51, .95, -6)
        s.heart(170, 51, .95, 6, TEAL)


def pulls_up(s):
    with s.at(-16, 0):
        s.arm((70, 116), (46, 140), -8, far=True, w=(20, 15))
        s.stand('still')
    s.solid(rect(126, 124, 60, 54, 12), *s.f.prop)
    s.solid(rect(120, 108, 70, 26, 12), *s.f.prop)
    s.arm([(108, 118), (120, 122), (130, 112), (142, 108)], None, w=(21, 17))
    s.head(78, 74, .86, 5, eyes='open')
    s.star(160, 60, .85)


def ring(s, x, y, r=8):
    s.line(ell(x, y, r), WOOD[2], 8.5)
    s.line(ell(x, y, r), WOOD[0], 4.4)


def pincer(s):
    s.sit()
    s.head(92, 78, .92, -5, eyes='open')
    s.bowl(78, 150, ROSE, '#FFE9C9')
    for x, y in ((66, 147), (80, 149), (92, 146)):
        ring(s, x, y, 5)
    s.arm([(62, 124), (46, 132), (42, 144), (52, 152)], None)
    s.arm([(136, 124), (154, 128), (164, 116), (164, 98)], None)
    ring(s, 166, 80, 9)


def first_steps(s):
    s.arm([(72, 118), (56, 118), (42, 110), (34, 98)], None, far=True, w=(20, 15))
    s.stand('step')
    s.arm([(124, 116), (142, 118), (156, 110), (164, 96)], None, w=(20, 15))
    s.head(98, 74, .88, -7, eyes='open')
    s.star(178, 50, 1.05)
    s.star(24, 50, .8)


def claps(s):
    s.sit()
    s.head(100, 74, .94, 0, eyes='happy')
    s.arm([(66, 124), (50, 138), (64, 152), (88, 140)], None)
    s.arm([(134, 124), (150, 138), (136, 152), (112, 140)], None)
    for side in (-1, 1):                                      # palms together
        with s.at(100 + side * 7, 130, 1, side * 8):
            s.solid(ell(0, 0, 8.5, 14), s.f.skin, s.f.shade, s.f.line)
    for x, y, r in ((24, 122, -62), (176, 122, 62)):
        with s.at(x, y, 1, r):
            for dx in (-10, 0, 10):
                s.solid(rect(dx - 3, -8 - (4 if dx == 0 else 0), 6, 14 + (4 if dx == 0 else 0), 3), *AMBER, 2.4)


def duckling(s, x, y, k=1.0):
    with s.at(x, y, k):
        s.solid('M-22 2C-14 -4 -4 2 2 -2C-4 -12 0 -24 11 -24C22 -24 27 -12 21 -4C26 6 20 19 2 19C-14 19 -22 12 -22 2Z', *AMBER)
        s.solid('M21 -16C28 -17 31 -13 31 -11C28 -8 24 -8 21 -9Z', *ORANGE, 2.4)
        s.fill(ell(13, -14, 2.4), INK)
        s.line('M-9 7Q-2 14 7 7', AMBER[2], 2.8)


def points(s):
    s.arm((60, 118), (38, 144), -8, far=True, w=(20, 15))
    with s.at(-14, 0):
        s.stand('still')
    s.head(78, 76, .84, 6, eyes='open')
    s.arm([(108, 118), (126, 124), (138, 114), (150, 100)], None, w=(21, 15))
    s.arm([(148, 102), (152, 98), (155, 95), (158, 92)], None, w=(9, 8))
    duckling(s, 168, 58)


def stacks(s):
    with s.at(-14, 0):
        s.sit()
        s.arm(**HUG[0])
        s.head(98, 78, .92, 5, eyes='open')
    s.block(142, 138, 40, SKY, 'dot')
    s.block(145, 98, 38, ROSE, 'heart')
    s.arm([(122, 122), (132, 116), (142, 96), (158, 92)], None)


def scribbles(s):
    s.sit()
    s.head(98, 74, .92, -3, eyes='down', mouth='smile')
    s.solid('M44 150L146 142L158 178L36 184Z', *PAPER)
    s.line('M58 170C64 150 74 154 74 164C74 176 86 172 90 160C94 150 104 156 102 166C102 172 110 172 116 164', ORANGE[0], 5)
    s.arm(**{'a': [(62, 124), (44, 132), (38, 144), (50, 156)], 'b': None})
    with s.at(122, 158, 1, 28):
        s.solid('M-6 -34L6 -34L6 0L0 10L-6 0Z', *ORANGE)
        s.line('M-5 -2L5 -2', ORANGE[2], 2.4)
    s.arm([(138, 122), (158, 128), (154, 142), (134, 142)], None)


def books(s):
    s.body()
    s.foot(52, 168, 18, 16)
    s.foot(148, 168, 18, 16)
    s.solid('M100 180C84 170 62 169 42 174L42 126C62 121 84 123 100 133C116 123 138 121 158 126L158 174C138 169 116 170 100 180Z', *BERRY)
    s.solid('M100 172C85 162 66 161 50 165L50 122C66 118 86 120 100 131Z', *PAPER)
    s.solid('M100 172C115 162 134 161 150 165L150 122C134 118 114 120 100 131Z', *PAPER)
    with s.at(71, 142, .72):
        s.fill(HEART, ROSE[0])
    s.line('M115 136Q125 132 138 132M115 147Q125 143 138 143', '#A797CC', 4)
    s.arm([(58, 116), (38, 124), (36, 138), (45, 150)], None, w=(22, 18))
    s.arm([(142, 116), (162, 124), (164, 138), (155, 150)], None, w=(22, 18))
    s.head(100, 72, .96, 0, eyes='down', mouth='smile')


def spoon(s):
    s.sit()
    s.head(104, 76, .94, 4, eyes='open')
    s.bowl(108, 148, SKY, '#FFE3A3')
    s.arm([(138, 124), (158, 134), (154, 150), (138, 156)], None)
    with s.at(48, 98, 1, -28):
        s.solid(limb([(0, 0), (0, 14), (0, 28), (0, 40)], 7, 7), *STEEL)
        s.solid(ell(0, -10, 11, 15), *STEEL)
        s.fill(ell(0, -11, 6.5, 9.5), '#FFE3A3')
    s.arm([(66, 132), (56, 139), (48, 132), (49, 119)], None, w=(21, 19))


def climbs(s):
    p = s.f.prop
    s.solid(rect(22, 82, 156, 80, 20), *p)
    with s.at(8, -9, .84):
        s.arm([(72, 118), (56, 118), (42, 106), (36, 90)], None, far=True, w=(20, 15))
        s.stand('step')
        s.arm([(124, 116), (142, 116), (156, 104), (162, 88)], None, w=(20, 15))
        s.head(98, 74, .92, -5, eyes='happy')
    s.solid(rect(30, 134, 140, 36, 12), *p)
    s.solid(rect(8, 112, 36, 66, 16), *p)
    s.solid(rect(156, 112, 36, 66, 16), *p)


def kicks_ball(s):
    s.arm([(64, 116), (48, 122), (38, 130), (30, 126)], None, far=True, w=(20, 15))
    with s.at(-10, 0):
        s.leg([(86, 144), (84, 154), (82, 162), (80, 170)], None, w=(28, 27))
        s.body(STAND_BODY, (100, 136, 19, 18))
    s.leg([(102, 142), (114, 150), (122, 152), (130, 148)], None, w=(28, 25))
    s.solid(ell(134, 147, 13, 16), s.f.skin, s.f.shade, s.f.line)
    s.fill(ell(137, 147, 7.5, 10), s.f.pad)
    s.arm([(112, 114), (128, 112), (140, 104), (146, 92)], None, w=(20, 15))
    s.head(88, 72, .88, -6, eyes='open')
    s.solid(ell(166, 154, 18), *ORANGE)
    s.line('M151 146Q165 150 168 170M160 138Q174 142 182 151', ORANGE[2], 3)


def runs(s):
    with s.at(104, 100, .96, 9, about=(98, 104)):
        s.arm([(72, 118), (54, 120), (42, 130), (32, 124)], None, far=True, w=(20, 15))
        s.stand('run')
        s.arm([(124, 116), (142, 124), (156, 116), (158, 98)], None, w=(20, 15))
        s.head(100, 72, .88, -10, eyes='happy')
    for x, y, w in ((12, 88, 26), (6, 106, 22), (14, 124, 18)):
        s.solid(rect(x, y, w, 7, 3.5), *SKY, 2.2)
    s.solid('M40 180C30 180 28 168 38 166C40 156 54 156 57 164C68 162 72 180 60 180Z', '#FFFFFF', '#F1E4EE', '#C9A3BA', 2.6)


def two_words(s):
    with s.at(-6, 20, .9):
        s.sit()
        for a in HUG:
            s.arm(**a)
        s.head(92, 82, .92, -4, eyes='open')
    with s.bubble():
        with s.at(134, 53):                                       # a bottle, please
            s.solid(rect(-10, -8, 20, 28, 6), WHITE, '#EADFCB', SKY[2], 2.8, out=False)
            s.fill(rect(-7.5, 3, 15, 14.5, 4), '#FFF0CF')
            s.solid(rect(-9, -14, 18, 7, 3), *SKY, 2.4, out=False)
            s.solid('M-5 -14C-5 -18 -3 -19 -3 -23C-3 -26 3 -26 3 -23C3 -19 5 -18 5 -14Z', *ROSE, 2.4, out=False)
        s.heart(170, 51, .95, 6)


def stairs(s):
    c = WOOD
    s.solid(rect(116, 118, 72, 62, 7), *c)
    s.solid(rect(70, 144, 118, 36, 7), *c)
    s.solid(rect(22, 166, 166, 16, 7), *c)
    with s.at(-2, -8, .86):
        s.arm([(72, 118), (58, 124), (48, 134), (38, 134)], None, far=True, w=(20, 15))
        s.leg([(90, 146), (88, 156), (84, 170), (84, 178)], None, far=True, w=(27, 25))
        s.body(STAND_BODY, (100, 136, 19, 18))
        s.leg([(112, 142), (128, 136), (142, 138), (148, 140)], None, w=(27, 25))
        s.foot_side(154, 137)
        s.arm([(124, 116), (142, 118), (156, 108), (160, 94)], None, w=(20, 15))
        s.head(98, 74, .94, -5, eyes='open')
    s.star(172, 64, .95)


STICKERS = {
    'cord': (0, cord), 'smiles': (2, smiles), 'head-up': (2, head_up),
    'coos': (4, coos), 'holds-toy': (4, holds_toy), 'pushes-up': (4, pushes_up), 'hands-to-mouth': (4, hands_to_mouth),
    'laughs': (6, laughs), 'raspberries': (6, raspberries), 'rolls-over': (6, rolls_over), 'mirror': (6, mirror),
    'sits': (9, sits), 'peekaboo': (9, peekaboo), 'babbles': (9, babbles), 'arms-up': (9, arms_up),
    'waves': (12, waves), 'mama-dada': (12, mama_dada), 'pulls-up': (12, pulls_up), 'pincer': (12, pincer),
    'first-steps': (15, first_steps), 'claps': (15, claps), 'points': (15, points), 'stacks': (15, stacks),
    'scribbles': (18, scribbles), 'books': (18, books), 'spoon': (18, spoon), 'climbs': (18, climbs),
    'kicks-ball': (24, kicks_ball), 'runs': (24, runs), 'two-words': (24, two_words), 'stairs': (24, stairs),
}


def sticker_keys():
    src = (Path(__file__).resolve().parent.parent / 'shared' / 'stickers.ts').read_text()
    return [line.split("key: '")[1].split("'")[0] for line in src.splitlines() if "key: '" in line]


def draw_all(friend, out, bow=True):
    """Every sticker of one friend, written to out/<key>.svg."""
    keys = sticker_keys()
    missing, extra = [k for k in keys if k not in STICKERS], [k for k in STICKERS if k not in keys]
    assert not missing and not extra, f'stickers out of step with shared/stickers.ts: missing {missing}, extra {extra}'
    out.mkdir(parents=True, exist_ok=True)
    for key, (months, draw) in STICKERS.items():
        s = Sticker(friend, months, bow)
        draw(s)
        (out / f'{key}.svg').write_text(s.svg())
    return len(STICKERS)


if __name__ == '__main__':
    print(f'{draw_all(ELLIE, OUT)} stickers written')
