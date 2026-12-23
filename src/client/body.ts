// Fighters: a jointed body drawn in one go. Every part is modelled around its own joint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { ITEMS, type Gear } from '../sim/items.ts';
import { SHIN, SOLE, THIGH, bend, type P3 } from './anim.ts';
import { Build, type V3 } from './build.ts';
import { vinyl } from './look.ts';
import { boomboxGeo, headGeo, memo } from './models.ts';
import { paintMaterial } from './paint.ts';

const INK = '#22242e', DARK = '#33363f', BRASS = '#f6c945', CREAM = '#fbe8c8', H = Math.PI / 2;
export const CLOTH = ['#e8553a', '#1b8a84'];
const SHADE = ['#c63f2a', '#13706b'], TROUSERS = ['#4b2e55', '#14304a'], FOLD = ['#3b2344', '#0e2438'];
export const UPPER = 0.3, FORE = 0.3;
/** Shoulders, measured from the waist. */
export const SHOULDER: P3 = [0.29, 0.49, 0];

const wearable = (role: Role, accent: string) => { const b = new Build(); b.main = CLOTH[role]; b.trims = [accent || TROUSERS[role]]; return b; };
type Part = (b: Build, role: Role, leg: string, glove: string) => void;

const chest: Part = (b, role, trim) => {
  const c = CLOTH[role], d = SHADE[role];
  if (role === RAIDER) {
    b.soft(0.53, 0.44, 0.36, c, [0, 0.33, 0], {}, 0.13); b.soft(0.47, 0.3, 0.33, c, [0, 0.13, 0], {}, 0.1);
    // Hoodie: hem, front pocket, hood behind the neck, strings, zip
    b.soft(0.485, 0.07, 0.345, d, [0, 0.03, 0], {}, 0.03); b.soft(0.34, 0.15, 0.05, d, [0, 0.15, -0.155], {}, 0.024); for (const s of [-1, 1]) b.box(0.012, 0.11, 0.014, '#a5321f', [s * 0.12, 0.15, -0.182], { r: [0, 0, s * 0.25] });
    b.add(new THREE.TorusGeometry(0.17, 0.055, 8, 18, 4.4), d, [0, 0.54, 0.03], { r: [H + 0.25, 0, -0.65] }); for (const s of [-1, 1]) { b.tube(0.009, 0.009, 0.15, CREAM, [s * 0.07, 0.43, -0.185], { r: [0.06, 0, s * 0.06] }, 6); b.ball(0.014, CREAM, [s * 0.075, 0.35, -0.188], {}, 6); }
    // Bandolier with jars of brine and a crossbody strap
    for (let k = 0; k < 9; k++) { const t = k / 8, x = -0.2 + t * 0.4, y = 0.5 - t * 0.4, z = -0.187 - Math.sin(t * Math.PI) * 0.012; b.soft(0.07, 0.055, 0.02, trim, [x, y, z], { r: [0, 0, -0.78] }, 0.008); if (k > 1 && k < 7) { b.tube(0.017, 0.017, 0.055, '#a9d86e', [x, y, z - 0.02], { r: [0, 0, 0.78] }, 8); b.tube(0.018, 0.018, 0.014, BRASS, [x - 0.022, y + 0.022, z - 0.02], { r: [0, 0, 0.78] }, 8); } }
    for (let k = 0; k < 7; k++) { const t = k / 6; b.soft(0.075, 0.075, 0.02, trim, [-0.19 + t * 0.38, 0.5 - t * 0.38, 0.178 + Math.sin(t * Math.PI) * 0.01], { r: [0, 0, -0.78] }, 0.008); }
    // Patches on the back
    b.soft(0.12, 0.1, 0.012, BRASS, [-0.12, 0.2, 0.172], { r: [0, 0, 0.12] }, 0.005); for (let k = 0; k < 4; k++) b.box(0.012, 0.03, 0.006, INK, [-0.16 + k * 0.026, 0.255, 0.18], { r: [0, 0, 0.12] });
  } else {
    b.soft(0.55, 0.44, 0.37, c, [0, 0.33, 0], {}, 0.13); b.soft(0.5, 0.3, 0.35, c, [0, 0.13, 0], {}, 0.1);
    // Collar, apron with straps, badge, pens and a tool pocket
    for (const s of [-1, 1]) { b.soft(0.13, 0.05, 0.12, d, [s * 0.09, 0.545, -0.09], { r: [0.5, s * 0.5, s * -0.25] }, 0.018); b.soft(0.055, 0.32, 0.022, '#f4ead0', [s * 0.13, 0.42, -0.183], { r: [0.05, 0, s * -0.05] }, 0.009); b.soft(0.055, 0.36, 0.02, '#f4ead0', [s * 0.1, 0.36, 0.184], { r: [0, 0, s * 0.35] }, 0.008); b.tube(0.017, 0.017, 0.014, BRASS, [s * 0.128, 0.31, -0.205], { r: [H, 0, 0] }, 10); }
    b.soft(0.38, 0.32, 0.04, '#f4ead0', [0, 0.16, -0.17], {}, 0.018); b.box(0.36, 0.006, 0.006, '#cbbd93', [0, 0.3, -0.192]); b.soft(0.24, 0.12, 0.026, '#e6d8b0', [0, 0.1, -0.194], {}, 0.01); b.box(0.006, 0.11, 0.006, '#cbbd93', [0.02, 0.1, -0.208]);
    b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 6), BRASS, [-0.11, 0.24, -0.198], { r: [H, 0, 0] }); b.tube(0.018, 0.018, 0.024, '#ffffff', [-0.11, 0.24, -0.2], { r: [H, 0, 0] }, 8); for (const [x, q] of [[-0.075, '#e8553a'], [-0.045, '#2f7fb8']] as [number, string][]) b.tube(0.008, 0.008, 0.09, q, [x, 0.165, -0.205], {}, 6);
    // Spanner in the other pocket
    b.box(0.018, 0.1, 0.012, '#b9c0c9', [0.075, 0.17, -0.207], { r: [0, 0, -0.15] }); b.ring(0.018, 0.008, '#b9c0c9', [0.083, 0.23, -0.207]);
    b.soft(0.24, 0.12, 0.014, '#f4ead0', [0, 0.2, 0.182], {}, 0.006); for (let k = 0; k < 5; k++) b.box(0.02, 0.05, 0.006, k % 2 ? d : trim, [-0.07 + k * 0.035, 0.2, 0.19]);
  }
  b.tube(0.1, 0.12, 0.1, d, [0, 0.55, 0], {}, 14);
  for (const s of [-1, 1]) { b.ball(0.108, c, [s * 0.255, 0.485, 0], { s: [1, 0.95, 1.05] }, 14); b.ring(0.098, 0.007, d, [s * 0.265, 0.475, 0], { r: [0, H + s * 0.2, 0] }); }
};
const hips: Part = (b, role, trim) => {
  b.soft(0.43, 0.2, 0.31, trim, [0, -0.02, 0], {}, 0.09); b.box(0.47, 0.055, 0.335, INK, [0, 0.03, 0]); b.soft(0.09, 0.068, 0.024, BRASS, [0, 0.03, -0.172], {}, 0.012); b.box(0.045, 0.03, 0.028, INK, [0, 0.03, -0.174]);
  for (const x of [-0.14, 0.14]) for (const s of [-1, 1]) b.box(0.022, 0.072, 0.014, trim, [x, 0.03, s * 0.17]);
  // Pouches and a holster
  for (const [x, z, w] of [[-0.225, -0.06, 0.1], [-0.225, 0.06, 0.09], [-0.13, 0.17, 0.11]]) { const back = z > 0.1, r: V3 = [0, back ? 0 : H, 0]; b.soft(w, 0.105, 0.055, role === RAIDER ? '#8a5a33' : DARK, [x, -0.01, z], { r }, 0.016); b.soft(w + 0.008, 0.042, 0.062, role === RAIDER ? '#6d4526' : INK, [x, 0.03, z], { r }, 0.014); b.ball(0.009, BRASS, [x + (back ? 0 : -0.032), 0.013, z + (back ? 0.033 : 0)], {}, 6); }
  b.soft(0.05, 0.14, 0.09, INK, [0.232, -0.05, 0.03], { r: [0.1, 0, 0] }, 0.018); b.tube(0.028, 0.028, 0.1, '#7fe0f5', [0.11, 0, 0.185], { r: [0, 0, 0.2] }, 10); b.tube(0.02, 0.028, 0.03, '#b9c0c9', [0.1, 0.06, 0.185], { r: [0, 0, 0.2] }, 10);
};
const thigh = (side: number): Part => (b, role, trim) => {
  b.add(new THREE.CapsuleGeometry(0.106, THIGH - 0.05, 3, 12), trim, [0, -THIGH / 2 + 0.01, 0]); b.ball(0.094, trim, [0, -THIGH, 0], {}, 14);
  if (role === RAIDER) { b.soft(0.05, 0.12, 0.13, FOLD[0], [side * 0.092, -0.15, 0], {}, 0.02); b.soft(0.054, 0.035, 0.138, CREAM, [side * 0.093, -0.1, 0], {}, 0.014); b.ball(0.009, BRASS, [side * 0.122, -0.1, 0], {}, 6); } else { b.box(0.02, 0.24, 0.05, '#f4ead0', [side * 0.1, -0.12, 0]); b.ring(0.106, 0.008, FOLD[1], [0, -0.2, 0], { r: [H, 0, 0] }); }
};
const shin: Part = (b, role, trim) => {
  if (role === RAIDER) {
    // Loose trousers, knee patch and a sock
    b.tube(0.094, 0.1, 0.14, trim, [0, -0.075, 0], {}, 16); b.ring(0.099, 0.015, FOLD[0], [0, -0.142, 0], { r: [H, 0, 0] }); b.soft(0.105, 0.095, 0.03, CREAM, [0, -0.02, -0.086], { r: [-0.1, 0, 0] }, 0.014); for (const s of [-1, 1]) for (const y of [-0.045, 0.008]) b.box(0.014, 0.006, 0.006, '#8a5a33', [s * 0.036, y, -0.104]);
    b.tube(0.068, 0.068, 0.08, CREAM, [0, -0.18, 0], {}, 14); b.ring(0.069, 0.007, CLOTH[0], [0, -0.17, 0], { r: [H, 0, 0] });
  } else {
    // Knee pad and a tall rubber boot
    b.tube(0.092, 0.084, 0.08, trim, [0, -0.04, 0], {}, 16); b.soft(0.13, 0.125, 0.045, DARK, [0, -0.012, -0.082], { r: [-0.08, 0, 0] }, 0.02); b.soft(0.09, 0.08, 0.02, BRASS, [0, -0.012, -0.108], { r: [-0.08, 0, 0] }, 0.009);
    b.tube(0.104, 0.09, 0.16, BRASS, [0, -0.165, 0], {}, 16); b.ring(0.104, 0.013, '#d9a92e', [0, -0.09, 0], { r: [H, 0, 0] }); b.box(0.03, 0.06, 0.012, '#d9a92e', [0, -0.12, -0.1]);
  }
};
const foot: Part = (b, role) => {
  if (role === RAIDER) {
    // Sneaker: sole, toe cap, laces, stripe
    b.soft(0.155, 0.04, 0.3, '#ffffff', [0, -0.03, -0.05], {}, 0.016); b.box(0.158, 0.008, 0.29, CLOTH[0], [0, -0.024, -0.05]); b.soft(0.145, 0.1, 0.24, INK, [0, 0.02, -0.03], {}, 0.045); b.soft(0.148, 0.05, 0.09, '#ffffff', [0, -0.004, -0.155], {}, 0.024); b.tube(0.077, 0.077, 0.045, INK, [0, 0.06, 0.02], {}, 14);
    for (let k = 0; k < 3; k++) b.box(0.075, 0.01, 0.012, '#ffffff', [0, 0.055 - k * 0.013, -0.075 - k * 0.026], { r: [0.45, 0, 0] }); for (const s of [-1, 1]) b.ball(0.024, CREAM, [s * 0.073, 0.022, 0.0], { s: [0.25, 1, 1] }, 8);
  } else {
    b.soft(0.17, 0.034, 0.31, INK, [0, -0.033, -0.05], {}, 0.012); for (let k = 0; k < 6; k++) b.box(0.174, 0.016, 0.02, INK, [0, -0.038, -0.17 + k * 0.047]); b.soft(0.16, 0.115, 0.27, BRASS, [0, 0.025, -0.045], {}, 0.052); b.soft(0.163, 0.06, 0.1, '#d9a92e', [0, 0.006, -0.145], {}, 0.028); b.tube(0.09, 0.09, 0.06, BRASS, [0, 0.065, 0.015], {}, 14);
  }
};
const upper: Part = (b, role, _t, _g) => {
  const c = CLOTH[role]; b.add(new THREE.CapsuleGeometry(0.082, UPPER - 0.06, 3, 12), c, [0, -UPPER / 2, 0]); b.ball(0.075, c, [0, -UPPER, 0], {}, 12); for (const y of [0.13, 0.2]) b.ring(0.08, 0.006, SHADE[role], [0, -y, 0], { r: [H + (y - 0.16) * 3, 0, 0] });
  if (role === RAIDER) for (const s of [-1, 1]) { b.soft(0.012, 0.075, 0.075, BRASS, [s * 0.08, -0.13, 0], {}, 0.005); b.ball(0.02, INK, [s * 0.085, -0.13, 0], { s: [0.3, 1, 1] }, 8); } else { b.tube(0.086, 0.086, 0.045, '#f4ead0', [0, -0.16, 0], {}, 16); b.tube(0.0865, 0.0865, 0.012, BRASS, [0, -0.16, 0], {}, 16); }
};
const fore: Part = (b, role, _t, glove) => {
  const c = CLOTH[role]; b.tube(0.074, 0.062, FORE * 0.62, c, [0, -FORE * 0.31, 0], {}, 16); b.ring(0.064, 0.013, SHADE[role], [0, -FORE * 0.61, 0], { r: [H, 0, 0] }); b.tube(0.052, 0.05, FORE * 0.4, role === RAIDER ? glove : BRASS, [0, -FORE * 0.8, 0], {}, 14);
  if (role === RAIDER) { b.tube(0.056, 0.056, 0.03, INK, [0, -FORE * 0.82, 0], {}, 14); b.soft(0.05, 0.02, 0.05, '#bfeee2', [0, -FORE * 0.82, -0.05], { r: [H, 0, 0] }, 0.008); } else { b.tube(0.064, 0.058, 0.05, glove, [0, -FORE * 0.8, 0], {}, 14); }
};
/** A fist around an upright grip at the origin. The palm is on `side`, and the fingers close around the front. */
export const fist = (side: number): Part => (b, role, _t, glove) => {
  const knuckle = role === RAIDER ? INK : '#d9a92e';
  b.soft(0.05, 0.12, 0.115, glove, [side * 0.052, 0.0, 0.022], {}, 0.024); b.ball(0.052, glove, [side * 0.045, -0.02, 0.07], {}, 12);
  for (let k = 0; k < 4; k++) { const y = 0.045 - k * 0.029; b.add(new THREE.CapsuleGeometry(0.0155, 0.05, 2, 6), glove, [side * 0.045, y, -0.048], { r: [H, 0, 0] }); b.add(new THREE.CapsuleGeometry(0.0155, 0.052, 2, 6), glove, [side * 0.004, y, -0.068], { r: [0, 0, H] }); b.add(new THREE.CapsuleGeometry(0.0145, 0.026, 2, 6), glove, [side * -0.042, y, -0.044], { r: [H, 0, 0] }); b.ball(0.0165, knuckle, [side * 0.066, y, -0.07], {}, 7); }
  b.add(new THREE.CapsuleGeometry(0.019, 0.055, 2, 6), glove, [side * 0.0, 0.055, 0.045], { r: [0.9, 0, side * 1.1] }); b.soft(0.012, 0.075, 0.07, knuckle, [side * 0.079, 0, 0.02], {}, 0.005);
};

/** Joints in drawing order. */
const JOINTS = ['chest', 'hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upperL', 'foreL', 'handL', 'upperR', 'foreR', 'handR'] as const;
type Joint = (typeof JOINTS)[number];
const PARTS: Record<Joint, Part> = { chest, hips, thighL: thigh(-1), shinL: shin, footL: foot, thighR: thigh(1), shinR: shin, footR: foot, upperL: upper, foreL: fore, handL: fist(-1), upperR: upper, foreR: fore, handR: fist(1) };
const partGeo = (j: Joint, role: Role, accent: string, coarse = false) => { const b = wearable(role, accent); b.coarse = coarse; PARTS[j](b, role, accent || TROUSERS[role], accent || (role === RAIDER ? '#5a3a66' : BRASS)); return b.geo(); };

/** The whole figure in one geometry. Each vertex follows exactly one joint and is stored around it. */
const figure = (role: Role, accent: string, coarse = false) => memo(`fig${role}${accent}${coarse}`, () => joined((j) => partGeo(j, role, accent, coarse)));
const joined = (make: (j: Joint) => THREE.BufferGeometry) => mergeGeometries(JOINTS.map((j, n) => {
  const g = make(j), c = g.attributes.position.count, at = new Uint16Array(c * 4), w = new Float32Array(c * 4);
  for (let i = 0; i < c; i++) { at[i * 4] = n; w[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g;
}));

/** A few simple shapes with the same joints, for the shadow. */
const ROUGH: Record<Joint, (b: Build) => unknown> = {
  chest: (b) => b.box(0.52, 0.52, 0.33, 0, [0, 0.27, 0]).ball(0.33, 0, [0, 0.93, 0], {}, 9).tube(0.36, 0.36, 0.05, 0, [0, 1.08, 0], {}, 10), hips: (b) => b.box(0.44, 0.2, 0.3, 0, [0, 0, 0]),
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
  body.position.y = 0.56; body.add(j.chest, j.hips, aim); aim.position.y = 0.5; aim.add(gun);
  for (const s of ['L', 'R'] as const) { body.add(j[`thigh${s}`], j[`upper${s}`], j[`fore${s}`], j[`hand${s}`]); j[`thigh${s}`].add(j[`shin${s}`]); j[`shin${s}`].add(j[`foot${s}`]); j[`thigh${s}`].position.set(s === 'L' ? -0.115 : 0.115, 0, 0); j[`thigh${s}`].rotation.order = 'YXZ'; j[`shin${s}`].position.y = -THIGH; j[`foot${s}`].position.y = -SHIN; }
  const face = (coarse: boolean) => memo(`h${role}${look.slice(0, 3)}${coarse}`, () => headGeo(role, look, coarse)), head = new THREE.Mesh(face(false), vinyl); head.position.y = 0.63; j.chest.add(head);
  const skin = new THREE.SkinnedMesh(figure(role, accent), SUIT(role, gear));
  skin.bind(new THREE.Skeleton(JOINTS.map((n) => j[n]), JOINTS.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  // Generous, so a figure is not hidden while one of its hands is still in view.
  skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2); skin.boundingBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
  const pack = new THREE.Mesh(boomboxGeo(), vinyl); pack.scale.setScalar(0.85); pack.visible = false; body.add(pack);
  root.add(body, skin);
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
