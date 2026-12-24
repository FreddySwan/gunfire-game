// Soldiers: one skinned figure per person, put together from a body, one of six heads and whatever is worn on it.
import { loadGuns } from './guns.ts';
import * as THREE from 'three';
import menUrl from './assets/soldiers.gz?url';
import clipsUrl from './assets/clips.gz?url';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { ITEMS, type Gear } from '../sim/items.ts';
import { bend, type P3 } from './anim.ts';
import { Surfaces, readPack, unpack, type Pack, type Shape } from './kit.ts';
import { Clips, COUNT, J, JOINTS, UP } from './motion.ts';
import { gearMaterial, suitOf } from './paint.ts';
import { TOUCH, LITE } from './look.ts';
import { sent } from './soup.ts';

interface Men { joints: string[]; bones: Record<'warden' | 'raider', P3[]> }
let men: Pack & Men;
/** Cloth, leather, skin and gun metal for everything that people carry. */
export let stuff: Surfaces;
export let clips: Clips;
/** Has to be done before the first figure is made. */
export async function loadMen() {
  const [m, c, guns] = await Promise.all([readPack<Men>(menUrl), unpack(clipsUrl), loadGuns()]); men = m; clips = new Clips(c); stuff = new Surfaces([...m.surfaces, ...guns]); await stuff.ready;
}

const name = (role: Role) => (role === RAIDER ? 'raider' : 'warden');
/** Where the joints are when nothing is turned. */
export const bonesOf = (role: Role) => men.bones[name(role)];

/** Several shapes in one, with their surfaces as numbers of the stack. */
function merge(parts: { s: Shape; at?: P3 }[], names: string[]) {
  let v = 0, n = 0; for (const { s } of parts) { v += s.position.length / 3; n += s.index.length; }
  const pos = new Float32Array(v * 3), nor = new Int8Array(v * 4), uv = new Float32Array(v * 2), mat = new Uint8Array(v * 4), tint = new Uint8Array(v * 4), jo = new Uint8Array(v * 4), sh = new Uint8Array(v * 4), index = v < 65536 ? new Uint16Array(n) : new Uint32Array(n), lay = names.map((q) => (q === 'plain' ? 0 : stuff.layer(q)));
  let a = 0, b = 0;
  for (const { s, at } of parts) {
    const c = s.position.length / 3; pos.set(s.position, a * 3); if (at) for (let i = a; i < a + c; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] += at[k];
    nor.set(s.normal, a * 4); uv.set(s.uv, a * 2); mat.set(s.mat, a * 4); for (let i = a; i < a + c; i++) mat[i * 4] = lay[mat[i * 4]]; tint.set(s.tint, a * 4); if (s.joints) jo.set(s.joints, a * 4); if (s.shares) sh.set(s.shares, a * 4);
    for (let i = 0; i < s.index.length; i++) index[b + i] = s.index[i] + a; a += c; b += s.index.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setIndex(new THREE.BufferAttribute(index, 1));
  if (parts[0].s.joints) { g.setAttribute('skinIndex', new THREE.BufferAttribute(jo, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sh, 4, true)); }
  return g;
}
export const shapeOf = (pack: Pack, model: string, lod = 0) => { const q = pack.models[model]; if (!q) throw new Error(`No model ${model}`); return merge([{ s: q[Math.min(lod, q.length - 1)] }], pack.surfaces); };

/** What covers the hair, and what covers the face down to the skin. */
const headOf = (role: Role, [skin, hat, face]: Look) => {
  const has = (n: string) => n in men.models, parts = [`head${skin}`], h = has(`hat${hat}-${name(role)}`) ? `hat${hat}-${name(role)}` : `hat${hat}`, f = has(`face${face}-${name(role)}`) ? `face${face}-${name(role)}` : `face${face}`;
  if (has(h)) parts.push(h); else parts.push(`hair${skin}`);
  if (has(f)) parts.push(f); return parts;
};
/** The figure of one person. It belongs to whoever asked for it. */
const figure = (role: Role, look: Look, lod: number, only: 'all' | 'head' = 'all') => {
  const at = only === 'all' ? bonesOf(role)[J.Head] : undefined, pick = (n: string) => { const q = men.models[n]; return q[Math.min(lod, q.length - 1)]; };
  return merge([...(only === 'all' ? [{ s: pick(name(role)) }] : []), ...headOf(role, look).map((n) => ({ s: pick(n), at }))], men.surfaces);
};

/** Joints as they are at rest: nothing is turned, so every turn in the game can be given in the space of the figure. */
function bones(role: Role) {
  const rest = bonesOf(role), out = JOINTS.map(() => new THREE.Bone()), root = new THREE.Group();
  out.forEach((b, i) => { const u = UP[i]; if (u < 0) { b.position.set(...rest[i]); root.add(b); } else { b.position.set(rest[i][0] - rest[u][0], rest[i][1] - rest[u][1], rest[i][2] - rest[u][2]); out[u].add(b); } });
  return { root, out, skeleton: new THREE.Skeleton(out, rest.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))) };
}
export interface Rigged { root: THREE.Group; joints: THREE.Bone[]; gun: THREE.Group; skin: THREE.SkinnedMesh; /** Close up, at some distance and far away. */ lods: THREE.BufferGeometry[]; rest: P3[]; dispose(): void }
/** Phones start with fewer corners. */
export const FIRST = LITE ? 2 : TOUCH ? 1 : 0;
export function makeFighter(role: Role, look: Look, gear: Gear = [], best = FIRST): Rigged {
  const { root, out, skeleton } = bones(role), gun = new THREE.Group(), lods = [best, Math.max(1, best), 2].map((l, i, a) => (i && a.indexOf(l) < i ? null : sent(figure(role, look, l)))), all = lods.map((g, i) => g ?? lods[[best, Math.max(1, best), 2].indexOf([best, Math.max(1, best), 2][i])]!);
  const skin = new THREE.SkinnedMesh(all[0], gearMaterial(suitOf(ITEMS[(gear[2] || 0) - 1]?.paint, role, LOOK.accent[look[3]]))); skin.bind(skeleton, new THREE.Matrix4());
  // Generous, so a figure is not hidden while one of its hands is still in view.
  skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2); skin.boundingBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.85, 0.5)); skin.receiveShadow = true;
  root.add(skin, gun);
  return { root, joints: out, gun, skin, lods: all, rest: bonesOf(role), dispose: () => { for (const g of new Set(all)) g.dispose(); skeleton.dispose(); } };
}
/** Head and headgear alone, for badges. The joint of the head is in the middle. */
export const headMesh = (role: Role, look: Look) => new THREE.Mesh(figure(role, look, 0, 'head'), gearMaterial(suitOf(undefined, role, '')));

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
const basis = (m: THREE.Matrix4, d: THREE.Vector3, side: THREE.Vector3) => { const x = d.clone().normalize(), z = x.clone().cross(side).normalize(); return m.makeBasis(x, z.clone().cross(x), z); };
export interface Limb { upper: number; fore: number; hand: number; a: number; b: number; d0: THREE.Vector3; d1: THREE.Vector3; n: THREE.Vector3 }
/** Lengths and rest directions of an arm. `n` is the axis its elbow turns around. */
export function limb(rest: P3[], side: 1 | -1, leg = false): Limb {
  const s = side > 0 ? 'Right' : 'Left', [u, f, h] = leg ? [J[`${s}UpLeg`], J[`${s}Leg`], J[`${s}Foot`]] : [J[`${s}Arm`], J[`${s}ForeArm`], J[`${s}Hand`]], v = (a: number, b: number) => new THREE.Vector3(rest[b][0] - rest[a][0], rest[b][1] - rest[a][1], rest[b][2] - rest[a][2]), d0 = v(u, f), d1 = v(f, h);
  return { upper: u, fore: f, hand: h, a: d0.length(), b: d1.length(), d0, d1, n: d0.clone().cross(d1).normalize() };
}
/** Turns of a leg that stands or swings between hip and ankle. The knee points along `pole`. */
export function legFor(l: Limb, hip: THREE.Vector3, ankle: THREE.Vector3, pole: P3, thigh: THREE.Quaternion, shin: THREE.Quaternion) {
  const e = bend([hip.x, hip.y, hip.z], [ankle.x, ankle.y, ankle.z], pole, l.a, l.b), d0 = new THREE.Vector3(e[0] - hip.x, e[1] - hip.y, e[2] - hip.z), d1 = new THREE.Vector3(ankle.x - e[0], ankle.y - e[1], ankle.z - e[2]), n = tmp.set(...pole).cross(tmp2.copy(ankle).sub(hip)).clone();
  thigh.setFromRotationMatrix(basis(mA, d0, n).multiply(basis(mB, l.d0, l.n).transpose())); shin.setFromRotationMatrix(basis(mA, d1, n).multiply(basis(mB, l.d1, l.n).transpose()));
}
/** Turns of an arm that reaches from `shoulder` to `wrist`, all in the space of the figure. The forearm follows the hand halfway around. */
export function reachFor(l: Limb, shoulder: THREE.Vector3, wrist: THREE.Vector3, hand: THREE.Quaternion, pole: P3, upper: THREE.Quaternion, fore: THREE.Quaternion) {
  const s: P3 = [shoulder.x, shoulder.y, shoulder.z], e = bend(s, [wrist.x, wrist.y, wrist.z], pole, l.a, l.b), elbow = new THREE.Vector3(...e), d0 = elbow.clone().sub(shoulder), d1 = wrist.clone().sub(elbow), n = d0.clone().cross(d1); if (n.lengthSq() < 1e-8) n.copy(l.n); n.normalize();
  upper.setFromRotationMatrix(basis(mA, d0, n).multiply(basis(mB, l.d0, l.n).transpose())); fore.setFromRotationMatrix(basis(mA, d1, n).multiply(basis(mB, l.d1, l.n).transpose()));
  qA.copy(fore).invert().multiply(hand); const ax = tmp.copy(l.d1).normalize(), t = qA.x * ax.x + qA.y * ax.y + qA.z * ax.z, a = 2 * Math.atan2(t, qA.w); fore.multiply(qB.setFromAxisAngle(ax, Math.atan2(Math.sin(a), Math.cos(a)) * 0.5));
  return elbow;
}
/** How a hand turns, and where its wrist is, when it closes around a point of a weapon that is turned by `gun`. */
export function gripAt(side: 1 | -1, gun: THREE.Quaternion, point: THREE.Vector3, turn: THREE.Quaternion, wrist: THREE.Vector3) {
  const g = clips.grip[side > 0 ? 'Right' : 'Left']; turn.copy(gun).multiply(qB.set(g.turn[1], g.turn[2], g.turn[3], g.turn[0])); return wrist.copy(point).sub(tmp2.set(...g.palm).applyQuaternion(turn));
}

/** Both arms for the first-person view: the same sleeves and gloves as on the figure. */
export interface Arms { root: THREE.Group; place(side: 1 | -1, shoulder: P3, point: THREE.Vector3, gun: THREE.Quaternion, pole: P3): void; dispose(): void }
export function makeArms(role: Role, look: Look, gear: Gear = []): Arms {
  const { root, out, skeleton } = bones(role), all = figure(role, look, LITE ? 1 : 0), jo = all.getAttribute('skinIndex'), sh = all.getAttribute('skinWeight'), ix = all.index!.array, keep: number[] = [], arm = new Set([J.LeftArm, J.LeftForeArm, J.LeftHand, J.RightArm, J.RightForeArm, J.RightHand]);
  const of = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (arm.has(jo.getComponent(v, k))) w += sh.getComponent(v, k); return w; };
  for (let i = 0; i < ix.length; i += 3) if (Math.min(of(ix[i]), of(ix[i + 1]), of(ix[i + 2])) > 0.55) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  all.setIndex(keep); const skin = new THREE.SkinnedMesh(all, gearMaterial(suitOf(ITEMS[(gear[2] || 0) - 1]?.paint, role, LOOK.accent[look[3]]))); skin.frustumCulled = false; skin.bind(skeleton, new THREE.Matrix4()); root.add(skin); out.forEach((b) => { b.removeFromParent(); root.add(b); });
  const rest = bonesOf(role), limbs = { R: limb(rest, 1), L: limb(rest, -1) }, turn = new THREE.Quaternion(), wrist = new THREE.Vector3(), from = new THREE.Vector3();
  return {
    root, dispose: () => { all.dispose(); skeleton.dispose(); },
    place(side, shoulder, point, gun, pole) {
      const l = side > 0 ? limbs.R : limbs.L; gripAt(side, gun, point, turn, wrist); from.set(...shoulder); const u = out[l.upper], f = out[l.fore], h = out[l.hand], reach = (l.a + l.b) * 0.985, d = from.distanceTo(wrist);
      // A shoulder out of view may move along, so the hand always gets where it has to be
      if (d > reach) from.lerp(wrist, 1 - reach / d);
      const elbow = reachFor(l, from, wrist, turn, pole, u.quaternion, f.quaternion); u.position.copy(from); f.position.copy(elbow); h.position.copy(wrist); h.quaternion.copy(turn);
    },
  };
}
export { COUNT };
