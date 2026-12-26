// How people hold their weapons. The movements of the browser game put every weapon to the shoulder and both hands to the same places.
// Here each one is held the way it asks for: fists around grips, the palm below a barrel, a launcher on the shoulder, a heavy gun at the hip.
import * as THREE from 'three';
import { bonesOf, clips, limb, reachFor } from '../../src/client/body.ts';
import type { FighterView } from '../../src/client/fighter.ts';
import { ramp, type P3 } from '../../src/client/anim.ts';
import { DEFS } from '../../src/client/arsenal.ts';
import { J } from '../../src/client/motion.ts';
import type { Stance } from './ninja.ts';
import type { Role } from '../../src/sim/config.ts';

/** `palm` lies below a barrel, `fist` closes around something upright, `cup` around the other hand, `bar` from above around a handle that lies along the weapon. */
type Way = 'palm' | 'fist' | 'cup' | 'bar';
export interface Hold {
  /** How far the trigger hand moves, in metres along the weapon: right, up, back. */ R?: P3;
  /** The other hand: where it holds the weapon, and how. */ L?: P3; way?: Way;
  /** How far the weapon moves away from where the browser game has it: right, up, back. And how it turns: up, to the left, over to the left. */ gun?: P3; turn?: P3;
  /** Where the elbows point. */ elbowR?: P3; elbowL?: P3;
}
const SIZE = 1.06, GRIP = new THREE.Vector3(0, -0.062, 0.03), V = (p: P3) => new THREE.Vector3(...p);
const RIFLE: Hold = { R: [0, 0.022, -0.03], gun: [0, 0, 0.03], way: 'palm', elbowR: [0.6, -1, 0.35], elbowL: [-0.35, -1, 0.1] }, PISTOL: Hold = { R: [0, 0.045, -0.02], way: 'cup', L: [-0.005, -0.05, 0.02], gun: [-0.02, 0.03, 0.04], elbowR: [0.6, -1, 0.1], elbowL: [-0.6, -1, 0.1] };
/** The front grip of a weapon: how far below the barrel and how far ahead its middle is. */
const front = (y: number, z: number, more: Hold = {}): Hold => ({ ...RIFLE, way: 'fist', L: [0, y + 0.02, z + 0.004], ...more }), below = (y: number, z: number, more: Hold = {}): Hold => ({ ...RIFLE, L: [0, y, z], ...more });
export const HOLDS: Record<string, Hold> = {
  popper: front(-0.05, -0.18), rattler: below(0.032, -0.24), chugger: below(0.035, -0.28), knocker: below(0.045, -0.29), postcard: below(0.012, -0.3), lobber: front(-0.045, -0.31), honker: front(-0.055, -0.245), labeler: below(0.037, -0.24), hose: front(-0.05, -0.21), washer: below(0.01, -0.25), woofer: below(0.036, -0.3),
  organ: below(0.026, -0.27, { gun: [0.02, -0.09, 0.02], elbowL: [-1, -0.2, -0.1] }), bastion: below(0.028, -0.28, { gun: [0.01, -0.03, 0.03], elbowL: [-0.8, -0.6, 0] }), spearhead: below(0.012, -0.28), lifeline: below(0.012, -0.125), sapper: below(0.01, -0.29), ghost: below(0.036, -0.3),
  // Too heavy for a shoulder: the grip beside the hip, the other hand on the handle above
  popcorn: { ...RIFLE, way: 'bar', L: [0.01, 0.112, -0.1], gun: [0.08, -0.26, 0.03], turn: [0.03, 0.06, 0], elbowR: [0.5, -0.6, 1], elbowL: [-1, -0.25, 0.4] },
  // The tube lies on the shoulder, beside the head
  rocket: front(-0.045, -0.36, { gun: [0.075, 0.07, 0.14] }),
  corker: PISTOL, calmer: PISTOL, judge: PISTOL, eagle: PISTOL, flare: PISTOL, whisper: PISTOL, stub: below(0.035, -0.14),
};
const q0 = new THREE.Quaternion(), BAR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.9).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
/** Turn and palm of a hand that closes around a point. A fist of the left hand is the mirror picture of the right one. */
function close(side: 1 | -1, way: Way, gun: THREE.Quaternion, point: THREE.Vector3, turn: THREE.Quaternion) {
  const g = clips.grip[side > 0 || way === 'palm' ? (side > 0 ? 'Right' : 'Left') : 'Right'], [w, x, y, z] = g.turn, flip = side < 0 && way !== 'palm' ? -1 : 1;
  turn.copy(gun); if (way === 'bar') turn.multiply(BAR); turn.multiply(q0.set(x, y * flip, z * flip, w)); return point.clone().sub(new THREE.Vector3(g.palm[0] * flip, g.palm[1], g.palm[2]).applyQuaternion(turn));
}

/** Puts the weapon and both hands where they belong. `move` says how much of it, `what` the movement. */
export function natural(v: FighterView, role: Role, id: string, what = 'idle', _k = 0, h: Hold | undefined = HOLDS[id]) {
  if (!h || what.startsWith('fall')) return;
  const rest = bonesOf(role), joints = v.parts.joints, gun = v.parts.gun, root = v.parts.root; root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), rq = root.getWorldQuaternion(new THREE.Quaternion()).invert(), spot = (j: number) => joints[j].getWorldPosition(new THREE.Vector3()).applyMatrix4(back), turnOf = (j: number) => joints[j].getWorldQuaternion(new THREE.Quaternion()).premultiply(rq);
  const set = (j: number, q: THREE.Quaternion) => { const w = joints[j].parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(rq); joints[j].quaternion.copy(w.invert().multiply(q)); root.updateMatrixWorld(true); };
  // Where the other hand is now, along the weapon. While it loads or holds on to a fence it keeps going its own way
  const kind = what.replace('own', '');
  const gl = clips.grip.Left, at = spot(J.LeftHand).add(V(gl.palm as P3).applyQuaternion(turnOf(J.LeftHand))).sub(gun.position).applyQuaternion(gun.quaternion.clone().invert()).divideScalar(SIZE), def = DEFS[id === 'whisper' ? 'corker' : id === 'eagle' ? 'calmer' : id], own = V(def.hold as P3), stay = 1 - ramp(at.distanceTo(own), 0.03, 0.12), run = kind === 'sprint' ? 0.5 : 1;
  const still = what.endsWith('own');
  if (h.gun && !still) gun.position.add(V(h.gun).multiplyScalar(run));
  if (h.turn && !still) { const [a, b, c] = h.turn, piv = GRIP.clone().multiplyScalar(SIZE), hand = piv.clone().applyQuaternion(gun.quaternion).add(gun.position); gun.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(a * run, b * run, c * run, 'YXZ'))); gun.position.copy(hand.sub(piv.applyQuaternion(gun.quaternion))); }
  const reach = (side: 1 | -1, way: Way, spotAt: THREE.Vector3, elbow: P3, share: number) => {
    const l = limb(rest, side), t = new THREE.Quaternion(), point = spotAt.clone().multiplyScalar(SIZE).applyQuaternion(gun.quaternion).add(gun.position), wrist = close(side, way, gun.quaternion, point, t), a = new THREE.Quaternion(), b = new THREE.Quaternion();
    if (share < 1) { const like = close(side, 'palm', gun.quaternion, at.clone().multiplyScalar(SIZE).applyQuaternion(gun.quaternion).add(gun.position), q1); wrist.lerpVectors(like, wrist, share); t.slerpQuaternions(q1, t.clone(), share); }
    const from = spot(l.upper), far = (l.a + l.b) * 0.985; if (from.distanceTo(wrist) > far) wrist.sub(from).setLength(far).add(from);
    reachFor(l, from, wrist, t, elbow, a, b); set(l.upper, a); set(l.fore, b); set(l.hand, t);
  };
  reach(1, 'fist', GRIP.clone().add(V(h.R ?? [0, 0, 0])), h.elbowR ?? [0.75, -1, 0.45], 1);
  if (kind !== 'vault') reach(-1, h.way ?? 'palm', V(h.L ?? (def.hold as P3)), h.elbowL ?? [-0.5, -1, 0.05], stay);
}
const q1 = new THREE.Quaternion();
/** Whether somebody holds it so differently that the eyes of its owner need movements of their own. */
export const apart = (id: string) => { const g = HOLDS[id]?.gun; return !!g && Math.hypot(...g) > 0.08; };

/** A blow through several places, each with its moment. */
const along = (keys: [number, P3][], k: number): P3 => { let n = 0; while (n < keys.length - 2 && k > keys[n + 1][0]) n++; const [a, p] = keys[n], [b, q] = keys[n + 1], t = ramp(k, a, b); return [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t) as P3; };
/** When the arm is far back, where it waits for as long as somebody aims, and when the grenade leaves the hand. */
export const WOUND = 0.36, GONE = 0.56;
/** The left arm throws, the right one keeps the weapon. `k` runs from 0 to 1. */
export const TOSS = (k: number): Stance => { const at = along([[0, [-0.1, -0.12, -0.36]], [0.16, [-0.4, -0.02, -0.12]], [WOUND, [-0.44, 0.3, 0.2]], [0.44, [-0.42, 0.34, 0.22]], [GONE, [-0.16, 0.42, -0.46]], [0.72, [0.02, -0.06, -0.48]], [1, [-0.1, -0.12, -0.36]]], k), wind = ramp(k, 0.05, WOUND) * (1 - ramp(k, 0.44, 0.6)), out = ramp(k, 0.46, 0.62) * (1 - ramp(k, 0.72, 1)); return { twist: 0.75 * wind - 0.4 * out, lean: -0.12 * wind + 0.25 * out, look: 1, L: { at, to: along([[0, [0, 0.4, -1]], [WOUND, [0, 1, 0.4]], [GONE, [0, 0.6, -1]], [1, [0, 0.4, -1]]], k), edge: along([[0, [1, 0, 0]], [1, [1, 0, 0]]], k), elbow: along([[0, [-0.6, -1, 0]], [WOUND, [-1, -0.2, 0.3]], [GONE, [-1, -0.4, 0.2]], [1, [-0.6, -1, 0]]], k) } }; };
/** The same as its owner sees it: the arm stays beside the picture and only swings through it. */
export const FLING = (k: number): Stance => ({ look: 1, L: { at: along([[0, [-0.1, -0.12, -0.36]], [0.16, [-0.34, 0, -0.3]], [WOUND, [-0.3, 0.24, -0.32]], [0.44, [-0.32, 0.28, -0.26]], [GONE, [-0.1, 0.27, -0.56]], [0.72, [0.02, -0.16, -0.5]], [1, [-0.1, -0.12, -0.36]]], k), to: along([[0, [0, 0.4, -1]], [WOUND, [0, 1, 0]], [GONE, [0, 0.5, -1]], [1, [0, 0.4, -1]]], k), edge: [1, 0, 0], elbow: [-1, -0.8, 0.2] } });
