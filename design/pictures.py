"""The full-colour art beside the stickers, in the same soft cut-out style: the
mascot, five scenes, avatars, confetti, recap pieces and the app icon.

design/make_theme.py draws all of it for every theme (design/themes.py). The
friend and the tools come from design/stickers.py, so each friend looks the
same everywhere. The rules are in docs/ICONS.md (Batch 4).

In a scene, only what is near has an outline: the sky, hills and far trees are
flat shapes, so the friend stands out and the scene has depth.
"""
import re

from stickers import (AMBER, ELLIE, HUG, INK, PAPER, ROSE, SKY, STAR, TEAL, WHITE, WOOD, Sticker, duckling, ell, limb,
                      num, rect, tummy)

CREAM = ('#FFF4DC', '#F6E2BC', '#C9A36A')      # breast milk
ELLIE_SKIN = (ELLIE.skin, ELLIE.shade, ELLIE.line)


class Picture(Sticker):
    """A sticker without the patch, on a canvas of any size."""
    def __init__(self, w, h, friend=ELLIE, bow=True):
        self.f, self.bow, self.w, self.h = friend, bow, w, h
        self.m = (1, 0, 0, 1, 0, 0)
        self.items, self.cut = [], []

    def svg(self, edge=0, round_=0):
        """edge: the white edge's width on each side. round_: clip to a card with this corner radius."""
        back = ''
        if edge:
            cut = re.sub(r'-?\d+\.\d', lambda m: str(round(float(m[0]))), ''.join(self.cut))
            e = f'stroke-width="{edge * 2}" stroke-linejoin="round"'
            back = (f'<path d="{cut}" fill="{INK}" stroke="{INK}" {e} opacity=".13" transform="translate(0 {num(edge * .43)})"/>'
                    f'<path d="{cut}" fill="{WHITE}" stroke="{WHITE}" {e}/>')
        art = back + ''.join(self.items)
        if round_:
            art = f'<clipPath id="f"><rect width="{self.w}" height="{self.h}" rx="{round_}"/></clipPath><g clip-path="url(#f)">{art}</g>'
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}">{art}</svg>'


def poly(*pts):
    return 'M' + 'L'.join(f'{x} {y}' for x, y in pts) + 'Z'


# ── scenes ──────────────────────────────────────────────────────────────────
DAY = {
    'sky': '#E9E2FB', 'glow': '#F6F1FF', 'far': '#CFC4F0', 'far2': '#BDB0E6', 'hill': '#BFE6CC', 'cloud': '#FFFFFF',
    'grass': ('#A6DDB8', '#86C99C', '#5B9E74'), 'grass2': ('#BDE8CB', '#9FD8B2', '#5B9E74'), 'leafy': ('#8FD3A8', '#6DBB8A', '#478C64'),
    'water': ('#B9DCF8', '#97C5EE', '#6A9CCB'), 'ripple': '#FFFFFF',
    'stone': ('#DDD7EC', '#C0B8DA', '#8A80AE'), 'house': ('#FFD3E2', '#F6B3CB', '#C27296'), 'turret': ('#FFBCD3', '#F09ABA', '#C27296'),
    'roof': ('#8F85C4', '#766BAE', '#554A8C'), 'window': ('#FFF1C2', '#FFE08F', '#C27296'), 'trim': ('#FFFFFF', '#EFE6F7', '#B49BC4'),
    'path': ('#EFE6F7', '#DDD0EC', '#B1A2CC'), 'platform': ('#DDD5EE', '#C6BBE0', '#8A80AE'), 'train': ('#8F85C4', '#766BAE', '#554A8C'),
    'wood': WOOD, 'light': '#FFFFFF', 'milk': ('#FFFFFF', '#EFE8F8', '#A99CCB'), 'orb': AMBER,
}
NIGHT = {
    'sky': '#2A2550', 'glow': '#3A3370', 'far': '#453C80', 'far2': '#372F69', 'hill': '#2F5450', 'cloud': '#3F3878',
    'grass': ('#356459', '#2A5149', '#1D3B37'), 'grass2': ('#3F7266', '#325D54', '#1D3B37'), 'leafy': ('#3B7062', '#2E5A50', '#1D3B37'),
    'water': ('#3A5694', '#2F477E', '#22355F'), 'ripple': '#7F9BD6',
    'stone': ('#7A72A8', '#625A8F', '#3E376A'), 'house': ('#8A6396', '#74507F', '#4A3158'), 'turret': ('#7A5488', '#664573', '#4A3158'),
    'roof': ('#4E4689', '#3F3873', '#282250'), 'window': ('#FFE08F', '#F6BC48', '#4A3158'), 'trim': ('#A99BD0', '#8F81BA', '#4A3158'),
    'path': ('#5C5390', '#4C447C', '#332C5E'), 'platform': ('#5C5390', '#4C447C', '#332C5E'), 'train': ('#5F569C', '#4E4689', '#282250'),
    'wood': ('#A08263', '#836A50', '#54422F'), 'light': '#FFF1C2', 'milk': ('#F4F0FF', '#D8D0EE', '#8F81BA'), 'orb': AMBER,
}
MOON = 'M4 -14C-10 -15 -19 -4 -16 8C-13 20 4 24 14 13C2 14 -8 2 4 -14Z'
CLOUD = 'M-22 8C-32 8 -32 -5 -21 -5C-19 -16 -3 -17 0 -8C8 -14 20 -8 18 0C28 0 27 8 20 8Z'


def sky(s, c, night, x, y, stars=()):
    s.fill(rect(-10, -10, 260, 200, 1), c['sky'])
    s.fill(ell(x, y, 40), c['glow'])
    with s.at(x, y):
        s.solid(MOON if night else ell(0, 0, 15), *c['orb'], 2.6)
    if night:
        for sx, sy, k in stars:
            with s.at(sx, sy, k):
                s.fill(STAR, '#FFF1C2')


def cloud(s, c, x, y, k):
    with s.at(x, y, k):
        s.fill(CLOUD, c['cloud'])


def friend_at(s, x, y, k, draw):
    """The friend in a sticker pose, feet's middle at (x, y)."""
    with s.at(x, y, k, about=(100, 178)):
        draw(s)


def pond(s, c, night):
    """Nothing logged yet: the friend asleep on the bank of a pond, a duckling on the water."""
    sky(s, c, night, 202, 34, [(26, 30, .3), (66, 18, .2), (150, 24, .28), (120, 46, .18), (226, 72, .2)])
    if not night:
        cloud(s, c, 40, 32, .8)
        cloud(s, c, 146, 24, .6)
    for x, y, r in [(4, 96, 24), (36, 88, 22), (68, 94, 22), (100, 84, 24), (134, 92, 22), (166, 84, 24), (200, 92, 24), (234, 86, 24)]:
        s.fill(ell(x, y, r), c['far'])
    s.fill(rect(-10, 90, 260, 100, 1), c['far'])
    s.fill('M-10 106C50 98 190 98 250 106L250 190L-10 190Z', c['hill'])
    s.solid('M70 146C70 122 120 112 176 114C226 116 262 130 256 148C250 168 200 176 150 172C104 170 70 164 70 146Z', *c['water'], 2.8)
    s.line('M128 132Q138 127 148 132M196 158Q206 153 216 158M206 128Q213 124 220 128', c['ripple'], 2.6, .75)
    duckling(s, 178, 134, .62)
    s.line('M160 148Q178 154 198 147', c['ripple'], 2.6, .75)
    s.solid('M-14 142C20 126 84 134 112 152C128 164 116 184 100 192L-14 192Z', *c['grass'], 2.8)
    for x, y, h in ((226, 170, 40), (235, 174, 30), (217, 174, 26)):                 # cattails
        s.line(f'M{x} {y + 14}Q{x - 1} {y - h * .4} {x + 1} {y - h}', c['leafy'][2], 2.6)
        s.solid(rect(x - 2.5, y - h - 6, 7, 16, 3.5), *c['wood'], 2.2)
    s.solid('M206 192C208 172 246 168 254 180L254 192Z', *c['grass2'], 2.8)

    def asleep(s):
        tummy(s)
        s.arm([(66, 146), (54, 156), (46, 166), (34, 168)], None)
        s.arm([(112, 150), (118, 164), (108, 173), (90, 172)], None)
        s.head(80, 112, .92, -5, eyes='down', mouth='smile')
    friend_at(s, 66, 167, .58, asleep)
    for x, y, k in ((92, 78, 1), (107, 62, .72)):
        with s.at(x, y, k, -6):
            s.line('M-6 -6L6 -6L-6 7L6 7', c['light'] if night else s.f.line, 3.6)


def hilltop(s, c, night):
    """Nothing to report yet: the friend on a hilltop beside a big tree, hills rolling away."""
    sky(s, c, night, 178, 34, [(118, 22, .24), (138, 56, .18), (222, 22, .3), (224, 66, .2), (14, 22, .22)])
    if not night:
        cloud(s, c, 122, 30, .7)
        cloud(s, c, 226, 62, .7)
    s.fill('M80 130C110 82 150 78 184 104C206 84 236 84 262 108L262 190L80 190Z', c['far'])
    s.fill('M-10 124C60 104 120 122 160 118C190 114 220 108 250 116L250 190L-10 190Z', c['far2'])
    s.fill('M100 150C150 124 210 122 250 132L250 190L80 190Z', c['hill'])
    s.solid(limb([(56, 156), (58, 130), (55, 110), (56, 78)], 19, 12), *c['wood'], 2.8)  # the tree
    s.solid(limb([(57, 100), (64, 94), (70, 90), (76, 82)], 8, 6), *c['wood'], 2.6)
    s.solid('M20 88C2 84 -2 62 14 54C12 34 34 22 50 30C66 16 94 28 94 46C110 54 110 78 92 84C82 98 60 98 52 90C42 98 28 98 20 88Z', *c['leafy'], 2.8)
    s.line('M30 58Q38 50 46 56M62 48Q70 41 78 48M52 76Q60 69 68 75', c['leafy'][2], 2.6, .6)
    s.solid('M-14 146C30 128 92 130 134 146C176 160 220 158 254 152L254 192L-14 192Z', *c['grass'], 2.8)
    for x, y in ((18, 164), (210, 170), (182, 176)):
        s.line(f'M{x - 5} {y - 5}L{x - 2} {y}M{x} {y - 8}L{x} {y}M{x + 5} {y - 5}L{x + 2} {y}', c['grass'][2], 2.2)

    def there(s):
        s.arm((70, 116), (44, 142), -8, far=True, w=(20, 15))
        s.stand('still')
        s.head(94, 74, .88, 3, eyes='open')
        s.arm([(124, 120), (142, 128), (160, 122), (176, 106)], None, w=(21, 18))
    friend_at(s, 134, 172, .58, there)


def platform(s, c, night):
    """Offline: the friend waiting on a platform for the train (the signal) to come."""
    sky(s, c, night, 34, 30, [(82, 22, .28), (92, 48, .18), (176, 22, .2), (222, 24, .28)])
    if not night:
        cloud(s, c, 212, 24, .6)
    for x, y, r in [(110, 98, 20), (138, 92, 22), (170, 98, 20), (200, 92, 22), (232, 98, 22)]:
        s.fill(ell(x, y, r), c['far'])
    s.fill(rect(80, 96, 170, 50, 1), c['far'])
    s.solid(rect(-40, 62, 122, 70, 14), *c['train'], 2.8)
    s.fill(rect(-40, 106, 120.5, 8, 1), c['trim'][0])
    for x, w in ((-14, 22), (16, 22), (46, 26)):
        s.solid(rect(x, 74, w, 22, 5), *c['window'], 2.4)
    s.solid(ell(74, 122, 4), *AMBER, 2)
    s.solid(rect(-20, 130, 280, 70, 3), *c['platform'], 2.8)
    s.fill(rect(-20, 131.5, 280, 7, 1), AMBER[0])
    s.solid(limb([(209, 136), (209, 110), (209, 90), (209, 60)], 6, 6), *c['stone'], 2.4)
    s.solid(rect(183, 42, 52, 23, 7), *c['train'], 2.8)
    s.line('M194 53L224 53', c['trim'][0], 4)
    s.solid(rect(100, 140, 9, 26, 3), *c['wood'], 2.4)                                 # the bench
    s.solid(rect(160, 140, 9, 26, 3), *c['wood'], 2.4)
    s.solid(rect(90, 134, 88, 11, 5), *c['wood'], 2.8)

    def waiting(s):
        s.sit()
        for a in HUG:
            s.arm(**a)
        s.head(100, 78, .98, -5, eyes='up', mouth='smile')
    friend_at(s, 134, 140, .54, waiting)
    with s.at(198, 158):                                                                # the suitcase
        s.line('M-7 -12L-7 -18L7 -18L7 -12', ROSE[2], 3)
        s.solid(rect(-17, -13, 34, 26, 6), *ROSE, 2.6)
        s.fill(rect(-10, -12, 4, 24, 1), '#FFE08F')
        s.fill(rect(6, -12, 4, 24, 1), '#FFE08F')
    s.solid('M112 16L152 16C166 16 166 40 152 40L142 40L134 48L133 40L112 40C98 40 98 16 112 16Z', *PAPER, 2.6)
    for x in (118, 132, 146):
        s.fill(ell(x, 28, 3.4), s.f.line)


MAPLE_HALF = [(0, -45), (6, -32), (13, -35), (10, -15), (24, -28), (28, -20), (42, -22), (37, -10), (44, -4), (23, 12), (26, 20), (3, 17)]
MAPLE = poly(*MAPLE_HALF, *[(-x, y) for x, y in MAPLE_HALF[:0:-1]])
LEAF = ('#F58A52', '#DD6A35', '#A94A20')
GOLD = ('#FFC45E', '#F2A43A', '#B8741C')


def maple(s, x, y, k, rot, c=LEAF, w=3.3):
    with s.at(x, y, k, rot):
        s.solid(limb([(0, 12), (0, 24), (1, 34), (3, 42)], 5, 5), *c, w)
        s.solid(MAPLE, *c, w)


def bottle(s, x, y, k, rot, h=78, milk=40, cap=SKY, glass=PAPER, spill=False):
    """A baby bottle standing on (x, y): h is the glass's height, milk how far it's filled."""
    with s.at(x, y, k, rot):
        s.solid(f'M-8 {-h - 12}C-9 {-h - 20} -5 {-h - 21} -5 {-h - 28}C-5 {-h - 34} 5 {-h - 34} 5 {-h - 28}C5 {-h - 21} 9 {-h - 20} 8 {-h - 12}Z', *ROSE)
        s.solid(rect(-23, -h, 46, h, 13), *glass)
        if milk:
            s.fill(rect(-20, -milk, 40, milk - 4, 10), CREAM[0])
            s.fill(rect(-20, -milk, 40, 5, 2), CREAM[1])
        s.solid(rect(-20, -h - 13, 40, 15, 6), *cap)
        for i in range(int((h - 22) // 13)):
            s.line(f'M-14 {-h + 16 + i * 13}L{-4 if i % 2 else -7} {-h + 16 + i * 13}', glass[2], 3.4)


def spilled_milk(s, c, night):
    """Something went wrong: a tipped bottle, spilled milk, falling maple leaves, and the friend saying oh."""
    sky(s, c, night, 40, 32, [(88, 20, .28), (120, 50, .2), (150, 22, .22), (18, 76, .18)])
    if not night:
        cloud(s, c, 110, 30, .8)
    s.fill('M-10 112C60 96 180 98 250 110L250 190L-10 190Z', c['far'])
    s.fill('M-10 128C60 114 180 114 250 126L250 190L-10 190Z', c['hill'])
    s.solid(limb([(206, 142), (205, 120), (207, 100), (206, 74)], 15, 9), *c['wood'], 2.8)
    s.solid('M170 86C156 82 154 62 170 56C170 36 196 26 210 38C228 30 246 46 240 62C252 74 240 92 224 88C212 98 188 98 170 86Z', *LEAF, 2.8)
    s.solid('M186 62C182 50 198 42 206 50C216 46 226 56 220 64C216 74 192 74 186 62Z', *GOLD, 2.2)
    s.solid('M-14 146C60 130 180 132 254 144L254 192L-14 192Z', *c['grass'], 2.8)
    s.solid('M120 160C124 148 150 150 160 154C182 146 222 150 224 160C226 172 196 174 180 171C160 178 114 174 120 160Z', *c['milk'], 2.6)

    def oh(s):
        s.sit()
        s.head(100, 78, .98, 5, eyes='open', mouth='o')
        with s.at(100, 78, .98, 5):
            s.line('M-28 -18L-14 -23M28 -18L14 -23', INK, 3.6)
        s.arm([(62, 126), (34, 132), (32, 112), (52, 104)], None, w=(22, 18))
        s.arm([(138, 126), (166, 132), (168, 112), (148, 104)], None, w=(22, 18))
    friend_at(s, 66, 172, .6, oh)
    bottle(s, 124, 158, .52, 82, milk=0, glass=c['milk'])
    maple(s, 148, 58, .3, 24)
    maple(s, 132, 100, .24, -30, GOLD)
    maple(s, 100, 44, .24, 40, GOLD)
    maple(s, 222, 162, .24, 62)


def cottage(s, c, night):
    """Pairing: the friend at home, a little gabled cottage with a porch."""
    sky(s, c, night, 32, 32, [(74, 20, .26), (66, 52, .18), (222, 24, .28), (232, 62, .18)])
    if not night:
        cloud(s, c, 222, 40, .8)
        cloud(s, c, 86, 24, .6)
    s.fill('M-10 118C60 104 180 104 250 116L250 190L-10 190Z', c['far'])
    s.solid(limb([(226, 150), (226, 136), (226, 126), (226, 112)], 8, 6), *c['wood'], 2.6)
    s.solid('M206 112C196 98 208 84 220 88C228 76 246 84 246 96C256 106 248 122 236 120C226 126 212 122 206 112Z', *c['leafy'], 2.8)
    s.solid(rect(176, 30, 14, 34, 3), *c['turret'], 2.6)                              # the chimney
    s.solid(rect(173, 26, 20, 9, 3), *c['roof'], 2.4)
    s.solid(rect(98, 74, 104, 78, 3), *c['house'], 2.8)
    s.solid(poly((84, 82), (150, 24), (216, 82)), *c['roof'], 2.8)
    s.solid(ell(150, 60, 9.5), *c['window'], 2.4)
    for x in (110, 170):
        s.solid(rect(x, 92, 21, 24, 4), *c['window'], 2.4)
        s.line(f'M{x + 10.5} 93L{x + 10.5} 115M{x + 1} 104L{x + 20} 104', c['window'][2], 2)
    s.solid('M139 152L139 116C139 102 161 102 161 116L161 152Z', *c['roof'], 2.6)      # the door
    s.fill(ell(156, 132, 1.8), AMBER[0])
    s.solid('M-14 154C60 142 180 144 254 152L254 192L-14 192Z', *c['grass'], 2.8)
    s.solid('M139 149L161 149C164 164 176 176 190 192L124 192C137 176 139 164 139 149Z', *c['path'], 2.6)

    def hello(s):
        s.arm((70, 116), (44, 142), -8, far=True, w=(20, 15))
        s.stand('still')
        s.head(92, 74, .88, -6, eyes='happy')
        s.arm([(124, 120), (146, 130), (166, 122), (172, 102)], None, w=(21, 18))
    friend_at(s, 58, 174, .6, hello)
    s.heart(120, 28, .5, -10)
    s.heart(134, 14, .34, 12)


SCENES = {'pond': pond, 'hilltop': hilltop, 'platform': platform, 'spilled-milk': spilled_milk, 'home': cottage}


def scene(name, friend, colours, night, bow):
    s = Picture(240, 180, friend, bow)
    SCENES[name](s, colours, night)
    return s.svg(round_=28)


# ── the mascot, the avatars and the app icon ────────────────────────────────
def mascot(friend, bow=True):
    """The friend on their own: a sticker without a patch, so it sits on any page or recap slide."""
    s = Picture(200, 200, friend, bow)
    with s.at(4, 5, .96):
        s.sit()
        s.arm(**HUG[0])
        s.head(94, 78, .98, -4, eyes='happy')
        s.arm([(134, 126), (156, 136), (174, 126), (178, 106)], None, w=(22, 19))
        s.heart(180, 40, .9, 12)
        s.star(20, 30, .8)
    return s.svg(edge=6)


def avatar(friend, role, bow_y, scale, dark):
    """A caregiver: a grown-up friend in a white ring. a is rose with a butter
    bow and lashes, b is teal with round glasses. bow_y: the top of the head,
    in the head's own units. dark: the glasses' colour."""
    s = Picture(200, 200, friend, bow=False)
    a = role == 'a'
    disc = ('#EE6394', '#D9487F') if a else ('#5DB8A2', '#3E9C86')
    s.fill(ell(100, 100, 98), WHITE)
    s.fill(ell(100, 100, 89), disc[1])
    s.fill(ell(97, 95, 84), disc[0])
    s.solid('M52 175C54 150 76 138 100 138C124 138 146 150 148 175C132 192 68 192 52 175Z', friend.skin, friend.shade, friend.line)
    with s.at(100, 98, scale):
        s.f.head(s, eyes='open')
        if a:
            for x in (-1, 1):
                s.line(f'M{x * 24} -9L{x * 29} -13M{x * 26} -4L{x * 32} -6', INK, 2.8)
            with s.at(0, bow_y, 1.25):
                s.solid('M0 0C-6 -12 -20 -14 -22 -8C-23 -2 -23 4 -21 9C-17 13 -6 9 0 0Z', *AMBER)
                s.solid('M0 0C6 -12 20 -14 22 -8C23 -2 23 4 21 9C17 13 6 9 0 0Z', *AMBER)
                s.solid(ell(0, 0, 6, 7), '#FFE9A8', AMBER[1], AMBER[2])
        else:
            for x in (-1, 1):
                s.fill(ell(x * 19, -3, 15), WHITE, .28)
                s.line(ell(x * 19, -3, 15), dark, 5)
            s.line('M-5 -5Q0 -8 5 -5', dark, 5)
    return s.svg()


def app_icon(friend, back, bow=True):
    """The home-screen icon: the friend hugging a heart. back: the square and the
    patch. The first rect's rx is dropped for iOS (scripts/make-icons.mjs)."""
    s = Picture(512, 512, friend, bow)
    with s.at(256, 284, 2.5, about=(100, 104)):
        s.sit()
        s.head(100, 74, 1, 0, eyes='open')
        s.heart(100, 142, 1.15)
        s.arm([(62, 124), (44, 136), (56, 152), (84, 150)], None, w=(22, 18))
        s.arm([(138, 124), (156, 136), (144, 152), (116, 150)], None, w=(22, 18))
    s.star(78, 84, 2)
    return s.svg(edge=17).replace('">', f'"><rect width="512" height="512" rx="112" fill="{back[0]}"/><path d="M40 268C30 134 146 40 268 46C396 42 482 146 474 272C468 404 382 474 256 474C132 474 46 404 40 268Z" fill="{back[1]}"/>', 1)


# ── confetti and the recap's art ────────────────────────────────────────────
def small(draw):
    s = Picture(72, 72)
    with s.at(0, 0, 1.5):
        draw(s)
    return s.svg()


def peanut(s):
    with s.at(24, 24, 1, 32):
        s.solid('M0 -20C8 -20 11 -13 9 -7C7.5 -3 7.5 1 9.5 5C13 13 8 20 0 20C-8 20 -13 13 -9.5 5C-7.5 1 -7.5 -3 -9 -7C-11 -13 -8 -20 0 -20Z', *WOOD)
        for x, y in ((-3, -12), (3, -8), (-3, 8), (3, 12), (0, 1)):
            s.fill(ell(x, y, 1.4), WOOD[2])


def paw(s):
    c = ('#7FA9E6', '#5E8DD6', '#3C62A3')
    with s.at(24, 25, 1, -14):
        s.solid('M0 -4C8 -4 14 3 13 9C12 15 6 14 0 12C-6 14 -12 15 -13 9C-14 3 -8 -4 0 -4Z', *c)
        for x, y in ((-14, -5), (-5.5, -13), (5.5, -13), (14, -5)):
            s.solid(ell(x, y, 4.2, 5.4), *c)


def honey_pot(s):
    s.solid('M13 17C7 25 8 37 16 42L32 42C40 37 41 25 35 17Z', *GOLD)
    s.solid('M16 17L16 25C16 30 22 30 22 25C22 22 26 22 26 25L26 30C26 35 32 35 32 30L32 17Z', *AMBER, 2.6)
    s.solid(rect(10, 9, 28, 9, 4), '#E8953A', '#CC7722', GOLD[2])


CONFETTI = {
    'star': lambda s: s.star(24, 24, 1.2),
    'heart': lambda s: s.heart(24, 25, 1.3),
    'leaf': lambda s: maple(s, 24, 25, .46, 12, w=4.2),
}


def ground(s, w):
    s.fill(ell(120, 166, w, 7), INK, .12)


def crown(s):
    ground(s, 72)
    s.solid('M54 146L38 62C37 57 43 55 46 59L82 96L115 38C117 34 123 34 125 38L158 96L194 59C197 55 203 57 202 62L186 146Z', *AMBER)
    s.solid(rect(46, 132, 148, 28, 11), *GOLD)
    for x, y in ((38, 54), (120, 32), (202, 54)):
        s.solid(ell(x, y, 10), *ROSE)
    s.heart(120, 108, .95)
    for x in (80, 160):
        s.solid(ell(x, 114, 7), *TEAL)
    for x in (76, 105, 135, 164):
        s.fill(ell(x, 145, 4), '#FFF1C2')


def bottles(s):
    ground(s, 96)
    bottle(s, 54, 164, 1, 0, h=92, milk=52, cap=ELLIE_SKIN)
    bottle(s, 186, 164, 1, 0, h=84, milk=28, cap=TEAL)
    bottle(s, 120, 166, 1.06, 0, h=112, milk=78, cap=SKY)


def diapers(s):
    ground(s, 92)
    for y, x, w, rot, tab, kind in ((130, 38, 164, 0, SKY, 'wave'), (95, 46, 152, -3, ROSE, 'dots'), (60, 42, 156, 2, TEAL, 'star'), (26, 54, 132, -2, AMBER, 'heart')):
        with s.at(120, y + 17, 1, rot, about=(120, y + 17)):
            s.solid(rect(x, y, w, 34, 13), *PAPER)
            for tx in (x - 3, x + w - 21):
                s.solid(rect(tx, y + 8, 24, 18, 6), *tab, 2.8)
            if kind == 'wave':
                s.line(f'M84 {y + 17}Q92 {y + 10} 100 {y + 17}Q108 {y + 24} 116 {y + 17}Q124 {y + 10} 132 {y + 17}Q140 {y + 24} 148 {y + 17}', TEAL[0], 4.6)
            elif kind == 'dots':
                for dx in (98, 122, 146):
                    s.fill(ell(dx, y + 17, 5), AMBER[0])
            elif kind == 'star':
                s.star(120, y + 17, .62)
            else:
                s.heart(120, y + 17, .68)


RECAP = {'crown': crown, 'bottles': bottles, 'diapers': diapers}


def recap(name):
    s = Picture(240, 180)
    RECAP[name](s)
    return s.svg()
