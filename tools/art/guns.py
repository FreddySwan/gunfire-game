"""Builds the weapons: own shapes in real sizes, and four scans from Poly Haven (CC0).
Run: python guns.py <share> <shares> <folder with downloads> <out.gz> for every share, then python guns.py join <shares> <folder> <out.gz>
Everything here is written in the space of the game: x to the right, y up, the muzzle towards -z, the grip at the origin, metres."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils.geometry import tessellate_polygon
from mesh import *
SRC, OUT = sys.argv[-2:]
PI = math.pi

# Finishes: surface, colour, metal, size of the picture, paint. Paint 1 and 2 take their colour from the skin.
ANO = ('steel', (.034, .035, .038), .35, .22, 0); BLUED = ('steel', (.075, .078, .085), .9, .22, 0); STEEL = ('steel', (.34, .34, .35), 1, .22, 0); BRIGHT = ('steel', (.62, .62, .63), 1, .22, 0)
POLY = ('polymer', (.024, .024, .025), 0, .16, 0); RUB = ('polymer', (.013, .013, .013), 0, .12, 0); HOLE = ('plain', (.003, .003, .003), 0, 1, 0); WOOD = ('walnut', (.62, .56, .50), 0, .5, 0)
BRASS = ('steel', (.80, .55, .22), 1, .1, 0); COPPER = ('steel', (.72, .36, .20), 1, .1, 0); RED = ('polymer', (.26, .022, .016), 0, .1, 0); GREEN = ('polymer', (.03, .22, .09), 0, .1, 0); WHITE = ('polymer', (.6, .6, .57), 0, .2, 0); OLIVE = ('steel', (.075, .085, .042), .1, .22, 0); YELLOW = ('polymer', (.62, .36, .02), 0, .2, 0); TAN = ('cordura', (.21, .15, .08), 0, .12, 0); WEB = ('cordura', (.035, .036, .036), 0, .12, 0)
LENS = ('plain', (.02, .035, .06), .85, 1, 0)
MAIN = ('steel', (1, 1, 1), .25, .22, 1); TRIM = ('steel', (1, 1, 1), .25, .22, 2); MAINM = ('steel', (1, 1, 1), .95, .22, 1); MAINP = ('polymer', (1, 1, 1), 0, .16, 1); TRIMP = ('polymer', (1, 1, 1), 0, .16, 2)

def solid(bm, fin, bevel=0.0, seg=1, angle=35, wear=None, uv=None):
    """A bmesh in a finish. Edges that hands and holsters touch are worn a little brighter."""
    surf, col, metal, size, paint = fin; bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        r = bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5], offset=bevel, segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
        if seg == 1:
            for f in r['faces']: f.material_index = 1
    me = bpy.data.meshes.new('x'); bm.normal_update(); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(angle)); k = wear if wear is not None else (1.9 if metal >= .2 and paint == 0 else 1.35 if paint else 1.5); a = []
    for m, c in ((0, 1.0), (1, k)):
        if any(p.material_index == m for p in me.polygons): a.append(from_mesh(me, surf, None, np.array(col) * c, metal, keep=lambda i, m=m: i == m))
    q = join(a); bpy.data.meshes.remove(me); fn = np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0)
    # Pictures run along the weapon
    n = np.argmax(np.abs(fn), 1); u = -q.p[:, 2]; q.uv = uv(q.p, fn) if uv else np.where(n[:, None] == 2, q.p[:, :2], np.stack([u, np.where(n == 1, q.p[:, 0], -q.p[:, 1])], 1)) / size; q.paint[:] = paint; return q

def soft(pts):
    """Points (a, b) or (a, b, r): corners with a radius become arcs."""
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        if len(p) < 3 or not p[2]: out.append(p[:2]); continue
        c, a, b = [np.array(q[:2], float) for q in (p, pts[i - 1], pts[(i + 1) % n])]; u, v = a - c, b - c; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u /= lu; v /= lv; t = math.acos(np.clip(u @ v, -1, 1)); d = min(p[2] / math.tan(t / 2), lu * .49, lv * .49); steps = max(1, min(6, round((PI - t) / .40)))
        for k in range(steps + 1): s = k / steps; out.append(tuple(((c + u * d) * (1 - s) ** 2 + c * 2 * s * (1 - s) + (c + v * d) * s ** 2).tolist()))
    return out
def cut(loops, put, deep, fin, bevel, seg, angle, wear=None):
    """Outline with holes, pulled into depth. `put` places (a, b, depth)."""
    loops = [soft(l) for l in loops]; bm = bmesh.new(); flat = [p for l in loops for p in l]; V = [[bm.verts.new(put(a, b, s * deep / 2)) for a, b in flat] for s in (-1, 1)]; k = 0
    for l in loops:
        for i in range(len(l)): j = (i + 1) % len(l); bm.faces.new((V[0][k + i], V[0][k + j], V[1][k + j], V[1][k + i]))
        k += len(l)
    if len(loops) == 1:
        for v in V: bm.faces.new(v)
    else:
        for t in tessellate_polygon([[Vector((a, b, 0)) for a, b in l] for l in loops]):
            for v in V:
                try: bm.faces.new([v[i] for i in t])
                except ValueError: pass
    return solid(bm, fin, bevel, seg, angle, wear)
def plate(pts, w, fin, bevel=.0012, x=0, holes=(), seg=1, angle=35, wear=None):
    """A side view (z, y), `w` wide."""
    return cut([pts, *holes], lambda a, b, d: (x + d, b, a), w, fin, bevel, seg, angle, wear)
def face(pts, deep, z, fin, bevel=.0012, holes=(), seg=1, angle=35):
    """A front view (x, y) around z."""
    return cut([pts, *holes], lambda a, b, d: (a, b, z + d), deep, fin, bevel, seg, angle)
def top(pts, h, y, fin, bevel=.0012, holes=(), seg=1):
    """A view from above (z, x), `h` high."""
    return cut([pts, *holes], lambda a, b, d: (b, y + d, a), h, fin, bevel, seg, 35)
def turned(line, fin, y=0, x=0, seg=20, flute=0, angle=35, caps=True):
    """A shape turned on a lathe: points (z, radius) along the barrel."""
    bm = bmesh.new(); rings = []
    for z, r in line: rings.append([bm.verts.new((x + math.cos(2 * PI * k / seg) * r, y + math.sin(2 * PI * k / seg) * r, z)) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): j = (k + 1) % seg; bm.faces.new((a[k], a[j], b[j], b[k]))
    if caps:
        for r in (rings[0], rings[-1]): bm.faces.new(r)
    def uv(p, n):
        a = np.arctan2(p[:, 1] - y, p[:, 0] - x).reshape(-1, 3); d = a - a[:, :1]; a = np.where(d > PI, a - 2 * PI, np.where(d < -PI, a + 2 * PI, a)).reshape(-1); return np.stack([-p[:, 2], a * max(r for _, r in line)], 1) / fin[3]
    return solid(bm, fin, angle=angle, uv=uv)
def hollow(z0, z1, r, bore, fin, y=0, x=0, seg=20, deep=.03, lip=.0012):
    """A tube open at the front, from z0 at the back to z1 at the muzzle."""
    return join([turned([(z0, r - lip), (z0 - lip, r), (z1 + lip, r), (z1, r - lip), (z1, bore), (z1 + deep, bore)], fin, y, x, seg, caps=False), turned([(z1 + deep, bore), (z1 + deep - .0002, bore)], HOLE, y, x, seg), turned([(z0, r - lip), (z0 - .0001, r - lip)], fin, y, x, seg)])
def pin(z, y, r, w, fin, x=0, seg=10, lip=.0004):
    """A round pin across the weapon."""
    q = turned([(-w / 2, r - lip), (-w / 2 + lip, r), (w / 2 - lip, r), (w / 2, r - lip)], fin, 0, 0, seg); return spin(q, (0, PI / 2, 0)).at(0, 0, 0, move=(x, y, z)) if False else move(spin(q, (0, PI / 2, 0)), x, y, z)
def spin(q, r, about=(0, 0, 0)):
    m = np.array(Euler(r).to_matrix(), np.float32); c = np.array(about, np.float32); q = q.pick(slice(None)); q.p = (q.p - c) @ m.T + c; q.n = q.n @ m.T; return q
def move(q, x=0, y=0, z=0): q = q.pick(slice(None)); q.p = q.p + np.array([x, y, z], np.float32); return q
def flip(q):
    """The same on the other side."""
    q = q.pick(slice(None)); f = np.array([-1, 1, 1], np.float32); q.p, q.n = q.p * f, q.n * f; ix = np.arange(len(q.p)).reshape(-1, 3)[:, ::-1].reshape(-1); return q.pick(ix)
def both(q): return join([q, flip(q)])
def block(w, h, d, at, fin, bevel=.0012, tilt=0, seg=1, roll=0):
    q = plate([(-d / 2, -h / 2), (d / 2, -h / 2), (d / 2, h / 2), (-d / 2, h / 2)], w, fin, bevel, seg=seg); return move(spin(q, (tilt, 0, roll)), *at)
def ball(r, at, fin, seg=10): return move(turned([(-r * math.cos(PI * k / 6), max(r * math.sin(PI * k / 6), 1e-5)) for k in range(7)], fin, seg=seg, angle=60), *at)
def wire(pts, r, fin, seg=8):
    """A bent rod through points (x, y, z)."""
    bm = bmesh.new(); P = [Vector(p) for p in pts]; rings = []; side = None
    for i, p in enumerate(P):
        d = ((P[min(i + 1, len(P) - 1)] - p).normalized() + (p - P[max(i - 1, 0)]).normalized()).normalized(); a = (side - d * side.dot(d)).normalized() if side is not None else d.orthogonal().normalized(); side = a; b = d.cross(a); rings.append([bm.verts.new(p + a * math.cos(2 * PI * k / seg) * r + b * math.sin(2 * PI * k / seg) * r) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    for q in (rings[0], rings[-1]): bm.faces.new(q)
    return solid(bm, fin, angle=60)
def arc(c, r, a, b, n=8): return [(c[0] + r * math.cos(a + (b - a) * k / n), c[1] + r * math.sin(a + (b - a) * k / n)) for k in range(n + 1)]
def circle(z, y, r, n=14): return arc((z, y), r, 0, 2 * PI * (n - 1) / n, n - 1)
def rect(z0, y0, z1, y1, r=0): return [(z0, y0, r), (z1, y0, r), (z1, y1, r), (z0, y1, r)]

# --- Parts that many weapons share ---
def rail(y, z0, z1, fin=ANO, w=.0212):
    """Accessory rail with real spacing, from z0 (back) to z1 (front). `y` is where it sits."""
    n = max(1, int((z0 - z1) / .01)); a = [face([(-w * .37, y), (w * .37, y), (w * .37, y + .003), (-w * .37, y + .003)], z0 - z1, (z0 + z1) / 2, fin, 0)]
    for k in range(n): a.append(face([(-w * .37, y + .003), (-w / 2, y + .0052), (-w * .41, y + .0088), (w * .41, y + .0088), (w / 2, y + .0052), (w * .37, y + .003)], .0056, z0 - .005 - k * .01, fin, 0))
    return join(a)
def handguard(y, z0, z1, r, fin, sides=8, slots=True, thick=.0024, slot=.032):
    """Vented tube around the barrel, made of flat sides with slots."""
    a = []; L = z0 - z1; w = 2 * r * math.tan(PI / sides); n = int((L - .02) / (slot + .008))
    for k in range(sides):
        t = 2 * PI * (k + .5) / sides if sides % 4 == 0 and False else 2 * PI * k / sides; h = [] if not slots or k in (sides // 4, 3 * sides // 4) else [[(z1 + .014 + i * (slot + .008) + s * slot * .5 + slot * .5, u, .0032) for s, u in ((-.94, -.0036), (.94, -.0036), (.94, .0036), (-.94, .0036))] for i in range(n)]
        q = cut([[(z1, -w / 2), (z0, -w / 2), (z0, w / 2), (z1, w / 2)], *h], lambda a_, b, d: (r - thick / 2 + d, b, a_), thick, fin, 0 if slots else .0007, 1, 35); a.append(move(spin(q, (0, 0, t)), 0, y, 0))
    a.append(turned([(z0 - .002, r * .82), (z0 - .004, r * .82)], HOLE, y, 0, 14)); return join(a)
def grip(fin=POLY, z=0, y=0, w=.031, lean=0, ribs=True):
    """Pistol grip for a hand at the origin."""
    p = [(.006, .010), (.054, .012), (.066, .006, .008), (.056, -.028, .05), (.074, -.098, .012), (.034, -.106, .01), (.026, -.075, .03), (.021, -.055, .02), (.013, -.030, .03), (.004, -.008, .01)]
    a = [plate([(q[0] + z, q[1] + y, *(q[2:])) for q in p], w, fin, .0095, seg=3, angle=60)]
    if ribs:
        for k in range(9): a.append(block(w + .0008, .0022, .026, (0, y - .030 - k * .0066, z + .042 + k * .0014), fin, .0006, tilt=-.2))
    return join([spin(q, (lean, 0, 0), (0, 0, .03)) for q in a])
def guard(z=0, y=0, fin=ANO, deep=.030, L=.056, curl=.007):
    """Trigger guard and trigger, just before the grip."""
    o = [(.010 + z, y + .004), (.010 + z, y - .010), (-.002 + z, y - deep, .014), (-L + z, y - deep, .016), (-L + z, y + .004)]; i = [(.006 + z, y + .002), (.003 + z, y - .010), (-.004 + z, y - deep + .0035, .012), (-L + .0035 + z, y - deep + .0035, .012), (-L + .0035 + z, y + .002)]
    t = [(-.014 + z, y + .006), (-.020 + z, y - .008, .012), (-.026 + z, y - .022), (-.0225 + z, y - .0225), (-.0155 + z, y - .008, .012), (-.007 + z, y + .006)]
    return join([plate(o + i[::-1], .0115, fin, .0008), plate(t, .0072, BLUED, .0012)])
def stock(y, z, fin=POLY, tube=ANO, L=.0):
    """Sliding stock on a round tube, from z backwards."""
    a = [turned([(z, .0145), (z + .165 + L, .0145), (z + .167 + L, .013)], tube, y, 0, 18), turned([(z, .019), (z + .008, .019), (z + .009, .018)], tube, y, 0, 18)]
    b = [(.075, .017, .004), (.100, .024, .01), (.196, .024, .008), (.205, .018, .004), (.208, -.108, .008), (.176, -.112, .01), (.150, -.050, .04), (.118, -.024, .02), (.075, -.020, .004)]
    h = [[(.150, -.026, .008), (.186, -.026, .006), (.188, -.080, .006), (.176, -.084, .006)]]
    a += [plate([(p[0] + z + L, p[1] + y, *p[2:]) for p in b], .0325, fin, .004, holes=[[(p[0] + z + L, p[1] + y, *p[2:]) for p in h[0]]], seg=2), plate([(z + L + .205, y + .020, .003), (z + L + .216, y + .017, .004), (z + L + .219, y - .108, .006), (z + L + .206, y - .110, .003)], .036, RUB, .0025, seg=2)]
    a += [block(.034, .0025, .006, (0, y + .012 - k * .011, z + L + .2195), RUB, .0006) for k in range(11)] + [pin(z + L + .086, y - .026, .004, .034, BLUED), block(.010, .006, .034, (0, y - .026, z + L + .100), ANO)]
    for s in (-1, 1): a.append(block(.0012, .012, .034, (s * .0165, y + .004, z + L + .125), RUB, .0004))
    return join(a)
def magazine(y0, z0, w, d, h, bend, fin, base=None, ribs=4, up=.018):
    """Box magazine: starts at y0 with its front at z0 - d, bends forward by `bend` over its height `h`. `up` more is hidden in the weapon."""
    c = lambda t: bend * t * t; n = 7; F, B = [], []
    for k in range(n + 1): t = k / n; e = 2 * bend * t / h * d; F.append((z0 - d - c(t), y0 - h * t + e * .5)); B.append((z0 - c(t), y0 - h * t - e * .5))
    a = [plate([(z0, y0 + up), (z0 - d, y0 + up)] + F + B[::-1], w, fin, .0025, seg=2)]
    for k in range(ribs): t = .30 + .56 * k / max(1, ribs - 1); y = y0 - h * t; a.append(block(w + .0016, .004, d * .62, (0, y, z0 - d * .5 - c(t)), fin, .0008, tilt=math.atan2(2 * bend * t, h)))
    f, g = np.array(F[-1]), np.array(B[-1]); m = (f + g) / 2; a.append(block(w + .005, .010, float(np.linalg.norm(g - f)) + .006, (0, m[1] + .001, m[0]), base or fin, .0022, tilt=math.atan2(f[1] - g[1], g[0] - f[0]))); return join(a)
def cart(z, y, x=0, r=.0048, L=.057, turn=0, tip=COPPER, case=BRASS):
    """A round lying along the weapon: its middle at z."""
    b, s = L * .5, L * .5 - L * .76
    q = join([turned([(b, r * .9), (b - .001, r), (b - .0022, r), (b - .0026, r * .82), (b - .0034, r * .82), (b - .004, r * .98), (s + .006, r * .94), (s + .002, r * .62), (s, r * .62)], case, seg=10), turned([(s, r * .58), (s - L * .06, r * .57), (s - L * .15, r * .40), (s - L * .24, r * .1)], tip, seg=10, angle=70)]); return move(spin(q, (0, turn, 0)), x, y, z)
def slug(z, y, x=0, r=.0102, L=.066, turn=(0, 0, 0), hull=RED):
    """A shotgun shell: its head towards +z before it is turned."""
    q = join([turned([(L / 2, r * 1.06), (L / 2 - .002, r * 1.06), (L / 2 - .0025, r), (L / 2 - .017, r)], BRASS, seg=12), turned([(L / 2 - .017, r * .985), (-L / 2 + .003, r * .985), (-L / 2, r * .86)], hull, seg=12), turned([(-L / 2, r * .86), (-L / 2 + .0015, r * .5)], hull, seg=12)]); return move(spin(q, turn), x, y, z)
def muzzle(y, z, r=.011, L=.052, bore=.0036, kind='birdcage', fin=BLUED):
    """Muzzle device whose front is at z."""
    a = [hollow(z + L, z, r, bore * 1.7, fin, y, 0, 18, .02), turned([(z + L + .004, r * .92), (z + L, r * .92)], fin, y, 0, 18)]
    if kind == 'birdcage':
        for k in range(5): t = PI * (.02 + k * .24); a.append(move(spin(plate(rect(z + .010, -.0013, z + L - .016, .0013, .001), .002, HOLE, 0, x=r - .0004), (0, 0, t)), 0, y, 0))
    else:
        for k in range(3):
            for s in (-1, 1): a.append(plate([(z + .007 + k * .0135, y - r * .62, .001), (z + .0145 + k * .0135, y - r * .62, .001), (z + .0165 + k * .0135, y + r * .62, .001), (z + .009 + k * .0135, y + r * .62, .001)], .003, HOLE, 0, x=s * (r * .82)))
        a.append(plate(rect(z + .002, y - r * .86, z + L * .85, y + r * .86, .002), r * 1.86, fin, .001))
    return join(a)
def can(y, z0, z1, r, fin=ANO, bore=.005, rings=5):
    """Sound suppressor."""
    a = [hollow(z0, z1, r, bore, fin, y, 0, 24, .02, .002)]
    for k in range(rings): z = z0 - .012 - k * .008; a.append(turned([(z, r), (z - .001, r + .0009), (z - .004, r + .0009), (z - .005, r)], fin, y, 0, 24))
    a.append(turned([(z1 + .012, r), (z1 + .0115, r + .0006), (z1 + .009, r + .0006), (z1 + .0085, r)], fin, y, 0, 24)); return join(a)
def irons(y, zf, zr, fin=ANO, h=.034):
    """Folding sights on the rail."""
    a = []
    for z in (zf, zr): a += [block(.022, .009, .022, (0, y + .0045, z), fin)]
    a += [both(plate([(zf + .006, y + .008), (zf - .006, y + .008), (zf - .004, y + h + .007, .002), (zf + .004, y + h + .007, .002)], .0022, fin, .0005, x=.0075)), block(.0016, .016, .0016, (0, y + h - .006, zf), BLUED, 0), block(.006, .012, .006, (0, y + h - .017, zf), fin)]
    a += [plate([(zr + .005, y + .008), (zr - .005, y + .008), (zr - .0035, y + h - .008), (zr + .0035, y + h - .008)], .013, fin, .0008), face(circle(0, y + h, .0075), .0045, zr, fin, .0006, [circle(0, y + h, .0045, 12)])]; return join(a)
def dot(y, z, fin=ANO, lens=True, glow=(1, .05, .02)):
    """Open holographic sight: a hood around a pane of glass with a lit point."""
    o = [(-.0235, y + .008), (.0235, y + .008), (.0235, y + .050, .006), (-.0235, y + .050, .006)]; i = [(-.0185, y + .0165, .003), (.0185, y + .0165, .003), (.0185, y + .0455, .005), (-.0185, y + .0455, .005)]
    a = [plate([(z + .045, y + .001), (z - .045, y + .001), (z - .045, y + .012, .002), (z - .038, y + .018, .003), (z + .008, y + .018), (z + .018, y + .024, .003), (z + .045, y + .022, .003)], .036, fin, .0016), face(o, .034, z - .022, fin, .0016, [i]), block(.030, .008, .060, (0, y + .003, z), BLUED), pin(z + .02, y + .006, .006, .010, BLUED, x=.021, seg=12), pin(z - .02, y + .006, .004, .010, BLUED, x=.021, seg=6)]
    a += [pin(z + .034, y + .012, .0035, .004, RUB, x=-.0185), pin(z + .024, y + .012, .0035, .004, RUB, x=-.0185)]; q = turned([(.0004, .0008), (0, .0008)], ('plain', glow, 0, 1, 0), y + .031, 0, 8); q.glow[:] = 1; q.p[:, 2] += z - .022; return join(a + [q])
GLASS = []
def scope(y, z, k=1.0, fin=ANO, L=1.0, mount=True, base=None):
    """Telescopic sight. `y` is the middle of the tube, `base` the top of the rail."""
    f, b = z - .145 * k * L, z + .135 * k; r = .0155 * k; o = .0265 * k
    a = [turned([(f + .001, o - .003), (f, o - .001), (f + .002, o), (f + .050 * k, o), (f + .075 * k, r), (z - .022, r), (z - .021, r + .0025), (z + .021, r + .0025), (z + .022, r), (b - .075 * k, r)], fin, y, 0, 24, caps=False), turned([(b - .075 * k, r), (b - .060 * k, .0215 * k), (b - .004, .0225 * k), (b, .0205 * k), (b, .018 * k), (b - .008, .017 * k)], fin, y, 0, 24, caps=False), turned([(f + .001, o - .003), (f + .012, o - .0035)], RUB, y, 0, 24, caps=False)]
    # All but the eyepiece is a part of its own, so that the game can look through it
    GLASS.extend([turned([(f + .0121, o - .0035), (f + .012, o - .0036)], LENS, y, 0, 24), turned([(b - .008, .017 * k), (b - .0081, .017 * k)], LENS, y, 0, 24)])
    for x_, y_, t in ((0, 1, (-PI / 2, 0, 0)), (1, 0, (0, PI / 2, 0))):
        q = join([turned([(0, .0115), (.004, .0115), (.0045, .0125), (.013, .0125), (.014, .0115)], fin, seg=20)] + [move(spin(block(.0015, .0012, .008, (0, .0126, .009), fin, 0), (0, 0, j * PI / 6)), 0, 0, 0) for j in range(12)]); a.append(move(spin(q, t), x_ * (r + .002), y + y_ * (r + .002), z))
    a += [turned([(b - .058 * k, .0225 * k), (b - .057 * k, .0238 * k), (b - .046 * k, .0238 * k), (b - .045 * k, .0225 * k)], RUB, y, 0, 24, caps=False)]
    if mount:
        g = base if base is not None else y - .036
        for s in (-1, 1):
            c = z + s * .048 * k - .004; a += [face(circle(0, y, r + .005, 20), .014, c, ANO, .0008, [circle(0, y, r - .0002, 20)]), plate([(c - .009, g), (c + .009, g), (c + .007, y - r - .001), (c - .007, y - r - .001)], .021, ANO, .001), block(.028, .007, .018, (0, g + .003, c), ANO)] + [pin(c + e, y, .0022, .044, BLUED, seg=6) for e in (-.004, .004)]
    GLASS.append(join([a[0], *a[2:]])); return a[1]
def legs(y, z, L=.2, fin=BLUED, open_=0.0):
    """Two legs folded back along the barrel."""
    a = [block(.034, .014, .022, (0, y, z), ANO)]
    for s in (-1, 1): a += [spin(join([turned([(z, .0052), (z + L * .6, .0052)], fin, y - .004, s * .019, 12), turned([(z + L * .6, .0042), (z + L, .0042)], BLUED, y - .004, s * .019, 10), block(.013, .016, .02, (s * .019, y - .006, z + L), RUB, .003), turned([(z + L * .58, .0068), (z + L * .62, .0068)], fin, y - .004, s * .019, 12)]), (-open_, 0, 0), (0, y, z))]
    return join(a)
def barrel(y, z0, z1, r0, r1=None, fin=BLUED, gas=None):
    a = [turned([(z0, r0), (z0 + (z1 - z0) * .35, r0), (z0 + (z1 - z0) * .42, r1 or r0), (z1, r1 or r0)], fin, y, 0, 18)]
    if gas is not None: a += [plate([(gas + .014, y - .010), (gas - .014, y - .010), (gas - .012, y + .020, .003), (gas + .012, y + .020, .003)], .019, fin, .001), turned([(gas, .0032), (z0, .0032)], STEEL, y + .016, 0, 8)]
    return join(a)
def pins(*at, w=.0275, fin=BLUED, r=.0034): return join([pin(z, y, r, w, fin, seg=12) for z, y in at])
def screws(*at, x=.014, r=.0028):
    """Hex bolts on both sides."""
    return join([both(join([pin(z, y, r, .0022, BLUED, x=x), pin(z, y, r * .5, .0024, HOLE, x=x, seg=6, lip=0)])) for z, y in at])
def sling(z, y, x=0, r=.009): return wire([(x + r * math.cos(t) * 1.2, y - .004 + r * math.sin(t), z) for t in np.linspace(.3, 2 * PI + .3, 13)], .0016, BLUED, 6)
def hazard(z, y, x, w, h, n):
    a = [block(.0006, h, w, (s * x, y, z), YELLOW, 0) for s in (-1, 1)]; d = w / n
    for k in range(n): a += [plate([(z - w / 2 + k * d, y - h / 2), (z - w / 2 + (k + .5) * d, y - h / 2), (z - w / 2 + min(n, k + .5 + .5) * d, y + h / 2), (z - w / 2 + (k + .5) * d, y + h / 2)], x * 2 + .0009, RUB, 0)]
    return join(a)

def receiver(fin=MAIN, up=MAIN, y=.068, back=.080, front=-.128, flat=True, port=(-.030, -.098), magwell=(-.050, -.122), deep=-.032, w=.0245, upw=.029, low=ANO):
    """Two halves of a modern rifle: the lower one with the magazine well, the upper one with an open port on the right."""
    b = y - .021; t = y + .021; a = []
    a.append(plate([(back, b), (back, b - .026, .012), (back - .024, b - .038, .01), (.012, b - .043), (magwell[0], b - .043), (magwell[0], b)], w, fin, .0016)); mz, mf = magwell
    a.append(plate([(mz + .004, b), (mz + .004, deep, .002), (mf - .003, deep - .005, .003), (mf - .003, b - .006, .004), (mf + .004, b)], w + .006, fin, .0018)); a += [block(w + .0074, .003, abs(mf - mz) + .004, (0, deep + .001, (mz + mf) / 2), fin, .0008)] + [plate([(mz - .010, b - .010), (mf + .010, b - .010, .004), (mf + .010, deep + .012, .004), (mz - .010, deep + .012, .004)], w + .0072, fin, .0012)]
    s = [(back, b + .0006), (back, t - .006, .004), (back - .006, t), (front, t), (front, y - .015, .006), (front + .01, b + .0006)]; h = [[(port[0], y - .0085, .002), (port[1], y - .0085, .002), (port[1], y + .0085, .002), (port[0], y + .0085, .002)]]
    a += [plate(s, upw / 2, up, .0014, x=-upw / 4), plate(s, .006, up, .0014, x=upw / 2 - .003, holes=h), block(.001, .024, port[0] - port[1] + .008, (.002, y, (port[0] + port[1]) / 2), HOLE, 0)]
    # Shell deflector, forward assist, dust cover hanging open, controls
    a += [plate([(port[0] + .004, y - .008), (port[0] + .022, y - .008), (port[0] + .010, y + .010, .003), (port[0] + .004, y + .011)], .006, up, .001, x=upw / 2 + .002), pin(port[0] + .034, y - .002, .0062, .012, BLUED, x=upw / 2 + .004, seg=12), block(.0014, .0165, port[0] - port[1] + .002, (upw / 2 + .004, y - .0185, (port[0] + port[1]) / 2), up, .0004, roll=.35), wire([(upw / 2 + .0015, y - .0105, port[0] + .003), (upw / 2 + .0015, y - .0105, port[1] - .003)], .0014, BLUED, 6)]
    a += [pins((.062, b - .008), (.028, b - .014), (.004, b - .014), (mf - .0005, b - .007), w=w + .0022), both(pin(.047, b - .016, .0055, .004, BLUED, x=w / 2 + .001)), both(block(.0024, .0052, .018, (w / 2 + .0032, b - .015, .041), BLUED, .0008, tilt=.1)), pin(mz + .009, b - .016, .005, .004, BLUED, x=w / 2 + .001, seg=14), block(.0025, .020, .011, (-w / 2 - .0014, b - .006, mz + .008), BLUED, .0008), block(.0025, .010, .017, (-w / 2 - .0014, b - .001, mz + .005), BLUED, .0008)]
    if flat: a.append(rail(t, back - .004, front, up))
    a += [guard(0, b - .043, fin), grip(POLY, 0, b - .049)]; return join(a)
def carrier(y=.068, port=(-.030, -.098), upw=.029):
    """Bolt carrier seen through the port."""
    return join([turned([(port[0] + .07, .0098), (port[1] - .002, .0098)], STEEL, y, upw / 2 - .0128, 18), block(.004, .005, .03, (upw / 2 - .0040, y + .001, port[1] + .018), BLUED)])
def charging(y=.0835, z=.088): return join([block(.012, .007, .05, (0, y, z - .02), ANO), block(.042, .008, .010, (0, y, z), ANO, .0016), block(.010, .010, .022, (-.018, y, z - .008), ANO, .0016)])
def tac(z, y, x, fin=ANO, r=.0125, L=.10):
    """Lamp on the side of the handguard."""
    return join([turned([(z + L * .5, r * .7), (z + L * .48, r * .78), (z - L * .2, r * .78), (z - L * .28, r), (z - L * .5, r), (z - L * .5, r * .84), (z - L * .5 + .004, r * .82)], fin, y, x, 18, caps=False), turned([(z - L * .5 + .0041, r * .82), (z - L * .5 + .004, r * .82)], LENS, y, x, 18), turned([(z + L * .5, r * .7), (z + L * .5 + .001, r * .6)], RUB, y, x, 18), block(abs(x) * .6, .012, .03, (x * .62, y, z + .01), fin)])
def box_(z, y, x, w, h, d, fin=ANO): return join([block(w, h, d, (x, y, z), fin, .002), turned([(z - d / 2 - .001, h * .22), (z - d / 2, h * .22)], LENS, y + h * .18, x - w * .2, 12), turned([(z - d / 2 - .001, h * .16), (z - d / 2, h * .16)], ('plain', (.3, .01, .01), .4, 1, 0), y + h * .18, x + w * .22, 12), block(w * .5, .003, d * .3, (x, y + h / 2 + .001, z + d * .2), RUB, .0006)])
def vgrip(z, y, fin=POLY, h=.085): return join([spin(turned([(0, .0165), (h * .15, .0135), (h * .6, .0150), (h, .0165), (h + .003, .0140)], fin, 0, 0, 16, angle=60), (PI / 2, 0, 0)).at(), ]) if False else move(join([spin(turned([(0, .0165), (h * .15, .0135), (h * .6, .0150), (h, .0165), (h + .003, .0140)], fin, 0, 0, 16, angle=60), (PI / 2, 0, 0))] + [spin(turned([(h * (.25 + .12 * k), .0158), (h * (.25 + .12 * k) + .004, .0158)], fin, 0, 0, 16), (PI / 2, 0, 0)) for k in range(5)]), 0, y, z)
def stop(z, y, fin=POLY): return plate([(z + .032, y), (z - .030, y), (z - .030, y - .010, .003), (z + .006, y - .030, .012), (z + .020, y - .030, .008)], .020, fin, .0035, seg=2)
def panel(z, y, x, L, fin=RUB): return join([block(.003, .017, L, (x, y, z), fin, .001)] + [block(.0042, .0145, .003, (x, y, z - L / 2 + .006 + k * .007), fin, .0006) for k in range(int((L - .008) / .007))])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'arsenal.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gadgets.py')).read())

def finish(q, rays=28):
    # Corners of large boxes often sit inside other pieces, so those are never quite dark
    big = np.ptp(q.p[:, 0]) >= .3 and np.ptp(q.p[:, 2]) < 1.1 and np.abs(q.p).max() < 1.1; return shade(q, rays, .3 if big else .10, False, .62 if big else .12)
# The axis of the file is Z up; the space above has Y up already, so it is turned before writing and turned back by it.
def ready(q): q = q.pick(slice(None)); f = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1); q.p, q.n = f(q.p), f(q.n); return q
if __name__ == '__main__':
    names = [n for n in GUNS if not os.environ.get('ONLY') or n in os.environ['ONLY'].split(',')]
    if sys.argv[1] != 'join':
        i, n = int(sys.argv[1]), int(sys.argv[2])
        for name in names[i::n]:
            wipe(); GLASS.clear(); g = GUNS[name](); d = {}
            if GLASS: g['glass'] = list(GLASS)
            for part, a in g.items():
                if part == 'round': d['cut'] = np.cumsum([0] + [len(q.p) for q in a])
                q = join(a) if isinstance(a, list) else a; q = ready(finish(q)); d.update({f'{part}/{k}': v for k, v in q.__dict__.items()})
                if part in ('body', 'clip'):
                    q = fewer(q, .16 if len(q.p) > 9000 else .3, 6, 14, 50); d.update({f'{part}far/{k}': v for k, v in q.__dict__.items()})
            np.savez(f'{OUT}.{name}.npz', **d)
    else:
        models, cuts = {}, {}
        for name in names:
            z = np.load(f'{OUT}.{name}.npz')
            def part(p):
                q = Part.__new__(Part); q.__dict__ = {k.split('/')[1]: z[k] for k in z.files if k.split('/')[0] == p}; return q
            for p in ('body', 'bolt', 'clip', 'round', 'glass'):
                if f'{p}/p' in z.files: models[f'{name}-{p}'] = [part(p)] + ([part(p + 'far')] if f'{p}far/p' in z.files else [])
            if 'cut' in z.files: cuts[name] = z['cut'].tolist()
        write(OUT, models, {'cuts': cuts})
