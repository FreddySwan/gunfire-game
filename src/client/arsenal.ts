// What every weapon looks like. Main colour `m` and trim `t` are painted by skins, the rest stays as it is.
// Grip at the origin, muzzle towards -Z, metres.
import * as THREE from 'three';
import type { Handling, P3 } from './anim.ts';
import { Build, type V3 } from './build.ts';
import { AMBER, BONE, GUN, OLIVE, SAND } from './palette.ts';

export const INK = '#1b1e1f';
const STEEL = '#6f777b', DARK = '#33383b', BRASS = '#d9a83c', WOOD = '#7a5233', RED = '#c8452e', ICE = '#8fe3ff', GLASS = '#7fb8c9';
const H = Math.PI / 2, ACROSS: V3 = [0, 0, H], ALONG: V3 = [-H, 0, 0];

export type Shell = 'brass' | 'long' | 'red';
export interface Def extends Handling {
  body(b: Build, m: string, t: string): void; muzzle: number;
  clip(b: Build, m: string, t: string): void;
  bolt?(b: Build, m: string, t: string): void;
  /** Rounds that can be seen, last one to be fired first. */
  n: number; round(b: Build, i: number): void;
  /** The rounds sit in the body, not in the part that is swapped. */
  fixed?: boolean;
  /** Little lights at the back: how full the magazine is. */
  pips: P3;
  port?: P3; shell?: Shell;
  /** Bolt or pump worked by hand after each shot. */
  manual?: boolean;
  /** Barrels that spin while firing, around an axis at this height. */
  turns?: number;
  /** Cylinder that moves on by this angle with every shot, around an axis at this height. */
  step?: [height: number, angle: number];
  /** Swung instead of fired: no rounds and no lights. */
  melee?: boolean;
  /** Held in one hand and swung from the wrist. */
  light?: boolean;
}

const screw = (b: Build, x: number, y: number, z: number, r = 0.009) => { for (const s of [-1, 1]) b.tube(r, r, 0.006, '#b9c0c9', [s * x, y, z], { r: ACROSS }, 6); };
function grip(b: Build, z = 0.03, y = -0.08, c = INK, guard = true) {
  b.soft(0.072, 0.18, 0.095, c, [0, y, z], { r: [0.22, 0, 0] }, 0.028);
  for (let k = 0; k < 4; k++) b.soft(0.077, 0.012, 0.085, DARK, [0, y + 0.045 - k * 0.03, z + 0.01 - k * 0.0065], { r: [0.22, 0, 0] }, 0.005);
  b.soft(0.078, 0.018, 0.1, DARK, [0, y - 0.088, z - 0.02], { r: [0.22, 0, 0] }, 0.008);
  if (!guard) return;
  b.add(new THREE.TorusGeometry(0.042, 0.007, 6, 14, Math.PI), STEEL, [0, y + 0.05, z - 0.09], { r: [0, H, Math.PI] }); b.box(0.012, 0.04, 0.01, '#c8ced6', [0, y + 0.045, z - 0.085], { r: [0.3, 0, 0] });
}
/** Ribbed rail along the top. */
const rail = (b: Build, y: number, z: number, len: number, w = 0.04) => { b.box(w, 0.012, len, DARK, [0, y, z]); for (let k = 0, n = Math.round(len / 0.028); k < n; k++) b.box(w + 0.008, 0.01, 0.014, STEEL, [0, y + 0.01, z - len / 2 + 0.014 + k * 0.028]); };
const irons = (b: Build, y: number, front: number, rear: number) => { b.box(0.01, 0.04, 0.014, INK, [0, y + 0.02, front]); b.ball(0.007, RED, [0, y + 0.042, front], {}, 6); for (const s of [-1, 1]) b.box(0.012, 0.032, 0.016, INK, [s * 0.017, y + 0.016, rear]); };
const slots = (b: Build, x: number, y: number, z: number, n: number, step: number, c = DARK) => { for (const s of [-1, 1]) for (let k = 0; k < n; k++) b.soft(0.008, 0.04, step * 0.5, c, [s * x, y, z - k * step], {}, 0.003); };
const cart = (b: Build, x: number, y: number, z: number, k = 1, tip = '#c9703a') => { b.tube(0.0125 * k, 0.0125 * k, 0.05 * k, BRASS, [x, y, z], { r: ALONG }, 8); b.add(new THREE.ConeGeometry(0.0115 * k, 0.026 * k, 8), tip, [x, y, z - 0.037 * k], { r: ALONG }); b.tube(0.0145 * k, 0.0145 * k, 0.006 * k, '#b98a2c', [x, y, z + 0.024 * k], { r: ALONG }, 8); };
const shotshell = (b: Build, x: number, y: number, z: number, r: V3 = ALONG) => { const e = new THREE.Euler(...r), d = new THREE.Vector3(0, 1, 0).applyEuler(e); b.tube(0.019, 0.019, 0.07, '#d6453a', [x, y, z], { r }, 9); b.tube(0.021, 0.021, 0.022, BRASS, [x - d.x * 0.042, y - d.y * 0.042, z - d.z * 0.042], { r }, 9); };
/** Open-sided magazine, so the stack of rounds shows. `tilt` leans it forward. */
function box(b: Build, w: number, h: number, d: number, c: string, base: string, p: P3, tilt = 0) {
  const at = (y: number, z: number): V3 => [p[0], p[1] + y * Math.cos(tilt) - z * Math.sin(tilt), p[2] + y * Math.sin(tilt) + z * Math.cos(tilt)], o = { r: [tilt, 0, 0] as V3 };
  b.soft(w, h, 0.022, c, at(0, -d / 2 + 0.011), o, 0.008); b.soft(w, h, 0.022, c, at(0, d / 2 - 0.011), o, 0.008); b.box(0.008, h, d - 0.03, DARK, at(0, 0), o);
  b.soft(w, 0.034, d, c, at(h / 2 - 0.017, 0), o, 0.008); b.soft(w + 0.014, 0.03, d + 0.016, base, at(-h / 2, 0), o, 0.01);
  for (const s of [-1, 1]) b.box(0.006, h, 0.008, c, [p[0] + (s * w) / 2, at(0, 0)[1], at(0, 0)[2]], o);
}
const stackIn = (p: P3, tilt: number, top: number, step: number) => (b: Build, i: number) => { const y = top - i * step, z = (i % 2 ? 1 : -1) * 0.004; cart(b, i % 2 ? 0.014 : -0.014, p[1] + y * Math.cos(tilt), p[2] + 0.008 + y * Math.sin(tilt) + z, 1.25); };

/** Barrel with a muzzle brake that ends at `end`. */
function barrel(b: Build, y: number, from: number, end: number, r = 0.02, brake = 0.034, c = STEEL) {
  b.pipe(r, r, from - end - 0.07, c, [0, y, (from + end + 0.07) / 2], 14); b.pipe(brake, brake * 0.9, 0.09, GUN, [0, y, end + 0.045], 14); b.pipe(r * 0.75, r * 0.75, 0.092, INK, [0, y, end + 0.044], 10);
  for (let k = 0; k < 3; k++) b.box(brake * 2.1, 0.013, 0.011, INK, [0, y, end + 0.022 + k * 0.023]);
}
/** Thick tube that swallows the bang. */
function silencer(b: Build, y: number, from: number, end: number, r: number, c: string) { b.pipe(r, r, from - end, c, [0, y, (from + end) / 2], 18); for (const z of [from - 0.012, end + 0.012]) b.pipe(r * 1.06, r * 1.06, 0.018, GUN, [0, y, z], 18); b.pipe(r * 0.4, r * 0.4, 0.004, INK, [0, y, end - 0.001], 10); for (let k = 0; k < 4; k++) b.ring(r, 0.003, INK, [0, y, from - ((from - end) * (k + 1)) / 5]); }
/** Handguard with vents and side rails. */
function guard(b: Build, y: number, z: number, len: number, c: string, w = 0.082, h = 0.085) {
  b.soft(w, h, len, c, [0, y, z], {}, 0.02); const n = Math.round(len / 0.05);
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) b.soft(0.008, h * 0.34, 0.028, INK, [s * w * 0.49, y + h * 0.06, z - len / 2 + (k + 0.5) * (len / n)], {}, 0.004);
  for (let k = 0; k < n * 2; k++) b.box(w * 0.46, 0.01, 0.012, DARK, [0, y - h / 2 - 0.004, z - len / 2 + (k + 0.5) * (len / n / 2)]);
}
/** Adjustable stock on a tube. */
function stock(b: Build, y: number, z: number, c: string) { b.pipe(0.021, 0.021, 0.2, GUN, [0, y, z], 12); b.soft(0.052, 0.07, 0.15, c, [0, y - 0.012, z + 0.06], {}, 0.018); b.soft(0.054, 0.15, 0.05, c, [0, y - 0.045, z + 0.12], {}, 0.016); b.box(0.036, 0.018, 0.13, c, [0, y - 0.085, z + 0.055], { r: [-0.55, 0, 0] }); b.soft(0.056, 0.158, 0.02, INK, [0, y - 0.045, z + 0.15], {}, 0.008); }
/** Small sight with a glowing dot. */
function dot(b: Build, y: number, z: number, c = RED) { b.soft(0.05, 0.022, 0.09, GUN, [0, y + 0.012, z], {}, 0.008); for (const s of [-1, 1]) b.box(0.007, 0.05, 0.018, GUN, [s * 0.025, y + 0.045, z]); b.box(0.057, 0.007, 0.02, GUN, [0, y + 0.072, z]); b.ball(0.004, c, [0, y + 0.048, z - 0.01], {}, 6); b.tube(0.01, 0.01, 0.012, STEEL, [0.034, y + 0.018, z + 0.015], { r: ACROSS }, 8); }
/** Telescopic sight on two rings. */
function scope(b: Build, y: number, z: number, c: string, k = 1) {
  b.pipe(0.024 * k, 0.024 * k, 0.26 * k, GUN, [0, y, z], 14); b.pipe(0.042 * k, 0.026 * k, 0.09 * k, c, [0, y, z - 0.165 * k], 16); b.pipe(0.036 * k, 0.036 * k, 0.008, GLASS, [0, y, z - 0.212 * k], 16); b.pipe(0.026 * k, 0.036 * k, 0.07 * k, c, [0, y, z + 0.16 * k], 16); b.pipe(0.029 * k, 0.029 * k, 0.008, GLASS, [0, y, z + 0.197 * k], 16);
  b.tube(0.016, 0.016, 0.034, GUN, [0, y + 0.028 * k, z], {}, 10); b.tube(0.016, 0.016, 0.034, GUN, [0.028 * k, y, z], { r: ACROSS }, 10); for (const s of [-1, 1]) { b.ring(0.026 * k, 0.007, INK, [0, y, z + s * 0.08 * k]); b.box(0.026, 0.05, 0.026, INK, [0, y - 0.045 * k, z + s * 0.08 * k]); }
}
/** Two legs, folded back under the barrel. */
const legs = (b: Build, y: number, z: number, len: number) => { b.box(0.07, 0.022, 0.03, GUN, [0, y, z]); for (const s of [-1, 1]) { b.pipe(0.009, 0.009, len, STEEL, [s * 0.034, y - 0.012, z + len / 2], 8); b.soft(0.022, 0.026, 0.03, INK, [s * 0.034, y - 0.014, z + len], {}, 0.008); } };
/** Slanted warning stripes on both sides. */
const hazard = (b: Build, x: number, y: number, z: number, n: number, h = 0.03) => { for (const s of [-1, 1]) { b.box(0.004, h, n * 0.026, AMBER, [s * x, y, z]); for (let k = 0; k < n; k++) b.box(0.005, h, 0.011, INK, [s * x, y, z + (k - (n - 1) / 2) * 0.026], { r: [0.4, 0, 0] }); } };
/** Metal box with a belt that runs over its edge into the gun. */
function tin(b: Build, c: string, [x, y, z]: P3, w: number, h: number, d: number) { b.soft(w, h, d, c, [x, y, z], {}, 0.014); b.box(w + 0.008, 0.014, d + 0.008, GUN, [x, y + h / 2 - 0.02, z]); for (const s of [-1, 1]) b.box(0.012, h * 0.7, 0.02, GUN, [x, y - 0.01, z + s * (d / 2 + 0.004)]); for (let k = 0; k < 3; k++) b.box(0.006, 0.012, d * 0.55, BONE, [x - w / 2 - 0.001, y + 0.02 - k * 0.022, z]); }

/** A point `d` metres up the handle of the shovel, `out` in front of it. The handle leans forward. */
const LEAN = -0.6, shaft = (d: number, out = 0, x = 0): V3 => [x, -0.06 + d * Math.cos(LEAN) + out * Math.sin(LEAN), 0.03 + d * Math.sin(LEAN) - out * Math.cos(LEAN)];

/** Flat tip of a blade. */
const point = (b: Build, c: string, p: V3, half: number, len: number, lean: number, thin: number) => { b.add(new THREE.CylinderGeometry(0, half * Math.SQRT2, len, 4, 1).rotateY(Math.PI / 4).scale(thin, 1, 1), c, p, { r: [lean, 0, 0] }); };
/** Flat blade cut out along a line. Points are `out` towards the edge and `d` along the weapon. A bright edge looks out by `rim`. */
function cut(b: Build, c: string, p: V3, lean: number, line: (s: THREE.Shape, rim: number) => void, thick = 0.009) {
  for (const [rim, t, col] of [[0, thick, c], [0.008, thick * 0.4, '#e4eaec']] as const) { const s = new THREE.Shape(); line(s, rim); b.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -t / 2).rotateY(H), col, p, { r: [lean, 0, 0] }); }
}
type Spot = (d: number, out?: number, x?: number) => V3;
/** A melee weapon for one hand. The free hand stays up as a guard. `at` is a point `d` metres along it, `out` towards the edge. */
function blade(body: (b: Build, m: string, t: string, at: Spot, o: { r: V3 }) => void): Def {
  const lean = -0.95, at: Spot = (d, out = 0, x = 0) => [x, -0.05 + d * Math.cos(lean) + out * Math.sin(lean), 0.02 + d * Math.sin(lean) - out * Math.cos(lean)];
  return { muzzle: -0.35, hold: [-0.3, -0.03, -0.05], grab: [0, 0, 0], exit: [0, 0, 0], handle: [0, 0, 0], pull: 0, pips: [0, 0, 0], n: 0, melee: true, light: true, body: (b, m, t) => body(b, m, t, at, { r: [lean, 0, 0] }), clip: (b) => b.box(0.004, 0.004, 0.004, INK, at(0)), round: () => {} };
}

export const DEFS: Record<string, Def> = {
  corker: {
    muzzle: -0.42, hold: [-0.02, -0.06, -0.02], grab: [0, -0.2, 0], exit: [0, -1, 0.15], handle: [0, 0.13, 0.03], pull: 0.07, pips: [0, 0.135, 0.02], port: [0.05, 0.09, -0.1], shell: 'brass', n: 11,
    body: (b, m, t) => {
      b.soft(0.078, 0.06, 0.32, m, [0, 0.022, -0.12], {}, 0.02); b.box(0.05, 0.02, 0.13, DARK, [0, -0.012, -0.21]); b.soft(0.07, 0.075, 0.1, GUN, [0, 0.082, -0.34], {}, 0.014); for (const q of [-0.315, -0.345, -0.375]) b.box(0.074, 0.03, 0.01, INK, [0, 0.095, q]); b.pipe(0.026, 0.026, 0.03, GUN, [0, 0.075, -0.385]); b.pipe(0.02, 0.02, 0.052, INK, [0, 0.075, -0.387]);
      b.soft(0.05, 0.03, 0.05, m, [0, 0.03, 0.06], {}, 0.014); screw(b, 0.041, 0.02, -0.05); screw(b, 0.041, 0.02, -0.2);
      for (const s of [-1, 1]) { b.soft(0.016, 0.17, 0.03, INK, [s * 0.03, -0.085, 0.062], { r: [0.2, 0, 0] }, 0.007); b.soft(0.016, 0.17, 0.024, INK, [s * 0.03, -0.085, -0.018], { r: [0.2, 0, 0] }, 0.007); }
      b.add(new THREE.TorusGeometry(0.042, 0.007, 6, 14, Math.PI), STEEL, [0, -0.03, -0.075], { r: [0, H, Math.PI] }); b.box(0.012, 0.04, 0.01, '#c8ced6', [0, -0.03, -0.065], { r: [0.3, 0, 0] });
    },
    bolt: (b, m, t) => { b.soft(0.084, 0.066, 0.33, m, [0, 0.086, -0.115], {}, 0.018); slots(b, 0.042, 0.086, 0.02, 4, 0.02); b.soft(0.05, 0.03, 0.07, DARK, [0.02, 0.1, -0.11], {}, 0.01); b.box(0.086, 0.012, 0.2, t, [0, 0.062, -0.16]); irons(b, 0.118, -0.25, 0.0); },
    clip: (b, m, t) => { b.box(0.012, 0.25, 0.05, STEEL, [0, -0.125, 0.014], { r: [0.2, 0, 0] }); for (const s of [-1, 1]) for (const z of [-1, 1]) b.box(0.012, 0.09, 0.01, INK, [s * 0.026, -0.215, -0.004 + z * 0.034], { r: [0.2, 0, 0] }); b.soft(0.07, 0.026, 0.1, t, [0, -0.268, -0.016], { r: [0.2, 0, 0] }, 0.01); },
    round: (b, i) => cart(b, i % 2 ? 0.013 : -0.013, -0.022 - i * 0.021, 0.036 - i * 0.0044, 1.05),
  },
  wrench: {
    muzzle: -0.4, hold: shaft(-0.17), grab: [0, 0, 0], exit: [0, 0, 0], handle: [0, 0, 0], pull: 0, pips: [0, 0, 0], n: 0, melee: true,
    body: (b, m, t) => {
      const o = { r: [LEAN, 0, 0] as V3 };
      b.add(new THREE.CylinderGeometry(0.018, 0.021, 0.5, 12), WOOD, shaft(0.06), o); b.soft(0.12, 0.034, 0.04, t, shaft(-0.21), o, 0.015); for (let k = 0; k < 5; k++) b.tube(0.0235, 0.0235, 0.012, INK, shaft(-0.15 + k * 0.03), o, 10);
      // Folding collar, then the blade with its bent shoulders, a ridge and a ground edge
      b.tube(0.03, 0.027, 0.09, GUN, shaft(0.3), o, 14); for (let k = 0; k < 3; k++) b.tube(0.033, 0.033, 0.007, STEEL, shaft(0.278 + k * 0.02), o, 14); b.tube(0.012, 0.012, 0.075, STEEL, shaft(0.335), { r: ACROSS }, 8);
      b.soft(0.17, 0.17, 0.014, m, shaft(0.43, 0.012), o, 0.007); b.soft(0.186, 0.024, 0.026, m, shaft(0.35, 0.004), o, 0.008); for (const s of [-1, 1]) b.box(0.007, 0.17, 0.018, STEEL, shaft(0.43, 0.014, s * 0.086), o);
      b.add(new THREE.CylinderGeometry(0.0, 0.12, 0.1, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.083), m, shaft(0.565, 0.012), o); for (const s of [-1, 1]) b.box(0.007, 0.132, 0.016, '#c3cace', shaft(0.565, 0.013, s * 0.043), { r: [LEAN, 0, s * 0.7] });
      b.soft(0.026, 0.16, 0.02, GUN, shaft(0.42, 0.018), o, 0.008); for (const d of [0.37, 0.41]) b.ball(0.008, BRASS, shaft(d, 0.03), {}, 6);
    },
    clip: (b) => b.box(0.004, 0.004, 0.004, INK, shaft(0.1)), round: () => {},
  },
  popper: {
    muzzle: -0.44, hold: [0, -0.055, -0.235], grab: [0, -0.24, 0.0], exit: [0, -1, 0.1], handle: [0, 0.15, -0.09], pull: 0.08, pips: [0, 0.128, 0.05], port: [0.05, 0.08, -0.1], shell: 'brass', n: 9,
    body: (b, m, t) => {
      b.soft(0.082, 0.105, 0.33, m, [0, 0.065, -0.09], {}, 0.02); b.box(0.086, 0.014, 0.3, t, [0, 0.04, -0.09]); slots(b, 0.041, 0.085, -0.17, 3, 0.024, INK); b.soft(0.062, 0.03, 0.12, GUN, [0, 0.008, -0.18], {}, 0.01); barrel(b, 0.07, -0.24, -0.43, 0.018, 0.028);
      // Stub of a front grip and a wire stock folded along the side
      b.soft(0.044, 0.09, 0.044, INK, [0, -0.045, -0.225], { r: [-0.12, 0, 0] }, 0.018); for (let k = 0; k < 3; k++) b.box(0.047, 0.007, 0.046, DARK, [0, -0.025 - k * 0.022, -0.227 + k * 0.003], { r: [-0.12, 0, 0] });
      for (const y of [0.105, 0.02]) b.pipe(0.007, 0.007, 0.3, STEEL, [0.052, y, -0.03], 8); b.soft(0.014, 0.12, 0.022, INK, [0.053, 0.06, -0.185], {}, 0.006); b.soft(0.012, 0.03, 0.07, DARK, [0.043, 0.08, -0.1], {}, 0.005); irons(b, 0.115, -0.22, 0.03);
      for (const s of [-1, 1]) { b.soft(0.016, 0.17, 0.032, INK, [s * 0.03, -0.06, 0.05], { r: [0.12, 0, 0] }, 0.007); b.soft(0.016, 0.17, 0.026, INK, [s * 0.03, -0.06, -0.03], { r: [0.12, 0, 0] }, 0.007); } b.add(new THREE.TorusGeometry(0.04, 0.007, 6, 14, Math.PI), STEEL, [0, -0.008, -0.085], { r: [0, H, Math.PI] }); b.box(0.012, 0.036, 0.01, '#c8ced6', [0, -0.008, -0.075], { r: [0.3, 0, 0] }); screw(b, 0.042, 0.03, 0.05);
    },
    bolt: (b) => { b.box(0.03, 0.012, 0.05, GUN, [0, 0.122, -0.09]); b.tube(0.013, 0.013, 0.026, STEEL, [0, 0.138, -0.09], {}, 8); },
    clip: (b, m, t) => box(b, 0.046, 0.25, 0.06, INK, t, [0, -0.12, 0.006], 0.12),
    round: (b, i) => cart(b, i % 2 ? 0.011 : -0.011, -0.03 - i * 0.0215, 0.018 - i * 0.0026, 0.95),
  },
  rattler: {
    muzzle: -0.56, hold: [0, -0.0, -0.33], grab: [-0.02, -0.12, -0.17], exit: [-0.1, -1, 0], handle: [-0.07, 0.09, -0.06], pull: 0.1, pips: [0, 0.13, 0.055], port: [0.06, 0.075, -0.06], shell: 'brass', n: 14,
    body: (b, m, t) => {
      b.soft(0.1, 0.12, 0.34, m, [0, 0.055, -0.06], {}, 0.035); b.soft(0.085, 0.085, 0.16, m, [0, 0.05, -0.28], {}, 0.03); slots(b, 0.043, 0.05, -0.235, 4, 0.032); b.box(0.105, 0.016, 0.3, t, [0, 0.03, -0.06]);
      b.pipe(0.028, 0.028, 0.16, STEEL, [0, 0.07, -0.42]); b.pipe(0.046, 0.04, 0.07, GUN, [0, 0.07, -0.51]); for (const s of [-1, 1]) b.box(0.1, 0.014, 0.012, INK, [0, 0.07, -0.51 + s * 0.016]); b.pipe(0.02, 0.02, 0.072, INK, [0, 0.07, -0.514]);
      b.soft(0.012, 0.045, 0.1, DARK, [0.05, 0.075, -0.06], {}, 0.005); rail(b, 0.118, -0.12, 0.2); b.box(0.024, 0.045, 0.03, GUN, [0, 0.105, -0.34]); irons(b, 0.126, -0.34, -0.02);
      b.pipe(0.018, 0.018, 0.2, STEEL, [0, 0.06, 0.18]); b.soft(0.05, 0.13, 0.035, INK, [0, 0.03, 0.27], {}, 0.014); b.pipe(0.014, 0.014, 0.17, STEEL, [0, 0.005, 0.18]);
      screw(b, 0.052, 0.09, 0.07); screw(b, 0.052, 0.09, -0.19); grip(b, 0.05);
    },
    bolt: (b, m, t) => { b.tube(0.011, 0.011, 0.05, STEEL, [-0.062, 0.09, -0.06], { r: ACROSS }, 8); b.ball(0.018, t, [-0.09, 0.09, -0.06], {}, 8); },
    // Drum with an open face: the rounds sit around the rim
    clip: (b, m, t) => { b.tube(0.04, 0.04, 0.095, INK, [0, -0.08, -0.17], { r: ACROSS }, 14); b.tube(0.125, 0.125, 0.012, DARK, [0, -0.08, -0.17], { r: ACROSS }, 22); for (const s of [-1, 1]) { b.ring(0.12, 0.013, t, [s * 0.042, -0.08, -0.17], { r: [0, H, 0] }); b.tube(0.03, 0.03, 0.012, t, [s * 0.05, -0.08, -0.17], { r: ACROSS }, 10); for (let k = 0; k < 3; k++) b.box(0.01, 0.2, 0.014, t, [s * 0.044, -0.08, -0.17], { r: [k * 1.047, 0, 0] }); } b.box(0.06, 0.05, 0.08, INK, [0, 0.02, -0.17]); },
    round: (b, i) => { const a = 0.5 + i * 0.42, y = -0.08 + Math.cos(a) * 0.088, z = -0.17 + Math.sin(a) * 0.088; for (const s of [-1, 1]) { b.tube(0.015, 0.015, 0.03, BRASS, [s * 0.026, y, z], { r: ACROSS }, 8); b.ball(0.011, '#c9703a', [s * 0.041, y, z], {}, 6); } },
  },
  chugger: {
    muzzle: -0.82, hold: [0, -0.005, -0.38], grab: [0, -0.16, -0.17], exit: [0, -1, -0.25], handle: [0.055, 0.1, -0.03], pull: 0.12, pips: [0, 0.122, 0.1], port: [0.06, 0.09, -0.1], shell: 'brass', n: 9,
    body: (b, m, t) => {
      b.soft(0.088, 0.09, 0.36, m, [0, 0.065, -0.07], {}, 0.02); b.soft(0.078, 0.05, 0.13, m, [0, 0.008, -0.165], {}, 0.014); b.soft(0.094, 0.016, 0.3, GUN, [0, 0.04, -0.07], {}, 0.006); guard(b, 0.06, -0.4, 0.31, t); b.pipe(0.013, 0.013, 0.2, STEEL, [0, 0.105, -0.58], 8); barrel(b, 0.06, -0.55, -0.81, 0.019, 0.032);
      b.box(0.034, 0.09, 0.024, GUN, [0, 0.105, -0.6]); rail(b, 0.114, -0.2, 0.56); irons(b, 0.124, -0.6, 0.06); dot(b, 0.124, -0.1); stock(b, 0.07, 0.2, t); b.soft(0.01, 0.045, 0.11, INK, [0.044, 0.085, -0.1], {}, 0.004); b.soft(0.012, 0.024, 0.03, STEEL, [0.045, 0.08, -0.02], {}, 0.005);
      screw(b, 0.045, 0.02, 0.06); screw(b, 0.041, 0.0, -0.2); b.tube(0.012, 0.012, 0.1, STEEL, [0, 0.045, 0.02], { r: ACROSS }, 8); grip(b, 0.05);
    },
    bolt: (b) => { b.tube(0.01, 0.01, 0.045, STEEL, [0.058, 0.1, -0.03], { r: ACROSS }, 8); b.ball(0.014, INK, [0.082, 0.1, -0.03], {}, 8); b.box(0.012, 0.03, 0.07, '#c8ced6', [0.044, 0.088, -0.1]); },
    clip: (b, m, t) => box(b, 0.062, 0.24, 0.1, GUN, t, [0, -0.12, -0.17], -0.22),
    round: stackIn([0, -0.12, -0.17], -0.22, 0.082, 0.0225),
  },
  knocker: {
    muzzle: -0.66, hold: [0, -0.0, -0.36], grab: [0, -0.02, -0.1], exit: [-0.25, -1, 0], handle: [0, -0.0, -0.36], pull: 0.12, loose: true, manual: true, fixed: true, pips: [0, 0.125, 0.08], port: [0.075, 0.07, -0.08], shell: 'red', n: 6,
    body: (b, m, t) => {
      b.soft(0.125, 0.12, 0.27, m, [0, 0.05, -0.06], {}, 0.035); b.soft(0.13, 0.018, 0.24, t, [0, 0.03, -0.06], {}, 0.008); b.pipe(0.04, 0.04, 0.48, STEEL, [0, 0.078, -0.42], 14); b.pipe(0.03, 0.03, 0.4, DARK, [0, 0.012, -0.38], 12); b.pipe(0.034, 0.034, 0.03, GUN, [0, 0.012, -0.59]);
      b.pipe(0.045, 0.043, 0.05, GUN, [0, 0.078, -0.63]); b.pipe(0.03, 0.03, 0.052, INK, [0, 0.078, -0.6365]); for (let k = 0; k < 7; k++) b.box(0.018, 0.012, 0.03, INK, [0, 0.122, -0.24 - k * 0.055]); b.ball(0.011, BRASS, [0, 0.135, -0.6], {}, 8);
      hazard(b, 0.064, 0.075, 0.02, 3, 0.026);
      b.soft(0.07, 0.085, 0.12, WOOD, [0, 0.02, 0.13], { r: [0.22, 0, 0] }, 0.03); b.soft(0.068, 0.135, 0.19, WOOD, [0, -0.02, 0.27], { r: [0.12, 0, 0] }, 0.03); b.soft(0.072, 0.145, 0.025, INK, [0, -0.03, 0.365], { r: [0.12, 0, 0] }, 0.01); for (const y of [-0.05, 0.0]) b.box(0.07, 0.004, 0.13, '#6d4526', [0, y, 0.27], { r: [0.12, 0, 0] });
      b.soft(0.012, 0.055, 0.12, DARK, [0.061, 0.065, -0.08], {}, 0.005); b.box(0.02, 0.05, 0.27, INK, [-0.07, 0.115, -0.07], { r: [0, 0, 0.5] }); screw(b, 0.064, 0.0, 0.04); screw(b, 0.064, 0.0, -0.15); grip(b, 0.05, -0.07, WOOD);
    },
    bolt: (b, m, t) => { b.soft(0.092, 0.08, 0.17, WOOD, [0, 0.01, -0.36], {}, 0.03); for (let k = 0; k < 6; k++) b.soft(0.096, 0.06, 0.009, '#6d4526', [0, 0.01, -0.3 - k * 0.024], {}, 0.004); },
    clip: (b) => { for (const s of [-1, 0, 1]) shotshell(b, s * 0.03, -0.01, -0.1); },
    round: (b, i) => shotshell(b, -0.088, 0.125, 0.045 - i * 0.045, [0.12, 0, 0.5]),
  },
  postcard: {
    muzzle: -1.06, hold: [0, -0.01, -0.36], grab: [0, -0.1, -0.15], exit: [0, -1, 0], handle: [0.085, 0.07, 0.04], pull: 0.13, manual: true, pips: [0, 0.105, 0.09], port: [0.06, 0.09, -0.08], shell: 'long', n: 4,
    body: (b, m, t) => {
      b.soft(0.09, 0.1, 0.4, m, [0, 0.04, -0.06], {}, 0.03); b.soft(0.08, 0.065, 0.32, m, [0, 0.022, -0.39], {}, 0.026); b.box(0.084, 0.012, 0.28, t, [0, 0.03, -0.39]);
      b.pipe(0.026, 0.021, 0.62, STEEL, [0, 0.068, -0.68], 14); for (const z of [-0.5, -0.66, -0.82]) b.ring(0.024, 0.005, INK, [0, 0.068, z]);
      b.soft(0.075, 0.06, 0.1, GUN, [0, 0.068, -1.0], {}, 0.018); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.box(0.01, 0.034, 0.02, INK, [s * 0.036, 0.068, -0.98 - k * 0.035]); b.pipe(0.015, 0.015, 0.102, INK, [0, 0.068, -1.002]);
      // Scope
      b.pipe(0.027, 0.027, 0.26, DARK, [0, 0.185, -0.1], 14); b.pipe(0.045, 0.028, 0.09, t, [0, 0.185, -0.26], 16); b.pipe(0.039, 0.039, 0.01, GLASS, [0, 0.185, -0.306], 16); b.pipe(0.028, 0.038, 0.07, t, [0, 0.185, 0.06], 16); b.pipe(0.031, 0.031, 0.01, GLASS, [0, 0.185, 0.096], 16);
      b.tube(0.018, 0.018, 0.035, INK, [0, 0.215, -0.1], {}, 10); b.tube(0.018, 0.018, 0.035, INK, [0.03, 0.185, -0.1], { r: ACROSS }, 10); for (const z of [-0.18, -0.02]) { b.ring(0.029, 0.008, INK, [0, 0.185, z]); b.box(0.03, 0.05, 0.03, INK, [0, 0.13, z]); } rail(b, 0.1, -0.1, 0.24, 0.03);
      b.soft(0.05, 0.075, 0.17, m, [0, 0.03, 0.2], {}, 0.024); b.soft(0.062, 0.155, 0.13, t, [0, -0.005, 0.33], {}, 0.03); b.soft(0.05, 0.035, 0.13, INK, [0, 0.085, 0.3], {}, 0.015); b.soft(0.066, 0.16, 0.022, INK, [0, -0.005, 0.4], {}, 0.01);
      legs(b, -0.008, -0.56, 0.22); screw(b, 0.047, 0.01, -0.22); grip(b, 0.06, -0.08, t); b.soft(0.082, 0.03, 0.12, SAND, [0, 0.012, -0.34], {}, 0.012); for (let k = 0; k < 3; k++) b.box(0.084, 0.032, 0.006, OLIVE, [0, 0.012, -0.3 - k * 0.035]);
      for (const s of [-1, 1]) b.pipe(0.009, 0.009, 0.22, STEEL, [s * 0.036, -0.012, -0.47]); screw(b, 0.047, 0.01, -0.22); grip(b, 0.06, -0.08, t);
    },
    bolt: (b) => { b.pipe(0.018, 0.018, 0.13, '#c8ced6', [0, 0.075, 0.07], 10); b.tube(0.009, 0.009, 0.07, '#c8ced6', [0.05, 0.06, 0.04], { r: [0, 0, H + 0.4] }, 8); b.ball(0.02, INK, [0.086, 0.044, 0.04], {}, 10); },
    clip: (b, m, t) => box(b, 0.064, 0.12, 0.15, INK, t, [0, -0.055, -0.15]),
    round: (b, i) => cart(b, i % 2 ? 0.013 : -0.013, -0.022 - i * 0.025, -0.14, 1.75),
  },
  lobber: {
    muzzle: -0.6, hold: [0, -0.05, -0.36], grab: [-0.1, 0.05, -0.13], exit: [-1, -0.3, 0], handle: [-0.02, 0.17, 0.05], pull: 0.03, pips: [0, 0.182, 0.06], n: 4,
    body: (b, m, t) => {
      // Frame around the drum, a short fat barrel, a front grip and a folding stock
      b.soft(0.05, 0.03, 0.36, m, [0, 0.165, -0.12], {}, 0.012); b.soft(0.05, 0.026, 0.34, m, [0, -0.052, -0.12], {}, 0.01); b.soft(0.11, 0.2, 0.05, m, [0, 0.055, 0.045], {}, 0.02); b.soft(0.12, 0.2, 0.04, m, [0, 0.055, -0.27], {}, 0.018);
      b.pipe(0.05, 0.05, 0.3, GUN, [0, 0.085, -0.43], 18); b.pipe(0.058, 0.058, 0.035, t, [0, 0.085, -0.57], 18); b.pipe(0.041, 0.041, 0.037, INK, [0, 0.085, -0.571], 16); for (let k = 0; k < 4; k++) b.ring(0.051, 0.005, INK, [0, 0.085, -0.33 - k * 0.045]);
      b.soft(0.046, 0.12, 0.05, INK, [0, -0.04, -0.37], { r: [-0.1, 0, 0] }, 0.018); b.soft(0.05, 0.03, 0.16, GUN, [0, 0.025, -0.38], {}, 0.01); rail(b, 0.184, -0.17, 0.2, 0.03); b.box(0.008, 0.07, 0.01, STEEL, [0, 0.215, -0.24]); b.box(0.03, 0.05, 0.008, STEEL, [0, 0.21, -0.08]);
      stock(b, 0.05, 0.16, t); hazard(b, 0.056, 0.1, 0.045, 2, 0.05); screw(b, 0.056, 0.0, 0.045); grip(b, 0.05, -0.12);
    },
    bolt: (b) => { b.box(0.05, 0.016, 0.03, STEEL, [-0.025, 0.186, 0.05]); },
    // Drum with four chambers
    clip: (b, m, t) => { b.pipe(0.102, 0.102, 0.05, m, [0, 0.055, -0.03], 24); b.pipe(0.102, 0.102, 0.03, m, [0, 0.055, -0.21], 24); b.pipe(0.03, 0.03, 0.21, GUN, [0, 0.055, -0.115], 12); for (let k = 0; k < 4; k++) { const a = (k + 0.5) * H; b.pipe(0.012, 0.012, 0.19, t, [Math.cos(a) * 0.092, 0.055 + Math.sin(a) * 0.092, -0.12], 8); } for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.box(0.012, 0.008, 0.045, GUN, [Math.cos(a) * 0.102, 0.055 + Math.sin(a) * 0.102, -0.03], { r: [0, 0, a + H] }); } },
    round: (b, i) => { const a = (i + 1) * H, x = Math.cos(a) * 0.06, y = 0.055 + Math.sin(a) * 0.06; b.pipe(0.034, 0.034, 0.1, BRASS, [x, y, -0.09], 14); b.pipe(0.033, 0.034, 0.03, OLIVE, [x, y, -0.155], 14); b.ball(0.033, AMBER, [x, y, -0.168], { s: [1, 1, 0.9] }, 12); },
  },
  honker: {
    muzzle: -0.62, hold: [0, -0.03, -0.27], grab: [-0.1, 0.02, -0.02], exit: [-1, -0.2, 0.1], handle: [0.07, 0.12, 0.08], pull: 0.05, pips: [0, 0.158, 0.03], n: 5,
    body: (b, m, t) => {
      b.soft(0.13, 0.15, 0.3, m, [0, 0.07, -0.05], {}, 0.035); b.box(0.134, 0.014, 0.27, t, [0, 0.03, -0.05]); b.soft(0.07, 0.03, 0.2, GUN, [0, 0.148, -0.05], {}, 0.01); b.pipe(0.062, 0.062, 0.2, GUN, [0, 0.07, -0.29], 20);
      // Coils that grow towards the mouth, then the armoured horn
      for (let k = 0; k < 5; k++) b.ring(0.064 + k * 0.003, 0.011, k % 2 ? AMBER : '#a8642c', [0, 0.07, -0.22 - k * 0.032]);
      for (let k = 0; k < 4; k++) { const r = (n: number) => 0.07 + 0.075 * (n / 4) ** 1.6; b.add(new THREE.CylinderGeometry(r(k + 1), r(k), 0.056, 8, 1, true).rotateY(Math.PI / 8), m, [0, 0.07, -0.4 - k * 0.055], { r: ALONG }); b.add(new THREE.CylinderGeometry(r(k + 1) - 0.008, r(k) - 0.008, 0.056, 8, 1, true).rotateY(Math.PI / 8).scale(-1, 1, 1), INK, [0, 0.07, -0.4 - k * 0.055], { r: ALONG }); }
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.soft(0.116, 0.02, 0.026, t, [Math.cos(a) * 0.139, 0.07 + Math.sin(a) * 0.139, -0.592], { r: [0, 0, a + H] }, 0.006); } b.ball(0.036, ICE, [0, 0.07, -0.42], {}, 12); for (const r of [0.05, 0.075]) b.ring(r, 0.005, STEEL, [0, 0.07, -0.46]);
      for (const z of [-0.07, 0.06]) b.ring(0.036, 0.006, STEEL, [-0.1, 0.04, z]); b.soft(0.05, 0.06, 0.14, GUN, [0, -0.02, -0.27], {}, 0.018); hazard(b, 0.066, 0.1, 0.05, 3, 0.03); stock(b, 0.07, 0.17, t); grip(b, 0.04, -0.09);
    },
    bolt: (b, m, t) => { b.box(0.03, 0.02, 0.05, t, [0.075, 0.12, 0.08]); },
    // Charge cells in a cradle on the side
    clip: (b, m, t) => { b.pipe(0.036, 0.036, 0.03, t, [-0.1, 0.04, -0.095], 12); b.pipe(0.036, 0.036, 0.03, t, [-0.1, 0.04, 0.085], 12); b.pipe(0.012, 0.02, 0.035, BRASS, [-0.1, 0.04, 0.115], 10); for (const s of [-1, 1]) b.box(0.012, 0.012, 0.16, GUN, [-0.1, 0.04 + s * 0.032, 0]); b.pipe(0.018, 0.018, 0.16, INK, [-0.1, 0.04, 0], 10); },
    round: (b, i) => b.pipe(0.031, 0.031, 0.026, ICE, [-0.1, 0.04, 0.056 - i * 0.031], 12),
  },
  popcorn: {
    muzzle: -0.74, hold: [-0.02, 0.0, -0.27], grab: [-0.13, 0.0, -0.08], exit: [-1, -0.3, 0.1], handle: [0.07, 0.11, 0.05], pull: 0.05, turns: 0.06, pips: [0, 0.142, 0.08], port: [0.09, 0.03, -0.1], shell: 'brass', n: 10,
    body: (b, m, t) => {
      b.soft(0.15, 0.16, 0.26, m, [0, 0.06, -0.04], {}, 0.035); b.pipe(0.082, 0.082, 0.1, GUN, [0, 0.06, -0.2], 20); b.ring(0.082, 0.009, t, [0, 0.06, -0.24]); b.pipe(0.05, 0.05, 0.12, STEEL, [0, 0.06, 0.13], 16); for (let k = 0; k < 4; k++) b.ring(0.051, 0.005, INK, [0, 0.06, 0.09 + k * 0.026]);
      // Carrying handle on top and a frame for the front hand
      for (const z of [-0.12, 0.02]) b.box(0.022, 0.06, 0.022, GUN, [0, 0.165, z]); b.soft(0.034, 0.03, 0.2, INK, [0, 0.2, -0.05], {}, 0.012); b.soft(0.04, 0.05, 0.13, INK, [0, -0.045, -0.27], {}, 0.016); b.box(0.03, 0.05, 0.03, GUN, [0, -0.02, -0.18]);
      b.box(0.154, 0.016, 0.24, t, [0, 0.025, -0.04]); hazard(b, 0.076, 0.1, -0.05, 5, 0.034); for (const s of [-1, 1]) for (const z of [-0.14, 0.06]) b.ball(0.009, STEEL, [s * 0.075, 0.0, z], {}, 6); b.soft(0.07, 0.03, 0.08, GUN, [-0.075, 0.05, -0.08], {}, 0.01); b.soft(0.06, 0.13, 0.04, t, [0, 0.03, 0.21], {}, 0.016); grip(b, 0.05, -0.09);
    },
    bolt: (b, m, t) => { for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, x = Math.cos(a) * 0.042, y = 0.06 + Math.sin(a) * 0.042; b.pipe(0.0135, 0.0135, 0.5, STEEL, [x, y, -0.48], 10); b.pipe(0.008, 0.008, 0.004, INK, [x, y, -0.731], 8); } for (const z of [-0.34, -0.52, -0.69]) { b.pipe(0.064, 0.064, 0.022, z < -0.6 ? t : GUN, [0, 0.06, z], 18); } b.pipe(0.014, 0.014, 0.46, INK, [0, 0.06, -0.47], 8); },
    clip: (b, m, t) => tin(b, t, [-0.145, -0.03, -0.08], 0.1, 0.13, 0.18),
    // The belt climbs out of the box and over into the gun
    round: (b, i) => { const k = 9 - i, a = Math.min(k, 6) / 6 * 1.5, x = k < 7 ? -0.145 + Math.sin(a) * 0.05 : -0.095 + (k - 6) * 0.012, y = k < 7 ? 0.01 + k * 0.0135 : 0.09 - (k - 6) * 0.006; cart(b, x, y, -0.09, 1.25); b.box(0.02, 0.008, 0.02, GUN, [x, y, -0.075]); },
  },
  woofer: {
    muzzle: -1.12, hold: [0, -0.02, -0.33], grab: [0, -0.12, -0.16], exit: [0, -1, -0.1], handle: [0.09, 0.08, 0.05], pull: 0.12, pips: [0, 0.128, 0.13], port: [0.07, 0.09, -0.08], shell: 'long', n: 5,
    body: (b, m, t) => {
      b.soft(0.11, 0.13, 0.44, m, [0, 0.05, -0.07], {}, 0.024); b.box(0.114, 0.018, 0.4, t, [0, 0.02, -0.07]); b.soft(0.094, 0.09, 0.2, m, [0, 0.05, -0.37], {}, 0.02); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.tube(0.018, 0.018, 0.006, INK, [s * 0.046, 0.055, -0.31 - k * 0.055], { r: ACROSS }, 12);
      b.pipe(0.034, 0.027, 0.5, STEEL, [0, 0.07, -0.7], 16); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.box(0.008, 0.008, 0.36, DARK, [Math.cos(a) * 0.031, 0.07 + Math.sin(a) * 0.031, -0.68]); }
      // Muzzle brake with two swept chambers
      for (let k = 0; k < 2; k++) { b.soft(0.13, 0.062, 0.05, GUN, [0, 0.07, -0.97 - k * 0.085], {}, 0.012); for (const s of [-1, 1]) b.box(0.036, 0.04, 0.03, INK, [s * 0.05, 0.07, -0.945 - k * 0.085], { r: [0, s * 0.6, 0] }); } b.pipe(0.034, 0.034, 0.17, GUN, [0, 0.07, -1.02], 14); b.pipe(0.019, 0.019, 0.004, INK, [0, 0.07, -1.107], 12);
      rail(b, 0.12, -0.12, 0.32); scope(b, 0.2, -0.12, t, 1.2); legs(b, 0.0, -0.62, 0.24); b.soft(0.05, 0.07, 0.17, GUN, [0, 0.045, 0.22], {}, 0.018); b.soft(0.066, 0.17, 0.09, t, [0, 0.01, 0.33], {}, 0.024); b.soft(0.058, 0.034, 0.16, INK, [0, 0.1, 0.27], {}, 0.014); for (let k = 0; k < 3; k++) b.soft(0.07, 0.172, 0.013, INK, [0, 0.01, 0.378 + k * 0.016], {}, 0.005); screw(b, 0.057, 0.09, 0.1); screw(b, 0.057, 0.09, -0.24); grip(b, 0.06, -0.1);
    },
    bolt: (b) => { b.tube(0.012, 0.012, 0.06, '#c8ced6', [0.075, 0.08, 0.05], { r: ACROSS }, 8); b.ball(0.02, INK, [0.106, 0.08, 0.05], {}, 10); b.box(0.014, 0.036, 0.1, '#c8ced6', [0.054, 0.09, -0.08]); },
    clip: (b, m, t) => box(b, 0.078, 0.17, 0.19, GUN, t, [0, -0.08, -0.16]),
    round: (b, i) => cart(b, i % 2 ? 0.014 : -0.014, -0.035 - i * 0.027, -0.15, 2.1),
  },
  labeler: {
    muzzle: -0.66, hold: [0, 0.0, -0.3], grab: [0, -0.14, -0.15], exit: [0, -1, -0.15], handle: [-0.055, 0.09, -0.02], pull: 0.09, pips: [0, 0.128, 0.1], port: [0.05, 0.08, -0.09], shell: 'brass', n: 7,
    body: (b, m, t) => {
      b.soft(0.088, 0.1, 0.32, m, [0, 0.06, -0.06], {}, 0.022); b.soft(0.08, 0.05, 0.12, GUN, [0, 0.0, -0.15], {}, 0.014); guard(b, 0.058, -0.31, 0.2, t, 0.078, 0.08); barrel(b, 0.06, -0.4, -0.55, 0.017, 0.024); b.pipe(0.032, 0.032, 0.1, GUN, [0, 0.06, -0.6], 14); for (const z of [-0.565, -0.63]) b.ring(0.032, 0.005, AMBER, [0, 0.06, z]); b.pipe(0.016, 0.016, 0.004, INK, [0, 0.06, -0.651], 10);
      // Receiver for the marker signal: a screen with a blip, a dial and an aerial
      rail(b, 0.114, -0.15, 0.36); b.soft(0.076, 0.07, 0.09, GUN, [0, 0.165, -0.05], {}, 0.014); b.box(0.058, 0.044, 0.004, '#17301f', [0, 0.168, -0.004]); b.box(0.05, 0.003, 0.005, '#6fe08a', [0, 0.168, -0.003]); b.box(0.003, 0.038, 0.005, '#6fe08a', [0, 0.168, -0.003]); b.ball(0.005, AMBER, [0.013, 0.178, -0.002], {}, 6); b.tube(0.012, 0.012, 0.014, STEEL, [0.044, 0.17, -0.05], { r: ACROSS }, 10);
      b.tube(0.004, 0.005, 0.2, INK, [-0.03, 0.29, -0.08], { r: [-0.12, 0, 0.1] }, 6); b.ball(0.008, AMBER, [-0.04, 0.388, -0.092], {}, 6); stock(b, 0.06, 0.18, t); screw(b, 0.045, 0.03, 0.05); grip(b, 0.05);
    },
    bolt: (b) => { b.tube(0.01, 0.01, 0.04, STEEL, [-0.058, 0.09, -0.02], { r: ACROSS }, 8); b.ball(0.014, INK, [-0.08, 0.09, -0.02], {}, 8); },
    clip: (b, m, t) => box(b, 0.06, 0.2, 0.095, GUN, t, [0, -0.1, -0.15], -0.08),
    round: (b, i) => { const y = -0.028 - i * 0.0225, x = i % 2 ? 0.012 : -0.012; cart(b, x, y, -0.142 + i * 0.002, 1.2, '#ff8a2e'); },
  },
  hose: {
    muzzle: -0.62, hold: [0, 0.0, -0.27], grab: [-0.06, 0.15, 0.05], exit: [-0.35, 1, 0.1], handle: [0, 0.27, 0.05], pull: 0.02, pips: [0, 0.084, 0.13], n: 8,
    body: (b, m, t) => {
      b.soft(0.084, 0.08, 0.3, m, [0, 0.03, -0.02], {}, 0.022); b.pipe(0.03, 0.03, 0.34, STEEL, [0, 0.06, -0.3], 14); b.soft(0.07, 0.07, 0.17, t, [0, 0.055, -0.27], {}, 0.02); for (let k = 0; k < 5; k++) b.box(0.074, 0.06, 0.008, INK, [0, 0.055, -0.205 - k * 0.032]);
      // Frosted nozzle with a ring of jets
      b.pipe(0.066, 0.038, 0.11, GUN, [0, 0.06, -0.52], 18); b.ring(0.064, 0.009, '#dff3fa', [0, 0.06, -0.575]); b.pipe(0.05, 0.05, 0.03, INK, [0, 0.06, -0.572], 16); for (let k = 0; k < 6; k++) { const a = k * 1.047; b.pipe(0.009, 0.009, 0.05, ICE, [Math.cos(a) * 0.034, 0.06 + Math.sin(a) * 0.034, -0.585], 8); b.ball(0.012, '#eefaff', [Math.cos(a + 0.5) * 0.062, 0.06 + Math.sin(a + 0.5) * 0.062, -0.555], {}, 6); } b.pipe(0.012, 0.012, 0.05, STEEL, [0, 0.06, -0.59], 8);
      // Valve wheel, gauge and the hose to the nozzle
      b.tube(0.01, 0.01, 0.06, BRASS, [0, 0.11, -0.13], {}, 8); b.ring(0.032, 0.007, RED, [0, 0.142, -0.13], { r: [H, 0, 0] }); b.box(0.06, 0.008, 0.008, RED, [0, 0.142, -0.13]); for (const z of [-0.06, 0.16]) b.ring(0.098, 0.01, GUN, [0, 0.15, z]); b.soft(0.04, 0.06, 0.2, INK, [0, 0.07, 0.05], {}, 0.012);
      b.tube(0.026, 0.026, 0.01, BONE, [-0.045, 0.04, 0.02], { r: ACROSS }, 12); b.box(0.012, 0.018, 0.004, RED, [-0.049, 0.046, 0.02]); b.pipe(0.01, 0.01, 0.4, INK, [0.05, 0.02, -0.3], 8); hazard(b, 0.043, 0.012, -0.08, 3, 0.022); stock(b, 0.03, 0.2, t); grip(b, 0.03, -0.07);
    },
    clip: (b, m, t) => { b.ball(0.088, GUN, [0, 0.15, 0.155], { s: [1, 1, 0.35] }, 16); b.tube(0.03, 0.03, 0.02, BONE, [0, 0.15, 0.185], { r: ALONG }, 14); b.box(0.005, 0.022, 0.004, RED, [0.005, 0.157, 0.197], { r: [0, 0, -0.5] }); b.ball(0.088, m, [0, 0.15, -0.055], { s: [1, 1, 0.55] }, 16); for (const a of [0.2, 1.35, 1.8, 2.95, 4.71]) b.pipe(0.007, 0.007, 0.21, GUN, [Math.cos(a) * 0.088, 0.15 + Math.sin(a) * 0.088, 0.05], 6); b.tube(0.03, 0.03, 0.03, t, [0, 0.245, 0.05], {}, 12); b.tube(0.036, 0.036, 0.016, INK, [0, 0.265, 0.05], {}, 12); },
    // The coolant sinks from the top
    round: (b, i) => { const y = -0.068 + i * 0.0195, w = 2 * Math.sqrt(Math.max(0, 0.081 ** 2 - y * y)); b.box(w, 0.0197, 0.205, i > 6 ? '#e6f9ff' : i % 2 ? '#8fdcf2' : '#7fd0ea', [0, 0.15 + y, 0.05]); },
  },
  washer: {
    muzzle: -0.86, hold: [0, 0.0, -0.33], grab: [0, -0.15, -0.16], exit: [0, -1, -0.25], handle: [-0.055, 0.1, -0.08], pull: 0.1, pips: [0, 0.126, 0.1], port: [0.055, 0.085, -0.09], shell: 'brass', n: 8,
    body: (b, m, t) => {
      b.soft(0.09, 0.1, 0.36, m, [0, 0.062, -0.07], {}, 0.03); b.soft(0.076, 0.05, 0.12, m, [0, 0.0, -0.16], {}, 0.016); b.box(0.094, 0.008, 0.33, t, [0, 0.055, -0.07]); b.soft(0.084, 0.082, 0.2, m, [0, 0.06, -0.33], {}, 0.026); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.box(0.006, 0.008, 0.15, INK, [s * 0.041, 0.085 - k * 0.018, -0.33]);
      silencer(b, 0.062, -0.42, -0.86, 0.036, GUN); b.ring(0.037, 0.005, t, [0, 0.062, -0.47]); rail(b, 0.115, -0.13, 0.3); dot(b, 0.125, -0.12, '#6fe08a'); b.pipe(0.02, 0.02, 0.09, GUN, [0.055, 0.075, -0.36], 12); b.pipe(0.015, 0.015, 0.004, '#fff2c8', [0.055, 0.075, -0.406], 10);
      // Skeleton stock
      b.pipe(0.014, 0.014, 0.24, GUN, [0, 0.09, 0.22], 10); b.box(0.026, 0.022, 0.22, GUN, [0, 0.0, 0.215], { r: [0.32, 0, 0] }); b.soft(0.044, 0.16, 0.024, INK, [0, 0.025, 0.335], {}, 0.01); b.soft(0.04, 0.02, 0.12, t, [0, 0.112, 0.24], {}, 0.008); screw(b, 0.046, 0.02, 0.05); grip(b, 0.05);
    },
    bolt: (b, m, t) => { b.box(0.03, 0.016, 0.04, STEEL, [-0.056, 0.1, -0.08]); b.box(0.01, 0.03, 0.08, '#c8ced6', [0.046, 0.085, -0.09]); },
    clip: (b, m, t) => box(b, 0.06, 0.22, 0.09, INK, t, [0, -0.11, -0.16], -0.14),
    round: stackIn([0, -0.11, -0.16], -0.14, 0.076, 0.0225),
  },
  organ: {
    muzzle: -0.98, hold: [0, -0.03, -0.32], grab: [-0.14, 0.0, -0.1], exit: [-1, -0.3, 0.1], handle: [0.09, 0.07, 0.02], pull: 0.13, pips: [0, 0.166, 0.08], port: [0.08, 0.05, -0.12], shell: 'long', n: 9,
    body: (b, m, t) => {
      b.soft(0.13, 0.16, 0.42, m, [0, 0.055, -0.08], {}, 0.02); b.soft(0.116, 0.034, 0.28, GUN, [0, 0.146, -0.1], {}, 0.012); for (let k = 0; k < 3; k++) b.box(0.12, 0.008, 0.012, STEEL, [0, 0.162, -0.02 - k * 0.07]); b.box(0.134, 0.02, 0.38, t, [0, 0.0, -0.08]); for (const s of [-1, 1]) for (const z of [-0.26, -0.18, 0.02, 0.1]) b.ball(0.008, STEEL, [s * 0.065, 0.1, z], {}, 6);
      // Jacket with cooling holes and a cone at the muzzle
      b.pipe(0.05, 0.05, 0.44, GUN, [0, 0.07, -0.5], 18); for (let k = 0; k < 7; k++) for (let q = 0; q < 6; q++) { const a = q * 1.047 + (k % 2) * 0.52; b.ball(0.0115, INK, [Math.cos(a) * 0.0425, 0.07 + Math.sin(a) * 0.0425, -0.33 - k * 0.056], {}, 7); } b.pipe(0.03, 0.03, 0.2, STEEL, [0, 0.07, -0.8], 14); b.pipe(0.052, 0.026, 0.1, GUN, [0, 0.07, -0.92], 16); b.pipe(0.04, 0.04, 0.004, INK, [0, 0.07, -0.971], 14); b.ring(0.05, 0.008, t, [0, 0.07, -0.72]);
      for (const z of [-0.2, -0.32]) b.box(0.018, 0.08, 0.018, GUN, [0, 0.18, z]); b.soft(0.032, 0.03, 0.17, INK, [0, 0.222, -0.26], {}, 0.012); legs(b, 0.005, -0.68, 0.28); b.soft(0.05, 0.05, 0.15, INK, [0, -0.02, -0.32], {}, 0.018); b.soft(0.05, 0.03, 0.09, GUN, [-0.08, 0.055, -0.1], {}, 0.008);
      b.soft(0.06, 0.08, 0.14, GUN, [0, 0.045, 0.19], {}, 0.018); b.soft(0.068, 0.17, 0.07, t, [0, 0.01, 0.285], {}, 0.022); b.soft(0.072, 0.176, 0.02, INK, [0, 0.01, 0.325], {}, 0.008); irons(b, 0.165, -0.03, 0.03); grip(b, 0.06, -0.11);
    },
    bolt: (b) => { b.tube(0.013, 0.013, 0.06, STEEL, [0.082, 0.07, 0.02], { r: ACROSS }, 8); b.tube(0.014, 0.014, 0.05, INK, [0.115, 0.07, 0.02], {}, 8); },
    clip: (b, m, t) => tin(b, OLIVE, [-0.15, -0.035, -0.1], 0.11, 0.15, 0.2),
    round: (b, i) => { const k = 8 - i, x = k < 5 ? -0.15 + k * 0.006 : -0.126 + (k - 4) * 0.018, y = k < 5 ? 0.02 + k * 0.021 : 0.108 - (k - 4) * 0.006; cart(b, x, y, -0.105, 1.6); b.box(0.03, 0.01, 0.024, GUN, [x, y, -0.085]); },
  },
  rocket: {
    muzzle: -0.72, hold: [0, -0.05, -0.32], grab: [-0.1, 0.12, -0.3], exit: [-0.6, 0.2, -1], handle: [0.09, 0.02, 0.08], pull: 0.05, pips: [0, 0.236, 0.1], n: 4,
    body: (b, m, t) => {
      // Cradle for four tubes with grips below and a sight on the left
      b.soft(0.21, 0.02, 0.5, m, [0, 0.015, -0.2], {}, 0.008); b.soft(0.21, 0.02, 0.4, m, [0, 0.215, -0.15], {}, 0.008); for (const z of [0.02, -0.34]) { b.soft(0.226, 0.22, 0.035, t, [0, 0.115, z], {}, 0.012); } b.soft(0.18, 0.18, 0.05, GUN, [0, 0.115, 0.13], {}, 0.02); for (const x of [-1, 1]) for (const y of [-1, 1]) b.pipe(0.036, 0.044, 0.05, INK, [x * 0.048, 0.115 + y * 0.048, 0.165], 14);
      b.soft(0.05, 0.1, 0.12, GUN, [-0.14, 0.19, -0.1], {}, 0.014); b.pipe(0.026, 0.026, 0.13, INK, [-0.14, 0.215, -0.1], 14); b.pipe(0.021, 0.021, 0.004, GLASS, [-0.14, 0.215, -0.167], 14); b.pipe(0.019, 0.019, 0.004, GLASS, [-0.14, 0.215, -0.033], 14);
      b.soft(0.05, 0.11, 0.05, INK, [0, -0.045, -0.32], { r: [-0.1, 0, 0] }, 0.018); b.soft(0.12, 0.05, 0.14, INK, [0, -0.012, 0.13], {}, 0.02); hazard(b, 0.114, 0.115, 0.02, 1, 0.14); b.soft(0.05, 0.05, 0.12, GUN, [0, -0.01, 0.02], {}, 0.014); grip(b, 0.02, -0.1);
    },
    bolt: (b, m, t) => { b.box(0.05, 0.02, 0.03, STEEL, [0.11, 0.06, 0.08]); b.ball(0.015, RED, [0.138, 0.06, 0.08], {}, 8); },
    clip: (b, m, t) => { for (const x of [-1, 1]) for (const y of [-1, 1]) { b.pipe(0.045, 0.045, 0.5, m, [x * 0.048, 0.115 + y * 0.048, -0.36], 16); b.ring(0.044, 0.007, t, [x * 0.048, 0.115 + y * 0.048, -0.6]); b.pipe(0.039, 0.039, 0.004, INK, [x * 0.048, 0.115 + y * 0.048, -0.609], 14); } },
    // Warheads that look out of the tubes
    round: (b, i) => { const x = i % 2 ? 0.048 : -0.048, y = 0.115 + (i > 1 ? 0.048 : -0.048); b.pipe(0.033, 0.033, 0.05, OLIVE, [x, y, -0.61], 14); b.ring(0.033, 0.004, AMBER, [x, y, -0.632]); b.add(new THREE.ConeGeometry(0.034, 0.075, 14), OLIVE, [x, y, -0.672], { r: ALONG }); b.ball(0.01, RED, [x, y, -0.706], {}, 8); },
  },
  // --- One for each class ---
  spearhead: {
    muzzle: -0.8, hold: [0, -0.065, -0.4], grab: [0, -0.16, -0.17], exit: [0, -1, -0.25], handle: [-0.055, 0.1, -0.1], pull: 0.1, pips: [0, 0.128, 0.1], port: [0.055, 0.085, -0.08], shell: 'brass', n: 9,
    body: (b, m, t) => {
      // Angular receiver with armour plates
      b.soft(0.09, 0.1, 0.38, m, [0, 0.062, -0.08], {}, 0.014); b.box(0.098, 0.05, 0.13, t, [0, 0.075, -0.19], { r: [0.12, 0, 0] }); b.box(0.096, 0.034, 0.1, m, [0, 0.03, 0.05], { r: [-0.3, 0, 0] }); b.soft(0.08, 0.05, 0.13, GUN, [0, 0.0, -0.165], {}, 0.012);
      b.soft(0.082, 0.09, 0.27, GUN, [0, 0.06, -0.41], {}, 0.014); for (let k = 0; k < 4; k++) b.box(0.088, 0.03, 0.03, t, [0, 0.072, -0.31 - k * 0.062], { r: [0.5, 0, 0] }); barrel(b, 0.06, -0.54, -0.8, 0.02, 0.036); for (const s of [-1, 1]) b.box(0.014, 0.05, 0.07, GUN, [s * 0.034, 0.06, -0.76], { r: [0, s * -0.2, 0] });
      b.soft(0.042, 0.11, 0.046, INK, [0, -0.045, -0.4], { r: [-0.14, 0, 0] }, 0.018); rail(b, 0.116, -0.22, 0.6); dot(b, 0.126, -0.08, AMBER); irons(b, 0.126, -0.5, 0.05); stock(b, 0.07, 0.2, m); b.box(0.056, 0.02, 0.12, t, [0, 0.1, 0.26]); b.pipe(0.017, 0.017, 0.1, GUN, [0.053, 0.075, -0.47], 10); b.pipe(0.012, 0.012, 0.004, RED, [0.053, 0.075, -0.522], 8); screw(b, 0.046, 0.03, -0.01); grip(b, 0.05);
    },
    bolt: (b) => { b.tube(0.01, 0.01, 0.04, STEEL, [-0.058, 0.1, -0.1], { r: ACROSS }, 8); b.box(0.014, 0.022, 0.03, INK, [-0.078, 0.1, -0.1]); b.box(0.01, 0.03, 0.08, '#c8ced6', [0.046, 0.085, -0.08]); },
    clip: (b, m, t) => box(b, 0.064, 0.25, 0.1, INK, t, [0, -0.125, -0.175], -0.34),
    round: stackIn([0, -0.125, -0.175], -0.34, 0.086, 0.0225),
  },
  lifeline: {
    muzzle: -0.5, hold: [0, -0.04, -0.2], grab: [0, 0.17, -0.09], exit: [-0.5, 1, 0], handle: [-0.06, 0.08, -0.2], pull: 0.09, pips: [0, 0.117, 0.2], port: [0.055, 0.03, 0.12], shell: 'brass', n: 12,
    body: (b, m, t) => {
      // Rounded body in one piece with a hole for the thumb, and the magazine lying on top
      b.soft(0.094, 0.13, 0.4, m, [0, 0.045, 0.02], {}, 0.04); b.soft(0.086, 0.1, 0.18, m, [0, 0.05, -0.24], {}, 0.034); b.soft(0.088, 0.15, 0.11, m, [0, 0.0, 0.24], {}, 0.034); b.soft(0.07, 0.03, 0.18, INK, [0, -0.03, -0.17], {}, 0.012); b.soft(0.074, 0.14, 0.02, INK, [0, 0.0, 0.3], {}, 0.008); b.soft(0.05, 0.08, 0.055, INK, [0, -0.045, -0.2], { r: [-0.15, 0, 0] }, 0.02);
      barrel(b, 0.055, -0.32, -0.5, 0.016, 0.026); b.box(0.099, 0.012, 0.36, t, [0, 0.035, 0.01]); for (const s of [-1, 1]) { b.tube(0.034, 0.034, 0.008, BONE, [s * 0.046, 0.055, -0.03], { r: ACROSS }, 18); b.box(0.01, 0.04, 0.013, '#3f8f5a', [s * 0.047, 0.055, -0.03]); b.box(0.01, 0.013, 0.04, '#3f8f5a', [s * 0.047, 0.055, -0.03]); }
      for (const z of [-0.26, 0.06]) b.box(0.03, 0.09, 0.026, GUN, [0, 0.14, z]); b.soft(0.034, 0.022, 0.36, GUN, [0, 0.19, -0.1], {}, 0.008); b.ball(0.006, '#6fe08a', [0, 0.208, -0.24], {}, 6); screw(b, 0.044, 0.05, -0.27); screw(b, 0.045, 0.02, 0.23); grip(b, 0.03, -0.085, INK);
    },
    bolt: (b) => { for (const s of [-1, 1]) b.box(0.022, 0.016, 0.03, STEEL, [s * 0.05, 0.08, -0.2]); },
    // Clear magazine: a frame, so every round shows
    clip: (b, m, t) => { for (const s of [-1, 1]) { b.box(0.006, 0.03, 0.3, GLASS, [s * 0.036, 0.132, -0.1]); b.box(0.074, 0.032, 0.012, GUN, [0, 0.132, -0.1 + s * 0.15]); } b.soft(0.07, 0.034, 0.05, t, [0, 0.133, 0.075], {}, 0.01); b.box(0.074, 0.006, 0.3, GUN, [0, 0.116, -0.1]); },
    round: (b, i) => { const z = 0.035 - i * 0.0235; b.tube(0.0095, 0.0095, 0.042, BRASS, [0.008, 0.133, z], { r: ACROSS }, 8); b.add(new THREE.ConeGeometry(0.0088, 0.02, 8), '#c9703a', [-0.023, 0.133, z], { r: ACROSS }); },
  },
  sapper: {
    muzzle: -0.7, hold: [0, -0.01, -0.36], grab: [-0.02, -0.12, -0.16], exit: [-0.1, -1, 0], handle: [0.07, 0.08, -0.05], pull: 0.11, pips: [0, 0.136, 0.09], port: [0.07, 0.08, -0.08], shell: 'red', n: 8,
    body: (b, m, t) => {
      b.soft(0.12, 0.13, 0.36, m, [0, 0.06, -0.07], {}, 0.022); b.soft(0.126, 0.026, 0.3, GUN, [0, 0.03, -0.07], {}, 0.008); b.soft(0.11, 0.1, 0.24, t, [0, 0.05, -0.36], {}, 0.024); for (let k = 0; k < 5; k++) b.box(0.114, 0.05, 0.01, INK, [0, 0.03, -0.275 - k * 0.042]);
      b.pipe(0.038, 0.038, 0.24, GUN, [0, 0.075, -0.56], 16); b.pipe(0.05, 0.046, 0.08, GUN, [0, 0.075, -0.66], 16); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.add(new THREE.ConeGeometry(0.011, 0.024, 6), STEEL, [Math.cos(a) * 0.04, 0.075 + Math.sin(a) * 0.04, -0.705], { r: ALONG }); } b.pipe(0.03, 0.03, 0.004, INK, [0, 0.075, -0.701], 14); b.pipe(0.018, 0.018, 0.16, STEEL, [0, 0.022, -0.53], 10);
      hazard(b, 0.061, 0.09, -0.07, 7, 0.034); rail(b, 0.13, -0.14, 0.34); irons(b, 0.14, -0.3, 0.02); b.soft(0.012, 0.045, 0.1, INK, [0.058, 0.09, -0.12], {}, 0.005); b.soft(0.07, 0.03, 0.09, GUN, [0, -0.01, -0.16], {}, 0.01); stock(b, 0.065, 0.2, t); screw(b, 0.062, 0.0, 0.05); grip(b, 0.05, -0.09);
    },
    bolt: (b) => { b.tube(0.012, 0.012, 0.05, STEEL, [0.076, 0.08, -0.05], { r: ACROSS }, 8); b.ball(0.018, AMBER, [0.104, 0.08, -0.05], {}, 8); },
    clip: (b, m, t) => { b.tube(0.032, 0.032, 0.1, INK, [0, -0.1, -0.16], { r: ACROSS }, 14); b.tube(0.108, 0.108, 0.012, DARK, [0, -0.1, -0.16], { r: ACROSS }, 22); for (const s of [-1, 1]) { b.ring(0.106, 0.012, GUN, [s * 0.044, -0.1, -0.16], { r: [0, H, 0] }); for (let k = 0; k < 3; k++) b.box(0.01, 0.2, 0.016, t, [s * 0.046, -0.1, -0.16], { r: [k * 1.047, 0, 0] }); } b.box(0.06, 0.05, 0.09, INK, [0, 0.0, -0.16]); },
    round: (b, i) => { const a = 0.6 + i * 0.72, y = -0.1 + Math.cos(a) * 0.072, z = -0.16 + Math.sin(a) * 0.072; b.tube(0.02, 0.02, 0.07, RED, [0.004, y, z], { r: ACROSS }, 10); b.tube(0.0215, 0.0215, 0.016, BRASS, [-0.036, y, z], { r: ACROSS }, 10); },
  },
  ghost: {
    muzzle: -1.02, hold: [0, -0.005, -0.38], grab: [0, -0.12, -0.16], exit: [0, -1, -0.1], handle: [0.06, 0.09, 0.0], pull: 0.12, pips: [0, 0.118, 0.13], port: [0.055, 0.085, -0.08], shell: 'long', n: 6,
    body: (b, m, t) => {
      b.soft(0.086, 0.1, 0.4, m, [0, 0.055, -0.07], {}, 0.024); b.soft(0.076, 0.07, 0.32, m, [0, 0.045, -0.41], {}, 0.026); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.soft(0.008, 0.022, 0.05, INK, [s * 0.037, 0.055, -0.3 - k * 0.07], {}, 0.004); b.pipe(0.02, 0.02, 0.2, STEEL, [0, 0.065, -0.6], 12); silencer(b, 0.065, -0.66, -1.02, 0.033, t);
      // Strips of camouflage cloth
      for (const [z, c, r] of [[-0.35, SAND, 0.1], [-0.37, OLIVE, -0.12], [-0.5, SAND, -0.08], [-0.52, '#454c33', 0.14]] as [number, string, number][]) b.soft(0.084, 0.078, 0.022, c, [0, 0.045, z], { r: [0, 0, r] }, 0.012); for (let k = 0; k < 5; k++) b.ring(0.034, 0.008, k % 2 ? OLIVE : SAND, [0, 0.065, -0.74 - k * 0.018], { r: [0.1, 0, 0] }); for (const [x, z] of [[0.044, -0.36], [-0.044, -0.36], [0.044, -0.51], [-0.043, -0.52]]) b.box(0.004, 0.05, 0.016, OLIVE, [x, -0.01, z], { r: [0.2, 0, x * 6] });
      rail(b, 0.107, -0.11, 0.3, 0.03); scope(b, 0.18, -0.1, GUN, 0.95); legs(b, 0.002, -0.55, 0.2);
      // Thumbhole stock with a cheek rest
      b.soft(0.05, 0.05, 0.22, m, [0, 0.055, 0.22], {}, 0.02); b.soft(0.054, 0.16, 0.08, m, [0, 0.0, 0.34], {}, 0.024); b.box(0.04, 0.03, 0.2, m, [0, -0.055, 0.24], { r: [-0.12, 0, 0] }); b.soft(0.052, 0.03, 0.13, SAND, [0, 0.092, 0.27], {}, 0.012); b.soft(0.058, 0.165, 0.02, INK, [0, 0.0, 0.385], {}, 0.008); screw(b, 0.044, 0.02, 0.06); grip(b, 0.06, -0.08, INK);
    },
    bolt: (b) => { b.tube(0.01, 0.01, 0.045, '#c8ced6', [0.06, 0.09, 0.0], { r: ACROSS }, 8); b.ball(0.016, INK, [0.085, 0.09, 0.0], {}, 8); b.box(0.01, 0.028, 0.09, '#c8ced6', [0.043, 0.085, -0.08]); },
    clip: (b, m, t) => box(b, 0.062, 0.16, 0.12, INK, GUN, [0, -0.075, -0.16], -0.06),
    round: (b, i) => cart(b, i % 2 ? 0.012 : -0.012, -0.026 - i * 0.0225, -0.15 + i * 0.0012, 1.5),
  },
  bastion: {
    muzzle: -0.9, hold: [0, -0.02, -0.37], grab: [-0.02, -0.12, -0.14], exit: [-0.2, -1, 0], handle: [0.07, 0.07, 0.02], pull: 0.13, pips: [0, 0.148, 0.1], port: [0.07, 0.05, -0.1], shell: 'brass', n: 8,
    body: (b, m, t) => {
      b.soft(0.112, 0.12, 0.4, m, [0, 0.055, -0.08], {}, 0.02); b.soft(0.1, 0.03, 0.26, GUN, [0, 0.126, -0.12], {}, 0.01); for (let k = 0; k < 4; k++) b.box(0.103, 0.007, 0.01, STEEL, [0, 0.141, -0.03 - k * 0.055]); b.box(0.117, 0.018, 0.36, t, [0, 0.02, -0.08]);
      guard(b, 0.05, -0.39, 0.24, t, 0.09, 0.09); b.pipe(0.027, 0.024, 0.36, STEEL, [0, 0.07, -0.65], 14); for (let k = 0; k < 7; k++) b.ring(0.027, 0.005, GUN, [0, 0.07, -0.54 - k * 0.03]); b.pipe(0.04, 0.034, 0.1, GUN, [0, 0.07, -0.85], 14); for (let k = 0; k < 3; k++) b.box(0.084, 0.014, 0.012, INK, [0, 0.07, -0.825 - k * 0.026]); b.pipe(0.018, 0.018, 0.004, INK, [0, 0.07, -0.901], 10); b.pipe(0.013, 0.013, 0.26, GUN, [0, 0.022, -0.62], 8);
      // Carrying handle to one side, legs under the barrel
      b.box(0.018, 0.07, 0.018, GUN, [0.02, 0.12, -0.5], { r: [0, 0, -0.4] }); b.soft(0.03, 0.03, 0.14, INK, [0.036, 0.158, -0.46], {}, 0.012); legs(b, 0.0, -0.74, 0.26); irons(b, 0.144, -0.24, 0.05); b.box(0.02, 0.06, 0.014, GUN, [0, 0.115, -0.72]);
      b.soft(0.056, 0.07, 0.17, m, [0, 0.055, 0.2], {}, 0.022); b.soft(0.064, 0.16, 0.09, m, [0, 0.015, 0.31], {}, 0.024); b.soft(0.068, 0.166, 0.02, INK, [0, 0.015, 0.36], {}, 0.008); b.soft(0.07, 0.024, 0.06, t, [0, 0.105, 0.3], {}, 0.008); screw(b, 0.057, 0.09, 0.07); grip(b, 0.06, -0.09);
    },
    bolt: (b) => { b.tube(0.012, 0.012, 0.05, STEEL, [0.072, 0.07, 0.02], { r: ACROSS }, 8); b.box(0.016, 0.034, 0.03, INK, [0.1, 0.07, 0.02]); },
    // Box under the gun, the belt goes up along the left
    clip: (b, m, t) => { tin(b, OLIVE, [-0.02, -0.105, -0.14], 0.13, 0.15, 0.17); b.box(0.06, 0.03, 0.08, GUN, [0, -0.02, -0.14]); },
    round: (b, i) => { const k = 7 - i, x = -0.085 + (k > 4 ? (k - 4) * 0.013 : 0), y = -0.03 + k * 0.0185; cart(b, x, y, -0.14, 1.25); b.box(0.02, 0.008, 0.02, GUN, [x, y, -0.125]); },
  },
  // --- Second weapons ---
  calmer: {
    muzzle: -0.5, hold: [-0.02, -0.06, -0.02], grab: [-0.07, 0.085, -0.09], exit: [-1, 0.2, 0.1], handle: [0, 0.13, 0.05], pull: 0.06, pips: [0, 0.15, 0.03], n: 7,
    body: (b, m, t) => {
      b.soft(0.07, 0.09, 0.26, m, [0, 0.055, -0.06], {}, 0.026); b.box(0.074, 0.01, 0.22, t, [0, 0.035, -0.06]); b.pipe(0.016, 0.016, 0.3, STEEL, [0, 0.085, -0.32], 14); b.pipe(0.024, 0.024, 0.05, GUN, [0, 0.085, -0.47], 14); b.pipe(0.01, 0.01, 0.004, INK, [0, 0.085, -0.497], 10);
      // Gas bottle under the barrel and a vial that glows on top
      b.pipe(0.022, 0.022, 0.17, BONE, [0, 0.04, -0.28], 14); b.ball(0.022, BONE, [0, 0.04, -0.365], {}, 12); b.ring(0.023, 0.005, '#3f8f5a', [0, 0.04, -0.24]); b.ring(0.023, 0.005, '#3f8f5a', [0, 0.04, -0.32]); b.box(0.022, 0.05, 0.02, GUN, [0, 0.062, -0.42]);
      b.pipe(0.015, 0.015, 0.1, '#7be0a0', [0, 0.122, -0.08], 12); for (const z of [-0.135, -0.025]) b.pipe(0.019, 0.019, 0.02, GUN, [0, 0.122, z], 12); for (const s of [-1, 1]) { b.box(0.004, 0.032, 0.011, '#3f8f5a', [s * 0.036, 0.062, 0.02]); b.box(0.004, 0.011, 0.032, '#3f8f5a', [s * 0.036, 0.062, 0.02]); }
      b.box(0.008, 0.03, 0.012, INK, [0, 0.122, -0.46]); screw(b, 0.036, 0.03, -0.15); grip(b, 0.03);
    },
    bolt: (b) => { b.soft(0.05, 0.03, 0.04, GUN, [0, 0.105, 0.06], {}, 0.01); for (const s of [-1, 1]) b.box(0.014, 0.02, 0.026, STEEL, [s * 0.03, 0.105, 0.06]); },
    // Strip of darts that goes in from the left
    clip: (b, m, t) => { b.box(0.03, 0.012, 0.19, t, [-0.048, 0.062, -0.075]); b.box(0.03, 0.012, 0.19, t, [-0.048, 0.106, -0.075]); for (const z of [-0.168, 0.018]) b.box(0.03, 0.05, 0.01, GUN, [-0.048, 0.084, z]); },
    round: (b, i) => { const z = -0.152 + (6 - i) * 0.0255; b.tube(0.009, 0.009, 0.034, '#7be0a0', [-0.052, 0.084, z], { r: ACROSS }, 8); b.add(new THREE.ConeGeometry(0.012, 0.018, 8), RED, [-0.073, 0.084, z], { r: [0, 0, -H] }); },
  },
  stub: {
    muzzle: -0.42, hold: [0, 0.01, -0.21], grab: [0, 0.08, 0.0], exit: [-0.5, 0.4, 0.8], handle: [0.03, 0.12, 0.05], pull: 0.04, loose: true, fixed: true, pips: [0, 0.122, 0.0], port: [0.05, 0.08, -0.02], shell: 'red', n: 2,
    body: (b, m, t) => {
      for (const s of [-1, 1]) { b.pipe(0.031, 0.031, 0.36, STEEL, [s * 0.032, 0.075, -0.24], 16); b.pipe(0.034, 0.034, 0.025, GUN, [s * 0.032, 0.075, -0.405], 16); b.pipe(0.024, 0.024, 0.004, INK, [s * 0.032, 0.075, -0.418], 14); }
      b.box(0.014, 0.012, 0.36, GUN, [0, 0.106, -0.24]); b.ball(0.009, BRASS, [0, 0.118, -0.4], {}, 8); b.soft(0.115, 0.085, 0.14, m, [0, 0.055, -0.0], {}, 0.024); b.box(0.119, 0.012, 0.11, t, [0, 0.03, 0.0]); b.tube(0.014, 0.014, 0.12, STEEL, [0, 0.03, -0.065], { r: ACROSS }, 10);
      b.soft(0.092, 0.05, 0.17, WOOD, [0, 0.03, -0.2], {}, 0.022); for (let k = 0; k < 6; k++) b.box(0.094, 0.034, 0.005, '#6d4526', [0, 0.028, -0.14 - k * 0.024]);
      // Cut-down stock wrapped in tape
      b.soft(0.062, 0.09, 0.09, WOOD, [0, 0.01, 0.06], { r: [0.5, 0, 0] }, 0.028); b.soft(0.058, 0.15, 0.07, WOOD, [0, -0.07, 0.06], { r: [0.3, 0, 0] }, 0.026); for (let k = 0; k < 4; k++) b.soft(0.063, 0.017, 0.076, k % 2 ? INK : DARK, [0, -0.04 - k * 0.022, 0.066 - k * 0.0066], { r: [0.3, 0, 0] }, 0.006); b.add(new THREE.TorusGeometry(0.042, 0.007, 6, 14, Math.PI), STEEL, [0, -0.012, -0.03], { r: [0, H, Math.PI] }); for (const z of [-0.022, 0]) b.box(0.012, 0.034, 0.008, '#c8ced6', [0, -0.012, z - 0.012], { r: [0.3, 0, 0] });
      hazard(b, 0.059, 0.07, 0.0, 2, 0.026);
    },
    bolt: (b) => { for (const s of [-1, 1]) { b.box(0.016, 0.036, 0.016, GUN, [s * 0.03, 0.108, 0.055], { r: [0.5, 0, 0] }); b.ball(0.01, STEEL, [s * 0.03, 0.125, 0.064], {}, 6); } },
    clip: (b) => { for (const s of [-1, 1]) shotshell(b, s * 0.024, 0.08, 0.02); },
    // Spare shells on the left show what is loaded
    round: (b, i) => shotshell(b, -0.074, 0.07, 0.03 - i * 0.045, [0, 0, 0]),
  },
  judge: {
    muzzle: -0.5, hold: [-0.02, -0.06, -0.02], grab: [-0.02, 0.05, 0.02], exit: [-0.6, -0.3, 0.8], handle: [0, 0.13, 0.05], pull: 0.03, loose: true, fixed: true, pips: [0, 0.137, -0.03], step: [0.068, Math.PI / 3], n: 6,
    body: (b, m, t) => {
      // Frame around the cylinder, a heavy barrel with a vented rib and a shroud
      b.soft(0.05, 0.026, 0.19, m, [0, 0.122, -0.08], {}, 0.008); b.soft(0.05, 0.03, 0.19, m, [0, 0.008, -0.08], {}, 0.01); b.soft(0.058, 0.13, 0.05, m, [0, 0.062, 0.035], {}, 0.016); b.soft(0.056, 0.12, 0.03, m, [0, 0.066, -0.17], {}, 0.012);
      b.soft(0.05, 0.075, 0.28, m, [0, 0.082, -0.32], {}, 0.016); b.pipe(0.026, 0.026, 0.3, STEEL, [0, 0.094, -0.34], 16); b.pipe(0.015, 0.015, 0.004, INK, [0, 0.094, -0.491], 12); b.box(0.02, 0.016, 0.28, t, [0, 0.128, -0.33]); for (let k = 0; k < 5; k++) b.box(0.052, 0.012, 0.03, INK, [0, 0.118, -0.22 - k * 0.05]); b.box(0.01, 0.026, 0.03, RED, [0, 0.146, -0.45]); b.box(0.03, 0.018, 0.012, INK, [0, 0.142, 0.04]);
      b.soft(0.066, 0.17, 0.085, WOOD, [0, -0.075, 0.05], { r: [0.32, 0, 0] }, 0.028); b.soft(0.07, 0.03, 0.09, GUN, [0, -0.155, 0.022], { r: [0.32, 0, 0] }, 0.01); for (const s of [-1, 1]) b.tube(0.012, 0.012, 0.004, BRASS, [s * 0.034, -0.05, 0.055], { r: ACROSS }, 12); b.add(new THREE.TorusGeometry(0.042, 0.007, 6, 14, Math.PI), STEEL, [0, -0.012, -0.05], { r: [0, H, Math.PI] }); b.box(0.012, 0.038, 0.01, '#c8ced6', [0, -0.012, -0.045], { r: [0.3, 0, 0] });
    },
    bolt: (b, m, t) => { b.pipe(0.05, 0.05, 0.13, STEEL, [0, 0.068, -0.08], 24); for (let k = 0; k < 6; k++) { const a = (k + 0.5) * 1.0472; b.pipe(0.012, 0.012, 0.08, GUN, [Math.cos(a) * 0.05, 0.068 + Math.sin(a) * 0.05, -0.11], 8); } b.ring(0.05, 0.003, t, [0, 0.068, -0.03]); },
    clip: (b) => { for (let k = 0; k < 6; k++) { const a = k * 1.0472; cart(b, Math.cos(a) * 0.03, 0.068 + Math.sin(a) * 0.03, 0.03, 1.1); } b.tube(0.02, 0.02, 0.03, INK, [0, 0.068, 0.06], { r: ALONG }, 10); },
    round: (b, i) => { const a = i * 1.0472; b.pipe(0.0145, 0.0145, 0.008, BRASS, [Math.cos(a) * 0.032, 0.068 + Math.sin(a) * 0.032, -0.012], 10); b.pipe(0.005, 0.005, 0.002, INK, [Math.cos(a) * 0.032, 0.068 + Math.sin(a) * 0.032, -0.007], 6); },
  },
  flare: {
    muzzle: -0.34, hold: [-0.02, -0.06, -0.02], grab: [-0.01, 0.07, 0.03], exit: [-0.4, 0.2, 1], handle: [0, 0.13, 0.04], pull: 0.04, loose: true, fixed: true, pips: [0, 0.137, -0.05], n: 1,
    body: (b, m, t) => {
      b.pipe(0.046, 0.046, 0.27, m, [0, 0.075, -0.185], 20); b.pipe(0.054, 0.05, 0.04, t, [0, 0.075, -0.315], 20); b.pipe(0.036, 0.036, 0.004, INK, [0, 0.075, -0.337], 16); for (let k = 0; k < 4; k++) b.ring(0.046, 0.004, INK, [0, 0.075, -0.13 - k * 0.04]); b.soft(0.084, 0.1, 0.12, GUN, [0, 0.06, 0.0], {}, 0.024); b.box(0.088, 0.012, 0.1, t, [0, 0.04, 0.0]); b.tube(0.013, 0.013, 0.1, STEEL, [0, 0.026, -0.05], { r: ACROSS }, 10); hazard(b, 0.0445, 0.085, 0.0, 3, 0.03); b.box(0.012, 0.03, 0.014, INK, [0, 0.135, -0.29]); b.box(0.03, 0.014, 0.012, INK, [0, 0.118, 0.045]);
      grip(b, 0.03, -0.08, m); b.ring(0.022, 0.005, STEEL, [0, -0.19, 0.0], { r: [0, H, 0] }); b.soft(0.03, 0.05, 0.1, m, [0, 0.022, -0.12], {}, 0.012);
    },
    bolt: (b) => { b.box(0.018, 0.04, 0.018, STEEL, [0, 0.118, 0.055], { r: [0.5, 0, 0] }); },
    clip: (b) => { b.tube(0.032, 0.032, 0.09, RED, [0, 0.075, 0.03], { r: ALONG }, 14); b.tube(0.034, 0.034, 0.02, BRASS, [0, 0.075, 0.075], { r: ALONG }, 14); },
    round: (b) => { b.pipe(0.034, 0.034, 0.008, BRASS, [0, 0.075, 0.064], 14); b.pipe(0.008, 0.008, 0.004, INK, [0, 0.075, 0.07], 8); },
  },
  // --- Other shapes of the melee weapon, which skins bring along ---
  knife: blade((b, m, t, at, o) => {
    b.soft(0.034, 0.13, 0.042, INK, at(0), o, 0.014); for (let k = 0; k < 5; k++) b.soft(0.037, 0.009, 0.045, DARK, at(-0.045 + k * 0.022), o, 0.004); b.soft(0.036, 0.022, 0.05, t, at(-0.07), o, 0.01); b.soft(0.03, 0.018, 0.105, t, at(0.074), o, 0.007);
    b.box(0.009, 0.19, 0.044, m, at(0.175), o); b.box(0.004, 0.18, 0.016, '#dfe5e8', at(0.17, 0.027), o); for (let k = 0; k < 6; k++) b.box(0.008, 0.012, 0.012, STEEL, at(0.105 + k * 0.02, -0.025), { r: [o.r[0] + 0.5, 0, 0] }); b.box(0.011, 0.12, 0.007, INK, at(0.16, -0.004), o);
    point(b, m, at(0.299), 0.024, 0.06, o.r[0], 0.19);
  }),
  machete: blade((b, m, t, at, o) => {
    b.soft(0.036, 0.15, 0.046, WOOD, at(0), o, 0.014); for (const d of [-0.04, 0, 0.04]) b.tube(0.008, 0.008, 0.039, BRASS, at(d), { r: ACROSS }, 8); b.soft(0.038, 0.03, 0.062, WOOD, at(-0.078, 0.008), o, 0.012); b.soft(0.034, 0.02, 0.06, t, at(0.08), o, 0.007);
    cut(b, m, at(0), o.r[0], (q, e) => { q.moveTo(-0.022, 0.085); q.lineTo(0.024 + e, 0.085); q.quadraticCurveTo(0.024 + e, 0.24, 0.042 + e, 0.34); q.quadraticCurveTo(0.05 + e, 0.44, -0.012, 0.5 + e); q.lineTo(-0.03, 0.43); q.lineTo(-0.026, 0.2); q.closePath(); }); for (let k = 0; k < 7; k++) b.box(0.0085, 0.012, 0.012, STEEL, at(0.24 + k * 0.024, -0.028), { r: [o.r[0] + 0.6, 0, 0] }); b.box(0.011, 0.17, 0.006, t, at(0.28, -0.008), o);
    b.ring(0.03, 0.006, OLIVE, at(-0.12), { r: [0, H, 0] });
  }),
  axe: blade((b, m, t, at, o) => {
    b.tube(0.017, 0.02, 0.42, INK, at(0.08), o, 12); for (let k = 0; k < 6; k++) b.tube(0.022, 0.022, 0.012, t, at(-0.1 + k * 0.026), o, 12); b.soft(0.044, 0.03, 0.05, t, at(-0.135), o, 0.012);
    // Head: a wide blade in front and a spike behind
    b.soft(0.036, 0.085, 0.07, GUN, at(0.29), o, 0.012); cut(b, m, at(0.29), o.r[0], (q, e) => { q.moveTo(0.02, -0.032); q.quadraticCurveTo(0.075, -0.04, 0.1, -0.1 - e * 0.5); q.quadraticCurveTo(0.15 + e * 1.6, -0.01, 0.112, 0.085 + e * 0.5); q.quadraticCurveTo(0.075, 0.035, 0.02, 0.034); q.closePath(); }, 0.016); b.add(new THREE.ConeGeometry(0.024, 0.1, 4), m, at(0.29, -0.08), { r: [o.r[0] + H, 0, 0] }); for (const d of [0.27, 0.31]) b.tube(0.008, 0.008, 0.04, BRASS, at(d), { r: ACROSS }, 8); b.box(0.028, 0.03, 0.03, t, at(0.29, 0.055), o);
  }),
  talon: blade((b, m, t, at, o) => {
    b.ring(0.026, 0.009, t, at(-0.092), { r: [0, H, 0] }); b.soft(0.032, 0.12, 0.04, INK, at(-0.005), o, 0.014); for (const d of [-0.03, 0.0, 0.03]) b.tube(0.0075, 0.0075, 0.035, t, at(d), { r: ACROSS }, 8); b.soft(0.034, 0.02, 0.055, GUN, at(0.06), o, 0.008);
    // Blade that curves forwards to a point
    cut(b, m, at(0), o.r[0], (q, e) => { q.moveTo(-0.022, 0.066); q.quadraticCurveTo(-0.03, 0.2, 0.05, 0.27); q.quadraticCurveTo(0.09, 0.3, 0.15 + e, 0.305); q.quadraticCurveTo(0.075 + e, 0.255, 0.048 + e, 0.2); q.quadraticCurveTo(0.024 + e, 0.14, 0.022 + e, 0.066); q.closePath(); }); cut(b, INK, at(0), o.r[0], (q) => { q.moveTo(-0.01, 0.09); q.quadraticCurveTo(-0.012, 0.18, 0.03, 0.232); q.quadraticCurveTo(0.0, 0.17, 0.002, 0.09); q.closePath(); }, 0.0105);
  }),
};

/** Main colour and trim without a skin. */
export const PAINT: Record<string, [string, string]> = {
  popper: ['#4b5257', '#c8743a'], rattler: ['#59633f', '#2b2f33'], chugger: ['#3a4043', '#59633f'], knocker: ['#3f4548', '#c8743a'],
  postcard: ['#59633f', '#363d29'], lobber: ['#4a5236', '#2b2f33'], honker: ['#5d666b', '#363d29'], popcorn: ['#8c5a34', '#3a3f42'], woofer: ['#b9a27a', '#5a4c34'], labeler: ['#3f6f94', '#2b3640'], hose: ['#dfe6e8', '#3f6f94'],
  corker: ['#3a4043', '#c8743a'], calmer: ['#d9ddd6', '#3f8f5a'], stub: ['#5d666b', '#33383b'], judge: ['#8f989c', '#33383b'], flare: ['#d9622b', '#33383b'], wrench: ['#4a5236', '#2b2f33'], washer: ['#24282b', '#5f3f78'], organ: ['#4a5236', '#8f7f58'], rocket: ['#59633f', '#363d29'],
  spearhead: ['#b9a27a', '#e9a92c'], lifeline: ['#d9ddd6', '#3f8f5a'], sapper: ['#8f7f58', '#33383b'], ghost: ['#5b6447', '#2f3527'], bastion: ['#555c4a', '#9c5527'],
};
