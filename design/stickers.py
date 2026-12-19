"""Generates Ellie's milestone stickers (a newborn first and 30 from the CDC) (shared/stickers.ts).

    python3 design/stickers.py

Writes src/icons/stickers/<key>.svg. Each is a 96 × 96 round sticker: a white
die-cut edge, a disc tinted by age, and Ellie (the same face as everywhere,
from illustrations.ellie) with a body in one of a few poses plus a prop.
The die-cut edge makes them read on both light and dark backgrounds, so they
have no night twins.
"""
import math
from pathlib import Path

from illustrations import ellie, heart, star4, duckling

OUT = Path(__file__).resolve().parent.parent / 'src' / 'icons' / 'stickers'
INK = '#2E2A4A'
BODY = '#B7B0DE'
LIMB = '#A49DD2'
PAD = '#FFC2D6'
DEEP = '#9C95C8'    # the belly button, Ellie's deeper lilac
PROP = '#8E86BC'    # furniture and outlines
PROP2 = '#A69FD0'
HEAD = ellie        # the theme's face (make_theme.use() swaps these)

TINT = {0: '#FBEBDD', 2: '#CDEFE3', 4: '#FFF0C2', 6: '#FFE0EC', 9: '#E6DEFA', 12: '#D6E8FA', 15: '#FFE2D0', 18: '#DDF0C8', 24: '#F8D6E4'}


def sticker(months, inner):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">'
            '<circle cx="48" cy="49.5" r="46" fill="#2E2A4A" opacity=".12"/>'
            '<circle cx="48" cy="48" r="46" fill="#FFFFFF"/>'
            f'<circle cx="48" cy="48" r="41" fill="{TINT[months]}"/>'
            '<defs><clipPath id="d"><circle cx="48" cy="48" r="41"/></clipPath></defs>'
            f'<g clip-path="url(#d)">{inner}</g></svg>')


# ── body parts ──────────────────────────────────────────────────────────────
def arm(x1, y1, x2, y2):
    return (f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{LIMB}" stroke-width="5.5" stroke-linecap="round"/>'
            f'<circle cx="{x2}" cy="{y2}" r="3.3" fill="{LIMB}"/>')


def foot(x, y, rot=0):
    return (f'<g transform="rotate({rot} {x} {y})"><ellipse cx="{x}" cy="{y}" rx="6.5" ry="4.6" fill="{BODY}"/>'
            f'<ellipse cx="{x}" cy="{y + 1.2}" rx="3.6" ry="2.2" fill="{PAD}"/></g>')


def sit(arms=(), **face):
    """Sitting: round body, feet forward. Head at (48, 40)."""
    a = ''.join(arm(*xy) for xy in arms) if arms else arm(36, 60, 33, 68) + arm(60, 60, 63, 68)
    return (f'<ellipse cx="48" cy="65" rx="15" ry="13.5" fill="{BODY}"/>' + foot(38, 77) + foot(58, 77)
            + a + HEAD(48, 40, 0.085, **face))


def stand(legs='together', arms=(), head=(48, 34), **face):
    """Standing: body over two legs. legs: together / walk / run / kick."""
    L = {'together': [(43, 70, 42, 80), (53, 70, 54, 80)],
         'walk': [(43, 70, 38, 80), (53, 70, 57, 79)],
         'run': [(43, 69, 35, 77), (53, 69, 61, 76)],
         'kick': [(44, 70, 43, 81), (53, 69, 64, 74)]}[legs]
    legs_svg = ''.join(f'<path d="M{a} {b} L{c} {d}" stroke="{BODY}" stroke-width="7.5" stroke-linecap="round"/>'
                       f'<ellipse cx="{c}" cy="{d + 1.5}" rx="3.2" ry="2" fill="{PAD}"/>' for a, b, c, d in L)
    a = ''.join(arm(*xy) for xy in arms) if arms else arm(38, 56, 34, 64) + arm(58, 56, 62, 64)
    return legs_svg + f'<ellipse cx="48" cy="60" rx="12.5" ry="13" fill="{BODY}"/>' + a + HEAD(head[0], head[1], 0.08, **face)


def tummy(push=False, **face):
    """On the tummy, head up. push: straight arms (pushing up on elbows / hands)."""
    arms = arm(37, 64, 33, 77) + arm(45, 66, 43, 78) if push else arm(36, 70, 26, 74) + arm(44, 72, 36, 76)
    return (f'<ellipse cx="57" cy="{68 if push else 71}" rx="20" ry="10" fill="{BODY}"/>'
            + foot(77, 75, 60) + foot(71, 79, 60) + arms + HEAD(34, 52 if push else 56, 0.08, **face))


def sounds(x, y, n=3):
    """Little curls of sound coming from (x, y)."""
    return ''.join(f'<path d="M{x + i * 6} {y - i * 5} q4 -4 0 -8" stroke="{INK}" stroke-width="2" stroke-linecap="round" fill="none" opacity=".7"/>'
                   for i in range(n))


def bubble(x, y, w, h, inner):
    return (f'<path d="M{x} {y} h{w} a6 6 0 0 1 6 6 v{h - 12} a6 6 0 0 1 -6 6 h-{w - 10} l-6 6 v-6 h-0 a6 6 0 0 1 -6 -6 v-{h - 12} a6 6 0 0 1 6 -6 Z" '
            f'fill="#FFFFFF" stroke="{INK}" stroke-width="1.6" stroke-linejoin="round"/>' + inner)


def sparkles(*pts):
    return ''.join(star4(x, y, r, '#FFD66B') for x, y, r in pts)


def block(x, y, s, fill, mark):
    marks = {'tri': f'<path d="M{x + s / 2} {y + s * .25} l{s * .2} {s * .45} h-{s * .4} Z" fill="#FFFFFF"/>',
             'circle': f'<circle cx="{x + s / 2}" cy="{y + s / 2}" r="{s * .2}" fill="#FFFFFF"/>',
             'bar': f'<rect x="{x + s * .25}" y="{y + s * .42}" width="{s * .5}" height="{s * .16}" rx="1" fill="#FFFFFF"/>'}[mark]
    return f'<rect x="{x}" y="{y}" width="{s}" height="{s}" rx="2.5" fill="{fill}"/>' + marks


def motion(x, y, n=3, dx=-8):
    return ''.join(f'<path d="M{x} {y + i * 5} h{dx}" stroke="{INK}" stroke-width="2" stroke-linecap="round" opacity=".45"/>' for i in range(n))


# ── the stickers ────────────────────────────────────────────────────────────
def build():
    """Every sticker, drawn with the current theme's HEAD, BODY, LIMB, PAD and PROP colours."""
    S = {}
    # Newborn: the cord stump falls off. Ellie shows off a new belly
    # button while the clamp drops away, with confetti.
    S['cord'] = (0, sit(arms=[(37, 59, 27, 48), (59, 59, 69, 48)], eyes='closed', mouth='smile')
                 + f'<ellipse cx="48" cy="66.5" rx="2.2" ry="2.6" fill="{DEEP}"/><path d="M47.2 65.6 q1.6 -0.6 1.8 1.2" stroke="{BODY}" stroke-width="1" stroke-linecap="round" fill="none"/>'
                 # the clamp: two jaws on a hinge, tossed away
                 + f'<g transform="translate(73 27) rotate(-40) scale(.78) translate(-77 -70)"><circle cx="69" cy="70" r="4.2" fill="#9EC9F0" stroke="#5E8FC4" stroke-width="1.4"/><circle cx="69" cy="70" r="1.5" fill="#FFFFFF"/>'
                 + f'<path d="M70 66.2 h15 a1.9 1.9 0 0 1 0 3.8 h-14 M70 73.8 h15 a1.9 1.9 0 0 0 0 -3.8" fill="#9EC9F0" stroke="#5E8FC4" stroke-width="1.4" stroke-linejoin="round"/>'
                 + f'<path d="M75 70 v-1.6 M78 70 v-1.6 M81 70 v-1.6" stroke="#5E8FC4" stroke-width="1.2" stroke-linecap="round"/></g>'
                 + f'<path d="M66 41 l1.4 -3.4 M71 42 l2.6 -2.6 M74 45 l3.4 -1.4" stroke="{INK}" stroke-width="1.8" stroke-linecap="round" opacity=".45"/>'
                 + sparkles((20, 30, 5), (80, 56, 3.5))
                 + heart(48, 17, 0.42, '#FF6FA5')
                 + ''.join(f'<rect x="{x}" y="{y}" width="3.4" height="3.4" rx=".8" fill="{c}" transform="rotate({r} {x} {y})"/>'
                           for x, y, c, r in ((30, 20, '#FF8DB8', 20), (60, 14, '#3E9C86', -15), (14, 50, '#FFD66B', 35), (16, 62, '#9EC9F0', 10))))
    S['smiles'] = (2, sit(mouth='smile') + heart(20, 30, 0.55, '#FF6FA5') + heart(76, 26, 0.45, '#FF8DB8'))
    S['head-up'] = (2, tummy(eyes='open') + sparkles((70, 30, 5)) + f'<path d="M34 34 v-8 m-3 3 l3 -3 l3 3" stroke="{INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".6"/>')
    S['coos'] = (4, sit(eyes='open', mouth='open') + sounds(25, 46))
    S['holds-toy'] = (4, sit(arms=[(36, 60, 33, 68), (60, 60, 66, 54)], eyes='open', mouth='smile')
                      + f'<path d="M68 52 L74 40" stroke="#FF8DB8" stroke-width="3" stroke-linecap="round"/><circle cx="76" cy="35" r="6.5" fill="#FFD66B"/>'
                      + '<circle cx="74" cy="34" r="1.3" fill="#FFFFFF"/><circle cx="78" cy="37" r="1.3" fill="#FFFFFF"/>')
    S['pushes-up'] = (4, tummy(push=True, eyes='open', mouth='smile') + sparkles((70, 34, 5), (60, 22, 3)))
    S['hands-to-mouth'] = (4, sit(arms=[(36, 60, 40, 50), (60, 60, 63, 68)], eyes='closed'))
    S['laughs'] = (6, sit(mouth='open') + ''.join(f'<path d="M{48 + 30 * math.cos(a)} {38 + 30 * math.sin(a)} l{5 * math.cos(a)} {5 * math.sin(a)}" stroke="{INK}" stroke-width="2.2" stroke-linecap="round" opacity=".6"/>'
                                                   for a in (math.radians(d) for d in (-150, -120, -60, -30))))
    S['raspberries'] = (6, sit(eyes='closed', trunk='up') + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#9EC9F0"/>' for x, y, r in ((66, 22, 2), (71, 18, 1.6), (63, 16, 1.4), (74, 25, 1.3))))
    S['rolls-over'] = (6, f'<g transform="rotate(-28 48 60)">' + tummy(eyes='open', mouth='smile') + '</g>'
                       + f'<path d="M28 30 A24 24 0 0 1 68 26" stroke="{INK}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".6"/><path d="M62 22 l6 4 l-6 4" stroke="{INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".6"/>')
    S['mirror'] = (6, f'<g transform="translate(-8 0)">' + sit(arms=[(36, 60, 33, 68), (60, 60, 66, 58)], eyes='open', mouth='smile') + '</g>'
                   + f'<path d="M72 64 v12" stroke="#E8A898" stroke-width="4" stroke-linecap="round"/><ellipse cx="72" cy="50" rx="10" ry="13" fill="#E8A898"/>'
                   + '<ellipse cx="72" cy="50" rx="7.5" ry="10.5" fill="#E6F2FF"/><path d="M67 44 l4 -4 M68 50 l7 -7" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>' + heart(72, 53, 0.35, '#FF8DB8'))
    S['sits'] = (9, sit(eyes='closed', mouth='smile') + sparkles((22, 28, 5), (74, 24, 4), (78, 52, 3)))
    # A mane or wide ears hide the arms, so other friends' paws go over the face.
    paws = '' if getattr(HEAD, 'base', HEAD) is ellie else ''.join(f'<circle cx="{x}" cy="38.5" r="4" fill="{LIMB}"/>' for x in (43.5, 52.5))
    S['peekaboo'] = (9, sit(arms=[(36, 60, 43, 37), (60, 60, 53, 37)], eyes='open', mouth='smile', hide_eyes=True) + paws)
    S['babbles'] = (9, f'<g transform="translate(-12 6)">' + sit(eyes='open', mouth='open') + '</g>'
                    + bubble(60, 25, 16, 20, f'<path d="M60 35 q2.7 -5 5.3 0 t5.3 0 t5.3 0" stroke="{INK}" stroke-width="2" stroke-linecap="round" fill="none"/>'))
    S['arms-up'] = (9, sit(arms=[(37, 58, 28, 44), (59, 58, 68, 44)], eyes='open', mouth='smile') + heart(48, 18, 0.5, '#FF6FA5'))
    S['waves'] = (12, stand(arms=[(38, 56, 34, 64), (58, 54, 68, 42)], eyes='open', mouth='smile')
                  + f'<path d="M74 34 q4 4 0 9 M78 31 q6 6 0 14" stroke="{INK}" stroke-width="2" stroke-linecap="round" fill="none" opacity=".55"/>')
    S['mama-dada'] = (12, f'<g transform="translate(-12 6)">' + sit(eyes='open', mouth='open') + '</g>'
                      + bubble(60, 25, 16, 20, heart(63.5, 34, 0.4, '#FF6FA5') + heart(72.5, 34, 0.4, '#3E9C86')))
    S['pulls-up'] = (12, f'<rect x="58" y="54" width="34" height="34" rx="7" fill="{PROP}"/><rect x="56" y="48" width="38" height="12" rx="6" fill="{PROP2}"/>'
                     + f'<g transform="translate(-10 0)">' + stand(arms=[(38, 56, 34, 64), (58, 55, 68, 50)], eyes='open', mouth='smile') + '</g>')
    S['pincer'] = (12, sit(arms=[(36, 60, 33, 68), (60, 60, 68, 52)], eyes='open', mouth='smile')
                   + f'<circle cx="72" cy="48" r="3" fill="none" stroke="#D9B98F" stroke-width="2.2"/>'
                   + f'<path d="M62 74 h20 a10 7 0 0 1 -20 0 Z" fill="#FF8DB8"/>' + ''.join(f'<circle cx="{x}" cy="72.5" r="2" fill="none" stroke="#D9B98F" stroke-width="1.6"/>' for x in (66.5, 72, 77.5)))
    S['first-steps'] = (15, stand(legs='walk', arms=[(38, 55, 30, 50), (58, 55, 66, 50)], eyes='open', mouth='smile')
                        + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="2.6" ry="1.8" fill="{LIMB}" opacity=".5"/>' for x, y in ((14, 84), (22, 80))) + sparkles((76, 26, 5)))
    S['claps'] = (15, sit(arms=[(37, 60, 46, 54), (59, 60, 50, 54)], eyes='closed', mouth='open')
                  + f'<path d="M40 50 l-4 -3 M56 50 l4 -3 M48 49 v-3" stroke="{INK}" stroke-width="2" stroke-linecap="round" opacity=".6"/>')
    S['points'] = (15, f'<g transform="translate(-8 0)">' + stand(arms=[(38, 56, 34, 64), (58, 55, 72, 44)], eyes='open') + '</g>' + duckling(76, 30, 0.8))
    S['stacks'] = (15, f'<g transform="translate(-10 0)">' + sit(eyes='open', mouth='smile') + '</g>'
                   + block(64, 70, 13, '#FF8DB8', 'circle') + block(66, 57, 13, '#9EC9F0', 'bar') + block(65, 44, 13, '#FFD66B', 'tri'))
    S['scribbles'] = (18, f'<rect x="20" y="70" width="40" height="22" rx="2" fill="#FFFFFF" transform="rotate(-6 40 80)"/>'
                      + f'<path d="M26 82 q6 -10 10 0 t10 0 t8 -2" stroke="#E8794A" stroke-width="2.2" stroke-linecap="round" fill="none"/>'
                      + f'<g transform="translate(10 -6)">' + sit(arms=[(36, 60, 33, 68), (60, 60, 54, 74)], eyes='open', mouth='smile') + '</g>'
                      + f'<path d="M62 70 l6 -8" stroke="#E8794A" stroke-width="3.5" stroke-linecap="round"/>')
    S['books'] = (18, sit(arms=[(37, 60, 38, 66), (59, 60, 58, 66)], eyes='open', mouth='smile')
                  + f'<path d="M48 70 C42 66 34 66 28 68 V82 C34 80 42 80 48 84 C54 80 62 80 68 82 V68 C62 66 54 66 48 70 Z" fill="#FFFFFF" stroke="{PROP}" stroke-width="1.8" stroke-linejoin="round"/>'
                  + f'<path d="M48 70 V84" stroke="{PROP}" stroke-width="1.6"/>' + heart(38, 75, 0.35, '#FF8DB8') + star4(58, 75, 3, '#FFD66B'))
    S['spoon'] = (18, sit(arms=[(36, 60, 33, 68), (60, 60, 66, 50)], eyes='open', mouth='open')
                  + f'<path d="M67 49 L76 34" stroke="#ADA6C4" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="77.5" cy="31" rx="3.5" ry="4.5" fill="#ADA6C4" transform="rotate(30 77.5 31)"/>'
                  + f'<path d="M17 66 h18 a9 6.5 0 0 1 -18 0 Z" fill="#9EC9F0"/><path d="M19 66 q7 -4 14 0" fill="#FFE3A3"/>')
    S['climbs'] = (18, f'<rect x="10" y="66" width="76" height="26" rx="8" fill="{PROP}"/><rect x="4" y="54" width="16" height="30" rx="7" fill="{PROP2}"/><rect x="76" y="54" width="16" height="30" rx="7" fill="{PROP2}"/>'
                   + f'<g transform="translate(4 -10)">' + stand(arms=[(38, 55, 30, 48), (58, 55, 66, 48)], eyes='open', mouth='open') + '</g>')
    S['kicks-ball'] = (24, f'<g transform="translate(-10 0)">' + stand(legs='kick', eyes='open', mouth='smile') + '</g>'
                       + f'<circle cx="73" cy="70" r="7.5" fill="#FFFFFF" stroke="{INK}" stroke-width="1.6"/><path d="M67.5 66.5 q5.5 4 11 0 M69.5 75 q3.5 -4 7 0" stroke="#E8794A" stroke-width="2" fill="none"/>'
                       + motion(83, 66, 2, 4))
    S['runs'] = (24, stand(legs='run', arms=[(38, 55, 30, 60), (58, 55, 66, 48)], eyes='closed', mouth='open') + motion(24, 50, 3, -8))
    S['two-words'] = (24, f'<g transform="translate(-12 6)">' + sit(eyes='open', mouth='open') + '</g>'
                      + bubble(58, 25, 20, 20, f'<rect x="59" y="30" width="6" height="10" rx="2" fill="#FFFFFF" stroke="{PROP}" stroke-width="1.4"/><rect x="60.3" y="27.5" width="3.4" height="3" rx="1" fill="#FF8DB8"/>'
                                         + heart(73, 34, 0.42, '#FF6FA5')))
    S['stairs'] = (24, ''.join(f'<rect x="{x}" y="{y}" width="{96 - x}" height="{96 - y}" fill="{c}"/>' for x, y, c in ((24, 80, '#D9B98F'), (46, 68, '#E5CBA6'), (68, 56, '#F0DCC0')))
                   + f'<g transform="translate(4 -14)">' + stand(legs='walk', arms=[(38, 55, 32, 62), (58, 55, 66, 48)], eyes='open', mouth='smile') + '</g>' + sparkles((80, 30, 4)))
    return S


if __name__ == '__main__':
    import runpy
    runpy.run_path(str(Path(__file__).resolve().parent / 'make_theme.py'), run_name='__main__')
