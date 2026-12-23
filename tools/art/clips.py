"""Packs animation clips of an exported character: turns of 22 joints from their rest, and where the hips are. Run: python clips.py <character.glb> <out.gz>
Rest turns are zero in the file, so the game can add its own turns without knowing the exported skeleton."""
import bpy, gzip, json, math, struct, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector
JOINTS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [s + n for s in ('Left', 'Right') for n in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
FPS = 24
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30; bpy.ops.import_scene.gltf(filepath=sys.argv[1])
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); src = next(o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups); W = arm.matrix_world; rest = {b.name: W @ b.matrix_local for b in arm.data.bones}; up = {}
for n in JOINTS:
    p = arm.data.bones[n].parent
    while p and p.name not in JOINTS: p = p.parent
    up[n] = p.name if p else None
turn = lambda q: (q.w, -q.x, q.z, q.y)  # Blender to the game: x' = -x, y' = z, z' = y
spot = lambda v: (-v.x, v.z, v.y)
def pose(): return {b.name: W @ b.matrix for b in arm.pose.bones}
arm.animation_data_create(); scene = bpy.context.scene; head, blob = {}, b''
def play(a):
    arm.animation_data.action = a
    if getattr(a, 'slots', None): arm.animation_data.action_slot = a.slots[0]
for a in sorted(bpy.data.actions, key=lambda a: a.name):
    play(a); f0, f1 = a.frame_range; sec = (f1 - f0) / 30; n = max(2, round(sec * FPS) + 1); Q = np.zeros((n, len(JOINTS), 4), np.float32); H = np.zeros((n, 3), np.float32)
    for i in range(n):
        f = f0 + (f1 - f0) * i / (n - 1); scene.frame_set(int(f), subframe=f % 1); P = pose(); G = {k: (P[k].to_quaternion() @ rest[k].to_quaternion().inverted()).normalized() for k in JOINTS}
        for k, j in enumerate(JOINTS):
            q = G[j] if not up[j] else G[up[j]].inverted() @ G[j]; v = np.array(turn(q))
            if i and np.dot(v, Q[i - 1, k]) < 0: v = -v
            Q[i, k] = v
        H[i] = np.array(spot(P['Hips'].to_translation())) - np.array(spot(rest['Hips'].to_translation()))
    head[a.name] = [len(blob), n, round(sec, 4)]; blob += np.round(Q * 32767).astype('<i2').tobytes() + np.round(H * 8000).clip(-32767, 32767).astype('<i2').tobytes(); blob += b'\0' * (-len(blob) % 4)
    print(a.name, n, round(sec, 2), 'hips', H.min(0).round(2), H.max(0).round(2))
# How hands hold a weapon that points straight ahead: their turn, and the middle of the closed fist from the wrist
play(next(a for a in bpy.data.actions if 'aim idle' in a.name.lower())); scene.frame_set(4); P = pose(); names = [m.name for m in src.data.materials]; me = src.data
def mid(mat): return Vector(np.mean([me.vertices[v].co[:] for p in me.polygons if names[p.material_index] == mat for v in p.vertices], 0).tolist())
R = P['RightHand'] @ rest['RightHand'].inverted(); a, b = R @ mid('Gunmetal'), R @ mid('Gunmetal.001'); d = (b - a).normalized(); fix = d.rotation_difference(Vector((0, -1, 0))); grip = {}
for s in ('Right', 'Left'):
    h = s + 'Hand'; G = (P[h].to_quaternion() @ rest[h].to_quaternion().inverted()); c = sum((P[h + f].to_translation() for f in ('Thumb3', 'Index2', 'Middle2', 'Ring2', 'Pinky2', 'Index3', 'Middle3', 'Ring3', 'Thumb2')), Vector()) / 9
    grip[s] = {'turn': [round(x, 5) for x in turn((fix @ G).normalized())], 'palm': [round(x, 4) for x in spot(G.inverted() @ (c - P[h].to_translation()))], 'from': [round(x, 4) for x in spot(fix @ (c - a))]}
print('aim', d, grip)
j = json.dumps({'joints': JOINTS, 'up': [JOINTS.index(up[n]) if up[n] else -1 for n in JOINTS], 'fps': FPS, 'grip': grip, 'clips': head}, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
open(sys.argv[2], 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0)); print(len(gzip.compress(blob)) // 1024, 'KB')
