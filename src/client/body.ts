// Fighters: a jointed body drawn in one go. Every part is modelled around its own joint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { ITEMS, type Gear } from '../sim/items.ts';
import { HIP, SHIN, SOLE, THIGH, bend, type P3 } from './anim.ts';
import { Build, type V3 } from './build.ts';
import { vinyl } from './look.ts';
import { beaconGeo, headGeo, memo } from './models.ts';
import { AMBER, BONE, GUN, INK, SAND, SIDE, SIDE_DARK, STEEL } from './palette.ts';
import { paintMaterial } from './paint.ts';

const H = Math.PI / 2;
export const CLOTH = SIDE;
/** By side: vest, its pouches, trousers, their folds, boots and gloves. */
const VEST = ['#75623f', '#303a42'], POUCH = ['#5f4f32', '#242c33'], TROUSERS = ['#a08a60', '#46525b'], FOLD = ['#857149', '#38434b'], BOOT = ['#6b5232', '#23282c'], GLOVE = ['#4a3d2a', '#262c31'];
export const UPPER = 0.3, FORE = 0.3;
/** Shoulders, measured from the waist. */
export const SHOULDER: P3 = [0.262, 0.485, 0];
/** Heads are modelled large, for badges. On a body they are smaller. */
export const HEAD: P3 = [0.65, 0.72, 0.72];

const wearable = (role: Role, accent: string) => { const b = new Build(); b.main = CLOTH[role]; b.trims = [accent || TROUSERS[role]]; return b; };
type Part = (b: Build, role: Role, leg: string, glove: string) => void;

const chest: Part = (b, role) => {
  const c = CLOTH[role], d = SIDE_DARK[role], v = VEST[role], q = POUCH[role];
  b.soft(0.53, 0.44, 0.36, c, [0, 0.33, 0], {}, 0.13); b.soft(0.47, 0.3, 0.33, c, [0, 0.13, 0], {}, 0.1); b.soft(0.485, 0.06, 0.345, d, [0, 0.03, 0], {}, 0.026);
  // Vest: plates in front and behind, side straps, shoulder straps
  b.soft(0.4, 0.4, 0.09, v, [0, 0.29, -0.165], {}, 0.04); b.soft(0.4, 0.42, 0.09, v, [0, 0.29, 0.165], {}, 0.04); for (const y of [0.2, 0.33]) b.soft(0.555, 0.07, 0.3, q, [0, y, 0], {}, 0.03);
  for (const s of [-1, 1]) { b.soft(0.085, 0.05, 0.36, v, [s * 0.14, 0.545, 0], {}, 0.022); b.soft(0.05, 0.035, 0.05, INK, [s * 0.14, 0.55, -0.15], { r: [0.5, 0, 0] }, 0.01); }
  for (const y of [0.4, 0.44]) for (const z of [-0.212, 0.212]) b.box(0.32, 0.014, 0.006, q, [0, y, z]);
  if (role === RAIDER) {
    // Magazines in three pouches, a scarf and a knife on the strap
    for (let k = -1; k <= 1; k++) { b.soft(0.1, 0.15, 0.06, q, [k * 0.115, 0.17, -0.225], {}, 0.018); b.box(0.074, 0.07, 0.036, GUN, [k * 0.115, 0.265, -0.226]); b.box(0.03, 0.13, 0.008, SAND, [k * 0.115, 0.19, -0.258]); }
    b.add(new THREE.TorusGeometry(0.135, 0.06, 8, 18), '#d8c59a', [0, 0.565, -0.01], { r: [H - 0.12, 0, 0] }); for (let k = 0; k < 9; k++) { const a = k * 0.698; b.box(0.03, 0.05, 0.012, d, [Math.sin(a) * 0.19, 0.57, Math.cos(a) * 0.19 - 0.01], { r: [0, a, 0.6] }); } b.add(new THREE.ConeGeometry(0.1, 0.17, 4), '#d8c59a', [0.02, 0.47, -0.2], { r: [Math.PI, 0.78, 0], s: [1, 1, 0.45] });
    b.soft(0.035, 0.14, 0.03, INK, [-0.145, 0.43, -0.222], { r: [0, 0, 0.1] }, 0.01); b.box(0.02, 0.05, 0.02, STEEL, [-0.152, 0.52, -0.222], { r: [0, 0, 0.1] });
  } else {
    // Radio with an aerial and a hand set, two wide pouches, name tape
    for (const s of [-1, 1]) { b.soft(0.15, 0.13, 0.06, q, [s * 0.085, 0.16, -0.225], {}, 0.018); b.soft(0.155, 0.05, 0.066, v, [s * 0.085, 0.21, -0.226], {}, 0.015); b.ball(0.01, STEEL, [s * 0.085, 0.195, -0.262], {}, 6); }
    b.soft(0.065, 0.13, 0.05, INK, [0.145, 0.41, -0.222], {}, 0.012); b.box(0.045, 0.03, 0.006, '#8fd0a0', [0.145, 0.43, -0.25]); b.tube(0.006, 0.008, 0.26, INK, [0.165, 0.58, -0.215], { r: [0, 0, -0.1] }, 5); b.ball(0.012, INK, [0.152, 0.71, -0.215], {}, 5);
    b.soft(0.1, 0.12, 0.13, d, [0, 0.55, 0.01], {}, 0.03); b.add(new THREE.TorusGeometry(0.115, 0.036, 8, 18), v, [0, 0.555, 0], { r: [H, 0, 0] });
  }
  // Chest tape, and a large patch of the side on the back over a small pack
  b.soft(0.14, 0.05, 0.012, c, [-0.06, 0.4, -0.215], {}, 0.005); b.box(0.09, 0.012, 0.006, BONE, [-0.06, 0.4, -0.223]);
  b.soft(0.3, 0.26, 0.1, q, [0, 0.25, 0.235], {}, 0.035); b.soft(0.31, 0.09, 0.11, v, [0, 0.36, 0.236], {}, 0.03); b.soft(0.19, 0.12, 0.012, c, [0, 0.235, 0.286], {}, 0.005); for (const s of [-1, 1]) b.box(0.085, 0.024, 0.008, BONE, [s * 0.028, 0.235, 0.294], { r: [0, 0, s * (role === RAIDER ? -0.6 : 0.6)] }); b.tube(0.04, 0.04, 0.3, SAND, [0, 0.09, 0.24], { r: [0, 0, H] }, 10);
  b.tube(0.1, 0.12, 0.1, d, [0, 0.55, 0], {}, 14);
  for (const s of [-1, 1]) { b.ball(0.108, c, [s * 0.255, 0.485, 0], { s: [1, 0.95, 1.05] }, 14); b.ring(0.098, 0.007, d, [s * 0.265, 0.475, 0], { r: [0, H + s * 0.2, 0] }); }
};
const hips: Part = (b, role, trim) => {
  const q = POUCH[role];
  b.soft(0.43, 0.2, 0.31, trim, [0, -0.02, 0], {}, 0.09); b.soft(0.475, 0.07, 0.345, q, [0, 0.03, 0], {}, 0.02); b.soft(0.1, 0.058, 0.03, GUN, [0, 0.03, -0.172], {}, 0.012); b.box(0.05, 0.026, 0.034, STEEL, [0, 0.03, -0.174]);
  // Pouches, holster with a sidearm, bottle
  for (const [x, z, w] of [[-0.24, -0.06, 0.1], [-0.24, 0.06, 0.09], [-0.13, 0.18, 0.12]]) { const back = z > 0.1, r: V3 = [0, back ? 0 : H, 0]; b.soft(w, 0.12, 0.06, VEST[role], [x, -0.012, z], { r }, 0.016); b.soft(w + 0.008, 0.045, 0.066, q, [x, 0.035, z], { r }, 0.014); }
  b.soft(0.05, 0.17, 0.1, INK, [0.236, -0.06, 0.02], { r: [0.1, 0, 0] }, 0.018); b.soft(0.035, 0.075, 0.045, GUN, [0.24, 0.05, 0.045], { r: [0.3, 0, 0] }, 0.012); b.tube(0.04, 0.04, 0.11, role === RAIDER ? '#59633f' : GUN, [0.1, -0.01, 0.19], {}, 12); b.tube(0.02, 0.02, 0.03, INK, [0.1, 0.06, 0.19], {}, 8);
};
const thigh = (side: number): Part => (b, role, trim) => {
  b.tube(0.112, 0.09, THIGH - 0.04, trim, [0, -THIGH / 2 + 0.01, 0], {}, 16); b.ball(0.111, trim, [0, -0.02, 0], {}, 14); b.ball(0.091, trim, [0, -THIGH, 0], {}, 14); for (const y of [0.19, 0.3]) b.ring(0.099 - y * 0.02, 0.007, FOLD[role], [0, -y, 0], { r: [H + (y - 0.24) * 3, 0, 0] });
  // Cargo pocket with a flap
  b.soft(0.05, 0.13, 0.13, FOLD[role], [side * 0.094, -0.2, 0], {}, 0.02); b.soft(0.056, 0.04, 0.138, trim, [side * 0.095, -0.15, 0], {}, 0.014); b.ball(0.009, INK, [side * 0.124, -0.15, 0], {}, 6);
  if (side > 0) { b.box(0.215, 0.022, 0.215, POUCH[role], [0, -0.1, 0]); }
};
const shin: Part = (b, role, trim) => {
  // Knee pad, bloused trousers and a laced boot
  b.tube(0.09, 0.096, 0.13, trim, [0, -0.075, 0], {}, 16); b.tube(0.096, 0.084, 0.1, trim, [0, -0.185, 0], {}, 16); b.ring(0.089, 0.017, FOLD[role], [0, -0.228, 0], { r: [H, 0, 0] });
  b.soft(0.13, 0.145, 0.045, VEST[role], [0, -0.012, -0.08], { r: [-0.08, 0, 0] }, 0.02); b.soft(0.092, 0.1, 0.022, POUCH[role], [0, -0.012, -0.106], { r: [-0.08, 0, 0] }, 0.009); for (const y of [-0.045, 0.02]) b.ring(0.096, 0.007, INK, [0, y, 0], { r: [H, 0, 0] });
  b.tube(0.078, 0.074, 0.13, BOOT[role], [0, -0.29, 0], {}, 16); b.ring(0.079, 0.009, INK, [0, -0.236, 0], { r: [H, 0, 0] }); for (let k = 0; k < 4; k++) b.box(0.048, 0.008, 0.01, SAND, [0, -0.255 - k * 0.026, -0.078]);
};
const foot: Part = (b, role) => {
  const c = BOOT[role];
  b.soft(0.168, 0.036, 0.31, INK, [0, -0.032, -0.05], {}, 0.012); for (let k = 0; k < 6; k++) b.box(0.172, 0.016, 0.02, INK, [0, -0.038, -0.17 + k * 0.047]);
  b.soft(0.152, 0.11, 0.265, c, [0, 0.022, -0.04], {}, 0.048); b.soft(0.156, 0.06, 0.09, role === RAIDER ? '#57421f' : INK, [0, 0.004, -0.148], {}, 0.026); b.tube(0.084, 0.086, 0.06, c, [0, 0.065, 0.015], {}, 14); for (let k = 0; k < 3; k++) b.box(0.07, 0.01, 0.012, SAND, [0, 0.07 - k * 0.012, -0.075 - k * 0.026], { r: [0.45, 0, 0] });
};
const upper: Part = (b, role) => {
  const c = CLOTH[role], out = 0.082; b.add(new THREE.CapsuleGeometry(0.082, UPPER - 0.06, 3, 12), c, [0, -UPPER / 2, 0]); b.ball(0.075, c, [0, -UPPER, 0], {}, 12); for (const y of [0.13, 0.2]) b.ring(0.08, 0.006, SIDE_DARK[role], [0, -y, 0], { r: [H + (y - 0.16) * 3, 0, 0] });
  // Arm patch on both sides: chevrons up for Raiders, down for Wardens
  for (const s of [-1, 1]) { b.soft(0.012, 0.095, 0.085, POUCH[role], [s * out, -0.12, 0], {}, 0.005); for (const y of [-0.1, -0.13]) for (const t of [-1, 1]) b.box(0.006, 0.014, 0.036, AMBER, [s * (out + 0.007), y, t * 0.0145], { r: [t * (role === RAIDER ? 0.6 : -0.6), 0, 0] }); }
  b.soft(0.07, 0.05, 0.1, VEST[role], [0, -UPPER - 0.005, 0.045], {}, 0.02);
};
const fore: Part = (b, role, _t, glove) => {
  const c = CLOTH[role]; b.tube(0.074, 0.062, FORE * 0.62, c, [0, -FORE * 0.31, 0], {}, 16); b.ring(0.064, 0.013, SIDE_DARK[role], [0, -FORE * 0.61, 0], { r: [H, 0, 0] }); b.tube(0.052, 0.05, FORE * 0.4, glove, [0, -FORE * 0.8, 0], {}, 14);
  b.tube(0.056, 0.056, 0.03, INK, [0, -FORE * 0.82, 0], {}, 14); if (role === RAIDER) b.soft(0.05, 0.02, 0.05, '#a9c4b0', [0, -FORE * 0.82, -0.05], { r: [H, 0, 0] }, 0.008); else { b.soft(0.085, 0.09, 0.02, GUN, [0, -FORE * 0.55, -0.068], { r: [-0.06, 0, 0] }, 0.01); b.box(0.066, 0.06, 0.006, '#7fb0c8', [0, -FORE * 0.55, -0.08], { r: [-0.06, 0, 0] }); }
};
/** A fist around an upright grip at the origin. The palm is on `side`, and the fingers close around the front. */
export const fist = (side: number): Part => (b, role, _t, glove) => {
  const knuckle = role === RAIDER ? '#2f2719' : INK;
  b.soft(0.05, 0.12, 0.115, glove, [side * 0.052, 0.0, 0.022], {}, 0.024); b.ball(0.052, glove, [side * 0.045, -0.02, 0.07], {}, 12);
  for (let k = 0; k < 4; k++) { const y = 0.045 - k * 0.029; b.add(new THREE.CapsuleGeometry(0.0155, 0.05, 2, 6), glove, [side * 0.045, y, -0.048], { r: [H, 0, 0] }); b.add(new THREE.CapsuleGeometry(0.0155, 0.052, 2, 6), glove, [side * 0.004, y, -0.068], { r: [0, 0, H] }); b.add(new THREE.CapsuleGeometry(0.0145, 0.026, 2, 6), glove, [side * -0.042, y, -0.044], { r: [H, 0, 0] }); b.ball(0.0165, knuckle, [side * 0.066, y, -0.07], {}, 7); }
  b.add(new THREE.CapsuleGeometry(0.019, 0.055, 2, 6), glove, [side * 0.0, 0.055, 0.045], { r: [0.9, 0, side * 1.1] }); b.soft(0.012, 0.075, 0.07, knuckle, [side * 0.079, 0, 0.02], {}, 0.005);
};

/** Joints in drawing order. */
const JOINTS = ['chest', 'hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upperL', 'foreL', 'handL', 'upperR', 'foreR', 'handR'] as const;
type Joint = (typeof JOINTS)[number];
const PARTS: Record<Joint, Part> = { chest, hips, thighL: thigh(-1), shinL: shin, footL: foot, thighR: thigh(1), shinR: shin, footR: foot, upperL: upper, foreL: fore, handL: fist(-1), upperR: upper, foreR: fore, handR: fist(1) };
const partGeo = (j: Joint, role: Role, accent: string, coarse = false) => { const b = wearable(role, accent); b.coarse = coarse; PARTS[j](b, role, accent || TROUSERS[role], accent || GLOVE[role]); const g = b.geo(); return j === 'chest' ? g.scale(0.9, 1, 0.88) : j === 'hips' ? g.scale(0.92, 1, 0.88) : g; };

/** The whole figure in one geometry. Each vertex follows exactly one joint and is stored around it. */
const figure = (role: Role, accent: string, coarse = false) => memo(`fig${role}${accent}${coarse}`, () => joined((j) => partGeo(j, role, accent, coarse)));
const joined = (make: (j: Joint) => THREE.BufferGeometry) => mergeGeometries(JOINTS.map((j, n) => {
  const g = make(j), c = g.attributes.position.count, at = new Uint16Array(c * 4), w = new Float32Array(c * 4);
  for (let i = 0; i < c; i++) { at[i * 4] = n; w[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g;
}));

/** A few simple shapes with the same joints, for the shadow. */
const ROUGH: Record<Joint, (b: Build) => unknown> = {
  chest: (b) => b.box(0.47, 0.52, 0.3, 0, [0, 0.27, 0]).ball(0.21, 0, [0, 0.8, 0], {}, 9), hips: (b) => b.box(0.44, 0.2, 0.3, 0, [0, 0, 0]),
  thighL: (b) => b.tube(0.1, 0.09, THIGH, 0, [0, -THIGH / 2, 0], {}, 6), shinL: (b) => b.tube(0.09, 0.09, SHIN, 0, [0, -SHIN / 2, 0], {}, 6), footL: (b) => b.box(0.15, 0.08, 0.29, 0, [0, 0, -0.05]), thighR: (b) => ROUGH.thighL(b), shinR: (b) => ROUGH.shinL(b), footR: (b) => ROUGH.footL(b),
  upperL: (b) => b.tube(0.085, 0.08, UPPER, 0, [0, -UPPER / 2, 0], {}, 6), foreL: (b) => b.tube(0.075, 0.055, FORE, 0, [0, -FORE / 2, 0], {}, 6), handL: (b) => b.box(0.11, 0.12, 0.13, 0, [0, 0, 0]), upperR: (b) => ROUGH.upperL(b), foreR: (b) => ROUGH.foreL(b), handR: (b) => b.box(0.11, 0.12, 0.13, 0, [0, 0, 0]).box(0.09, 0.12, 0.8, 0, [-0.03, 0.12, -0.25]),
};
export const outline = () => memo('outline', () => joined((j) => { const b = new Build(); ROUGH[j](b); return b.geo(); }));

export interface Arm { upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D }
const DOWN = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), tip = new THREE.Vector3();
/** Where the wrist is on a fist, before it is turned. */
const wrist = (side: number, q: THREE.Quaternion) => tip.set(side * 0.05, -0.028, 0.095).applyQuaternion(q);
const aimAt = (o: THREE.Object3D, a: P3, b: P3) => { o.position.set(...a); o.quaternion.setFromUnitVectors(DOWN, dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()); };
/** Puts a hand somewhere and lets the arm follow. */
export function place(arm: Arm, side: number, shoulder: P3, hand: THREE.Vector3, turn: THREE.Quaternion, pole: P3) {
  arm.hand.position.copy(hand); arm.hand.quaternion.copy(turn);
  const w = wrist(side, turn), end: P3 = [hand.x + w.x, hand.y + w.y, hand.z + w.z], elbow = bend(shoulder, end, pole, UPPER, FORE);
  aimAt(arm.upper, shoulder, elbow); aimAt(arm.fore, elbow, end);
}

export interface Rigged {
  root: THREE.Group; body: THREE.Group; chest: THREE.Object3D; hips: THREE.Object3D; head: THREE.Mesh; aim: THREE.Group; gun: THREE.Group; pack: THREE.Mesh; skin: THREE.SkinnedMesh;
  /** Body and head, close up and from far away. */
  near: [THREE.BufferGeometry, THREE.BufferGeometry]; far: [THREE.BufferGeometry, THREE.BufferGeometry];
  legL: { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D }; legR: { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D }; armL: Arm; armR: Arm;
}
const SUIT = (role: Role, gear: Gear) => { const p = ITEMS[(gear[2] || 0) - 1]?.paint; return p ? paintMaterial(p, CLOTH[role]) : paintMaterial({ p: 'solid', c: [CLOTH[role], '', ''] }, CLOTH[role], true); };
export function makeFighter(role: Role, look: Look, gear: Gear = []): Rigged {
  const accent = LOOK.accent[look[3]], root = new THREE.Group(), body = new THREE.Group(), aim = new THREE.Group(), gun = new THREE.Group(), j = {} as Record<Joint, THREE.Bone>;
  for (const n of JOINTS) j[n] = new THREE.Bone();
  body.position.y = HIP; body.add(j.chest, j.hips, aim); aim.position.y = 0.5; aim.add(gun);
  for (const s of ['L', 'R'] as const) { body.add(j[`thigh${s}`], j[`upper${s}`], j[`fore${s}`], j[`hand${s}`]); j[`thigh${s}`].add(j[`shin${s}`]); j[`shin${s}`].add(j[`foot${s}`]); j[`thigh${s}`].position.set(s === 'L' ? -0.108 : 0.108, 0, 0); j[`thigh${s}`].rotation.order = 'YXZ'; j[`shin${s}`].position.y = -THIGH; j[`foot${s}`].position.y = -SHIN; }
  const face = (coarse: boolean) => memo(`h${role}${look.slice(0, 3)}${coarse}`, () => headGeo(role, look, coarse)), head = new THREE.Mesh(face(false), vinyl); head.position.y = 0.6; head.scale.set(...HEAD); j.chest.add(head);
  const skin = new THREE.SkinnedMesh(figure(role, accent), SUIT(role, gear));
  skin.bind(new THREE.Skeleton(JOINTS.map((n) => j[n]), JOINTS.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  // Generous, so a figure is not hidden while one of its hands is still in view.
  skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2); skin.boundingBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
  const pack = new THREE.Mesh(beaconGeo(), vinyl); pack.scale.setScalar(0.85); pack.visible = false; body.add(pack);
  root.add(body, skin); head.receiveShadow = skin.receiveShadow = pack.receiveShadow = true;
  const leg = (s: 'L' | 'R') => ({ thigh: j[`thigh${s}`], shin: j[`shin${s}`], foot: j[`foot${s}`] }), arm = (s: 'L' | 'R'): Arm => ({ upper: j[`upper${s}`], fore: j[`fore${s}`], hand: j[`hand${s}`] });
  return { root, body, chest: j.chest, hips: j.hips, head, aim, gun, pack, skin, near: [skin.geometry, head.geometry], far: [figure(role, accent, true), face(true)], legL: leg('L'), legR: leg('R'), armL: arm('L'), armR: arm('R') };
}

/** Both arms for the first-person view, with the same sleeves and gloves. */
export function makeArms(role: Role, look: Look, gear: Gear = []) {
  const accent = LOOK.accent[look[3]], mat = SUIT(role, gear), part = (n: Joint) => new THREE.Mesh(memo(`arm${n}${role}${accent}`, () => partGeo(n, role, accent)), mat);
  const make = (s: 'L' | 'R'): Arm => ({ upper: part(`upper${s}`), fore: part(`fore${s}`), hand: part(`hand${s}`) });
  return { L: make('L'), R: make('R') };
}
/** How the left hand turns to carry something from below: palm up, fingers around the far side. */
export const UNDER = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
export const ANKLE = SOLE;
