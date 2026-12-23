"""Six heads from exported characters: skin, brows and stubble in one picture, eyes in its corner. Run: python heads.py <folder with head0..5.glb> <out.npz> <src/client/assets>"""
import bpy, bmesh, math, os, sys
import numpy as np
import cv2
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from mesh import from_mesh, thin

SRC, OUT, ASSETS = sys.argv[1:4]; BASE = Vector((0, -0.0463, 1.6295)); X0, Y0, X1, Y1 = 0.62, 0.165, 1.0, 0.875; W = 555 / 1024
pix = lambda im: (np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)[::-1])
def image(m):
    """The colour picture of a material, times its even colour."""
    link = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node
    if link.type == 'TEX_IMAGE': return pix(link.image)
    tex = next(l.from_node for i in link.inputs for l in i.links if l.from_node.type == 'TEX_IMAGE'); flat = next(i.default_value for i in link.inputs if i.type == 'RGBA' and not i.links); a = pix(tex.image)
    # The even colour is linear light, the picture is not
    a[..., :3] *= np.array(flat[:3], np.float32) ** (1 / 2.2); return a
res = {}
for h in range(6):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/head{h}.glb')
    o = next(q for q in bpy.data.objects if q.type == 'MESH' and q.vertex_groups); arm = next(q for q in bpy.data.objects if q.type == 'ARMATURE'); mats = {m.name: i for i, m in enumerate(o.data.materials)}
    bone = arm.matrix_world @ arm.data.bones['Head'].head_local; move = BASE - bone
    skin = image((o.data.materials[mats['Skin']])); look = image((o.data.materials[mats['Skin details']])) if 'Skin details' in mats else None; N = skin.shape[0]; col = skin[..., :3].copy()
    if look is not None:
        a = cv2.resize(look, (N, N)); k = a[..., 3]; soft = cv2.GaussianBlur(k, (0, 0), 9); chin = np.zeros((N, N), np.float32); chin[:, int(N * .855):] = 1
        k = np.where(chin > 0, np.minimum(k, soft) * np.clip((soft - .15) * 1.3, 0, 1) * 0.6, k * np.clip(soft * 1.3 - .2, 0, 1)); col = col * (1 - k[..., None]) + a[..., :3] * k[..., None] * 0.8
    me = o.data; me.calc_loop_triangles(); uv = np.array([u.vector[:] for u in me.uv_layers[0].uv], np.float32); tris = me.loop_triangles
    sk = [t for t in tris if t.material_index == mats['Skin']]; V = [v.co.copy() for v in me.vertices]; tree = BVHTree.FromPolygons(V, [t.vertices[:] for t in sk])
    # Brows are painted onto the skin below them, and the lids get a dark edge
    g = np.random.default_rng(1)
    for name, dark in (('Eyebrows', 1.0), ('Eyelashes', 0.55)):
        if name not in mats: continue
        tex = image((me.materials[mats[name]])); ink = np.zeros((N, N), np.float32); tone = (tex[..., :3] * tex[..., 3:]).sum((0, 1)) / max(1, tex[..., 3].sum())
        for t in tris:
            if t.material_index != mats[name]: continue
            P = [V[i] for i in t.vertices]; U = uv[list(t.loops)]; n = max(30, int((P[1] - P[0]).cross(P[2] - P[0]).length / 2 * 1.2e8)); r = g.dirichlet((1, 1, 1), min(n, 4000)); u = r @ U
            al = tex[np.clip(((1 - u[:, 1]) * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((u[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1), 3]
            for w, k in zip(r[al > .25], al[al > .25]):
                p, _, i, d = tree.find_nearest(P[0] * w[0] + P[1] * w[1] + P[2] * w[2])
                if p is None or d > .012: continue
                s = sk[i]; q = np.array(poly_3d_calc([V[j] for j in s.vertices], p)) @ uv[list(s.loops)]; y, x = int((1 - q[1]) * N) % N, int(q[0] * N) % N; ink[y, x] = max(ink[y, x], k)
        ink = np.clip(cv2.GaussianBlur(cv2.dilate(ink, np.ones((3, 3))), (0, 0), 1.6) * .9, 0, 1)[..., None] * dark; col = col * (1 - ink) + tone * ink
    # Beyond the edge of the skin its last colour goes on, so that no seam shows
    cover = np.zeros((N, N), np.uint8); cv2.fillPoly(cover, [np.round(np.stack([uv[list(t.loops), 0], 1 - uv[list(t.loops), 1]], 1) * N).astype(np.int32) for t in sk], 1); cover = cv2.erode(cover, np.ones((5, 5), np.uint8)); _, lab = cv2.distanceTransformWithLabels(1 - cover, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(cover); own = np.zeros(lab.max() + 1, np.int64); own[lab[ys, xs]] = ys * N + xs; col = col.reshape(-1, 3)[own[lab]]
    page = np.zeros((1024, 1024, 3), np.float32); crop = col[int(Y0 * N):int(Y1 * N), int(X0 * N):int(X1 * N)]; page[:] = crop.mean((0, 1)); page[:, :555] = cv2.resize(crop, (555, 1024), interpolation=cv2.INTER_AREA)
    page[:440, 580:1020] = cv2.resize(image((me.materials[mats['Eyes']]))[..., :3], (440, 440), interpolation=cv2.INTER_AREA)
    grain = cv2.cvtColor(page, cv2.COLOR_RGB2GRAY); grain = cv2.GaussianBlur(grain, (0, 0), 1) - cv2.GaussianBlur(grain, (0, 0), 5); n = np.full((1024, 1024, 3), 0.5, np.float32); n[..., 0] = .5 - cv2.Sobel(grain, -1, 1, 0) * 1.6; n[..., 1] = .5 + cv2.Sobel(grain, -1, 0, 1) * 1.6; n[..., 2] = .56; n[:450, 565:] = (.5, .5, .08)
    for tag, s in (('hi', 1024), ('lo', 512)):
        for k, a in (('a', page), ('n', np.clip(n, 0, 1))): cv2.imwrite(f'{ASSETS}/surf/{tag}/head{h}_{k}.webp', cv2.resize((a[..., ::-1] * 255).clip(0, 255).astype(np.uint8), (s, s), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
    place = lambda u: np.stack([(u[:, 0] - X0) / (X1 - X0) * W, (u[:, 1] - Y0) / (Y1 - Y0)], 1).clip(.001, .999); eyes = lambda u: (580 + u * 440) / 1024 - np.array([0, 580 / 1024])
    def part(name, pick, tris_, f, grow=0.0, weld=True):
        m2 = me.copy(); bm = bmesh.new(); bm.from_mesh(m2); lay = bm.loops.layers.uv.active
        bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.material_index != mats[name] or not pick(q, lay)], context='FACES')
        if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if grow:
            for _ in range(2): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
            bm.normal_update()
            for v in bm.verts: v.co += v.normal * (grow if not v.is_boundary else -.003)
        bm.to_mesh(m2); bm.free()
        if m2.has_custom_normals: m2.attributes.remove(m2.attributes['custom_normal'])
        q = bpy.data.objects.new('p', m2); bpy.context.scene.collection.objects.link(q); thin(q, tris_, 180); r = from_mesh(m2, 'x', f); r.p += np.array(move[:], np.float32); return r
    low = bone.z - .098
    hairy = None if look is None else cv2.resize(cv2.GaussianBlur(look[..., 3], (0, 0), 6), (512, 512))
    def scalp(q, lay):
        u = np.mean([l[lay].uv[:] for l in q.loops], 0); return u[0] < .86 and u[0] > .6 and hairy is not None and hairy[int((1 - u[1]) * 512) % 512, int(u[0] * 512) % 512] > .4
    above = lambda q, lay: q.calc_center_median().z > low and np.mean([l[lay].uv[0] for l in q.loops]) > X0
    for lod, (a, b, c) in enumerate(((3000, 260, 900), (900, 60, 300), (260, 16, 90))):
        for name, r in (('skin', part('Skin', above, a, place)), ('eyes', part('Eyes', lambda q, lay: q.calc_center_median().y < bone.y - .07, b, eyes)), ('hair', part('Skin', scalp, c, place, .007) if hairy is not None else None)):
            if r is None or not len(r.p): continue
            res[f'{h}_{name}_{lod}'] = np.concatenate([r.p, r.n, r.uv], 1)
    print(h, {k: len(v) // 3 for k, v in res.items() if k[0] == str(h)})
np.savez_compressed(OUT, **res)
