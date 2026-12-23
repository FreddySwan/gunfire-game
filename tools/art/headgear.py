"""Everything worn on a head: helmets, hats, headsets, masks and glasses, fitted around one of the exported heads."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mesh import Part, box, tube, shape, join, from_mesh, fewer, thin, boxuv

BLACK, DARK, GREY, GREEN, GOLD = (.022, .022, .023), (.045, .047, .05), (.11, .115, .12), (.075, .085, .05), (.62, .40, .10)
C = Vector((0, -.052, 1.683))  # Middle of a helmet

def dome(rim, r=(.112, .132, .124), surf='cloth', col=(1, 1, 1), paint=0, lip=.006, n=44, m=11, size=.16, metal=0.0, flare=0.0, bump=None, top=0.0, c=C):
    """A cap over the skull. `rim` tells for every direction (0 is the front) how high its edge is."""
    bm = bmesh.new(); rows = []
    for i in range(m + 1):
        row = []
        for k in range(n):
            a = k / n * 2 * math.pi; low = math.asin(max(-.95, min(.95, (rim(a) - c.z) / r[2]))); e = math.pi / 2 - (math.pi / 2 - low) * ((i + .0) / m) if i else math.pi / 2 - .02
            s = 1 + (flare(a) if callable(flare) else flare) * (i / m) ** 6 + (bump(a, e) if bump else 0); row.append(bm.verts.new((c.x + math.sin(a) * math.cos(e) * r[0] * s, c.y - math.cos(a) * math.cos(e) * r[1] * s, c.z + math.sin(e) * r[2] * s + top * max(0, math.sin(e)) ** 4)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], b[k], b[(k + 1) % n], a[(k + 1) % n]))
    bm.faces.new(rows[0][::-1])
    # The edge turns in, so that the shell looks solid
    last = rows[-1]; inner = [bm.verts.new(v.co + (Vector((c.x, c.y, v.co.z)) - v.co).normalized() * lip * 1.6 - Vector((0, 0, lip * .4))) for v in last]; deep = [bm.verts.new(v.co + (Vector((c.x, c.y, v.co.z)) - v.co).normalized() * .004 + Vector((0, 0, .035))) for v in inner]
    for a, b in ((last, inner), (inner, deep)):
        for k in range(n): bm.faces.new((a[k], b[k], b[(k + 1) % n], a[(k + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); q = shape(bm, surf, size, 0, col=col, metal=metal, angle=60); q.paint[:] = paint; return q
def on(a, e, r=(.112, .132, .124), out=0.0, c=C):
    """A place on such a dome, and the way it faces."""
    n = Vector((math.sin(a) * math.cos(e) / r[0], -math.cos(a) * math.cos(e) / r[1], math.sin(e) / r[2])).normalized(); p = Vector((c.x + math.sin(a) * math.cos(e) * r[0], c.y - math.cos(a) * math.cos(e) * r[1], c.z + math.sin(e) * r[2])); return p + n * out, n
def stick(q, p, n, turn=0.0):
    """Puts a part that stands on z = 0 onto a surface."""
    M = (Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(turn, 4, 'Z')); A = np.array(M); r = q.at(); r.p = (q.p @ A[:3, :3].T + A[:3, 3]).astype(np.float32); r.n = (q.n @ A[:3, :3].T).astype(np.float32); return r
def line(points, r, surf='polymer', col=BLACK, n=6, flat=None, size=.2, metal=0.0):
    """A cord, or a strap when `flat` gives its width."""
    P = [Vector(p) for p in points]; bm = bmesh.new(); rows = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized(); out = (p - C); out = (out - t * out.dot(t)).normalized(); s = t.cross(out)
        if flat: rows.append([bm.verts.new(p + s * a * flat / 2 + out * b * r) for a, b in ((-1, 0), (-1, 1), (1, 1), (1, 0))])
        else: rows.append([bm.verts.new(p + (s * math.cos(k / n * 6.2832) + out * math.sin(k / n * 6.2832)) * r) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(len(a)): bm.faces.new((a[k], a[(k + 1) % len(a)], b[(k + 1) % len(a)], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return shape(bm, surf, size, 0, col=col, metal=metal, angle=50)

def build(skins):
    raw = skins[0]; key = np.round(raw[:, :3], 5); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = raw[first, :3]; T = inv.reshape(-1, 3)
    def shell(keep, off, surf, col, paint=0, tris=900, smooth=1, size=.12, uv=None, thick=True, dent=None):
        """A layer over the skin: where `keep` says so, `off` metres away."""
        me = bpy.data.meshes.new('s'); me.from_pydata(V.tolist(), [], T.tolist()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
        for _ in range(smooth): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update(); base = {v: v.co.copy() for v in bm.verts}
        for v in bm.verts: v.co += v.normal * (off(v.co) if callable(off) else off) * (1 + (dent(v.co) if dent else 0))
        if thick:
            for e in [e for e in bm.edges if e.is_boundary]:
                a, b = e.verts; f = e.link_faces[0]; ls = [l for l in f.loops if l.edge == e][0]; a, b = ls.vert, ls.link_loop_next.vert; c1, c0 = bm.verts.new(base[b] - b.normal * .002), bm.verts.new(base[a] - a.normal * .002); bm.faces.new((b, a, c0, c1))
        bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); thin(o, tris, 70); q = from_mesh(me, surf, None, col); fn = np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0); q.uv = boxuv(q.p, fn, size); q.paint[:] = paint; return q
    skull = lambda p: p.z > 1.70 - .055 * min(1, max(0, (p.y + .13) / .10)) or (p.y > -.03 and p.z > 1.60)

    # --- Helmets ---
    side = lambda a: min(1, abs(math.sin(a)) ** 1.5); rear = lambda a: max(0, -math.cos(a))
    high = lambda a: 1.714 - .030 * side(a) - .072 * rear(a) ** 1.2        # Modern: cut free over the ears
    full = lambda a: 1.712 - .068 * side(a) - .060 * rear(a) ** .8         # Older: down over the ears
    def straps(front=1.0): return [line([(s * .088, -.045, 1.70), (s * .088, -.055, 1.64), (s * .074, -.085, 1.585), (s * .045, -.125, 1.556), (0, -.148, 1.549)], .003, 'cordura', DARK, flat=.014) for s in (1, -1)] + [line([(s * .080, .020, 1.65), (s * .083, -.03, 1.615), (s * .074, -.085, 1.588)], .003, 'cordura', DARK, flat=.012) for s in (1, -1)]
    def modern(col=(1, 1, 1), paint=1, metal=0.0, surf='cloth', trim=BLACK, front=True):
        q = [dome(high, col=col, paint=paint, metal=metal, surf=surf, flare=.03, size=.14)]
        for s in (1, -1):
            pts = [on(s * a, .10 - .05 * math.cos(2 * a), out=.002)[0] for a in np.linspace(.85, 2.25, 9)]; q.append(line(pts, .010, 'polymer', trim, flat=.021))
            for a in (1.05, 1.5, 1.95): p, n = on(s * a, .10 - .05 * math.cos(2 * a), out=.010); q.append(stick(tube(.0045, .004, .004, 'steel', .2, 8, col=GREY, metal=.8), p, n))
            p, n = on(s * 1.55, .62, out=-.001); q.append(stick(box(.058, .072, .003, 'cordura', .12, .001, col=DARK), p, n))
        if front:
            p, n = on(0, .42, out=-.002); q += [stick(box(.046, .058, .009, 'polymer', .2, .003, col=trim), p, n), stick(box(.026, .024, .020, 'polymer', .2, .003, col=trim), p + Vector((0, 0, .004)), n)]
        p, n = on(math.pi, .5, out=-.001); q.append(stick(box(.085, .055, .003, 'cordura', .12, .001, col=DARK), p, n)); return q + straps()
    def cups(col=DARK, band=False, mic=True, big=1.0):
        q = []
        for s in (1, -1):
            c = Vector((s * .086, -.030, 1.652)); n = Vector((s, .05, .08)).normalized(); q += [stick(tube(.036 * big, .034 * big, .016, 'leather', .2, 18, .004, col=BLACK).at(scale=(.85, 1.12, 1)), c - n * .004, n), stick(tube(.033 * big, .026 * big, .022, 'polymer', .2, 18, .005, col=col).at(scale=(.85, 1.15, 1)), c + n * .011, n), stick(tube(.007, .006, .008, 'polymer', .2, 8, .001, col=BLACK), c + n * .031 + Vector((0, 0, .012)), n)]
        if band: q += [line([(.094 * math.sin(a), -.032, 1.70 + .095 * math.cos(a)) for a in np.linspace(-1.45, 1.45, 13)], .008, 'leather', BLACK, flat=.026)]
        if mic: q += [line([(.108, -.042, 1.640), (.106, -.085, 1.612), (.085, -.135, 1.590), (.050, -.168, 1.583)], .0028, col=BLACK), stick(tube(.0085, .0075, .022, 'knit', .1, 10, .003, col=BLACK), Vector((.056, -.166, 1.583)), Vector((-1, -.35, 0)))]
        return q
    def goggles(z=1.725, y=-.182, tilt=.32, lens=(.10, .07, .03), frame=BLACK, strap=True, fit=0.0):
        """Ski-type goggles, on the eyes or pushed up."""
        bm = bmesh.new(); q = []
        def ring(w, h, d, off):
            out = []
            for k in range(28):
                a = k / 28 * 2 * math.pi; x = math.copysign(abs(math.cos(a)) ** .65, math.cos(a)) * w; v = math.copysign(abs(math.sin(a)) ** .75, math.sin(a)) * h; v += .012 * math.exp(-(x / .016) ** 2) * (v < 0); out.append(Vector((x, off + 7.5 * x * x, v)))
            return out
        a, b, c = ring(.082, .036, 0, .022), ring(.079, .034, 0, -.004), ring(.071, .027, 0, -.006); R = Matrix.Rotation(tilt, 3, 'X'); O = Vector((0, y, z)); rows = [[bm.verts.new(R @ p + O) for p in r] for r in (a, b, c)]
        for r, s in zip(rows, rows[1:]):
            for k in range(28): bm.faces.new((r[k], r[(k + 1) % 28], s[(k + 1) % 28], s[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); q.append(shape(bm, 'polymer', .2, 0, col=frame, angle=50)); bm = bmesh.new(); vs = [bm.verts.new(R @ p + O) for p in c]; m = bm.verts.new(R @ Vector((0, -.012, 0)) + O)
        for k in range(28): bm.faces.new((vs[k], vs[(k + 1) % 28], m))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); g = shape(bm, 'plain', 1, 0, col=lens, metal=.55, angle=180); g.n *= np.where((g.n[:, 1:2] > 0), -1, 1); q.append(g)
        if strap: q.append(line([Vector((math.sin(a) * (.116 + fit), -.052 - math.cos(a) * (.136 + fit), z + .012 * (1 - math.cos(a)) * .5 - .010 * (a / math.pi) ** 2)) for a in np.linspace(.62, 2 * math.pi - .62, 26)], .003, 'cordura', DARK, flat=.026))
        return q
    H = {}
    H['hat0-warden'] = modern() + cups()
    H['hat0-raider'] = [dome(full, (.114, .136, .124), paint=1, flare=lambda a: .10 * max(0, math.cos(a)) ** 3 + .04)] + [line([on(a, .16 + .05 * math.cos(a), (.114, .136, .124), .001)[0] for a in np.linspace(0, 2 * math.pi, 33)], .003, 'cordura', (.09, .072, .045), flat=.022)] + straps() + goggles(1.748, -.186, .42, (.16, .09, .03), fit=.004)
    H['hat2'] = [dome(full, (.114, .136, .124), 'steel', (.072, .082, .05), flare=lambda a: .10 * max(0, math.cos(a)) ** 3 + .045, metal=.25)] + [line([on(a, .10 + .05 * math.cos(a), (.114, .136, .124), .001)[0] for a in np.linspace(0, 2 * math.pi, 33)], .003, 'cordura', DARK, flat=.020)] + straps()
    # --- Soft hats ---
    band = lambda col, z=1.712, h=.03, surf='leather', paint=0: dome(lambda a: z - .02 * rear(a), (.098, .121, .100), surf, col, paint=paint, m=4)
    H['hat1'] = [dome(lambda a: 1.722 - .025 * rear(a), (.104, .128, .108), 'knit', (.10, .020, .022), bump=lambda a, e: .22 * max(0, math.sin(a + .5)) * max(0, math.cos(e * 1.6)), size=.09), line([(math.sin(a) * .1035, -.052 - math.cos(a) * .1275, 1.722 - .025 * rear(a)) for a in np.linspace(0, 2 * math.pi, 37)], .003, 'leather', BLACK, flat=.012)]
    p, n = on(.42, .45, (.104, .128, .108)); H['hat1'].append(stick(tube(.013, .012, .003, 'steel', .1, 12, .001, col=GOLD, metal=1), p, n))
    def brim(front=.075, width=.092, col=(1, 1, 1), paint=1, z=1.716, surf='cloth', drop=.022):
        bm = bmesh.new(); rows = []
        for i in range(7):
            v = i / 6; rows.append([[bm.verts.new((u * width * (1 - .25 * v ** 3) , -.052 - math.sqrt(max(0, 1 - (u * .80) ** 2)) * .125 - v * front * (1 - .55 * abs(u) ** 2.6), z - v * drop * .55 - .85 * drop * u * u * (.5 + .5 * v) + d)) for u in np.linspace(-1, 1, 13)] for d in (0, -.0035)])
        for a, b in zip(rows, rows[1:]):
            for s in (0, 1):
                for k in range(12): f = (a[s][k], a[s][k + 1], b[s][k + 1], b[s][k]); bm.faces.new(f if s == 0 else f[::-1])
        for k in range(12): bm.faces.new((rows[-1][0][k], rows[-1][0][k + 1], rows[-1][1][k + 1], rows[-1][1][k]))
        for e in (0, 12):
            for a, b in zip(rows, rows[1:]): bm.faces.new((a[0][e], b[0][e], b[1][e], a[1][e]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); q = shape(bm, surf, .16, 0, col=col, angle=50); q.paint[:] = paint; return q
    capped = lambda col=(1, 1, 1), paint=1: [dome(lambda a: 1.712 - .028 * rear(a), (.101, .125, .114), col=col, paint=paint, top=-.004, bump=lambda a, e: .012 * math.cos(6 * a) * math.cos(e)), brim(col=col, paint=paint), stick(tube(.006, .004, .004, 'cloth', .1, 8, .001, col=DARK), Vector((0, -.052, 1.791)), Vector((0, 0, 1)))]
    patch = lambda e=.42: [stick(box(.060, .034, .003, 'cordura', .1, .001, col=DARK), *on(0, e, (.101, .125, .114), .0005))]
    H['hat5'] = capped() + patch(); H['hat4'] = capped(GREEN, 0) + patch() + cups(band=True)
    wide = lambda q: q
    def boonie():
        bm = bmesh.new(); rows = []
        for i in range(6):
            v = i / 5; rows.append([[bm.verts.new((math.sin(a) * (.100 + v * .058), -.052 - math.cos(a) * (.124 + v * .062), 1.712 - .02 * rear(a) - v * .020 - .012 * v * math.cos(2 * a + .4) - .010 * v * math.sin(3 * a) + d)) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)] for d in (0, -.003)])
        for a, b in zip(rows, rows[1:]):
            for s in (0, 1):
                for k in range(40): f = (a[s][k], a[s][(k + 1) % 40], b[s][(k + 1) % 40], b[s][k]); bm.faces.new(f)
        for k in range(40): bm.faces.new((rows[-1][0][k], rows[-1][0][(k + 1) % 40], rows[-1][1][(k + 1) % 40], rows[-1][1][k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); q = shape(bm, 'cloth', .16, 0, angle=60); q.paint[:] = 1; return [q, dome(lambda a: 1.712 - .02 * rear(a), (.103, .127, .114), paint=1, top=-.008), line([(math.sin(a) * .1035, -.052 - math.cos(a) * .1275, 1.724 - .02 * rear(a)) for a in np.linspace(0, 2 * math.pi, 37)], .003, 'cordura', DARK, flat=.018)] + [line([(s * .092, -.05, 1.70), (s * .090, -.07, 1.62), (s * .06, -.10, 1.555), (0, -.115, 1.535)], .0018, 'cordura', DARK) for s in (1, -1)]
    H['hat3'] = boonie()
    H['hat6'] = [shell(lambda p: skull(p) and p.z > 1.655 + .045 * max(0, min(1, (-p.y - .02) / .1)), .009, 'cloth', (.85, .85, .85), 1, 900, 2, dent=lambda p: .25 * math.sin(p.z * 300 + p.x * 60)), stick(box(.032, .018, .016, 'cloth', .1, .006).at(z=-.004), Vector((0, .062, 1.668)), Vector((0, 1, 0)))] + [line([(s * .008, .072, 1.668), (s * .022, .084, 1.64), (s * .030, .080, 1.600), (s * .038, .082, 1.565)], .002, 'cloth', (.8, .8, .8), flat=.026) for s in (1, -1)]
    for q in H['hat6']: q.paint[:] = 1
    # --- From cases ---
    g = np.random.default_rng(6)
    def leaves(n, low, cols, long=.055, wide=.010, r=(.118, .140, .128)):
        out = []
        for _ in range(n):
            a = g.uniform(0, 2 * math.pi); e = g.uniform(low(a), 1.5); p, no = on(a, e, r); d = (Vector((g.normal(), g.normal(), g.normal() - 1.3)) + no * .7).normalized(); l = long * g.uniform(.6, 1.3); s = d.cross(no).normalized() * wide * g.uniform(.6, 1.2); bm = bmesh.new(); vs = [bm.verts.new(x) for x in (p - s * .5, p + s * .5, p + d * l * .55 + no * .010 + s, p + d * l, p + d * l * .55 + no * .010 - s)]
            bm.faces.new(vs); bm.faces.new([bm.verts.new(v.co) for v in vs[::-1]]); out.append(shape(bm, 'cordura', .1, 0, col=np.array(cols[g.integers(len(cols))]) * g.uniform(.7, 1.25)))
        return out
    GR = [(.10, .115, .045), (.075, .09, .035), (.16, .14, .07), (.055, .07, .03)]
    H['hat8'] = [shell(lambda p: p.z < 1.72 and p.y > -.085 or skull(p), .014, 'cordura', GREEN, 0, 700, 3)] + leaves(230, lambda a: -.9 if math.cos(a) < .3 else .42, GR, .07, .011)
    H['hat9'] = [dome(full, (.114, .136, .124), 'steel', (.085, .095, .055), flare=lambda a: .10 * max(0, math.cos(a)) ** 3 + .045, metal=.3)] + straps() + [line([on(a, e, (.114, .136, .124), .0012)[0] for e in np.linspace(.0 if math.cos(a) < .4 else .28, 1.5, 9)], .0011, 'cordura', DARK, 4) for a in np.linspace(0, 2 * math.pi, 22, endpoint=False)] + [line([on(a, e, (.114, .136, .124), .0012)[0] for a in np.linspace(0, 2 * math.pi, 29)], .0011, 'cordura', DARK, 4) for e in (.30, .52, .74, .96, 1.18)] + leaves(38, lambda a: .15, GR, .045, .010)
    nv = []
    for s in (1, -1):
        c = Vector((s * .032, -.262, 1.672)); nv += [stick(tube(.0215, .0195, .085, 'polymer', .2, 18, .003, col=DARK), c, Vector((0, 1, .0))), stick(tube(.0245, .0245, .018, 'polymer', .2, 18, .003, col=BLACK), c + Vector((0, -.006, 0)), Vector((0, 1, 0)))]; l = stick(tube(.019, .019, .002, 'plain', 1, 18, col=(.02, .12, .05), metal=.6), c + Vector((0, -.0075, 0)), Vector((0, 1, 0))); l.glow[:] = .10; nv.append(l)
    nv += [box(.070, .030, .018, 'polymer', .2, .004, col=BLACK).at(0, -.215, 1.688), box(.020, .040, .055, 'polymer', .2, .004, col=BLACK).at(0, -.200, 1.70), box(.026, .030, .022, 'polymer', .2, .003, col=BLACK).at(0, -.188, 1.745)]
    H['hat10'] = modern((.05, .052, .055), 0) + cups(BLACK) + nv
    H['hat11'] = cups(GREEN, True); H['hat14'] = cups((.38, .12, .025), True, False, 1.12)
    H['hat12'] = [dome(lambda a: 1.716 - .02 * rear(a), (.100, .123, .160), 'cloth', (.75, .75, .75), paint=2, m=5), dome(lambda a: 1.756 + .012 * math.cos(a), (.138, .160, .036), 'cloth', (1, 1, 1), paint=2, lip=.004, c=Vector((0, -.058, 1.768)), m=8, bump=lambda a, e: .05 * math.cos(a)), brim(.052, .088, BLACK, 0, 1.715, 'leather', .040), line([(math.sin(a) * .1005, -.052 - math.cos(a) * .1235, 1.722 - .02 * rear(a)) for a in np.linspace(0, 2 * math.pi, 37)], .0025, 'leather', BLACK, flat=.020), stick(tube(.016, .013, .004, 'steel', .1, 14, .001, col=GOLD, metal=1), Vector((0, -.205, 1.756)), Vector((0, -1, .35))), line([(math.sin(a) * .1035, -.052 - math.cos(a) * .1275, 1.722) for a in np.linspace(-1.1, 1.1, 15)], .003, 'steel', GOLD, metal=1)]
    H['hat13'] = modern(GOLD, 0, 1.0, 'steel') + cups(BLACK)
    def visor():
        bm = bmesh.new(); r = (.124, .150, .134); rows = [[bm.verts.new(on(a, e, r)[0]) for a in np.linspace(-1.25, 1.25, 19)] for e in np.linspace(-.24, .42, 6)]
        for x, y in zip(rows, rows[1:]):
            for k in range(18): bm.faces.new((x[k], x[k + 1], y[k + 1], y[k]))
        q = shape(bm, 'plain', 1, 0, col=(.03, .035, .045), metal=.8, angle=180); q.n *= np.where((q.n * (q.p - np.array(C[:]))).sum(1, keepdims=True) < 0, -1, 1); return q
    pilot = lambda a: 1.722 - .125 * side(a) ** .7 - .11 * rear(a) ** .7
    H['hat15'] = [dome(pilot, (.118, .138, .132), 'polymer', (.52, .52, .49), n=52, m=14, size=.3), visor()] + [stick(tube(.040, .036, .014, 'polymer', .2, 20, .004, col=GREY), Vector((s * .108, -.035, 1.655)), Vector((s, 0, 0))) for s in (1, -1)] + [line([(0, -.052 - math.cos(a) * .140, 1.683 + math.sin(a) * .134) for a in np.linspace(.35, 2.4, 15)], .003, 'cordura', (.35, .05, .03), flat=.020)] + straps()
    glow = [line([on(s * a, .30 - .10 * math.cos(2 * a), out=.002)[0] for a in np.linspace(.6, 2.4, 11)], .003, 'plain', (.10, .75, 1.0), flat=.006) for s in (1, -1)] + [line([on(0, e, out=.002)[0] for e in np.linspace(.72, 1.5, 7)], .003, 'plain', (.10, .75, 1.0), flat=.006)]
    for q in glow: q.glow[:] = .33
    H['hat16'] = modern((.025, .026, .030), 0, .4, 'polymer') + cups(BLACK) + glow

    # --- Faces ---
    eyehole = lambda p, w=.056, lo=1.655, hi=1.694: abs(p.x) < w and lo < p.z < hi and p.y < -.10
    SCARF = (.36, .285, .17)
    def folds(p): return .55 * math.sin(p.z * 330 + math.sin(p.x * 40) * 1.6) + .25 * math.sin(p.x * 160 + p.z * 90)
    scarf = [shell(lambda p: p.z < 1.654 - .012 * abs(p.x) / .08 + .010 * (abs(p.x) < .02), lambda p: .009 + .010 * max(0, min(1, (1.60 - p.z) / .05)), 'cordura', SCARF, 0, 1500, 5, .07, dent=folds)]
    for i, (z, r, t) in enumerate(((1.512, .100, .021), (1.538, .092, .019), (1.560, .082, .015))):
        scarf.append(line([(math.sin(a) * (r + .004 * math.sin(5 * a + i)), -.030 - math.cos(a) * (r * 1.05 + .004 * math.cos(4 * a)), z + .006 * math.sin(3 * a + i * 2) + .010 * math.cos(a) * (-1)) for a in np.linspace(0, 2 * math.pi, 30)], t, 'cordura', np.array(SCARF) * (.85 + .1 * i), 9, size=.07))
    scarf += [line([(-.035, -.135, 1.525), (-.045, -.165, 1.48), (-.030, -.188, 1.44), (-.022, -.198, 1.405)], .010, 'cordura', SCARF, flat=.075, size=.07)]
    H['face0-raider'] = scarf
    def glasses(lens, frame, metal=.75):
        q = []
        for s in (1, -1):
            bm = bmesh.new(); pts = []
            for k in range(20): a = k / 20 * 2 * math.pi; x = .032 + math.copysign(abs(math.cos(a)) ** .75, math.cos(a)) * .029; z = math.copysign(abs(math.sin(a)) ** .8, math.sin(a)) * .021 * (1 - .18 * (x - .03) / .03); pts.append(Vector((s * x, -.1635 + 9 * x * x, 1.668 + z)))
            mid = bm.verts.new((s * .032, -.1575, 1.668)); vs = [bm.verts.new(p) for p in pts]
            for k in range(20): bm.faces.new((mid, vs[k], vs[(k + 1) % 20]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); g_ = shape(bm, 'plain', 1, 0, col=lens, metal=metal, angle=180); g_.n *= np.where(g_.n[:, 1:2] > 0, -1, 1); q.append(g_); q.append(line(pts + pts[:1], .0022, 'polymer' if frame != GOLD else 'steel', frame, 5, metal=0 if frame != GOLD else 1)); q.append(line([(s * .060, -.132, 1.674), (s * .078, -.10, 1.674), (s * .086, -.045, 1.668), (s * .084, -.02, 1.655)], .0022, 'polymer' if frame != GOLD else 'steel', frame, 5, metal=0 if frame != GOLD else 1))
        q.append(line([(-.006, -.164, 1.675), (0, -.167, 1.677), (.006, -.164, 1.675)], .0025, 'polymer' if frame != GOLD else 'steel', frame, 5, metal=0 if frame != GOLD else 1)); return q
    H['face1'] = glasses((.02, .022, .025), BLACK); H['face8'] = glasses((.35, .18, .03), GOLD, .9)
    H['face2'] = [shell(lambda p: (p.x - .030) ** 2 / .024 ** 2 + (p.z - 1.669) ** 2 / .019 ** 2 < 1 and p.y < -.09, .006, 'leather', BLACK, 0, 220, 4), line([(.045, -.146, 1.682), (.078, -.10, 1.705), (.090, -.03, 1.712), (.060, .045, 1.70), (0, .066, 1.69), (-.060, .045, 1.70), (-.088, -.03, 1.712), (-.075, -.10, 1.712), (-.03, -.150, 1.705), (.020, -.158, 1.690)], .0016, 'leather', BLACK, flat=.007)]
    paint = lambda c, f: shell(lambda p: p.y < -.07 and not eyehole(p, .05, 1.660, 1.682) and f(p), .0010, 'leather', c, 0, 700, 0, thick=False)
    H['face3'] = [paint((.055, .065, .035), lambda p: math.sin(p.z * 120 + p.x * 70 + math.sin(p.x * 90)) > .25), paint((.025, .028, .020), lambda p: math.sin(p.z * 120 + p.x * 70 + math.sin(p.x * 90)) < -.45)]
    H['face4'] = [shell(lambda p: abs(p.x) < .034 and 1.594 - abs(p.x) * .25 < p.z < 1.608 - abs(p.x) * .28 and p.y < -.12, lambda p: .0055 * (1 - (abs(p.x) / .038) ** 2) + .001, 'knit', (.035, .022, .014), 0, 260, 1, .03)]
    H['face5'] = [shell(lambda p: not eyehole(p), .0085, 'knit', (.030, .031, .034), 0, 1700, 2, .085)]
    rubber = [shell(lambda p: p.y < -.045 and p.z < 1.715 and p.z > 1.548, lambda p: .012, 'leather', (.040, .044, .036), 0, 900, 8, .25)]
    for s in (1, -1):
        c = Vector((s * .034, -.163, 1.668)); n = Vector((s * .30, -1, .02)).normalized(); rubber += [stick(tube(.031, .029, .012, 'polymer', .2, 22, .003, col=BLACK), c - n * .004, n)]; l = stick(tube(.0245, .0245, .001, 'plain', 1, 22, col=(.10, .115, .10), metal=.7), c + n * .0082, n); rubber.append(l)
        rubber += [line([(s * .078, -.075, z), (s * .092, -.03, z + .004), (s * .07, .04, z + .012), (0, .070, z + .014)], .0025, 'leather', BLACK, flat=.016) for z in (1.700, 1.625)]
    rubber += [stick(tube(.034, .030, .030, 'polymer', .2, 22, .004, col=BLACK), Vector((0, -.150, 1.590)), Vector((0, -1, -.35))), stick(tube(.043, .043, .046, 'steel', .2, 24, .004, col=(.09, .10, .065), metal=.3), Vector((-.045, -.150, 1.580)), Vector((-.75, -1, -.35)))] + [stick(tube(.0445, .0445, .003, 'steel', .2, 24, .001, col=GREY, metal=.5), Vector((-.045, -.150, 1.580)) + Vector((-.75, -1, -.35)).normalized() * d, Vector((-.75, -1, -.35))) for d in (.010, .030)]
    H['face7'] = rubber
    hard = [shell(lambda p: p.y < -.055 and 1.555 < p.z < 1.735 and not eyehole(p, .060, 1.658, 1.684), .013, 'polymer', (.030, .031, .034), 0, 1100, 9, .25)]; vis = shell(lambda p: eyehole(p, .066, 1.652, 1.690), .009, 'plain', (1.0, .13, .04), 0, 200, 9, thick=False); vis.glow[:] = .16
    hard += [vis] + [line([(s * .075, -.10, z), (s * .092, -.03, z + .004), (s * .065, .045, z + .010), (0, .070, z + .012)], .003, 'cordura', DARK, flat=.020) for s in (1, -1) for z in (1.700, 1.615)] + [stick(tube(.017, .015, .008, 'polymer', .2, 14, .002, col=BLACK), Vector((s * .030, -.160, 1.592)), Vector((s * .45, -1, -.1))) for s in (1, -1)]
    H['face9'] = hard
    # The numbers of faces from cases follow the free ones
    out = {}
    for k, parts in H.items():
        q = join(parts); out[k] = [q, fewer(q, .38), fewer(q, .11)]; print(k, [len(x.p) // 3 for x in out[k]], flush=True)
    return out
