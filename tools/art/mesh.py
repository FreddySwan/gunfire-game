"""Triangle soup helpers for Blender (pip install bpy): loads models, builds boxes and tubes, bakes soft shadows and writes one compact file."""
import bpy, bmesh, gzip, json, math, os, struct
import numpy as np
from mathutils import Matrix, Vector, Euler
from mathutils.bvhtree import BVHTree

class Part:
    """Corners of triangles: position, normal, uv, surface, colour, metal. Z points up here; the file has Y up."""
    def __init__(s, p, n, uv, surf, col=(1, 1, 1), metal=0.0, glow=0.0):
        k = len(p); s.p, s.n, s.uv = np.asarray(p, np.float32), np.asarray(n, np.float32), np.asarray(uv, np.float32)
        s.surf = np.asarray(surf) if not isinstance(surf, str) else np.array([surf] * k, dtype='U40')
        s.col = np.broadcast_to(np.asarray(col, np.float32), (k, 3)).copy(); s.metal = np.full(k, metal, np.float32); s.glow = np.full(k, glow, np.float32); s.ao = np.ones(k, np.float32); s.paint = np.zeros(k, np.uint8)
        # Bones that move a corner, and how much each does
        s.j = np.zeros((k, 4), np.uint8); s.w = np.tile(np.array([1, 0, 0, 0], np.float32), (k, 1))
    def at(s, x=0, y=0, z=0, turn=0, tilt=(0, 0), scale=1, col=None):
        m = np.array(Euler((tilt[0], tilt[1], turn)).to_matrix(), np.float32); q = Part.__new__(Part); q.__dict__ = {k: v.copy() for k, v in s.__dict__.items()}
        q.p = (s.p * np.asarray(scale, np.float32)) @ m.T + np.array([x, y, z], np.float32); q.n = s.n @ m.T
        if col is not None: q.col = q.col * np.asarray(col, np.float32)
        return q

def pick(q, keep):
    r = Part.__new__(Part); r.__dict__ = {k: v[keep] for k, v in q.__dict__.items()}; return r
Part.pick = pick

def join(parts):
    q = Part.__new__(Part)
    for k in ('p', 'n', 'uv', 'surf', 'col', 'metal', 'glow', 'ao', 'paint', 'j', 'w'): setattr(q, k, np.concatenate([getattr(a, k) for a in parts]))
    return q

def from_mesh(me, surf, uvmap=None, col=(1, 1, 1), metal=0.0, keep=None):
    me.calc_loop_triangles(); t = [x for x in me.loop_triangles if keep is None or keep(x.material_index)]
    li = np.array([x.loops[:] for x in t]).reshape(-1); vi = np.array([x.vertices[:] for x in t]).reshape(-1)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', no)
    uv = np.zeros(len(me.loops) * 2, np.float32)
    if me.uv_layers: me.uv_layers[0].uv.foreach_get('vector', uv)
    u = uv.reshape(-1, 2)[li].copy(); u[:, 1] = 1 - u[:, 1]
    if uvmap: u = uvmap(u)
    return Part(co.reshape(-1, 3)[vi], no.reshape(-1, 3)[li], u, surf, col, metal)

def wipe(): bpy.ops.wm.read_factory_settings(use_empty=True)

def thin(o, tris, angle=40):
    """Fewer triangles for one object, keeping its outline."""
    bpy.context.view_layer.objects.active = o; n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(angle))

def load(path, tris, surf, tile=None, names=None, mats=None, metal=0.0, turn=0.0, merge=True, center=True, angle=40):
    """A model as one part. `tile` is its place in a shared picture; `names` and `mats` pick objects and materials."""
    wipe(); bpy.ops.import_scene.gltf(filepath=path); obs = [o for o in bpy.data.objects if o.type == 'MESH' and (names is None or names(o.name))]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True); o.data = o.data.copy()
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.parent = None; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    names_ = [m.name for m in o.data.materials]; me = o.data
    if mats:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not mats(names_[f.material_index])], context='FACES'); bm.to_mesh(me); bm.free()
    if merge:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free()
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    thin(o, tris, angle)
    f = None if tile is None else lambda u: np.clip(u % 1.0001, 0.004, 0.996) * 0.5 + np.array([tile % 2, tile // 2]) * 0.5
    q = from_mesh(o.data, surf, f, metal=metal)
    if center: lo, hi = q.p.min(0), q.p.max(0); q.p -= np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]], np.float32)
    return q.at(turn=turn) if turn else q

def boxuv(p, n, size):
    """Lays a surface over a shape from the side each corner faces, in real size. Pictures stand upright on walls."""
    a = np.abs(n); k = np.argmax(a, 1); u = np.where(k == 0, p[:, 1], p[:, 0]); v = np.where(k == 2, p[:, 1], -p[:, 2]); return np.stack([u, v], 1) / size

def shape(bm, surf, size, bevel=0.0, seg=1, col=(1, 1, 1), metal=0.0, angle=35, uv=None, lengthwise=False):
    """A bmesh as a part, with rounded edges."""
    if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.5], offset=bevel, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
    me = bpy.data.meshes.new('x'); bm.normal_update(); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(angle)); q = from_mesh(me, surf, None, col, metal)
    # Pick the side by whole triangles, so that no picture smears across an edge
    fn = np.repeat(np.cross(q.p[1::3] - q.p[::3], q.p[2::3] - q.p[::3]), 3, 0); q.uv = uv(q.p, fn) if uv else boxuv(q.p, fn, size)
    if lengthwise: q.uv = q.uv[:, ::-1].copy()
    bpy.data.meshes.remove(me); return q

def box(w, d, h, surf, size=1.0, bevel=0.0, off=(0, 0), **k):
    """Stands on the floor around the middle."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, h / 2)) @ Matrix.Diagonal((w, d, h, 1))); q = shape(bm, surf, size, bevel, **k); q.uv += np.array(off, np.float32); return q

def tube(r0, r1, h, surf, size=1.0, seg=20, bevel=0.0, caps=True, **k):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r0, radius2=r1, depth=h, matrix=Matrix.Translation((0, 0, h / 2)))
    def uv(p, n):
        a = np.arctan2(p[:, 1], p[:, 0]).reshape(-1, 3); a = np.where(a - a[:, :1] > math.pi, a - 2 * math.pi, np.where(a - a[:, :1] < -math.pi, a + 2 * math.pi, a)).reshape(-1)
        flat = np.abs(n[:, 2]) > 0.7 * np.linalg.norm(n, axis=1); return np.where(flat[:, None], p[:, :2], np.stack([a * max(r0, r1), -p[:, 2]], 1)) / size
    return shape(bm, surf, size, bevel, uv=uv, **k)

SPOTS = np.random.default_rng(5).dirichlet((1, 1, 1), 16).astype(np.float32)

def shade(q, rays=40, reach=1.0, floor=True, low=0.12, others=(), hide=0.0):
    """Light that reaches every corner past the shape itself and the floor."""
    all_ = join([q, *others]) if others else q; v = [Vector(x) for x in all_.p.tolist()]; f = [(i, i + 1, i + 2) for i in range(0, len(v), 3)]
    if floor: k = len(v); v += [Vector(c) for c in ((-9, -9, -0.002), (9, -9, -0.002), (9, 9, -0.002), (-9, 9, -0.002))]; f += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    tree = BVHTree.FromPolygons(v, f, epsilon=0.0); g = np.random.default_rng(3); z = np.sqrt(g.random(rays)); a = (np.arange(rays) * 2.399963) % (2 * math.pi); r = np.sqrt(1 - z * z); D = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
    keys = np.round(np.concatenate([q.p, q.n * 0.5], 1) * 200).astype(np.int64); _, first, inv = np.unique(keys, axis=0, return_index=True, return_inverse=True); out = np.empty(len(first), np.float32)
    for m, i in enumerate(first):
        n = Vector(q.n[i].tolist()).normalized(); o = Vector(q.p[i].tolist()) + n * 0.012; R = np.array(n.to_track_quat('Z', 'Y').to_matrix()); s = 0.0
        for d in (D @ R.T).tolist():
            hit = tree.ray_cast(o, d, reach)[3]; s += 1.0 if hit is None else min(1.0, hit / reach) ** 1.5
        out[m] = s / rays
    raw = out[inv.reshape(-1)]; q.ao = np.clip(low + (1 - low) * raw * 1.12, 0, 1).astype(np.float32)
    if hide:  # What nobody can see is left out
        seen = raw.reshape(-1, 3).max(1) > hide; t = q.p.reshape(-1, 3, 3)
        for i in np.nonzero(~seen)[0]:  # Its corners may be covered while its middle is not
            n = Vector(np.cross(t[i, 1] - t[i, 0], t[i, 2] - t[i, 0]).tolist()).normalized(); R = np.array(n.to_track_quat('Z', 'Y').to_matrix()); W = (D[:10] @ R.T).tolist()
            seen[i] = any(tree.ray_cast(Vector((w @ t[i]).tolist()) + n * 0.012, d, reach)[3] is None for w in SPOTS for d in W)
        q = q.pick(np.repeat(seen, 3))
    return q

def weights(w):
    """Shares of 255 that add up exactly."""
    k = np.round(w / np.maximum(w.sum(1, keepdims=True), 1e-6) * 255).astype(np.int32); k[:, 0] += 255 - k.sum(1); return k

def fewer(q, share, least=10, keep=14, angle=50):
    """The same part with a share of its triangles. Pieces that hang together shrink one by one, and tiny ones go."""
    from mathutils.kdtree import KDTree
    me = bpy.data.meshes.new('f'); me.from_pydata(q.p.tolist(), [], np.arange(len(q.p)).reshape(-1, 3).tolist()); bm = bmesh.new(); bm.from_mesh(me)
    tag = bm.faces.layers.int.new('t'); kinds, ids = {}, [kinds_ for kinds_ in zip(q.surf[::3].tolist(), map(tuple, np.round(q.col[::3], 2).tolist()), q.paint[::3].tolist())]
    bm.faces.ensure_lookup_table()
    for f, k in zip(bm.faces, ids): f[tag] = kinds.setdefault(k, len(kinds))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); seen, groups = set(), []
    for f in bm.faces:
        if f.index in seen: continue
        stack, g = [f], []; seen.add(f.index)
        while stack:
            a = stack.pop(); g.append(a)
            for e in a.edges:
                for b in e.link_faces:
                    if b.index not in seen and b[tag] == f[tag]: seen.add(b.index); stack.append(b)
        groups.append((g[0][tag], [tuple(v.index for v in a.verts) for a in g]))
    co = np.array([v.co[:] for v in bm.verts]); bm.free(); out = []; of = np.repeat([kinds[k] for k in ids], 3)
    for kind, g in groups:
        if len(g) <= keep * (share < .2): continue
        ix = sorted({i for t in g for i in t}); to = {a: b for b, a in enumerate(ix)}; m = bpy.data.meshes.new('g'); m.from_pydata(co[ix].tolist(), [], [[to[i] for i in t] for t in g]); o = bpy.data.objects.new('g', m); bpy.context.scene.collection.objects.link(o)
        thin(o, max(least, int(len(g) * share)), angle); r = from_mesh(m, ''); bpy.data.objects.remove(o)
        if not len(r.p): continue
        # Colour, picture and joints come from the nearest corner of the same kind
        own = np.nonzero(of == kind)[0]
        k = KDTree(len(own)); [k.insert(q.p[i].tolist(), int(i)) for i in own]; k.balance(); k = np.array([k.find(c)[1] for c in r.p.tolist()], int)
        r.surf, r.col, r.uv, r.metal, r.paint, r.glow, r.ao, r.j, r.w = q.surf[k], q.col[k], q.uv[k], q.metal[k], q.paint[k], q.glow[k], q.ao[k], q.j[k], q.w[k]; out.append(r)
    return join(out) if out else q

def index(q, names):
    """Joins equal corners. Returns whole numbers ready to write."""
    p = np.round(q.p[:, [0, 2, 1]] * np.array([1, 1, -1]) * 2000).astype(np.int32); assert np.abs(p).max() < 32767, np.abs(p).max()
    n = np.clip(np.round(q.n[:, [0, 2, 1]] * np.array([1, 1, -1]) * 127), -127, 127).astype(np.int32); lay = np.array([names.setdefault(s, len(names)) for s in q.surf.tolist()], np.int32)
    uv = np.round(q.uv * 2048).astype(np.int32); uv -= (np.repeat(uv.reshape(-1, 3, 2).min(1), 3, 0) // 2048) * 2048 if (uv.max() > 32767 or uv.min() < -32767) else 0
    a = np.concatenate([p, n, uv, lay[:, None], np.round(q.metal * 255).astype(np.int32)[:, None], np.round(q.ao * 63).astype(np.int32)[:, None] * 4, np.round(q.glow * 255).astype(np.int32)[:, None], np.clip(np.round(q.col * 100), 0, 255).astype(np.int32), q.paint.astype(np.int32)[:, None], q.j.astype(np.int32), weights(q.w)], 1)
    u, inv = np.unique(a, axis=0, return_inverse=True); return u, inv.reshape(-1)

def squeeze(V, I):
    """Corners (n rows of bytes) and whole numbers of one model as separate columns of differences, which gzip packs twice as well."""
    c = len(V); u, first = np.unique(I, return_index=True); o = u[np.argsort(first)]; r = np.zeros(c, np.int64); r[o] = np.arange(len(o)); V, I = V[o], r[I]; c = len(o); w = np.ascontiguousarray(V).view('<u2').reshape(c, -1).astype(np.int64)
    d = (np.maximum.accumulate(np.concatenate([[-1], I[:-1]])) + 1 - I).astype(np.int64); cols = [d & 255, d >> 8]
    for k in (0, 1, 2, 5, 6): e = np.diff(w[:, k], prepend=0).astype(np.int16).astype(np.int64); e = np.where(e >= 0, e * 2, -e * 2 - 1); cols += [e & 255, e >> 8]
    for k in (6, 7, 8, 9, *range(14, V.shape[1])): cols.append(np.diff(V[:, k], prepend=np.uint8(0)))
    return c, b''.join(x.astype(np.uint8).tobytes() for x in cols)

def write(path, models, extra=None, skin=False):
    """models: name -> list of parts, finest first. Layout per corner: pos i16x3, normal i8x3, surface u8, uv i16x2, metal, ao, glow, 0, colour u8x3, paint = 24 bytes, and for figures joints u8x4, shares u8x4. See squeeze for the order in the file."""
    names, head, blob = {}, {}, b''
    for name, lods in models.items():
        head[name] = []
        for q in lods:
            u, ix = index(q, names); b = np.zeros(len(u), np.dtype([('p', '<i2', 3), ('n', 'i1', 3), ('s', 'u1'), ('uv', '<i2', 2), ('m', 'u1', 4), ('c', 'u1', 4), ('x', '<u2')] + ([('j', 'u1', 4), ('k', 'u1', 4)] if skin else [])))
            b['p'] = u[:, :3]; b['n'] = u[:, 3:6]; b['uv'] = u[:, 6:8]; b['s'] = u[:, 8]; b['m'][:, 0] = u[:, 9]; b['m'][:, 1] = u[:, 10]; b['m'][:, 2] = u[:, 11]; b['c'] = u[:, 12:16]
            if skin: b['j'] = u[:, 16:20]; b['k'] = u[:, 20:24]
            assert len(u) < 65536; c, raw = squeeze(np.frombuffer(b.tobytes(), np.uint8).reshape(len(u), -1), ix.astype(np.int64)); head[name].append([len(blob), c, len(ix)]); blob += raw
    j = json.dumps({'surfaces': list(names), 'models': head, 'stride': 32 if skin else 24, **(extra or {})}, separators=(',', ':')).encode()
    open(path, 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0)); print(path, round(os.path.getsize(path) / 1024), 'KB', {k: [x[2] // 3 for x in v] for k, v in head.items()})

def proxy(w, d, h, surf, tile, rect):
    """A plain box that shows one piece of a shared picture on every side, for the far view."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, h / 2)) @ Matrix.Diagonal((w, d, h, 1))); q = shape(bm, surf, 1); t = q.p.reshape(-1, 3, 3); fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    u = boxuv(q.p, np.repeat(fn, 3, 0), 1); x0, y0, x1, y1 = rect
    for i in range(0, len(u), 3):
        k = np.argmax(np.abs(fn[i // 3])); W, H = [(d, h), (w, h), (w, d)][k]; a, b = u[i:i + 3, 0] / W + .5, u[i:i + 3, 1] / H + (1 if k != 2 else .5); u[i:i + 3, 0], u[i:i + 3, 1] = x0 + a * (x1 - x0), y0 + b * (y1 - y0)
    q.uv = np.clip(u, .004, .996) * .5 + np.array([tile % 2, tile // 2]) * .5; return q
