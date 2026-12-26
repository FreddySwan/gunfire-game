// Moves the Infiltrator like nobody else: low, bent forward, one arm in front and the blade trailing behind. It starts from the
// recorded movements of the browser game and bends them afterwards, so that feet still meet the ground.
import * as THREE from 'three';
import { bonesOf, gripAt, legFor, limb, reachFor } from '../../src/client/body.ts';
import type { FighterView } from '../../src/client/fighter.ts';
import type { P3 } from '../../src/client/anim.ts';
import { J } from '../../src/client/motion.ts';
import type { Role } from '../../src/sim/config.ts';

/** Where a hand is, in metres from the middle of the chest, and which way the thing in it points. */
interface Reach { at: P3; to: P3; /** Way of the lower edge of the blade. */ edge?: P3; elbow?: P3 }
export interface Stance {
  /** How far the hips go down, how far the back bends forward and turns to the left, and what the head keeps of that. */
  low?: number; lean?: number; twist?: number; roll?: number; look?: number;
  /** How far each foot moves: to the right, up and back. */ right?: P3; left?: P3;
  R?: Reach; L?: Reach;
  /** Arms swing against the legs with bent elbows, by this much. */ pump?: number;
  /** How much of all this counts, from 0 to 1. The rest stays as it was. */ much?: number;
}
const V = (p: P3) => new THREE.Vector3(...p), SIZE = 1.06, GRIP = new THREE.Vector3(0, -0.062, 0.03);
/** Where a blade points and where its edge is while nothing is turned. */
const POINT = new THREE.Vector3(0, Math.sin(0.665), -Math.cos(0.665)), EDGE = new THREE.Vector3(0, -Math.cos(0.665), -Math.sin(0.665));
const basis = (d: THREE.Vector3, e: THREE.Vector3) => { const z = d.clone().normalize(), x = e.clone().cross(z).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z); };
/** How a weapon is turned when its blade points along `to`. */
const held = (to: P3, edge: P3) => new THREE.Quaternion().setFromRotationMatrix(basis(V(to), V(edge)).multiply(basis(POINT, EDGE).transpose()));

export function ninja(v: FighterView, role: Role, k: number, how: (k: number) => Stance) {
  const s = { ...how(k) }, rest = bonesOf(role), joints = v.parts.joints, gun = v.parts.gun, root = v.parts.root, back = root.matrixWorld.clone().invert(), spot = (j: number) => joints[j].getWorldPosition(new THREE.Vector3()).applyMatrix4(back), rq = root.getWorldQuaternion(new THREE.Quaternion()).invert(), turn = (j: number) => joints[j].getWorldQuaternion(new THREE.Quaternion()).premultiply(rq);
  const fresh = () => root.updateMatrixWorld(true), set = (j: number, q: THREE.Quaternion) => { const p = joints[j].parent!, w = p.getWorldQuaternion(new THREE.Quaternion()).premultiply(rq); joints[j].quaternion.copy(w.invert().multiply(q)); fresh(); }, by = (j: number, q: THREE.Quaternion) => set(j, q.clone().multiply(turn(j)));
  const feet = ([[1, J.RightFoot, s.right], [-1, J.LeftFoot, s.left]] as const).map(([side, foot, off]) => ({ side, foot, at: spot(foot).add(V(off ?? [0, 0, 0])), q: turn(foot) })), hand = turn(J.RightHand).invert(), rel = { p: gun.position.clone().sub(spot(J.RightHand)).applyQuaternion(hand), q: hand.clone().multiply(gun.quaternion) };
  if (s.pump) {
    // The arm goes to the front together with the foot of the other side, and the chest turns with it
    const far = Math.max(-1, Math.min(1, (feet[0].at.z - feet[1].at.z) / 0.75)) * s.pump;
    s.R = PUMP(1, 0.5 + far / 2); s.L = PUMP(-1, 0.5 - far / 2); s.twist = (s.twist ?? 0) + far * 0.3;
  }
  const was = { y: joints[0].position.y, q: joints.map((j) => j.quaternion.clone()), at: gun.position.clone(), way: gun.quaternion.clone() };
  joints[0].position.y -= s.low ?? 0; fresh();
  // Legs reach for the same places on the ground from hips that are lower
  for (const f of feet) { const l = limb(rest, f.side as 1 | -1, true), a = new THREE.Quaternion(), b = new THREE.Quaternion(); legFor(l, spot(l.upper), f.at, [f.side * 0.25, 0, -1], a, b); set(l.upper, a); set(l.fore, b); set(f.foot, f.q); }
  const head = turn(J.Head), bend = new THREE.Quaternion().setFromEuler(new THREE.Euler(-(s.lean ?? 0) / 3, (s.twist ?? 0) / 3, (s.roll ?? 0) / 3, 'YXZ'));
  for (const j of [J.Spine, J.Spine1, J.Spine2]) by(j, bend);
  set(J.Neck, turn(J.Neck).slerp(head, 0.5)); set(J.Head, turn(J.Head).slerp(head, s.look ?? 1));
  const chest = spot(J.Spine2).lerp(spot(J.Neck), 0.35);
  const reach = (side: 1 | -1, r: Reach) => {
    const l = limb(rest, side), point = V(r.at).add(chest), q = held(r.to, r.edge ?? [0, -1, 0]), t = new THREE.Quaternion(), wrist = new THREE.Vector3(), a = new THREE.Quaternion(), b = new THREE.Quaternion(); gripAt(side, q, point, t, wrist);
    const from = spot(l.upper), far = (l.a + l.b) * 0.99; if (from.distanceTo(wrist) > far) { const miss = wrist.clone().sub(from).setLength(far).add(from).sub(wrist); wrist.add(miss); point.add(miss); }
    reachFor(l, from, wrist, t, r.elbow ?? [side * 0.8, -0.7, 0.5], a, b); set(l.upper, a); set(l.fore, b); set(l.hand, t);
    if (side > 0) { gun.quaternion.copy(q); gun.position.copy(point).sub(GRIP.clone().multiplyScalar(SIZE).applyQuaternion(q)); }
  };
  if (s.R) reach(1, s.R); else { const q = turn(J.RightHand); gun.position.copy(rel.p.applyQuaternion(q).add(spot(J.RightHand))); gun.quaternion.copy(q.multiply(rel.q)); }
  if (s.L) reach(-1, s.L);
  const much = s.much ?? 1; if (much < 1) { joints[0].position.y = was.y + (joints[0].position.y - was.y) * much; joints.forEach((j, i) => j.quaternion.copy(was.q[i].slerp(j.quaternion, much))); gun.position.lerpVectors(was.at, gun.position.clone(), much); gun.quaternion.copy(was.way.slerp(gun.quaternion, much)); }
  fresh();
}

const mix = (a: P3, b: P3, k: number): P3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as P3, soft = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
/** A blow through several places, each with its moment. */
const path = (keys: [number, Reach][], k: number): Reach => { let n = 0; while (n < keys.length - 2 && k > keys[n + 1][0]) n++; const [t0, a] = keys[n], [t1, b] = keys[n + 1], q = soft((k - t0) / (t1 - t0)); return { at: mix(a.at, b.at, q), to: mix(a.to, b.to, q), edge: mix(a.edge!, b.edge!, q), elbow: mix(a.elbow ?? [0.8, -0.7, 0.5], b.elbow ?? [0.8, -0.7, 0.5], q) }; };
/** The free hand flat in front of the chest, fingers up. */
const GUARD: Reach = { at: [-0.06, 0.02, -0.36], to: [0.1, 0.75, -0.6], edge: [0.2, -0.6, -0.75], elbow: [-0.7, -1, 0.1] };
const TRAIL = (side: 1 | -1, out = 0.3): Reach => ({ at: [side * out, -0.16, 0.4], to: [side * 0.22, 0.12, 1], edge: [0, -1, 0.1], elbow: [side * 0.5, 0.5, 1] });

/** A bent arm of a runner, from the hip at 0 to the height of the chest at 1. What the hand holds points where the forearm does. */
const PUMP = (side: 1 | -1, k: number): Reach => { const up = -0.75 + 1.45 * k, a = up + 0.665; return { at: mix([side * 0.31, -0.3, 0.1], [side * 0.15, -0.05, -0.4], k), to: [side * -0.12 * k, Math.sin(a), -Math.cos(a)], edge: [0, -Math.cos(a), -Math.sin(a)], elbow: [side * 0.45, -0.35, 1] }; };
/** How a soldier with a light weapon runs as fast as possible. */
const RUNNER = { sprint: () => ({ lean: 0.16, look: 0.9, pump: 1 }) };

/** The other fist further down on the same shaft. */
const shaft = (r: Reach): Reach => { const d = V(r.to).normalize().multiplyScalar(-0.25); return { at: [r.at[0] + d.x, r.at[1] + d.y, r.at[2] + d.z], to: r.to, edge: r.edge, elbow: [-0.7, -0.7, 0.3] }; };

export const STANCES: Record<string, Record<string, (k: number) => Stance>> = {
  blade: {
    // What the owner sees: the blade in front, the elbow below the picture and the other hand out of it
    own: () => ({ R: { at: [0.2, -0.12, -0.46], to: [0, 0.617, -0.787], edge: [0, -0.787, -0.617], elbow: [0.45, -1, 0.35] }, L: { at: [-0.28, -0.55, 0.1], to: [0, -1, -0.2], edge: [0, 0, -1] } }),
    // Side on, the blade low behind the hip
    idle: (k) => ({ low: 0.15 + 0.008 * Math.sin(k * Math.PI * 2), lean: 0.3, twist: -0.5, look: 0.9, right: [0.1, 0, 0.24], left: [-0.05, 0, -0.2], R: { at: [0.34, -0.2 + 0.008 * Math.sin(k * Math.PI * 2), 0.16], to: [0.55, 0.2, 0.75], edge: [0.1, -1, 0.1], elbow: [0.7, 0, 1] }, L: GUARD }),
    sit: () => ({ lean: 0.18, twist: -0.4, look: 0.9, R: { at: [0.36, -0.12, 0.12], to: [0.65, 0.3, 0.65], edge: [0.1, -1, 0.1], elbow: [0.8, 0.1, 1] }, L: { ...GUARD, at: [-0.08, -0.08, -0.34] } }),
    run: () => ({ low: 0.05, lean: 0.42, look: 0.85, R: { at: [0.36, -0.2, 0.22], to: [0.45, 0.16, 0.9], edge: [0, -1, 0.1], elbow: [0.7, 0.2, 1] }, L: { ...GUARD, at: [-0.02, -0.03, -0.32] } }),
    back: () => ({ low: 0.08, lean: 0.12, look: 1, R: { at: [0.3, -0.05, -0.2], to: [-0.4, 0.7, -0.6], edge: [0, -0.6, -0.8] }, L: GUARD }),
    // Both arms stretched out behind
    sprint: () => ({ low: 0.07, lean: 0.72, look: 0.85, R: TRAIL(1), L: TRAIL(-1) }),
    // One knee up, the blade ready over the shoulder
    air: () => ({ lean: 0.35, twist: -0.3, look: 0.95, right: [0.02, 0.36, 0.16], left: [-0.02, 0.42, -0.24], R: { at: [0.36, 0.2, 0.18], to: [0.35, 0.65, 0.7], edge: [0, 0.7, -0.7], elbow: [1, 0.2, 0.6] }, L: { at: [-0.4, -0.1, -0.2], to: [-0.6, 0.1, -0.8], elbow: [-0.6, 0, 1] } }),
    slide: () => ({ look: 1, R: { at: [0.42, 0.02, 0.2], to: [0.7, 0.3, 0.6], edge: [0, -1, 0], elbow: [0.8, 0.2, 1] } }),
    // From over the right shoulder down to the left hip, then back in a wide circle at the height of the neck
    swing: (k) => ({ low: 0.13, lean: 0.25 + 0.2 * soft(k * 2.5), twist: -0.75 + 1.55 * soft((k - 0.12) / 0.34) - 0.8 * soft((k - 0.6) / 0.4), look: 0.9, right: [0.08, 0, 0.18], left: [-0.05, 0, -0.18], R: path([[0, { at: [0.36, 0.22, 0.05], to: [0.4, 0.8, 0.5], edge: [-0.2, 0.5, -0.8] }], [0.16, { at: [0.3, 0.32, -0.02], to: [0.4, 0.75, 0.55], edge: [-0.3, 0.55, -0.8] }], [0.3, { at: [0.08, 0.02, -0.52], to: [0, 0.35, -1], edge: [-0.55, -0.75, -0.2] }], [0.46, { at: [-0.32, -0.22, -0.24], to: [-0.85, -0.35, 0.2], edge: [-0.3, -0.5, 0.8], elbow: [0.5, -0.4, -0.9] }], [0.65, { at: [-0.32, -0.22, -0.2], to: [-0.85, -0.3, 0.3], edge: [-0.3, -0.5, 0.8], elbow: [0.5, -0.4, -0.9] }], [1, { at: [0.34, -0.18, 0.12], to: [0.55, 0.2, 0.75], edge: [0.1, -1, 0.1], elbow: [0.7, 0, 1] }]], k), L: { at: [-0.3, -0.05, -0.12 + 0.2 * soft(k * 3)], to: [-0.5, 0.2, -0.8], elbow: [-0.7, -0.3, 1] } }),
    swing2: (k) => ({ low: 0.17, lean: 0.35, twist: 0.8 - 1.7 * soft((k - 0.1) / 0.36) + 0.5 * soft((k - 0.65) / 0.35), look: 0.9, right: [0.08, 0, 0.18], left: [-0.05, 0, -0.18], R: path([[0, { at: [-0.3, -0.1, -0.2], to: [-0.9, 0.1, 0.3], edge: [0.3, -0.3, -0.9], elbow: [0.5, -0.4, -0.9] }], [0.14, { at: [-0.32, -0.02, -0.18], to: [-0.85, 0.1, 0.5], edge: [0.5, -0.2, -0.85], elbow: [0.5, -0.4, -0.9] }], [0.3, { at: [0.08, 0.06, -0.54], to: [0, 0.12, -1], edge: [0.95, -0.2, -0.1] }], [0.46, { at: [0.52, 0.08, -0.04], to: [0.95, 0.12, 0.15], edge: [0.1, -0.2, 0.95], elbow: [0.6, -0.5, 0.7] }], [0.66, { at: [0.5, 0.04, 0.04], to: [0.85, 0.1, 0.45], edge: [0.1, -0.4, 0.85], elbow: [0.6, -0.4, 0.8] }], [1, { at: [0.34, -0.18, 0.12], to: [0.55, 0.2, 0.75], edge: [0.1, -1, 0.1], elbow: [0.7, 0, 1] }]], k), L: { ...GUARD, at: [-0.2, -0.05, -0.22] } }),
  },
  // Shovels and axes in both fists: down from over the shoulder with the whole back, then flat from the left with a turn of the hips
  wrench: {
    swing: (k) => { const R = path([[0, { at: [0.2, 0.2, -0.16], to: [0.2, 0.95, 0.15], edge: [0, 0.2, -1] }], [0.13, { at: [0.22, 0.34, -0.04], to: [0.25, 0.55, 0.8], edge: [0, 0.8, -0.6] }], [0.3, { at: [0.04, 0.04, -0.5], to: [-0.08, 0.12, -1], edge: [0, -1, -0.1] }], [0.42, { at: [-0.04, -0.24, -0.42], to: [-0.2, -0.72, -0.7], edge: [0, -0.7, 0.7] }], [0.6, { at: [-0.04, -0.25, -0.4], to: [-0.2, -0.68, -0.72], edge: [0, -0.7, 0.7] }], [1, { at: [0.14, -0.08, -0.32], to: [0, 0.62, -0.79], edge: [0, -0.79, -0.62] }]], k); return {
      much: Math.min(soft(k / 0.08), 1 - soft((k - 0.68) / 0.32)), low: 0.02 + 0.13 * soft((k - 0.14) / 0.2), lean: -0.18 + 0.85 * soft((k - 0.12) / 0.24), twist: -0.35 + 0.7 * soft((k - 0.12) / 0.24), look: 0.85, right: [0.05, 0, 0.16], left: [-0.04, 0.05 * (1 - soft((k - 0.1) / 0.2)), -0.24], R, L: shaft(R) }; },
    swing2: (k) => { const R = path([[0, { at: [-0.12, 0, -0.28], to: [-0.95, 0.35, 0], edge: [0, -0.2, -1] }], [0.13, { at: [-0.18, 0.08, -0.16], to: [-0.85, 0.35, 0.55], edge: [-0.5, -0.1, -0.85] }], [0.29, { at: [0.02, 0.02, -0.5], to: [-0.1, 0.12, -1], edge: [1, -0.15, -0.1] }], [0.42, { at: [0.34, 0.04, -0.24], to: [0.95, 0.2, -0.05], edge: [0, -0.15, 1] }], [0.6, { at: [0.36, 0.05, -0.18], to: [0.92, 0.25, 0.15], edge: [-0.1, -0.15, 1] }], [1, { at: [0.14, -0.08, -0.32], to: [0, 0.62, -0.79], edge: [0, -0.79, -0.62] }]], k); return {
      much: Math.min(soft(k / 0.08), 1 - soft((k - 0.68) / 0.32)), low: 0.1, lean: 0.25, twist: 0.7 - 1.5 * soft((k - 0.12) / 0.26), look: 0.9, right: [0.08, 0, 0.14], left: [-0.05, 0, -0.2], R, L: shaft(R) }; },
  },
  // Knives: a long straight stab with a step, then a cut across from the outside
  knife: {
    ...RUNNER,
    swing: (k) => ({ much: Math.min(soft(k / 0.08), 1 - soft((k - 0.6) / 0.4)), low: 0.05 + 0.12 * soft((k - 0.08) / 0.16), lean: 0.1 + 0.4 * soft((k - 0.08) / 0.18), twist: -0.55 + 1.15 * soft((k - 0.08) / 0.18) - 0.3 * soft((k - 0.4) / 0.3), look: 0.95, right: [0.06, 0, 0.22], left: [-0.04, 0.06 * Math.sin(Math.min(1, k * 4) * Math.PI), -0.3],
      R: path([[0, { at: [0.3, -0.06, -0.02], to: [0.05, 0.25, -1], edge: [0, -1, -0.25] }], [0.1, { at: [0.33, -0.02, 0.16], to: [0.02, 0.15, -1], edge: [0, -1, -0.15] }], [0.26, { at: [0.03, 0.08, -0.66], to: [-0.04, 0.1, -1], edge: [0.3, -1, -0.1] }], [0.4, { at: [0.03, 0.05, -0.62], to: [-0.1, 0.05, -1], edge: [0.5, -0.9, 0] }], [1, { at: [0.22, -0.12, -0.28], to: [0, 0.45, -0.9], edge: [0, -0.9, -0.45] }]], k), L: { ...GUARD, at: [-0.16, 0.02, -0.2 + 0.1 * soft(k * 4)] } }),
    swing2: (k) => ({ much: Math.min(soft(k / 0.08), 1 - soft((k - 0.6) / 0.4)), low: 0.1, lean: 0.3, twist: -0.7 + 1.5 * soft((k - 0.1) / 0.24) - 0.4 * soft((k - 0.5) / 0.3), look: 0.95, right: [0.06, 0, 0.18], left: [-0.05, 0, -0.22],
      R: path([[0, { at: [0.36, 0.1, -0.1], to: [0.75, 0.5, -0.4], edge: [-0.4, -0.2, -0.9] }], [0.1, { at: [0.44, 0.16, 0.04], to: [0.95, 0.3, 0.1], edge: [-0.1, -0.2, -1] }], [0.25, { at: [0.06, 0.06, -0.56], to: [0.1, 0.1, -1], edge: [-1, -0.1, -0.1] }], [0.38, { at: [-0.3, 0, -0.32], to: [-0.95, 0, -0.35], edge: [-0.35, -0.1, 0.95], elbow: [0.5, -0.5, -0.7] }], [0.55, { at: [-0.28, -0.02, -0.3], to: [-0.9, 0.05, -0.3], edge: [-0.35, -0.2, 0.9], elbow: [0.5, -0.5, -0.7] }], [1, { at: [0.22, -0.12, -0.28], to: [0, 0.45, -0.9], edge: [0, -0.9, -0.45] }]], k), L: { ...GUARD, at: [-0.2, 0, -0.16] } }),
  },
  popper: RUNNER, eagle: RUNNER, judge: RUNNER, calmer: RUNNER,
  whisper: {
    own: () => ({ L: { at: [-0.28, -0.55, 0.1], to: [0, -1, -0.2], edge: [0, 0, -1] } }), idle: () => ({ low: 0.12, right: [0.08, 0, 0.2], left: [-0.04, 0, -0.16] }), run: () => ({ low: 0.09, look: 1 }), back: () => ({ low: 0.09, look: 1 }),
    sprint: () => ({ low: 0.07, lean: 0.72, look: 0.85, R: TRAIL(1), L: TRAIL(-1) }),
    air: () => ({ right: [0.02, 0.36, 0.16], left: [-0.02, 0.42, -0.24] }),
  },
};
