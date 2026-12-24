"""Builds both soldiers: simulated clothes (cloth.py) with body armour, pouches, boots and gloves on top, tied to 22 joints.
Run: python soldier.py <warden.glb> <warden.npz> <raider.glb> <raider.npz> <heads.npz> <out.gz>"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mesh import Part, box, tube, shape, join, shade, write, from_mesh, thin, fewer
import headgear

JOINTS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [s + n for s in ('Left', 'Right') for n in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
J = {n: i for i, n in enumerate(JOINTS)}
def joint(n):
    if n in J: return J[n]
    if 'Hand' in n: return J[n[:n.index('Hand') + 4]]
    return {'WeaponR': J['RightHand'], 'LeftToe_End': J['LeftToeBase'], 'RightToe_End': J['RightToeBase']}.get(n, J['Head'])
def tie(q, *names, w=None):
    """Hangs a part on one joint, or on a few with given shares."""
    q.j[:] = 0; q.w[:] = 0
    for k, n in enumerate(names): q.j[:, k] = J[n]; q.w[:, k] = 1 if w is None else w[k]
    return q
def four(W, at):
    """The four strongest joints of every corner."""
    o = np.argsort(-W, 1)[:, :4]; v = np.take_along_axis(W, o, 1); v[v < .02] = 0; return o[at].astype(np.uint8), v[at]

def warp(q, f):
    """Moves a part through a function of space and turns its normals along."""
    p = q.p.astype(np.float64); e = 1e-3; X = [(f(p + e * a) - f(p - e * a)) / (2 * e) for a in np.eye(3)]; n = q.n
    N = np.cross(X[1], X[2]) * n[:, :1] + np.cross(X[2], X[0]) * n[:, 1:2] + np.cross(X[0], X[1]) * n[:, 2:3]; N *= np.sign(np.einsum('ij,ij->i', np.cross(X[0], X[1]), X[2]))[:, None]
    q.p = f(p).astype(np.float32); q.n = (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype(np.float32); return q

class Around:
    """Distance of the clothes from an upright line, seen from outside: things worn around the body follow it."""
    def __init__(s, tree, mid, z0, z1, soft=(2.0, 3.0), far=.4):
        s.mid, s.z0, s.z1 = mid, z0, z1; s.A, s.Z = 96, max(4, int((z1 - z0) / .012)); r = np.zeros((s.Z, s.A))
        for i in range(s.Z):
            z = z0 + (z1 - z0) * i / (s.Z - 1); c = mid(z)
            for k in range(s.A):
                a = k / s.A * 2 * math.pi; d = Vector((math.sin(a), -math.cos(a), 0)); h = tree.ray_cast(Vector((c[0], c[1], z)) + d * far, -d, far); r[i, k] = np.nan if h[0] is None else far - h[3]
        for i in range(s.Z): bad = np.isnan(r[i]); r[i, bad] = np.interp(np.nonzero(bad)[0], np.nonzero(~bad)[0], r[i, ~bad], period=s.A) if (~bad).any() else .1
        import cv2; big = np.concatenate([r, r, r], 1); s.r = cv2.GaussianBlur(big.astype(np.float32), (0, 0), sigmaX=soft[1], sigmaY=soft[0], borderType=cv2.BORDER_REPLICATE)[:, s.A:2 * s.A]
    def at(s, a, z):
        k = (a / (2 * math.pi) * s.A) % s.A; i = np.clip((z - s.z0) / (s.z1 - s.z0) * (s.Z - 1), 0, s.Z - 1.001); k0, i0 = k.astype(int), i.astype(int); u, v = k - k0, i - i0; R = s.r
        return (R[i0, k0 % s.A] * (1 - u) + R[i0, (k0 + 1) % s.A] * u) * (1 - v) + (R[i0 + 1, k0 % s.A] * (1 - u) + R[i0 + 1, (k0 + 1) % s.A] * u) * v
    def put(s, q, turn, z=0.0, lift=0.0, flat=0.0):
        """Local x runs around, -y points out, z up. `turn` 0 is the front, a quarter is the left side. `flat` keeps boxes straight."""
        c0 = s.mid(z + s.z0 * 0); R = float(s.at(np.array([turn]), np.array([z if z else (s.z0 + s.z1) / 2]))[0])
        def f(p):
            a = turn + p[:, 0] / R; zz = p[:, 2] + z; m = np.array([s.mid(q) for q in zz]); r = s.at(a, zz) * (1 - flat) + flat * R / np.maximum(np.cos(p[:, 0] / R), .5) + lift - p[:, 1]
            return np.stack([m[:, 0] + np.sin(a) * r, m[:, 1] - np.cos(a) * r, zz], 1)
        return warp(q, f)

def cut(w, d, h, n=6, m=6, **k):
    """A box with rows of corners, so that it can bend."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, h / 2)) @ Matrix.Diagonal((w, d, h, 1)))
    for axis, c, size in ((0, n, w), (2, m, h)):
        for i in range(1, c): p = [0, 0, 0]; p[axis] = size * (i / c - (.5 if axis == 0 else 0)); v = [0, 0, 0]; v[axis] = 1; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=v)
    return shape(bm, k.pop('surf', 'cordura'), k.pop('size', .22), k.pop('bevel', .006), k.pop('seg', 2), **k)

def ribbon(points, width, thick, surf='cordura', col=(1, 1, 1), side=None, size=.22):
    """A strap along points. `side` tells which way its width runs."""
    P = [Vector(p) for p in points]; bm = bmesh.new(); rows = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); s = Vector(side if side is None or not callable(side) else side(i)).normalized() if side is not None else t.cross(Vector((0, -1, 0))).normalized(); s = (s - t * s.dot(t)).normalized(); n = s.cross(t).normalized()
        rows.append([bm.verts.new(p + s * a * width / 2 + n * b * thick / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for a, b in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return shape(bm, surf, size, min(thick * .3, .002), col=col)

def pouch(w, h, d, col, flap=True, strap=True, detail=True):
    q = [cut(w, d, h, 2, 2, bevel=min(.008, d * .25), col=col).at(y=-d / 2)]
    if flap: q.append(cut(w * 1.05, d * 1.08, h * .34, 2, 1, bevel=min(.006, d * .2), col=np.array(col) * .92).at(y=-d * .53, z=h * .70))
    if strap and detail: q.append(box(w * .24, .004, h * .52, 'cordura', .1, .001, col=np.array(col) * .7).at(y=-d * 1.085, z=h * .34)); q.append(box(w * .3, .005, .012, 'polymer', .2, .002, col=(.12, .12, .12)).at(y=-d * 1.10, z=h * .48))
    return join(q)

def magazine(w, h, d, col=(.13, .13, .13)): return join([box(w, d, h, 'polymer', .2, .003, col=col)] + [box(w * 1.04, d * 1.04, .004, 'polymer', .2, .001, col=np.array(col) * .8).at(z=h * (.2 + .22 * i)) for i in range(4)])

STYLE = {
    'warden': dict(gear=(0.075, 0.083, 0.087), dark=(0.045, 0.050, 0.052), pouch=(0.095, 0.102, 0.107), boot=(0.037, 0.036, 0.035), glove=(0.065, 0.068, 0.070), pad=(0.035, 0.037, 0.040), pack=(0.085, 0.092, 0.100)),
    'raider': dict(gear=(0.120, 0.098, 0.060), dark=(0.065, 0.050, 0.030), pouch=(0.150, 0.122, 0.077), boot=(0.105, 0.068, 0.037), glove=(0.100, 0.072, 0.043), pad=(0.080, 0.065, 0.043), pack=(0.110, 0.102, 0.062)),
}

def build(role, glb, npz):
    S = STYLE[role]; Z = np.load(npz); groups = [str(g) for g in Z['groups']]; raider = role == 'raider'
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glb)
    src = next(o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); names = [m.name for m in src.data.materials]
    rest = {b.name: arm.matrix_world @ b.matrix_local for b in arm.data.bones}; at = {n: rest[n].to_translation() for n in rest}
    order = [g.name for g in src.vertex_groups]; to = np.zeros((len(groups), 22), np.float32)
    for i, g in enumerate(groups): to[i, joint(g)] = 1

    # --- Clothes ---
    hi = {}
    for n in ('pants', 'top'):
        p, t, w = Z[n + '_p'], Z[n + '_t'], Z[n + '_w'] @ to
        if n == 'top':  # The arms of the exported body are those of a wrestler
            for side in ('Left', 'Right'):
                for a, b, k in (('Arm', 'ForeArm', .17), ('ForeArm', 'Hand', .10)):
                    A, D = np.array(at[side + a][:]), np.array((at[side + b] - at[side + a])[:]); D /= np.linalg.norm(D); v = p - A; axis = A + np.outer(v @ D, D); share = np.clip(w[:, J[side + a]] + (w[:, J[side + 'Shoulder']] * .5 if a == 'Arm' else 0), 0, 1); p = (p + (axis - p) * (k * share)[:, None]).astype(np.float32)
        me = bpy.data.meshes.new(n); me.from_pydata(p.tolist(), [], t.tolist()); me.update(); no = np.array([v.normal[:] for v in me.vertices], np.float32)
        kd = KDTree(len(p)); [kd.insert(q, i) for i, q in enumerate(p.tolist())]; kd.balance(); hi[n] = (p, t, w, me, no, kd, BVHTree.FromPolygons(p.tolist(), t.tolist()))
    torso = BVHTree.FromPolygons(hi['top'][0].tolist(), [t for t in hi['top'][1].tolist() if np.abs(hi['top'][0][t, 0]).max() < .235 or hi['top'][0][t, 2].min() < 1.2 and np.abs(hi['top'][0][t, 0]).max() < .24])
    pants = hi['pants'][6]

    def clothes(tris, lod):
        out = []
        for n, share, paint in (('top', .5, 1), ('pants', .5, 2)):
            p, t, w, me, no, kd, _ = hi[n]; m = me.copy(); o = bpy.data.objects.new('c', m); bpy.context.scene.collection.objects.link(o); bm = bmesh.new(); bm.from_mesh(m)
            # Tucked in where nobody sees it
            gone = [v for v in bm.verts if (v.co.z < 1.065 if n == 'top' and not raider else v.co.z < 1.0 if n == 'top' else v.co.z > 1.1)]; bmesh.ops.delete(bm, geom=gone, context='VERTS'); bm.to_mesh(m); bm.free()
            thin(o, int(tris * share), 180); q = from_mesh(m, 'cloth'); near = np.array([kd.find(c)[1] for c in q.p.tolist()]); q.n = no[near] if lod < 2 else q.n; q.j, q.w = four(w, near); q.paint[:] = paint
            fn = np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0); from mesh import boxuv; q.uv = boxuv(q.p, fn, .16); out.append(q); bpy.data.objects.remove(o)
        return out

    # --- Armour ---
    z = np.linspace(1.12, 1.46, 14); x = np.linspace(-.13, .13, 9)
    def face(sign):
        """A smooth sheet just outside the chest or the back: y as a function of x and height."""
        pts = []
        for zz in z:
            for xx in x:
                h = torso.ray_cast(Vector((xx, sign * .6, zz)), Vector((0, -sign, 0)), .7)
                if h[0] is not None: pts.append((xx, zz, sign * h[0].y))
        q = np.array(pts); A = np.stack([np.ones(len(q)), q[:, 0] ** 2, q[:, 1] - 1.3, (q[:, 1] - 1.3) ** 2], 1); c, *_ = np.linalg.lstsq(A, q[:, 2], rcond=None); c[0] += max(0, np.percentile(q[:, 2] - A @ c, 90)); c[1] = min(c[1], -.9)
        return lambda xx, zz: sign * (c[0] + c[1] * xx ** 2 + c[2] * (zz - 1.3) + c[3] * (zz - 1.3) ** 2)
    F, B = face(-1), face(1)
    def front(q, x=0.0, z=0.0, lift=0.0): return warp(q, lambda p: np.stack([p[:, 0] + x, F(p[:, 0] + x, p[:, 2] + z) + p[:, 1] - lift, p[:, 2] + z], 1))
    def back(q, x=0.0, z=0.0, lift=0.0): return warp(q, lambda p: np.stack([-(p[:, 0] + x), B(p[:, 0] + x, p[:, 2] + z) - p[:, 1] + lift, p[:, 2] + z], 1))
    core = lambda q, a='Spine2', b='Spine1': tie(q, a, b, w=(.65, .35))
    body = Around(torso, lambda zz: (0, -.02), 1.02, 1.42); waist = Around(BVHTree.FromPolygons(hi['pants'][0].tolist(), hi['pants'][1].tolist()), lambda zz: (0, -.02), .98, 1.09)
    def limb(a, b, tree):
        pa, pb = at[a], at[b]; return lambda zz: tuple((pa + (pb - pa) * ((zz - pa.z) / (pb.z - pa.z)))[:2])

    def armour(d):
        fine = d == 0; q = []; T = .032
        def plate(w, h, put, z0):
            p = cut(w, T, h, 8 if fine else 3, 8 if fine else 3, bevel=.011, seg=3 if fine else 1, col=S['gear'], size=.16).at(y=-T / 2 + .008); top = p.p[:, 2] / h
            p.p[:, 0] *= 1 - .30 * np.clip((top - .68) / .32, 0, 1) ** 1.2; return put(p, z=z0)
        q.append(core(plate(.292, .335 if not raider else .30, front, 1.125 if not raider else 1.15))); q.append(core(plate(.292, .36, back, 1.115)))
        # Rows of webbing
        if fine:
            for r in range(7):
                zz = 1.145 + r * .036
                for put in (front, back):
                    if put is front and zz < 1.27: continue
                    q.append(core(put(cut(.262 if zz < 1.33 else .23, .0035, .023, 6, 1, bevel=.0012, seg=1, col=np.array(S['gear']) * 1.18, size=.12), z=zz, lift=T - .008)))
        # Sides
        for s in (1, -1):
            q.append(tie(body.put(cut(.25, .014, .135, 8 if fine else 4, 3 if fine else 1, bevel=.005, seg=1, col=S['dark']), s * math.pi / 2, 1.12, .012), 'Spine1', 'Spine', w=(.7, .3)))
            if fine:
                for r in range(3): q.append(tie(body.put(cut(.225, .0035, .023, 8, 1, bevel=.0012, seg=1, col=np.array(S['gear']) * 1.1, size=.12), s * math.pi / 2, 1.13 + r * .04, .0195), 'Spine1', 'Spine', w=(.7, .3)))
            # Over the shoulder, from the front plate to the back one
            pts = []
            for k in range(13 if fine else 7):
                a = k / (12 if fine else 6); y0, y1 = F(np.array([s * .088]), np.array([1.42]))[0] - .012, B(np.array([s * .088]), np.array([1.43]))[0] + .012; y = y0 + (y1 - y0) * a; h = torso.ray_cast(Vector((s * .095, y, 1.8)), Vector((0, 0, -1)), 1); top = 1.40 if h[0] is None else h[0].z + .014
                lim = 1.40 + .19 * math.sin(math.pi * min(1, max(0, a))) ** .55; pts.append((s * (.088 + .012 * math.sin(math.pi * a)), y, min(top, lim) if 0 < a < 1 else 1.42))
            q.append(tie(ribbon(pts, .058, .017, col=S['gear'], side=(1, 0, 0)), 'Spine2', 'LeftShoulder' if s > 0 else 'RightShoulder', w=(.75, .25)))
        # Magazines in front
        L = T - .006
        if raider:
            for k in range(4):
                xx = (k - 1.5) * .070; p = pouch(.064, .15, .040, S['pouch'], detail=fine); p.p[:, 0] += .10 * (p.p[:, 2] - .07) * 0; q.append(core(front(p, xx, 1.105, L), 'Spine1', 'Spine2'))
            q.append(core(front(pouch(.12, .085, .03, S['dark'], detail=fine), .05, 1.31, L))); q.append(core(front(tube(.021, .021, .115, 'polymer', .2, 10 if fine else 6, .003, col=(.23, .24, .14)).at(y=-.022), -.075, 1.30, L)))
            q.append(core(front(join([box(.03, .016, .12, 'leather', .2, .004, col=(.10, .07, .045)), box(.02, .014, .085, 'polymer', .2, .004, col=(.05, .05, .05)).at(z=.12)]), -.115, 1.27, L)))
        else:
            for k in range(3):
                xx = (k - 1) * .084; q.append(core(front(pouch(.078, .12, .036, S['pouch'], flap=False, strap=False, detail=fine), xx, 1.115, L), 'Spine1', 'Spine2'))
                for i in range(2 if fine else 1): q.append(core(front(magazine(.060, .075, .014).at(y=-.010 - i * .016, z=.075), xx, 1.115, L), 'Spine1', 'Spine2'))
                if fine: q.append(core(front(join([box(.010, .004, .10, 'polymer', .1, .001, col=(.05, .05, .05)).at(y=-.037, z=.055), box(.03, .006, .012, 'polymer', .1, .002, col=(.05, .05, .05)).at(y=-.030, z=.150)]), xx, 1.115, L), 'Spine1', 'Spine2'))
            q.append(core(front(pouch(.135, .075, .022, S['pouch'], strap=False, detail=fine), -.03, 1.325, L)))
        # Badge of the side on chest and back: chevrons up for Raiders, down for Wardens
        for put, wd, zz, lift, xx in ((front, .085, 1.355, L + (.022 if not raider else .030), -.03 if not raider else .05), (back, .13, 1.40, L, 0)):
            q.append(core(put(cut(wd, .003, wd * .42, 3, 1, bevel=.001, seg=1, col=(.05, .05, .05), size=.1), xx, zz, lift + .001)))
            for i in range(2):
                for s in (1, -1): q.append(core(put(box(wd * .30, .003, wd * .075, 'cordura', .1, 0, col=(.95, .55, .10)).at(x=s * wd * .13, z=wd * (.13 + .15 * i), tilt=(0, s * (.5 if raider else -.5))), xx, zz, lift + .003)))
        # Radio with its aerial on the left shoulder
        xx, zz = .105, 1.27 if not raider else 1.33; r = [pouch(.058, .10, .032, S['dark'], flap=False, strap=False), box(.048, .026, .05, 'polymer', .2, .004, col=(.06, .06, .06)).at(y=-.017, z=.095), tube(.0045, .0035, .17, 'polymer', .2, 6, col=(.05, .05, .05)).at(x=.014, y=-.015, z=.145)]
        if fine: r += [tube(.007, .007, .014, 'polymer', .2, 8, .001, col=(.05, .05, .05)).at(x=-.012, y=-.014, z=.145)]
        q.append(core(front(join(r), xx, zz, L)))
        if fine: a = F(np.array([.1]), np.array([1.40]))[0] - .05; q.append(core(ribbon([(.098, a, 1.415), (.09, a - .006, 1.45), (.07, a + .01, 1.485), (.055, a + .045, 1.52), (.06, a + .085, 1.555)], .006, .006, 'polymer', (.05, .05, .05))))
        # Pack
        if raider:
            q.append(core(back(join([cut(.27, .10, .31, 4, 4, bevel=.028, seg=3 if fine else 1, col=S['pack']).at(y=-.05), cut(.275, .108, .10, 4, 1, bevel=.024, seg=3 if fine else 1, col=np.array(S['pack']) * .85).at(y=-.054, z=.235), pouch(.17, .13, .04, S['pack'], detail=fine).at(y=-.095, z=.03)]), 0, 1.10, L - .01)))
            q.append(core(back(join([tube(.055, .055, .32, 'cloth', .2, 14 if fine else 8, .008, col=(.36, .31, .21)).at(tilt=(0, math.pi / 2), x=-.16, y=-.062, z=.375)] + ([box(.022, .118, .118, 'cordura', .1, .003, col=S['dark']).at(x=s * .09, y=-.062, z=.316) for s in (1, -1)] if fine else [])), 0, 1.10, L - .01)))
        else:
            q.append(core(back(join([cut(.225, .065, .27, 4, 4, bevel=.022, seg=3 if fine else 1, col=S['pack']).at(y=-.033), pouch(.16, .11, .035, S['pouch'], detail=fine).at(y=-.060, z=.025)]), 0, 1.125, L - .004)))
            if fine: b = B(np.array([.05]), np.array([1.40]))[0]; q.append(core(ribbon([(-.05, b + .075, 1.38), (-.075, b + .06, 1.45), (-.10, b + .0, 1.505), (-.108, -.06, 1.515), (-.105, F(np.array([.1]), np.array([1.42]))[0] - .02, 1.45), (-.10, F(np.array([.1]), np.array([1.36]))[0] - .045, 1.36)], .011, .011, 'polymer', (.05, .055, .06))))
        # Belt with whatever hangs on it
        q.append(tie(waist.put(cut(1.04, .008, .045, 40 if fine else 14, 1, bevel=.002, seg=1, col=S['dark']), 0, 1.028, .010), 'Hips')); hip = lambda p, turn, zz=.985: q.append(tie(waist.put(p, turn, zz, .014, .8), 'Hips'))
        hip(box(.052, .012, .046, 'steel', .2, .004, metal=.8, col=(.10, .10, .10)), 0, 1.028)
        hip(pouch(.085, .11, .045, S['pouch'], detail=fine), 1.25, .97); hip(pouch(.11, .12, .055, S['pouch'], detail=fine), 2.35, .965); hip(pouch(.10, .13, .05, S['pouch'], detail=fine), -2.45, .955); hip(pouch(.06, .10, .035, S['pouch'], detail=fine), .75, .985)
        if fine: hip(pouch(.045, .085, .03, S['dark'], detail=fine), -.85, .99)
        # Holster on the right thigh
        th = Around(pants, limb('RightUpLeg', 'RightLeg', pants), .60, .92, far=.13); leg = lambda p, turn, zz, lift=.004, flat=.7: q.append(tie(th.put(p, turn, zz, lift, flat), 'RightUpLeg'))
        gun = [box(.034, .062, .155, 'polymer', .2, .008, col=(.06, .06, .06)).at(y=-.030), box(.026, .040, .055, 'polymer', .2, .005, col=(.045, .045, .045)).at(y=-.012, z=.150, tilt=(.25, 0)), box(.075, .008, .13, 'polymer', .2, .004, col=S['dark']).at(y=-.004, z=.02)]
        leg(join(gun), -math.pi / 2 + .05, .735)
        for zz in ((.765, .845) if fine else (.80,)): leg(cut(.60, .004, .028, 22 if fine else 10, 1, bevel=.001, seg=1, col=S['dark']), 0, zz, .005, 0)
        # Knees
        for s, side in ((1, 'Left'), (-1, 'Right')):
            if raider and s < 0: continue
            kn = Around(pants, limb(side + 'UpLeg', side + 'Leg', pants), .43, .66, soft=(3, 4), far=.13)
            def cap(w, h, dp, col, surf):
                p = cut(w, dp, h, 6 if fine else 3, 6 if fine else 3, bevel=dp * .4, seg=2 if fine else 1, col=col, surf=surf).at(y=-dp / 2); u = (p.p[:, 2] / h - .5) * 2; p.p[:, 0] *= 1 - .28 * np.abs(u) ** 2.4; p.p[:, 1] *= 1 - .35 * u ** 2; return p
            for p, zz, l in ((cap(.135, .175, .016, S['dark'], 'cordura'), .455, .002), (cap(.105, .125, .016, S['pad'], 'polymer'), .485, .014)): q.append(tie(kn.put(p, -.12 * s, zz, l), side + 'Leg', side + 'UpLeg', w=(.62, .38)))
            for zz in (.47, .60): q.append(tie(kn.put(cut(.44, .004, .022, 18 if fine else 8, 1, bevel=.001, seg=1, col=S['dark']), 0, zz, .004), side + 'Leg' if zz < .5 else side + 'UpLeg'))
        return q

    # --- Boots: the exported shoes and shafts melted into one shape ---
    def piece(mats, weld=2e-4):
        me = src.data.copy(); o = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index].split('.')[0] not in mats], context='FACES'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld); bm.to_mesh(me); bm.free()
        if me.has_custom_normals: me.attributes.remove(me.attributes['custom_normal'])
        return o
    boot = piece(('Shoes', 'Boot shafts')); bm = bmesh.new(); bm.from_mesh(boot.data); bm.normal_update()
    for v in bm.verts: v.co += v.normal * (.007 if v.co.z > .03 else .003)
    rings = [e for e in bm.edges if e.is_boundary]; bmesh.ops.holes_fill(bm, edges=rings, sides=0); bm.to_mesh(boot.data); bm.free()
    bpy.context.view_layer.objects.active = boot; m = boot.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0055; bpy.ops.object.modifier_apply(modifier='r'); m = boot.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 7; bpy.ops.object.modifier_apply(modifier='s')
    def boots(d):
        fine = d == 0; o = bpy.data.objects.new('b2', boot.data.copy()); bpy.context.scene.collection.objects.link(o); thin(o, [2600, 700, 180][d], 60); q = from_mesh(o.data, 'leather', None, S['boot']); from mesh import boxuv; q.uv = boxuv(q.p, np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0), .35)
        low = np.repeat(q.p.reshape(-1, 3, 3)[:, :, 2].mean(1) < .030, 3); q.surf[low] = 'polymer'; q.col[low] = (.045, .045, .045)
        # Ankle to toes
        s = np.where(q.p[:, 0] > 0, 1, 0); toe = np.clip((-q.p[:, 1] - .075) / .05, 0, 1) * (q.p[:, 2] < .12); up = np.clip((q.p[:, 2] - .10) / .09, 0, 1)
        for side, k in (('Left', 1), ('Right', 0)):
            m = s == k; q.j[m] = [J[side + 'Leg'], J[side + 'Foot'], J[side + 'ToeBase'], 0]; q.w[m] = np.stack([up, (1 - up) * (1 - toe), (1 - up) * toe, 0 * up], 1)[m]
        out = [q]
        if fine:
            t = BVHTree.FromPolygons([v.co[:] for v in boot.data.vertices], [p.vertices[:] for p in boot.data.polygons])
            for side, s in (('Left', 1), ('Right', -1)):
                f = at[side + 'Foot']; toe_ = at[side + 'ToeBase']
                for k in range(8):
                    a = k / 7; c = Vector((f.x + (toe_.x - f.x) * (1 - a) + s * .004 * (1 - a), 0, 0)); zz = .105 + .16 * a; yy = -.135 + .10 * min(1, a * 1.8); pts = []
                    for u in np.linspace(-1, 1, 5):
                        o_ = Vector((c.x + u * .021, yy - .12, zz + .11)); h = t.ray_cast(o_, Vector((0, .8, -.62)).normalized(), .5)
                        if h[0] is not None: pts.append(h[0] + h[1] * .0015)
                    if len(pts) == 5: r = ribbon(pts, .0055, .003, 'cordura', np.array(S['boot']) * .35 + .02, side=(0, -.6, .8)); out.append(tie(r, side + ('Leg' if zz > .15 else 'Foot')))
        return out

    # --- Gloves, closed around the weapon as in the aiming pose ---
    glove = piece(('Gloves',), 1e-5); weights = np.zeros((len(glove.data.vertices), len(order)), np.float32)
    for v in glove.data.vertices:
        for a in v.groups: weights[v.index, a.group] = a.weight
    act = next(a for a in bpy.data.actions if 'aim idle' in a.name.lower()); arm.animation_data_create(); arm.animation_data.action = act
    if hasattr(act, 'slots') and act.slots: arm.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(4); pose = {b.name: arm.matrix_world @ b.matrix for b in arm.pose.bones}; co = np.array([v.co[:] for v in glove.data.vertices], np.float64); co = np.concatenate([co, np.ones((len(co), 1))], 1); new = np.zeros((len(co), 3)); full = weights.sum(1)
    for i, n in enumerate(order):
        if not weights[:, i].any(): continue
        side = 'Left' if n.startswith('Left') else 'Right'; hand = side + 'Hand'
        M = (rest[hand] @ pose[hand].inverted() @ pose[n] @ rest[n].inverted()) if 'Hand' in n else Matrix.Identity(4)
        new += (co @ np.array(M).T)[:, :3] * (weights[:, i] / np.maximum(full, 1e-6))[:, None]
    for v, p in zip(glove.data.vertices, new): v.co = p
    glove.data.update(); wrist = {s: at[s + 'Hand'] for s in ('Left', 'Right')}
    def gloves(tris):
        o = bpy.data.objects.new('g', glove.data.copy()); bpy.context.scene.collection.objects.link(o); thin(o, tris, 180); q = from_mesh(o.data, 'leather', None, S['glove']); from mesh import boxuv; q.uv = boxuv(q.p, np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0), .22)
        for side, s in (('Left', 1), ('Right', -1)):
            m = (q.p[:, 0] * s) > 0; far = np.clip((np.linalg.norm(q.p - np.array(at[side + 'ForeArm'][:]), axis=1) - (wrist[side] - at[side + 'ForeArm']).length + .03) / .05, 0, 1); q.j[m] = [J[side + 'Hand'], J[side + 'ForeArm'], 0, 0]; q.w[m] = np.stack([far, 1 - far, far * 0, far * 0], 1)[m]
        out = [q]
        # Cuff straps, and a watch
        for side, s in (('Left', 1), ('Right', -1)):
            a, b = at[side + 'ForeArm'], wrist[side]; d = (b - a).normalized(); M = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            def on(p, t): p.p = (np.concatenate([p.p, np.ones((len(p.p), 1))], 1) @ np.array(Matrix.Translation(a + (b - a) * t) @ M).T)[:, :3].astype(np.float32); p.n = (p.n @ np.array(M.to_3x3()).T).astype(np.float32); return tie(p, side + 'ForeArm')
            if tris > 1000: out.append(on(tube(.043, .040, .03, 'cordura', .2, 18, .003, col=S['dark']), .90))
        return out

    lods = []
    for d, (c, g) in enumerate(((11000, 3000), (3600, 700), (1300, 260))):
        parts = clothes(c, d) + boots(d) + gloves(g) + (armour(d) if d < 2 else armour(1)); hard = join(parts)
        if d == 2: hard = fewer(hard, .4)
        lods.append(shade(hard, 28 if d == 0 else 16, .35, True, .16)); print(role, d, len(hard.p) // 3, flush=True)
    for q in lods:  # Faces -Z in the game
        q.p[:, :2] *= -1; q.n[:, :2] *= -1
    bones = [[round(-at[n].x, 5), round(at[n].z, 5), round(at[n].y, 5)] for n in JOINTS]
    return lods, bones

if __name__ == '__main__':
    W, w, R, r, heads, out = sys.argv[1:7]; models = {}; bones = {}
    for role, g, n in (('warden', W, w), ('raider', R, r)): models[role], bones[role] = build(role, g, n)
    H = np.load(heads); HEAD = np.array([0, -.0463, 1.6295])
    def piece(k, surf):
        a = H[k]; return Part(a[:, :3], a[:, 3:6], a[:, 6:8], surf, (.80, .76, .74))
    for h in range(6):
        models[f'head{h}'] = []; models[f'hair{h}'] = []
        for d in range(3):
            for name, ks in ((f'head{h}', ('skin', 'eyes')), (f'hair{h}', ('hair',))): models[name].append(shade(join([piece(f'{h}_{k}_{d}', f'head{h}') for k in ks]), 24, .12, False, .3))
    skins = {d: H[f'1_skin_{d}'] for d in range(3)}
    for name, lods in headgear.build(skins).items(): models[name] = [shade(q, 24 if d == 0 else 12, .12, False, .3) for d, q in enumerate(lods)]
    for name, lods in models.items():
        if name in ('warden', 'raider'): continue
        for q in lods: q.p = q.p - HEAD.astype(np.float32); q.p[:, :2] *= -1; q.n[:, :2] *= -1; tie(q, 'Head')
    for name, lods in models.items():
        if name.startswith('head') and name[4:].isdigit():  # The neck bends into the collar
            for q in lods: k = np.clip((-q.p[:, 2] - .0) / .001 * 0 + (-.02 - q.p[:, 2]) / .06, 0, 1); q.j[:, 1] = J['Neck']; q.w[:, 0] = 1 - k; q.w[:, 1] = k
    write(out, models, {'joints': JOINTS, 'bones': bones}, skin=True)
