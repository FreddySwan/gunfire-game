"""Builds everything that stands on the maps from Poly Haven models (CC0) and own shapes. Run: python props.py near|far|join <folder with downloads> <out.bin>"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mesh import *
SRC, OUT = sys.argv[-2:]
rnd = np.random.default_rng(7); R = lambda a=1.0: float(rnd.uniform(-a, a)); PI = math.pi
M = lambda id: f'{SRC}/model/{id}/m.gltf'
WOOD, PALE, DARK = 'brown_planks_09', (1, .97, .92), (.62, .56, .5)

def models(k):
    """Single models. `k` is the share of triangles: 1 near, less far away."""
    n = lambda t: max(40, int(t * k)); m = {}
    m['drum'] = load(M('Barrel_01'), n(620), 'props0', 0, metal=.25)
    m['ammo'] = load(M('old_military_crate'), n(1300), 'props0', 1, names=lambda s: s.endswith('_a') and not any(w in s for w in ('cloth', 'loop', 'latch'))); m['ammo'] = join([m['ammo'].at(-.46), m['ammo'].at(.46)])
    m['chest'] = load(M('wooden_military_crate'), n(1700), 'props0', 2, names=lambda s: 'latch' not in s)
    m['barrier'] = load(M('concrete_road_barrier_02'), n(700), 'props0', 3, angle=60)
    m['cabinet'] = load(M('utility_box_02'), n(1100), 'props1', 0, metal=.2)
    m['aircon'] = load(M('exterior_aircon_unit'), n(1700), 'props1', 1, names=lambda s: 'rusted' in s, mats=lambda s: '02' not in s, metal=.3)
    m['lamp'] = load(M('industrial_wall_lamp'), n(1100), 'props1', 2, mats=lambda s: 'glass' not in s, metal=.4)
    m['can'] = load(M('metal_jerrycan_green'), n(420), 'props1', 3, metal=.2)
    m['tyre'] = load(M('old_tyre'), n(420), 'props2', 0)
    m['bin'] = load(M('metal_trash_can'), n(500), 'props2', 1, names=lambda s: 'rust' in s, metal=.5)
    m['box'] = load(M('wooden_crate_02'), n(360), 'props2', 2)
    m['generator'] = load(M('portable_generator'), n(3200), 'props2', 3, metal=.2)
    m['shutter'] = load(M('rollershutter_window_01'), n(300), 'props3', 0, names=lambda s: 'graffiti' not in s, metal=.2)
    m['tagged'] = load(M('rollershutter_window_01'), n(300), 'props3', 1, names=lambda s: 'graffiti' in s, metal=.2)
    m['tin'] = load(M('ammo_box'), n(260), 'props3', 2, metal=.3)
    m['gas'] = load(M('small_lpg_tank'), n(420), 'props3', 3, metal=.3)
    if k < 1:
        m['chest'] = proxy(1.22, .5, .455, 'props0', 2, (.02, .2, .5, .55)); o = proxy(.9, .96, .3, 'props0', 1, (.42, .08, .76, .3)); m['ammo'] = join([o.at(-.46), o.at(.46)])
    bag = load(M('cement_bag'), n(120), 'hessian_230', None); bag.uv = boxuv(bag.p, np.repeat(np.cross(bag.p[1::3] - bag.p[::3], bag.p[2::3] - bag.p[::3]), 3, 0), .8); m['bag'] = bag; return m

def board(w, d, h, col=PALE, along='x', off=None):
    q = box(w, d, h, WOOD, 1.0, .006, off if off is not None else (R(3), R(3)), col=col)
    # Grain runs along the board
    if along != 'x': q.uv = q.uv[:, ::-1].copy()
    return q
def pallet(w=1.86, d=1.86, k=1):
    c = (.82, .78, .72)
    if k < 1: return board(w, d, .14, c)
    a = [board(w, .13, .022, c).at(0, -d / 2 + .07 + i * (d - .14) / 8, .118) for i in range(9)] + [board(.1, d, .095, c, 'y').at(x, 0, .022) for x in (-w / 2 + .06, 0, w / 2 - .06)] + [board(w, .13, .022, c).at(0, y) for y in (-d / 2 + .07, 0, d / 2 - .07)]
    return join(a)
def big(w, d, h, c=PALE, frame=(.72, .66, .58)):
    """Transport crate: boards inside a frame, with a slanted brace."""
    a = [box(w - .05, d - .05, h - .04, WOOD, 1.0, 0, (R(3), R(3)), col=c).at(0, 0, .02)]; t = .11
    for s in (-1, 1):
        for q in (-1, 1): a.append(board(t, t, h, frame, 'z').at(s * (w - t) / 2, q * (d - t) / 2, 0))
        for z in (0, h - t): a += [board(w - 2 * t, .045, t, frame).at(0, s * (d / 2 - .0225), z), board(.045, d - 2 * t, t, frame, 'y').at(s * (w / 2 - .0225), 0, z)]
        L, an = math.hypot(w - 2 * t, h - 2 * t) - .03, math.atan2(h - 2 * t, w - 2 * t); a.append(board(L, .035, t * .85, frame).at(0, 0, -t * .42).at(0, s * (d / 2 - .02), h / 2, tilt=(0, -s * an)))
        L, an = math.hypot(d - 2 * t, h - 2 * t) - .03, math.atan2(h - 2 * t, d - 2 * t); a.append(board(.035, L, t * .85, frame, 'y').at(0, 0, -t * .42).at(s * (w / 2 - .02), 0, h / 2, tilt=(s * an, 0)))
    for x in np.linspace(-w / 2 + .09, w / 2 - .09, max(4, int(w / .19))): a.append(board((w - .03) / max(4, int(w / .19)) - .012, d - .01, .024, c, 'y').at(x * (w - .2) / (w - .18), 0, h - .02))
    return join(a)
def chests(m, layers, z0=.14):
    a = []
    for l in range(layers):
        for r in range(3): a.append(m['chest'].at(-.28 + R(.02), (r - 1) * .56 + R(.02), z0 + l * .465, turn=(PI if rnd.random() < .5 else 0) + R(.03)))
        a.append(m['box'].at(.68, -.25 + R(.04), z0 + l * .465, turn=R(.05)))
    a.append(m['tin'].at(.62, .62, z0, turn=.4)); a.append(m['can'].at(.7, .72, z0 + .001, turn=1.2) if layers < 3 else m['tin'].at(.7, .7, z0, turn=1)); return a
def ammo(m, layers, z0=.14):
    return [m['ammo'].at(R(.015), s * .49, z0 + l * .305, turn=(0 if (l + (s > 0)) % 2 else PI) + R(.012)) for l in range(layers) for s in (-1, 1)]
def bags(m, rows, tone):
    """Bags in a bond, turned by a quarter in every other row."""
    a = []
    for r in range(rows):
        z = r * .155; t = r % 2
        for i in range(3):
            for j in range(4 if r < rows - 1 or True else 2):
                x, y = (i - 1) * .64, (j - 1.5) * .46
                if 0 < r < rows - 1 and i == 1 and 0 < j < 3: continue
                x, y, turn = (x, y, PI / 2) if not t else (y, x, 0); g = 1 + R(.12); a.append(m['bag'].at(x + R(.02), y + R(.02), z, turn=turn + R(.07) + (PI if rnd.random() < .5 else 0), tilt=(R(.04), R(.04)), scale=(.98, .98, 1.02), col=[tone[k] * g for k in range(3)]))
    return a
def tank(kind):
    s, c = [('rusty_painted_metal', (.55, .62, .45)), ('green_metal_rust', (1, 1, 1)), ('rusty_painted_metal', (.95, .93, .86))][kind]; I = 'rust_coarse_01'; dark = (.5, .5, .5)
    a = [tube(.92, .92, 2.35, s, 1.6, 28, col=c, metal=.1).at(0, 0, .55), tube(.92, .5, .2, s, 1.6, 28, col=c, metal=.1).at(0, 0, 2.9), tube(.22, .22, .1, I, 1, 14, .01).at(0, 0, 3.08), tube(.5, .92, .2, s, 1.6, 28, col=c).at(0, 0, .35)]
    a += [tube(.94, .94, .05, I, 1, 28, .012, col=dark, metal=.4).at(0, 0, z) for z in (.55, 1.3, 2.1, 2.86)] + [box(.13, .13, .62, I, 1, .01, col=dark, metal=.4).at(x * .62, y * .62, 0) for x in (-1, 1) for y in (-1, 1)] + [box(.24, .24, .03, I, 1, col=dark).at(x * .62, y * .62, 0) for x in (-1, 1) for y in (-1, 1)]
    a += [box(.035, .035, 2.6, I, .7, col=dark, metal=.5).at(x, .97, .45) for x in (-.18, .18)] + [tube(.013, .013, .36, I, .7, 6, metal=.5).at(-.18, .97, .6 + k * .27, tilt=(0, PI / 2)) for k in range(9)]
    a += [tube(.05, .05, 2.1, I, .8, 10, metal=.4).at(-.72, -.66, .05), tube(.05, .05, .5, I, .8, 10, metal=.4).at(-.72, -.66, 2.1, tilt=(0, .9)), box(.2, .12, .26, I, .5, .02, metal=.3).at(-.72, -.7, 1)]
    return join(a)
def scraps(kind):
    a = []
    if kind == 'wood':
        for k in range(16): a.append(board(.4 + rnd.random() * .75, .1 + rnd.random() * .05, .024, (.8, .75, .68) if k % 3 else (.6, .54, .47)).at(R(.62), R(.62), .004 + (k % 5) * .022, turn=R(3), tilt=(R(.06), R(.06))))
    else:
        a.append(tube(.9, .9, .006, 'rust_coarse_01', 2, 20, col=(.09, .08, .075)))
        for k in range(9): a.append(box(.2 + rnd.random() * .3, .16 + rnd.random() * .15, .012, 'rust_coarse_01', .8, col=(.7, .3, .25) if k % 2 else (.35, .32, .3), metal=.3).at(R(.65), R(.65), .01 + rnd.random() * .05, turn=R(3), tilt=(R(.35), R(.35))))
        a.append(tube(.28, .28, .4, 'rust_coarse_01', .9, 14, caps=False, col=(.35, .16, .13)).at(-.3, .2, .2, tilt=(PI / 2, .1), turn=.7))
    return join(a)
def bunker():
    """Round concrete bunker, 8 by 8 metres: two rings with slits, sandbags along the foot, a dish on top."""
    C = 'concrete_wall_006'; g = (2.1, 2.1, 2.1); a = [tube(3.98, 3.98, .3, C, 2.5, 40, .04, col=g), tube(3.75, 3.6, 1.3, C, 2.5, 40, col=g).at(0, 0, .3), tube(3.3, 3.3, .42, C, 2.5, 40, col=(.18, .18, .18)).at(0, 0, 1.6), tube(3.85, 3.9, .5, C, 2.5, 40, .05, col=g).at(0, 0, 2.02), tube(3.9, 2.6, .5, C, 2.5, 40, col=g).at(0, 0, 2.52), tube(.9, .9, .3, 'rust_coarse_01', 1.5, 20, .02, metal=.3).at(.4, .3, 2.95)]
    for k in range(12): t = k * PI / 6; a.append(box(.36, .42, .44, C, 2.5, col=g).at(3.45 * math.cos(t), 3.45 * math.sin(t), 1.59, turn=t))
    return a

def build(k):
    m = models(k); W = {}
    for v in range(3): W[f'crate{v}'] = [big(1.94, 1.94, 1.09, (.97, .9, .8)), join([pallet(k=k), *ammo(m, 3)]), join([pallet(k=k), *chests(m, 2)])][v]
    W['tall0'] = join([big(1.94, 1.94, 1.1, (.86, .78, .68)), big(1.8, 1.84, 1.08, (1, .94, .85)).at(.03, -.02, 1.1, turn=.04)])
    W['tall1'] = join([pallet(k=k), *ammo(m, 6)]); W['tall2'] = join([big(1.94, 1.94, 1.1, (.9, .84, .72), (.42, .46, .36)), *chests(m, 2, 1.1), ])
    for v in range(3):
        W[f'barrel{v}'] = join([pallet(k=k)] + [m['drum'].at((i - 1) * .61 + R(.015), (j - 1) * .61 + R(.015), .14, turn=R(3), col=(1 - .15 * rnd.random(),) * 3) for i in range(3) for j in range(3) if (i, j) != [(2, 2), (0, 2), (9, 9)][v]])
        W[f'counter{v}'] = join(bags(m, 7, [(.95, .88, .72), (.82, .76, .62), (.74, .74, .62)][v]) + ([m['tin'].at(.4, .2, 1.09, turn=.5)] if v == 1 else []))
        W[f'vat{v}'] = tank(v)
    W['block'] = join([m['barrier'].at(0, y, 0, turn=PI * (i % 2), scale=(1.22, 1, .99), col=(.7, .69, .67)) for i, y in enumerate((-.7, -.235, .235, .7))])
    W['wood'] = scraps('wood'); W['torn'] = scraps('torn')
    b = bunker(); W['bunker'] = join(b + [m['bag'].at(3.98 * math.cos(t), 3.98 * math.sin(t), r * .155, turn=t + PI / 2 + R(.06), col=(.9, .83, .68)) for r in range(3) for i in range(38) for t in [(i + r % 2 / 2) * 2 * PI / 38] if i % 19 > 4])
    for n in ('drum', 'chest', 'barrier', 'cabinet', 'aircon', 'lamp', 'can', 'tyre', 'bin', 'box', 'generator', 'shutter', 'tagged', 'tin', 'gas'): W[n] = m[n]
    W['tyres'] = join([m['tyre'].at(0, 0, 0, tilt=(PI / 2, 0)).at(R(.03), R(.03), .08 + i * .16, turn=R(3)) for i in range(4)] + [m['tyre'].at(0, 0, 0, tilt=(1.25, 0), turn=.5).at(.5, .1, .27)]); W['pallet'] = pallet(1.1, 1.1, k)
    return W

OPEN = ('aircon', 'lamp', 'shutter', 'tagged')
LOOSE = ('aircon', 'lamp', 'cabinet', 'chest', 'generator', 'box', 'bin', 'tin')  # Scans with single sheets that would lose visible sides
W, best = {}, (1, 32) if sys.argv[1] == 'near' else (.22, 16)
if sys.argv[1] in ('near', 'far'):  # Two runs side by side, then one that joins them
    W = build(best[0])
    for n in W: W[n] = shade(W[n], best[1], 1.0, n not in OPEN, hide=.02 if n not in LOOSE else 0)
    np.savez(f'{OUT}.{sys.argv[1]}.npz', **{f'{n}/{k}': v for n, q in W.items() for k, v in q.__dict__.items()})
else:
    both = [np.load(f'{OUT}.{t}.npz') for t in ('near', 'far')]
    def part(z, n):
        q = Part.__new__(Part); q.__dict__ = {k.split('/')[1]: z[k] for k in z.files if k.split('/')[0] == n}; return q
    write(OUT, {n: [part(z, n) for z in both] for n in dict.fromkeys(k.split('/')[0] for k in both[0].files)})
    for t in ('near', 'far'): os.remove(f'{OUT}.{t}.npz')
