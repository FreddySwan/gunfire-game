"""Turns the tight clothes of an exported character into real ones: more room, then a cloth simulation that makes the folds.
Run: python cloth.py <character.glb> <out.npz> <seed> <loose 0..1>"""
import bpy
import bmesh, math, sys
import numpy as np
from mathutils import Vector, noise

SRC, OUT, SEED, LOOSE = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC)
src = next(o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups); names = [m.name for m in src.data.materials]
scene = bpy.context.scene; scene.gravity = (0, 0, -9.8)

def garment(mats, name):
    me = src.data.copy(); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] not in mats], context='FACES'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bm.to_mesh(me); bm.free(); return o

def sim(o, room, pins, grow, frames=24):
    """`room` and `pins` are functions of a point: how far the cloth stands off, and how firmly it is held."""
    bpy.context.view_layer.objects.active = o; tight = o.copy(); tight.data = o.data.copy(); scene.collection.objects.link(tight)
    c = tight.modifiers.new('c', 'COLLISION'); tight.collision.thickness_outer = 0.004; tight.collision.cloth_friction = 12
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    me = o.data; bm = bmesh.new(); bm.from_mesh(me)
    for _ in range(2): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update(); out = [(v.co.copy(), v.normal.copy()) for v in bm.verts]
    for v, (p, n) in zip(bm.verts, out):
        k = room(p); q = p * 9 + Vector((SEED * 7.1, 0, 0)); v.co = p + n * (k * (1 + 0.55 * noise.noise(q)) + 0.005)
    bm.to_mesh(me); bm.free(); g = o.vertex_groups.new(name='pin')
    for v in me.vertices: g.add([v.index], pins(out[v.index][0]), 'REPLACE')
    k = o.modifiers.new('k', 'CLOTH'); s = k.settings; s.quality = 5; s.mass = 0.25; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 4; s.bending_stiffness = 0.6; s.air_damping = 2; s.tension_damping = s.compression_damping = 12
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = s.shrink_max = -grow; k.collision_settings.distance_min = 0.005; k.collision_settings.collision_quality = 2; k.point_cache.frame_end = frames
    for f in range(1, frames + 1): scene.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); co = np.array([v.co[:] for v in e.vertices], np.float32); e.calc_loop_triangles(); t = np.array([x.vertices[:] for x in e.loop_triangles], np.int32)
    gi = {g.index: g.name for g in o.vertex_groups if g.name != 'pin'}; W = np.zeros((len(co), len(src.vertex_groups)), np.float32); order = {g.name: i for i, g in enumerate(src.vertex_groups)}
    for v in me.vertices:
        for a in v.groups:
            if a.group in gi: W[v.index, order[gi[a.group]]] = a.weight
    bpy.data.objects.remove(tight); return co, t, W

step = lambda x, a, b: max(0.0, min(1.0, (x - a) / (b - a)))
pants = [n for n in names if n.split('.')[0] in ('Fatigue pants', 'Cargo pants')][:1]; top = [n for n in names if n in ('Fatigue shirt', 'Techwear jacket')]
def legs(p): return (0.004 + 0.010 * LOOSE * step(p.z, 1.0, 0.8) + 0.009 * step(p.z, 0.6, 0.4) * step(p.z, 0.2, 0.32)) * (1 - 0.75 * step(p.z, 0.33, 0.2))
def hold(p): return max(step(p.z, 1.04, 1.09), step(p.z, 0.285, 0.24))
def arm(p): return math.hypot(abs(p.x) - 0.19, (p.z - 1.43) * 0.6) if abs(p.x) > 0.19 else 0
def body(p): a = arm(p); return 0.005 + (0.003 + 0.004 * LOOSE) * step(a, 0.02, 0.12) * (1 - 0.6 * step(abs(p.x), 0.43, 0.5)) + 0.008 * step(p.z, 1.45, 1.25) * (abs(p.x) < 0.19)
def held(p): return max(step(p.z, 1.51, 1.54), step(p.z, 1.10, 1.06), step(abs(p.x), 0.468, 0.485))
A = sim(garment(pants, 'pants'), legs, hold, 0.025 + 0.02 * LOOSE); B = sim(garment(top, 'top'), body, held, 0.012 + 0.015 * LOOSE)
np.savez_compressed(OUT, groups=np.array([g.name for g in src.vertex_groups]), **{f'{n}_{k}': v for n, r in (('pants', A), ('top', B)) for k, v in zip('ptw', r)})
print({n: r[0].shape for n, r in (('pants', A), ('top', B))}, 'nan', np.isnan(A[0]).any(), np.isnan(B[0]).any(), 'bounds', A[0].min(0), A[0].max(0), B[0].min(0), B[0].max(0))
