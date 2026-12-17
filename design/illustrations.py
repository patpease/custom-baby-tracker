"""Generates the scene illustrations and celebration confetti.

    python3 design/illustrations.py

Writes src/icons/illustrations/<name>.svg (day) and <name>-dark.svg (night,
for dark mode) plus src/icons/celebrate/*.svg. Ellie is drawn once (ellie())
and placed in every scene, so she stays the same character everywhere.
Scenes: a pond at night, a hilltop with a big tree, a train platform, a
cottage, and autumn maple leaves.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'src' / 'icons'

DAY = {
    'sky': '#EDE7FA', 'sky2': '#F7F4FC', 'hill': '#DCD3F2', 'hill2': '#CFC5EC', 'trees': '#B9AEDF',
    'grass': '#C4E6CF', 'grass2': '#A9D8B9', 'water': '#C7DDF4', 'water2': '#A9C6EA',
    'stone': '#CFC9DE', 'stone2': '#ADA6C4', 'city': '#C2B8E2', 'wood': '#D9B98F', 'wood2': '#B9946A',
    'house': '#F6D5E3', 'house2': '#E9A9C4', 'roof': '#8E86BC', 'window': '#FFF6D6', 'platform': '#D8D2E8',
    'moon': '#FFD66B', 'star': '#FFFFFF', 'milk': '#FFFFFF',
}
NIGHT = {
    'sky': '#2A2550', 'sky2': '#1E1A3A', 'hill': '#342D60', 'hill2': '#3C3470', 'trees': '#463D80',
    'grass': '#2E4A48', 'grass2': '#28403F', 'water': '#2D4170', 'water2': '#263862',
    'stone': '#5A5385', 'stone2': '#4A4472', 'city': '#4A4280', 'wood': '#7A6450', 'wood2': '#5E4C3D',
    'house': '#6A4C78', 'house2': '#5A3E68', 'roof': '#3E3770', 'window': '#FFD66B', 'platform': '#3E3866',
    'moon': '#FFD66B', 'star': '#FFF6D6', 'milk': '#E9E4FA',
}
INK = '#2E2A4A'
W, H = 240, 180


def ellie(cx, cy, s, eyes='closed', heart=False, bow=True, worried=False, rotate=0, mouth=None, trunk='down', hide_eyes=False):
    """Ellie's face (the app icon's), centred on (cx, cy) at scale s of the 512 master.
    mouth: None, 'smile' or 'open'. trunk: 'down' (curled) or 'up' (raised, trumpeting)."""
    eye = (
        '<path d="M196 248 q18 -16 36 0 M280 248 q18 -16 36 0" stroke="#2E2A4A" stroke-width="12" stroke-linecap="round" fill="none"/>'
        if eyes == 'closed' else
        '<circle cx="214" cy="244" r="17" fill="#2E2A4A"/><circle cx="298" cy="244" r="17" fill="#2E2A4A"/>'
        '<circle cx="220" cy="238" r="6" fill="#FFFFFF"/><circle cx="304" cy="238" r="6" fill="#FFFFFF"/>'
    )
    brows = '<path d="M190 214 l42 -14 M322 214 l-42 -14" stroke="#2E2A4A" stroke-width="10" stroke-linecap="round"/>' if worried else ''
    h = '<path d="M342 360 C306 340 320 312 342 330 C364 312 378 340 342 360 Z" fill="#FF6FA5"/>' if heart else ''
    b = ('<path d="M378 150 l-30 -20 v40 Z M378 150 l30 -20 v40 Z" fill="#D9487F" stroke="#B8336A" stroke-width="7" stroke-linejoin="round"/>'
         '<circle cx="378" cy="150" r="10" fill="#B8336A"/>') if bow else ''
    body = (
        '<ellipse cx="140" cy="258" rx="92" ry="102" fill="#9C95C8"/><ellipse cx="150" cy="266" rx="56" ry="68" fill="#FFC2D6"/>'
        '<ellipse cx="372" cy="258" rx="92" ry="102" fill="#9C95C8"/><ellipse cx="362" cy="266" rx="56" ry="68" fill="#FFC2D6"/>'
        '<circle cx="256" cy="262" r="118" fill="#B7B0DE"/>'
        '<path d="M256 318 C256 368 250 404 286 420 C318 434 344 410 330 388" stroke="#B7B0DE" stroke-width="50" stroke-linecap="round" fill="none"/>'
        '<path d="M238 368 h36 M240 396 h30" stroke="#9C95C8" stroke-width="7" stroke-linecap="round"/>'
        f'{eye}{brows}'
        '<circle cx="194" cy="292" r="17" fill="#FF8DB8" opacity=".7"/><circle cx="318" cy="292" r="17" fill="#FF8DB8" opacity=".7"/>'
        f'{h}{b}'
    )
    if hide_eyes:
        body = body.replace(eye, '')
    if mouth:
        m = ('<path d="M206 334 q22 30 44 8" stroke="#2E2A4A" stroke-width="10" stroke-linecap="round" fill="none"/>' if mouth == 'smile' else
             '<path d="M204 328 q24 4 46 -2 q-4 34 -24 34 q-18 0 -22 -32 Z" fill="#7A2E52"/><path d="M214 350 q12 -8 24 0 q-12 10 -24 0 Z" fill="#FF8DB8"/>')
        body = body.replace('<path d="M256 318 C256 368', m + '<path d="M256 318 C256 368', 1)
    if trunk == 'up':
        body = body.replace('<path d="M256 318 C256 368 250 404 286 420 C318 434 344 410 330 388" stroke="#B7B0DE" stroke-width="50" stroke-linecap="round" fill="none"/>'
                            '<path d="M238 368 h36 M240 396 h30" stroke="#9C95C8" stroke-width="7" stroke-linecap="round"/>',
                            '<path d="M256 318 C256 372 300 404 344 380 C384 358 398 312 376 274" stroke="#B7B0DE" stroke-width="50" stroke-linecap="round" fill="none"/>'
                            '<path d="M252 360 h30 M272 388 l20 -14" stroke="#9C95C8" stroke-width="7" stroke-linecap="round"/>')
    rot = f' rotate({rotate} 256 262)' if rotate else ''
    return f'<g transform="translate({cx - 256 * s:.2f} {cy - 262 * s:.2f}) scale({s}){rot}">{body}</g>'


def star4(x, y, r, fill):
    k = r * 0.22
    return (f'<path d="M{x} {y - r} C{x + k} {y - k} {x + k} {y - k} {x + r} {y} C{x + k} {y + k} {x + k} {y + k} {x} {y + r} '
            f'C{x - k} {y + k} {x - k} {y + k} {x - r} {y} C{x - k} {y - k} {x - k} {y - k} {x} {y - r} Z" fill="{fill}"/>')


def heart(x, y, s, fill):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M0 9 C-10 3 -7 -6 0 -1 C7 -6 10 3 0 9 Z" fill="{fill}"/>')


def maple(x, y, s, fill, rot=0):
    d = ('M0 -10 L2 -5 L6 -7 L5 -2 L10 -3 L7 1 L9 3 L3 4 L4 8 L1 6 L0 11 L-1 6 L-4 8 L-3 4 L-9 3 L-7 1 L-10 -3 L-5 -2 L-6 -7 L-2 -5 Z')
    return f'<path transform="translate({x} {y}) rotate({rot}) scale({s})" d="{d}" fill="{fill}" stroke-linejoin="round"/>'


def duckling(x, y, s):
    return (f'<g transform="translate({x} {y}) scale({s})"><ellipse cx="0" cy="0" rx="9" ry="6" fill="#FFD66B"/>'
            '<circle cx="7" cy="-6" r="4.5" fill="#FFD66B"/><path d="M11 -6.5 l4 1 l-4 1.5 Z" fill="#F29A3A"/>'
            '<circle cx="8.3" cy="-7" r="1" fill="#2E2A4A"/><path d="M-9 -1 l-3 -3 l1 4 Z" fill="#FFD66B"/></g>')


def frame(name, c, inner):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
            f'<defs><clipPath id="f"><rect width="{W}" height="{H}" rx="28"/></clipPath>'
            f'<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c["sky"]}"/><stop offset="1" stop-color="{c["sky2"]}"/></linearGradient></defs>'
            f'<g clip-path="url(#f)"><rect width="{W}" height="{H}" fill="url(#s)"/>{inner}</g></svg>')


# ── scenes ──────────────────────────────────────────────────────────────────
def pond(c, night):
    """Nothing logged yet: Ellie asleep on the bank of a pond, a duckling on the water."""
    sky = (f'<path d="M196 22 a14 14 0 1 0 12 22 a11 11 0 1 1 -12 -22 Z" fill="{c["moon"]}"/>'
           + star4(158, 30, 4, c['star']) + star4(222, 66, 3, c['star']) + star4(36, 40, 3.5, c['star'])
           + f'<circle cx="120" cy="22" r="1.6" fill="{c["star"]}"/><circle cx="70" cy="58" r="1.4" fill="{c["star"]}"/>')
    trees = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c["trees"]}"/>' for x, y, r in
                    [(10, 112, 26), (40, 104, 24), (72, 110, 22), (104, 100, 26), (138, 108, 22), (170, 102, 26), (204, 110, 24), (232, 104, 24)])
    land = (f'<rect y="110" width="{W}" height="70" fill="{c["grass2"]}"/>'
            f'<ellipse cx="150" cy="150" rx="104" ry="24" fill="{c["water"]}"/>'
            f'<path d="M74 150 q16 -6 30 0 M150 160 q14 -5 26 0 M190 142 q10 -4 20 0" stroke="{c["water2"]}" stroke-width="3" stroke-linecap="round" fill="none"/>'
            f'<path d="M0 132 C30 124 60 128 80 140 C92 148 92 162 70 180 H0 Z" fill="{c["grass"]}"/>'
            f'<ellipse cx="200" cy="157" rx="12" ry="4" fill="{c["grass"]}"/>')
    zz = (f'<path d="M86 66 h8 l-8 9 h8 M100 52 h6 l-6 7 h6" stroke="{INK if not night else c["star"]}" stroke-width="2.4" '
          f'stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".75"/>')
    return sky + trees + land + ellie(52, 122, 0.17, eyes='closed', rotate=-14) + duckling(160, 148, 0.9) + zz


def hilltop(c, night):
    """Nothing to report yet: Ellie on a hilltop under a big tree, hills rolling away."""
    sky = star4(196, 28, 4, c['moon'] if night else '#FFFFFF') + (f'<circle cx="40" cy="30" r="12" fill="{c["moon"]}"/>' if not night else
          f'<path d="M40 18 a12 12 0 1 0 10 19 a9 9 0 1 1 -10 -19 Z" fill="{c["moon"]}"/>')
    far = f'<path d="M120 120 C150 96 180 94 210 104 C224 98 234 98 240 100 V180 H120 Z" fill="{c["hill2"]}"/>'
    hills = (f'<path d="M0 120 C40 104 90 104 130 116 C170 108 210 108 240 116 V180 H0 Z" fill="{c["hill"]}"/>'
             f'<path d="M0 180 V110 C20 92 60 84 96 96 C120 104 130 124 136 180 Z" fill="{c["grass"]}"/>'
             f'<path d="M110 180 C130 150 180 140 240 146 V180 Z" fill="{c["grass2"]}"/>')
    tree = (f'<path d="M64 98 V62" stroke="{c["wood2"]}" stroke-width="7" stroke-linecap="round"/>'
            f'<path d="M64 74 L52 62 M64 70 L76 58" stroke="{c["wood2"]}" stroke-width="4" stroke-linecap="round"/>'
            f'<circle cx="64" cy="46" r="24" fill="{c["grass2"]}"/><circle cx="44" cy="58" r="15" fill="{c["grass2"]}"/><circle cx="84" cy="56" r="16" fill="{c["grass2"]}"/>')
    return sky + far + hills + tree + ellie(112, 108, 0.13, eyes='open', bow=True)


def platform(c, night):
    """Offline: Ellie waiting on a train platform for the signal (train) to come back."""
    train = (f'<rect x="-30" y="70" width="104" height="52" rx="10" fill="{c["roof"]}"/>'
             f'<rect x="-30" y="100" width="104" height="6" fill="#FFFFFF" opacity=".85"/>'
             f'<rect x="-20" y="78" width="20" height="16" rx="3" fill="{c["window"]}"/><rect x="8" y="78" width="20" height="16" rx="3" fill="{c["window"]}"/>'
             f'<rect x="36" y="78" width="24" height="16" rx="4" fill="{c["window"]}"/>')
    plat = (f'<rect y="122" width="{W}" height="58" fill="{c["platform"]}"/><rect y="122" width="{W}" height="5" fill="{c["moon"]}"/>'
            f'<path d="M0 134 H240" stroke="{c["stone2"]}" stroke-width="1.5" stroke-dasharray="10 8"/>')
    sign = (f'<path d="M180 122 V58" stroke="{c["stone2"]}" stroke-width="4" stroke-linecap="round"/>'
            f'<rect x="150" y="40" width="62" height="22" rx="6" fill="{c["roof"]}"/>'
            f'<path d="M160 51 h42" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".9"/>')
    bench = (f'<rect x="96" y="112" width="58" height="6" rx="3" fill="{c["wood"]}"/>'
             f'<path d="M102 118 v10 M148 118 v10" stroke="{c["wood2"]}" stroke-width="4" stroke-linecap="round"/>')
    dots = ''.join(f'<circle cx="{x}" cy="62" r="3" fill="{c["stone2"]}"/>' for x in (112, 122, 132))
    sky = f'<circle cx="214" cy="22" r="1.6" fill="{c["star"]}"/>' + (star4(118, 24, 3.5, c['star']) if night else '')
    return sky + train + plat + sign + bench + ellie(125, 98, 0.12, eyes='open') + dots


def spilled_milk(c, night):
    """Something went wrong: a tipped bottle, spilled milk, autumn leaves, a worried Ellie."""
    ground = (f'<path d="M0 118 C60 108 180 108 240 118 V180 H0 Z" fill="{c["grass"]}"/>'
              f'<path d="M0 140 C70 132 170 134 240 142 V180 H0 Z" fill="{c["grass2"]}"/>')
    tree = (f'<path d="M206 118 V70" stroke="{c["wood2"]}" stroke-width="7" stroke-linecap="round"/>'
            f'<circle cx="206" cy="58" r="26" fill="#F2A35E"/><circle cx="188" cy="70" r="16" fill="#E8794A"/><circle cx="224" cy="72" r="15" fill="#F7C46B"/>')
    milk = (f'<g transform="translate(14 4)">'
            f'<path d="M136 146 C128 140 138 134 154 136 C174 136 192 142 186 150 C180 156 148 156 136 146 Z" fill="{c["milk"]}"/>'
            f'<g transform="rotate(78 120 140)"><rect x="104" y="128" width="26" height="40" rx="8" fill="#FFFFFF" stroke="{c["stone2"]}" stroke-width="2"/>'
            f'<rect x="108" y="120" width="18" height="9" rx="2" fill="#FF8DB8"/><path d="M113 120 q4 -8 8 0" fill="#FFD66B"/>'
            f'<path d="M122 146 h8 M122 154 h8" stroke="{c["stone2"]}" stroke-width="2" stroke-linecap="round"/></g></g>')
    leaves = maple(36, 30, 0.9, '#E8794A', 20) + maple(150, 22, 0.8, '#F2A35E', -30) + maple(178, 104, 0.7, '#E8794A', 50) + maple(20, 150, 0.8, '#F7C46B', -10)
    return ground + tree + milk + leaves + ellie(64, 108, 0.15, eyes='open', worried=True)


def cottage(c, night):
    """Pairing: Ellie at home, a little gabled cottage with a porch."""
    sky = (star4(30, 28, 4, c['star']) + star4(214, 40, 3, c['star']) if night else
           f'<circle cx="210" cy="32" r="13" fill="{c["moon"]}"/>')
    house = (f'<rect x="178" y="34" width="12" height="24" fill="{c["house2"]}"/>'
             f'<rect x="96" y="66" width="104" height="78" fill="{c["house"]}"/>'
             f'<path d="M88 70 L148 28 L208 70 Z" fill="{c["roof"]}"/>'
             f'<circle cx="148" cy="54" r="7" fill="{c["window"]}"/>'
             f'<rect x="110" y="80" width="20" height="22" rx="3" fill="{c["window"]}"/><rect x="166" y="80" width="20" height="22" rx="3" fill="{c["window"]}"/>'
             f'<path d="M104 118 H192 V124 H104 Z" fill="{c["roof"]}"/>'
             f'<path d="M110 124 v20 M186 124 v20" stroke="{c["roof"]}" stroke-width="3"/>'
             f'<rect x="141" y="112" width="14" height="32" rx="2" fill="{c["roof"]}"/>')
    ground = f'<path d="M0 144 H240 V180 H0 Z" fill="{c["grass"]}"/><path d="M141 144 L131 180 H165 L155 144 Z" fill="{c["platform"]}"/>'
    tree = (f'<path d="M30 144 V108" stroke="{c["wood2"]}" stroke-width="6" stroke-linecap="round"/>'
            f'<circle cx="30" cy="96" r="22" fill="{c["grass2"]}"/><circle cx="16" cy="108" r="12" fill="{c["grass2"]}"/>')
    hearts = heart(104, 36, 0.9, '#FF6FA5') + heart(120, 22, 0.6, '#FF8DB8')
    return sky + tree + house + ground + ellie(54, 146, 0.14, eyes='open', heart=False) + hearts


SCENES = {'pond': pond, 'hilltop': hilltop, 'platform': platform, 'spilled-milk': spilled_milk, 'home': cottage}

# ── celebration confetti (48 × 48, one colour each, for the celebrate burst) ──
CONFETTI = {
    'star': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + star4(24, 24, 18, '#FFD66B') + '</svg>',
    'heart': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + heart(24, 22, 2.1, '#FF6FA5') + '</svg>',
    'peanut': ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><g transform="rotate(-30 24 24)">'
               '<path d="M24 6 C31 6 33 12 31 17 C29.5 21 29.5 27 31 31 C33 36 31 42 24 42 C17 42 15 36 17 31 C18.5 27 18.5 21 17 17 C15 12 17 6 24 6 Z" fill="#E8C9A0"/>'
               '<path d="M20 13 h0 M27 15 h0 M21 34 h0 M27 35 h0 M24 24 h0" stroke="#C9A57A" stroke-width="2.4" stroke-linecap="round"/></g></svg>'),
    'leaf': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + maple(24, 24, 1.9, '#E8794A', 12) + '</svg>',
}

if __name__ == '__main__':
    for name, scene in SCENES.items():
        (OUT / 'illustrations' / f'{name}.svg').write_text(frame(name, DAY, scene(DAY, False)))
        (OUT / 'illustrations' / f'{name}-dark.svg').write_text(frame(name, NIGHT, scene(NIGHT, True)))
    for name, svg in CONFETTI.items():
        (OUT / 'celebrate' / f'{name}.svg').write_text(svg)
    print('illustrations written')
