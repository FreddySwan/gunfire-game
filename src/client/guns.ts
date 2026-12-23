// The weapons: detailed bodies, parts that move, and rounds that disappear as they are fired.
// Grip at the origin, muzzle towards -Z.
import * as THREE from 'three';
import { ITEMS, type Paint } from '../sim/items.ts';
import { Build, type V3 } from './build.ts';
import { glow, vinyl } from './look.ts';
import { paintMaterial } from './paint.ts';
import { reloadAt, swingAt, type Handling, type P3, type Reload } from './anim.ts';

const INK = '#22242e', STEEL = '#59606e', DARK = '#33363f', BRASS = '#e0b040', WOOD = '#8a5a33', RED = '#e8553a', WHITE = '#ffffff';
const H = Math.PI / 2, ACROSS: V3 = [0, 0, H], ALONG: V3 = [-H, 0, 0];

type Shell = 'brass' | 'long' | 'red' | 'corn' | 'paper';
interface Def extends Handling {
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
  /** Bolt or pump worked by hand after each shot, or a handle that turns while firing. */
  manual?: boolean; turns?: boolean;
  /** Swung instead of fired: no rounds and no lights. */
  melee?: boolean;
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

/** A point `d` metres up the handle of the wrench, `out` in front of it. The handle leans forward. */
const LEAN = -0.6, shaft = (d: number, out = 0, x = 0): V3 => [x, -0.06 + d * Math.cos(LEAN) + out * Math.sin(LEAN), 0.03 + d * Math.sin(LEAN) - out * Math.cos(LEAN)];

const DEFS: Record<string, Def> = {
  corker: {
    muzzle: -0.36, hold: [-0.02, -0.06, -0.02], grab: [0, -0.18, 0], exit: [0, -1, 0.15], handle: [0, 0.13, 0.05], pull: 0.06, pips: [0, 0.128, 0.0], port: [0.045, 0.08, -0.06], shell: 'brass', n: 6,
    body: (b, m, t) => {
      // Bottle neck for a barrel, with a cork ready to go
      b.soft(0.07, 0.06, 0.22, WOOD, [0, 0.02, -0.07], {}, 0.024); for (const z of [-0.02, -0.1]) b.box(0.074, 0.008, 0.05, '#6d4526', [0, 0.012, z]); b.pipe(0.036, 0.036, 0.1, m, [0, 0.07, -0.2], 16); b.pipe(0.022, 0.036, 0.05, m, [0, 0.07, -0.272], 16); b.pipe(0.027, 0.027, 0.03, t, [0, 0.07, -0.305], 16); b.pipe(0.018, 0.02, 0.05, '#c99a62', [0, 0.07, -0.335], 12);
      for (const z of [-0.165, -0.235]) b.ring(0.037, 0.005, BRASS, [0, 0.07, z]); b.box(0.046, 0.034, 0.05, '#fff6de', [-0.016, 0.07, -0.2]); screw(b, 0.036, 0.02, -0.14);
      for (const s of [-1, 1]) { b.soft(0.016, 0.16, 0.03, WOOD, [s * 0.028, -0.08, 0.058], { r: [0.2, 0, 0] }, 0.007); b.soft(0.016, 0.16, 0.024, WOOD, [s * 0.028, -0.08, -0.016], { r: [0.2, 0, 0] }, 0.007); }
      b.add(new THREE.TorusGeometry(0.038, 0.007, 6, 14, Math.PI), BRASS, [0, -0.025, -0.07], { r: [0, H, Math.PI] }); b.box(0.012, 0.036, 0.01, '#c8ced6', [0, -0.025, -0.062], { r: [0.3, 0, 0] });
    },
    bolt: (b, m, t) => { b.soft(0.066, 0.056, 0.16, t, [0, 0.082, -0.05], {}, 0.02); for (let k = 0; k < 4; k++) b.box(0.069, 0.034, 0.006, INK, [0, 0.084, 0.012 - k * 0.013]); b.tube(0.012, 0.012, 0.04, BRASS, [0, 0.088, 0.045], { r: ALONG }, 8); b.ball(0.016, RED, [0, 0.088, 0.07], {}, 8); irons(b, 0.108, -0.115, 0.01); },
    clip: (b, m, t) => { b.box(0.012, 0.16, 0.05, STEEL, [0, -0.08, 0.02], { r: [0.2, 0, 0] }); b.soft(0.074, 0.024, 0.096, BRASS, [0, -0.17, 0.0], { r: [0.2, 0, 0] }, 0.01); },
    round: (b, i) => { b.tube(0.013, 0.015, 0.034, i % 2 ? '#c99a62' : '#b98650', [i % 2 ? 0.012 : -0.012, -0.022 - i * 0.022, 0.034 - i * 0.0046], { r: ALONG }, 8); },
  },
  wrench: {
    muzzle: -0.4, hold: shaft(-0.17), grab: [0, 0, 0], exit: [0, 0, 0], handle: [0, 0, 0], pull: 0, pips: [0, 0, 0], n: 0, melee: true,
    body: (b, m, t) => {
      const o = { r: [LEAN, 0, 0] as V3 };
      b.soft(0.036, 0.5, 0.05, m, shaft(0.12), o, 0.014); for (const s of [-1, 1]) b.box(0.006, 0.34, 0.022, DARK, shaft(0.14, 0, s * 0.018), o);
      b.soft(0.044, 0.2, 0.058, INK, shaft(-0.1), o, 0.016); for (let k = 0; k < 6; k++) b.box(0.047, 0.008, 0.061, DARK, shaft(-0.18 + k * 0.032), o); b.ring(0.026, 0.009, STEEL, shaft(-0.23), { r: [0, H, 0] });
      // Fixed jaw on top, the screw, and the jaw that moves along it
      b.soft(0.056, 0.1, 0.09, STEEL, shaft(0.4), o, 0.018); b.soft(0.06, 0.06, 0.2, '#c8ced6', shaft(0.47, 0.055), o, 0.016); b.soft(0.05, 0.05, 0.13, '#c8ced6', shaft(0.355, 0.085), o, 0.014); for (let k = 0; k < 4; k++) { b.box(0.054, 0.007, 0.012, STEEL, shaft(0.436, 0.05 + k * 0.026), o); b.box(0.048, 0.007, 0.012, STEEL, shaft(0.383, 0.05 + k * 0.026), o); }
      b.tube(0.024, 0.024, 0.05, BRASS, shaft(0.33, 0.012), o, 12); for (let k = 0; k < 4; k++) b.tube(0.026, 0.026, 0.005, '#b98a2c', shaft(0.312 + k * 0.012, 0.012), o, 12); b.tube(0.02, 0.02, 0.066, t, shaft(0.42), { r: ACROSS }, 10); b.tube(0.01, 0.01, 0.07, INK, shaft(0.42), { r: ACROSS }, 6);
      b.soft(0.04, 0.05, 0.054, t, shaft(0.25), o, 0.012);
    },
    clip: (b) => b.box(0.004, 0.004, 0.004, INK, shaft(0.1)), round: () => {},
  },
  popper: {
    muzzle: -0.42, hold: [-0.02, -0.06, -0.02], grab: [0, -0.2, 0], exit: [0, -1, 0.15], handle: [0, 0.13, 0.03], pull: 0.07, pips: [0, 0.135, 0.02], port: [0.05, 0.09, -0.1], shell: 'brass', n: 7,
    body: (b, m, t) => {
      b.soft(0.078, 0.06, 0.32, m, [0, 0.022, -0.12], {}, 0.02); b.box(0.05, 0.02, 0.13, DARK, [0, -0.012, -0.21]); b.pipe(0.032, 0.032, 0.1, STEEL, [0, 0.075, -0.33]); b.pipe(0.04, 0.034, 0.05, t, [0, 0.075, -0.385]); b.pipe(0.02, 0.02, 0.052, INK, [0, 0.075, -0.387]);
      b.soft(0.05, 0.03, 0.05, m, [0, 0.03, 0.06], {}, 0.014); screw(b, 0.041, 0.02, -0.05); screw(b, 0.041, 0.02, -0.2);
      for (const s of [-1, 1]) { b.soft(0.016, 0.17, 0.03, INK, [s * 0.03, -0.085, 0.062], { r: [0.2, 0, 0] }, 0.007); b.soft(0.016, 0.17, 0.024, INK, [s * 0.03, -0.085, -0.018], { r: [0.2, 0, 0] }, 0.007); }
      b.add(new THREE.TorusGeometry(0.042, 0.007, 6, 14, Math.PI), STEEL, [0, -0.03, -0.075], { r: [0, H, Math.PI] }); b.box(0.012, 0.04, 0.01, '#c8ced6', [0, -0.03, -0.065], { r: [0.3, 0, 0] });
    },
    bolt: (b, m, t) => { b.soft(0.084, 0.066, 0.33, m, [0, 0.086, -0.115], {}, 0.018); slots(b, 0.042, 0.086, 0.02, 4, 0.02); b.soft(0.05, 0.03, 0.07, DARK, [0.02, 0.1, -0.11], {}, 0.01); b.box(0.086, 0.012, 0.2, t, [0, 0.062, -0.16]); irons(b, 0.118, -0.25, 0.0); },
    clip: (b, m, t) => { b.box(0.012, 0.17, 0.05, STEEL, [0, -0.085, 0.022], { r: [0.2, 0, 0] }); b.soft(0.078, 0.026, 0.1, t, [0, -0.182, 0.0], { r: [0.2, 0, 0] }, 0.01); },
    round: (b, i) => cart(b, i % 2 ? 0.013 : -0.013, -0.022 - i * 0.021, 0.036 - i * 0.0044, 1.05),
  },
  rattler: {
    muzzle: -0.56, hold: [0, -0.0, -0.33], grab: [-0.02, -0.12, -0.17], exit: [-0.1, -1, 0], handle: [-0.07, 0.09, -0.06], pull: 0.1, pips: [0, 0.13, 0.055], port: [0.06, 0.075, -0.06], shell: 'brass', n: 14,
    body: (b, m, t) => {
      b.soft(0.1, 0.12, 0.34, m, [0, 0.055, -0.06], {}, 0.035); b.soft(0.085, 0.085, 0.16, m, [0, 0.05, -0.28], {}, 0.03); slots(b, 0.043, 0.05, -0.235, 4, 0.032); b.box(0.105, 0.016, 0.3, t, [0, 0.03, -0.06]);
      b.pipe(0.028, 0.028, 0.16, STEEL, [0, 0.07, -0.42]); b.pipe(0.046, 0.04, 0.07, t, [0, 0.07, -0.51]); for (const s of [-1, 1]) b.box(0.1, 0.014, 0.012, INK, [0, 0.07, -0.51 + s * 0.016]); b.pipe(0.02, 0.02, 0.072, INK, [0, 0.07, -0.514]);
      b.soft(0.012, 0.045, 0.1, DARK, [0.05, 0.075, -0.06], {}, 0.005); rail(b, 0.118, -0.12, 0.2); irons(b, 0.128, -0.34, -0.02);
      b.pipe(0.018, 0.018, 0.2, STEEL, [0, 0.06, 0.18]); b.soft(0.05, 0.13, 0.035, INK, [0, 0.03, 0.27], {}, 0.014); b.pipe(0.014, 0.014, 0.17, STEEL, [0, 0.005, 0.18]);
      screw(b, 0.052, 0.09, 0.07); screw(b, 0.052, 0.09, -0.19); grip(b, 0.05);
    },
    bolt: (b, m, t) => { b.tube(0.011, 0.011, 0.05, STEEL, [-0.062, 0.09, -0.06], { r: ACROSS }, 8); b.ball(0.018, t, [-0.09, 0.09, -0.06], {}, 8); },
    // Drum with an open face: the rounds sit around the rim
    clip: (b, m, t) => { b.tube(0.04, 0.04, 0.095, INK, [0, -0.08, -0.17], { r: ACROSS }, 14); b.tube(0.125, 0.125, 0.012, DARK, [0, -0.08, -0.17], { r: ACROSS }, 22); for (const s of [-1, 1]) { b.ring(0.12, 0.013, t, [s * 0.042, -0.08, -0.17], { r: [0, H, 0] }); b.tube(0.03, 0.03, 0.012, t, [s * 0.05, -0.08, -0.17], { r: ACROSS }, 10); for (let k = 0; k < 3; k++) b.box(0.01, 0.2, 0.014, t, [s * 0.044, -0.08, -0.17], { r: [k * 1.047, 0, 0] }); } b.box(0.06, 0.05, 0.08, INK, [0, 0.02, -0.17]); },
    round: (b, i) => { const a = 0.5 + i * 0.42, y = -0.08 + Math.cos(a) * 0.088, z = -0.17 + Math.sin(a) * 0.088; for (const s of [-1, 1]) { b.tube(0.015, 0.015, 0.03, BRASS, [s * 0.026, y, z], { r: ACROSS }, 8); b.ball(0.011, '#c9703a', [s * 0.041, y, z], {}, 6); } },
  },
  chugger: {
    muzzle: -0.8, hold: [0, -0.005, -0.37], grab: [0, -0.16, -0.17], exit: [0, -1, -0.25], handle: [0.055, 0.1, -0.03], pull: 0.12, pips: [0, 0.122, 0.07], port: [0.06, 0.09, -0.1], shell: 'brass', n: 9,
    body: (b, m, t) => {
      b.soft(0.095, 0.105, 0.4, m, [0, 0.055, -0.08], {}, 0.028); b.soft(0.085, 0.05, 0.16, t, [0, 0.0, -0.15], {}, 0.016); b.soft(0.1, 0.02, 0.36, t, [0, 0.04, -0.09], {}, 0.008);
      b.pipe(0.062, 0.062, 0.26, t, [0, 0.055, -0.41], 14); for (let k = 0; k < 5; k++) b.ring(0.063, 0.006, INK, [0, 0.055, -0.31 - k * 0.05]); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.soft(0.01, 0.03, 0.024, DARK, [s * 0.06, 0.055, -0.335 - k * 0.05], {}, 0.004);
      b.pipe(0.024, 0.024, 0.22, STEEL, [0, 0.055, -0.64]); b.pipe(0.014, 0.014, 0.3, STEEL, [0, 0.115, -0.42]); b.box(0.03, 0.07, 0.025, INK, [0, 0.09, -0.56]);
      b.pipe(0.036, 0.03, 0.09, m, [0, 0.055, -0.75]); for (let k = 0; k < 3; k++) b.box(0.078, 0.014, 0.01, INK, [0, 0.055, -0.725 - k * 0.022]); b.pipe(0.017, 0.017, 0.092, INK, [0, 0.055, -0.753]);
      rail(b, 0.112, -0.12, 0.26); irons(b, 0.122, -0.55, -0.02); b.soft(0.01, 0.045, 0.12, DARK, [0.048, 0.085, -0.1], {}, 0.004);
      b.soft(0.06, 0.05, 0.2, INK, [0, 0.055, 0.2], {}, 0.02); b.soft(0.062, 0.145, 0.07, t, [0, 0.015, 0.31], {}, 0.024); b.soft(0.066, 0.15, 0.022, INK, [0, 0.015, 0.35], {}, 0.01); b.box(0.045, 0.02, 0.14, t, [0, -0.015, 0.22], { r: [-0.35, 0, 0] });
      // Pressure gauge of the old bottling pump
      b.tube(0.032, 0.032, 0.014, BRASS, [-0.052, 0.07, 0.04], { r: ACROSS }, 14); b.tube(0.025, 0.025, 0.018, WHITE, [-0.052, 0.07, 0.04], { r: ACROSS }, 14); b.box(0.02, 0.02, 0.005, RED, [-0.053, 0.077, 0.04], { r: [0.6, 0, 0] });
      screw(b, 0.049, 0.02, 0.08); screw(b, 0.049, 0.085, -0.25); grip(b, 0.05);
    },
    bolt: (b) => { b.tube(0.01, 0.01, 0.045, STEEL, [0.058, 0.1, -0.03], { r: ACROSS }, 8); b.ball(0.016, INK, [0.084, 0.1, -0.03], {}, 8); b.box(0.012, 0.03, 0.07, '#c8ced6', [0.05, 0.088, -0.1]); },
    clip: (b, m, t) => box(b, 0.066, 0.24, 0.105, INK, t, [0, -0.12, -0.17], -0.22),
    round: stackIn([0, -0.12, -0.17], -0.22, 0.082, 0.0225),
  },
  knocker: {
    muzzle: -0.66, hold: [0, -0.0, -0.36], grab: [0, -0.02, -0.1], exit: [-0.25, -1, 0], handle: [0, -0.0, -0.36], pull: 0.12, loose: true, manual: true, fixed: true, pips: [0, 0.125, 0.08], port: [0.075, 0.07, -0.08], shell: 'red', n: 6,
    body: (b, m, t) => {
      b.soft(0.125, 0.12, 0.27, m, [0, 0.05, -0.06], {}, 0.035); b.soft(0.13, 0.018, 0.24, t, [0, 0.03, -0.06], {}, 0.008); b.pipe(0.04, 0.04, 0.48, STEEL, [0, 0.078, -0.42], 14); b.pipe(0.03, 0.03, 0.4, DARK, [0, 0.012, -0.38], 12); b.pipe(0.034, 0.034, 0.03, t, [0, 0.012, -0.59]);
      b.pipe(0.048, 0.044, 0.05, t, [0, 0.078, -0.63]); b.pipe(0.03, 0.03, 0.052, INK, [0, 0.078, -0.632]); for (let k = 0; k < 7; k++) b.box(0.018, 0.012, 0.03, INK, [0, 0.122, -0.24 - k * 0.055]); b.ball(0.011, BRASS, [0, 0.135, -0.6], {}, 8);
      // Knocker plate and ring, straight off a front door
      b.tube(0.04, 0.04, 0.012, BRASS, [-0.066, 0.06, 0.0], { r: ACROSS }, 14); b.ring(0.032, 0.007, BRASS, [-0.076, 0.035, 0.0], { r: [0, H, 0] }); b.ball(0.011, BRASS, [-0.076, 0.068, 0.0], {}, 8);
      b.soft(0.07, 0.085, 0.12, WOOD, [0, 0.02, 0.13], { r: [0.22, 0, 0] }, 0.03); b.soft(0.068, 0.135, 0.19, WOOD, [0, -0.02, 0.27], { r: [0.12, 0, 0] }, 0.03); b.soft(0.072, 0.145, 0.025, RED, [0, -0.03, 0.365], { r: [0.12, 0, 0] }, 0.01); for (const y of [-0.05, 0.0]) b.box(0.07, 0.004, 0.13, '#6d4526', [0, y, 0.27], { r: [0.12, 0, 0] });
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
      b.soft(0.075, 0.06, 0.1, t, [0, 0.068, -1.0], {}, 0.018); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.box(0.01, 0.034, 0.02, INK, [s * 0.036, 0.068, -0.98 - k * 0.035]); b.pipe(0.015, 0.015, 0.102, INK, [0, 0.068, -1.002]);
      // Scope
      b.pipe(0.027, 0.027, 0.26, DARK, [0, 0.185, -0.1], 14); b.pipe(0.045, 0.028, 0.09, t, [0, 0.185, -0.26], 16); b.pipe(0.039, 0.039, 0.01, '#8fd0ff', [0, 0.185, -0.306], 16); b.pipe(0.028, 0.038, 0.07, t, [0, 0.185, 0.06], 16); b.pipe(0.031, 0.031, 0.01, '#8fd0ff', [0, 0.185, 0.096], 16);
      b.tube(0.018, 0.018, 0.035, INK, [0, 0.215, -0.1], {}, 10); b.tube(0.018, 0.018, 0.035, INK, [0.03, 0.185, -0.1], { r: ACROSS }, 10); for (const z of [-0.18, -0.02]) { b.ring(0.029, 0.008, INK, [0, 0.185, z]); b.box(0.03, 0.05, 0.03, INK, [0, 0.13, z]); } rail(b, 0.1, -0.1, 0.24, 0.03);
      b.soft(0.05, 0.075, 0.17, m, [0, 0.03, 0.2], {}, 0.024); b.soft(0.062, 0.155, 0.13, t, [0, -0.005, 0.33], {}, 0.03); b.soft(0.05, 0.035, 0.13, INK, [0, 0.085, 0.3], {}, 0.015); b.soft(0.066, 0.16, 0.022, INK, [0, -0.005, 0.4], {}, 0.01);
      // Postcard, stamp and folded legs
      b.box(0.008, 0.066, 0.11, '#fff6de', [-0.047, 0.045, 0.02]); b.box(0.009, 0.022, 0.022, RED, [-0.048, 0.062, 0.055]); for (let k = 0; k < 3; k++) b.box(0.009, 0.004, 0.05, STEEL, [-0.048, 0.05 - k * 0.012, 0.0]);
      for (const s of [-1, 1]) b.pipe(0.009, 0.009, 0.22, STEEL, [s * 0.036, -0.012, -0.47]); screw(b, 0.047, 0.01, -0.22); grip(b, 0.06, -0.08, t);
    },
    bolt: (b) => { b.pipe(0.018, 0.018, 0.13, '#c8ced6', [0, 0.075, 0.07], 10); b.tube(0.009, 0.009, 0.07, '#c8ced6', [0.05, 0.06, 0.04], { r: [0, 0, H + 0.4] }, 8); b.ball(0.02, INK, [0.086, 0.044, 0.04], {}, 10); },
    clip: (b, m, t) => box(b, 0.064, 0.12, 0.15, INK, t, [0, -0.055, -0.15]),
    round: (b, i) => cart(b, i % 2 ? 0.013 : -0.013, -0.022 - i * 0.025, -0.14, 1.75),
  },
  lobber: {
    muzzle: -0.58, hold: [0, -0.03, -0.32], grab: [-0.03, 0.29, -0.05], exit: [-0.35, 0.8, 0.1], handle: [-0.1, 0.08, 0.06], pull: 0.06, pips: [0, 0.198, 0.09], n: 4,
    body: (b, m, t) => {
      b.pipe(0.108, 0.1, 0.56, m, [0, 0.08, -0.2], 20); b.pipe(0.13, 0.108, 0.07, t, [0, 0.08, -0.5], 20); b.pipe(0.095, 0.095, 0.075, INK, [0, 0.08, -0.505], 18); for (const z of [-0.36, -0.18, 0.06]) b.ring(0.108, 0.012, t, [0, 0.08, z]);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; b.ball(0.011, '#c8ced6', [Math.cos(a) * 0.112, 0.08 + Math.sin(a) * 0.112, -0.27], {}, 6); } b.tube(0.085, 0.1, 0.05, t, [0, 0.185, -0.05], {}, 16); b.pipe(0.1, 0.085, 0.05, DARK, [0, 0.08, 0.1], 18);
      b.soft(0.07, 0.05, 0.16, WOOD, [0, -0.035, -0.32], {}, 0.022); for (let k = 0; k < 4; k++) b.soft(0.074, 0.04, 0.008, '#6d4526', [0, -0.038, -0.27 - k * 0.032], {}, 0.003);
      b.box(0.004, 0.09, 0.12, '#fff6de', [-0.106, 0.08, -0.11]); b.ball(0.026, '#4f8a2c', [-0.108, 0.08, -0.11], { s: [0.2, 1.4, 0.8], r: [0.5, 0, 0] }, 8); b.pipe(0.02, 0.02, 0.17, STEEL, [0, 0.04, 0.2]); b.soft(0.055, 0.14, 0.04, INK, [0, 0.02, 0.29], {}, 0.016); grip(b, 0.03, -0.1);
    },
    bolt: (b, m, t) => { b.box(0.03, 0.02, 0.04, STEEL, [-0.11, 0.09, 0.06]); b.ball(0.02, t, [-0.13, 0.09, 0.06], {}, 8); },
    // Glass jar with a lid, open cage instead of glass so what is inside stays easy to see
    clip: (b, m, t) => { for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; b.tube(0.007, 0.007, 0.17, '#cdeaf7', [Math.cos(a) * 0.094, 0.29, -0.05 + Math.sin(a) * 0.094], {}, 6); } b.tube(0.098, 0.098, 0.014, '#cdeaf7', [0, 0.21, -0.05], {}, 18); b.tube(0.1, 0.1, 0.036, t, [0, 0.385, -0.05], {}, 18); b.tube(0.085, 0.1, 0.012, t, [0, 0.408, -0.05], {}, 18); for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; b.box(0.008, 0.032, 0.012, DARK, [Math.cos(a) * 0.1, 0.385, -0.05 + Math.sin(a) * 0.1], { r: [0, -a, 0] }); } },
    round: (b, i) => { const a = i * 1.6; b.ball(0.036, i % 2 ? '#5f9c34' : '#78b545', [Math.cos(a) * 0.043, 0.285 + (i % 2) * 0.012, -0.05 + Math.sin(a) * 0.043], { s: [0.95, 1.85, 0.95], r: [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12] }, 10); for (let k = 0; k < 3; k++) b.ball(0.006, '#a9d86e', [Math.cos(a) * 0.078, 0.25 + k * 0.035, -0.05 + Math.sin(a) * 0.078], {}, 5); },
  },
  honker: {
    muzzle: -0.64, hold: [0, -0.01, -0.27], grab: [-0.09, 0.02, -0.02], exit: [-1, -0.2, 0.1], handle: [0, 0.1, 0.2], pull: 0.05, pips: [0, 0.128, -0.02], n: 5,
    body: (b, m, t) => {
      for (let k = 0; k < 6; k++) { const r = (n: number) => 0.045 + 0.19 * (n / 6) ** 2.1; b.add(new THREE.CylinderGeometry(r(k + 1), r(k), 0.061, 22, 1, true), m, [0, 0.07, -0.265 - k * 0.06], { r: ALONG }); b.add(new THREE.CylinderGeometry(r(k + 1) - 0.006, r(k) - 0.006, 0.061, 22, 1, true).scale(-1, 1, 1), t, [0, 0.07, -0.265 - k * 0.06], { r: ALONG }); }
      b.ring(0.236, 0.014, t, [0, 0.07, -0.6]); b.ring(0.05, 0.012, INK, [0, 0.07, -0.235]); b.pipe(0.042, 0.042, 0.28, t, [0, 0.07, -0.1], 14); for (const z of [0.02, -0.06, -0.14]) b.ring(0.044, 0.007, INK, [0, 0.07, z]); b.soft(0.05, 0.05, 0.13, INK, [0, 0.02, -0.12], {}, 0.018);
      b.ball(0.03, INK, [0, 0.07, -0.34], {}, 10); for (let k = 0; k < 3; k++) b.box(0.006, 0.11, 0.006, STEEL, [0, 0.07, -0.33], { r: [0, 0, k * 1.047] }); b.pipe(0.05, 0.05, 0.03, INK, [0, 0.07, 0.05]);
      for (const z of [-0.07, 0.06]) b.ring(0.036, 0.006, STEEL, [-0.09, 0.04, z]); grip(b, 0.0, -0.07);
    },
    bolt: (b) => { b.ball(0.095, '#d6453a', [0, 0.07, 0.14], { s: [1, 1, 1.1] }, 16); for (let k = 0; k < 3; k++) b.ring(0.088 - k * 0.012, 0.006, '#a92f26', [0, 0.07, 0.13 + k * 0.03]); },
    // Air bottle with a sight glass
    clip: (b, m, t) => { b.pipe(0.036, 0.036, 0.03, t, [-0.09, 0.04, -0.095], 12); b.pipe(0.036, 0.036, 0.03, t, [-0.09, 0.04, 0.085], 12); b.pipe(0.012, 0.02, 0.035, BRASS, [-0.09, 0.04, 0.115], 10); for (const s of [-1, 1]) b.box(0.012, 0.012, 0.16, t, [-0.09, 0.04 + s * 0.03, 0]); b.pipe(0.018, 0.018, 0.16, INK, [-0.09, 0.04, 0], 10); },
    round: (b, i) => b.pipe(0.031, 0.031, 0.026, '#7fe0f5', [-0.09, 0.04, 0.056 - i * 0.031], 12),
  },
  popcorn: {
    muzzle: -0.62, hold: [0, 0.0, -0.32], grab: [-0.09, 0.2, -0.1], exit: [-0.45, 0.8, 0], handle: [0.2, 0.09, 0.0], pull: 0.02, turns: true, pips: [0, 0.095, 0.11], port: [0.07, 0.09, -0.24], shell: 'corn', n: 18,
    body: (b, m, t) => {
      b.soft(0.12, 0.09, 0.4, m, [0, 0.03, -0.1], {}, 0.028); b.box(0.124, 0.014, 0.36, t, [0, 0.03, -0.1]); b.pipe(0.055, 0.045, 0.28, t, [0, 0.06, -0.4], 16); for (let k = 0; k < 4; k++) b.ring(0.054, 0.009, m, [0, 0.06, -0.32 - k * 0.055]); b.pipe(0.075, 0.055, 0.07, m, [0, 0.06, -0.56], 18); b.pipe(0.05, 0.05, 0.074, INK, [0, 0.06, -0.562], 16);
      for (const s of [-1, 1]) { b.soft(0.014, 0.05, 0.08, DARK, [s * 0.058, 0.055, -0.24], {}, 0.005); b.tube(0.012, 0.012, 0.07, BRASS, [s * 0.05, 0.09, 0.02], {}, 8); } b.soft(0.05, 0.06, 0.14, m, [0, 0.03, 0.17], {}, 0.02); b.soft(0.055, 0.14, 0.05, t, [0, 0.01, 0.26], {}, 0.018); screw(b, 0.062, 0.06, -0.02); grip(b, 0.05, -0.09);
    },
    bolt: (b, m) => { b.tube(0.012, 0.012, 0.07, STEEL, [0.09, 0.06, 0.0], { r: ACROSS }, 8); b.box(0.014, 0.07, 0.018, STEEL, [0.125, 0.085, 0.0]); b.tube(0.012, 0.012, 0.05, INK, [0.15, 0.115, 0.0], { r: ACROSS }, 8); b.ball(0.018, m, [0.18, 0.115, 0.0], {}, 8); },
    // Striped cinema box without a front window, open at the top
    clip: (b, m, t) => { for (const s of [-1, 1]) { for (let k = 0; k < 6; k++) b.box(0.01, 0.08, 0.042, k % 2 ? t : m, [s * 0.09, 0.12, -0.205 + k * 0.042]); for (let k = 0; k < 4; k++) b.box(0.0455, 0.08, 0.01, k % 2 ? t : m, [-0.068 + k * 0.0455, 0.12, -0.1 + s * 0.126]); for (const q of [-1, 1]) b.box(0.012, 0.19, 0.012, m, [s * 0.088, 0.175, -0.1 + q * 0.122]); b.box(0.014, 0.014, 0.256, t, [s * 0.09, 0.268, -0.1]); b.box(0.18, 0.014, 0.014, t, [0, 0.268, -0.1 + s * 0.126]); } b.box(0.18, 0.012, 0.25, t, [0, 0.086, -0.1]); },
    round: (b, i) => { const row = Math.floor(i / 6), a = i * 2.4; for (let k = 0; k < 2; k++) { const q = a + k * 3.1, x = Math.sin(q) * 0.048, z = -0.1 + Math.cos(q) * 0.078, y = 0.125 + row * 0.058 + (i % 3) * 0.008; b.ball(0.032, k ? '#fff0b8' : '#fffaf0', [x, y, z], {}, 7); b.ball(0.022, '#ffe08a', [x + 0.018, y + 0.014, z - 0.01], {}, 6); } },
  },
  woofer: {
    muzzle: -0.56, hold: [0, -0.04, -0.17], grab: [-0.03, 0.12, -0.05], exit: [-0.3, 1, 0], handle: [-0.12, 0.12, -0.24], pull: 0.03, pips: [0, 0.111, 0.085], n: 5,
    body: (b, m, t) => {
      b.soft(0.29, 0.29, 0.24, m, [0, 0.08, -0.36], {}, 0.035); b.box(0.294, 0.012, 0.244, t, [0, 0.19, -0.36]); b.box(0.294, 0.012, 0.244, t, [0, -0.03, -0.36]); b.pipe(0.125, 0.125, 0.03, INK, [0, 0.08, -0.485], 24); b.ring(0.118, 0.014, t, [0, 0.08, -0.5]); b.pipe(0.06, 0.1, 0.03, DARK, [0, 0.08, -0.495], 22); b.ring(0.08, 0.007, STEEL, [0, 0.08, -0.505]); b.ball(0.044, '#f4ead0', [0, 0.08, -0.5], { s: [1, 1, 0.6] }, 14);
      for (const x of [-1, 1]) for (const y of [-1, 1]) { b.tube(0.016, 0.016, 0.012, BRASS, [x * 0.118, 0.08 + y * 0.118, -0.482], { r: ALONG }, 8); b.soft(0.05, 0.05, 0.05, INK, [x * 0.128, 0.08 + y * 0.128, -0.25], {}, 0.014); }
      b.soft(0.09, 0.1, 0.34, INK, [0, 0.045, -0.08], {}, 0.028); b.soft(0.11, 0.03, 0.18, DARK, [0, 0.095, -0.05], {}, 0.01); for (let k = 0; k < 3; k++) b.tube(0.017, 0.017, 0.016, k ? '#c8ced6' : RED, [-0.05, 0.05, 0.02 - k * 0.045], { r: ACROSS }, 10);
      b.soft(0.06, 0.06, 0.15, m, [0, 0.03, 0.17], {}, 0.022); b.soft(0.062, 0.145, 0.05, t, [0, 0.0, 0.26], {}, 0.02); b.tube(0.008, 0.008, 0.2, '#c8ced6', [0.1, 0.32, -0.3], { r: [0.3, 0, -0.35] }, 6); b.ball(0.014, RED, [0.135, 0.41, -0.27], {}, 8);
      for (const s of [-1, 1]) b.box(0.016, 0.05, 0.02, INK, [s * 0.09, 0.245, -0.36]); b.tube(0.013, 0.013, 0.2, INK, [0, 0.27, -0.36], { r: ACROSS }, 8); grip(b, 0.04, -0.09);
    },
    bolt: (b, m, t) => { b.box(0.03, 0.014, 0.05, t, [-0.12, 0.13, -0.22]); },
    // A battery of five cells
    clip: (b, m, t) => { b.soft(0.1, 0.016, 0.19, STEEL, [0, 0.112, -0.05], {}, 0.006); for (const s of [-1, 1]) b.soft(0.1, 0.05, 0.014, t, [0, 0.13, -0.05 + s * 0.095], {}, 0.005); },
    round: (b, i) => { const z = 0.024 - i * 0.037; b.tube(0.0155, 0.0155, 0.07, '#7fe07a', [0, 0.137, z], { r: ACROSS }, 10); b.tube(0.0165, 0.0165, 0.018, INK, [-0.036, 0.137, z], { r: ACROSS }, 10); b.tube(0.006, 0.006, 0.01, BRASS, [0.041, 0.137, z], { r: ACROSS }, 6); },
  },
  labeler: {
    muzzle: -0.44, hold: [0, -0.015, -0.24], grab: [-0.06, 0.19, -0.06], exit: [-0.5, 0.8, 0], handle: [0.05, 0.09, 0.05], pull: 0.05, pips: [0, 0.116, 0.07], port: [0.05, 0.06, -0.3], shell: 'paper', n: 6,
    body: (b, m, t) => {
      b.soft(0.095, 0.11, 0.34, m, [0, 0.045, -0.12], {}, 0.034); b.box(0.099, 0.014, 0.3, t, [0, 0.03, -0.12]); b.soft(0.085, 0.06, 0.13, INK, [0, 0.045, -0.33], {}, 0.018); b.pipe(0.016, 0.016, 0.07, STEEL, [0, 0.07, -0.4]); b.tube(0.02, 0.02, 0.09, '#d6453a', [0, 0.02, -0.4], { r: ACROSS }, 12);
      b.box(0.066, 0.006, 0.09, WHITE, [0, 0.0, -0.42], { r: [0.4, 0, 0] }); b.box(0.045, 0.007, 0.022, RED, [0, 0.008, -0.435], { r: [0.4, 0, 0] }); for (const s of [-1, 1]) b.soft(0.012, 0.15, 0.045, DARK, [s * 0.052, 0.14, -0.06], {}, 0.005);
      // Little screen and keys
      b.box(0.07, 0.03, 0.006, '#bfeee2', [0, 0.075, 0.053]); for (let k = 0; k < 3; k++) b.box(0.014, 0.014, 0.006, t, [-0.022 + k * 0.022, 0.042, 0.053]); screw(b, 0.049, 0.075, -0.2); grip(b, 0.04, -0.08, INK); b.box(0.08, 0.02, 0.03, t, [0, -0.02, 0.06]);
    },
    bolt: (b, m, t) => { b.box(0.025, 0.02, 0.05, t, [0.055, 0.09, 0.05]); },
    clip: (b, m, t) => { b.tube(0.034, 0.034, 0.088, t, [0, 0.19, -0.06], { r: ACROSS }, 16); b.tube(0.014, 0.014, 0.12, INK, [0, 0.19, -0.06], { r: ACROSS }, 10); },
    // The roll gets thinner
    round: (b, i) => { const r = 0.05 + i * 0.013; b.add(new THREE.CylinderGeometry(r, r, 0.076 - i * 0.001, 24, 1, false), i % 2 ? '#ffffff' : '#ece7da', [0, 0.19, -0.06], { r: ACROSS }); },
  },
  hose: {
    muzzle: -0.6, hold: [0, 0.0, -0.27], grab: [-0.06, 0.15, 0.05], exit: [-0.35, 1, 0.1], handle: [0, 0.27, 0.05], pull: 0.02, pips: [0, 0.084, 0.13], n: 8,
    body: (b, m, t) => {
      b.soft(0.08, 0.075, 0.28, m, [0, 0.03, -0.02], {}, 0.026); b.pipe(0.03, 0.03, 0.36, STEEL, [0, 0.06, -0.3], 14); for (let k = 0; k < 9; k++) b.ring(0.033, 0.0075, k % 2 ? t : INK, [0, 0.06, -0.17 - k * 0.024]); b.pipe(0.06, 0.036, 0.1, t, [0, 0.06, -0.54], 16); b.pipe(0.04, 0.04, 0.102, INK, [0, 0.06, -0.543], 14); for (let k = 0; k < 6; k++) { const a = k * 1.047; b.box(0.012, 0.012, 0.08, m, [Math.cos(a) * 0.05, 0.06 + Math.sin(a) * 0.05, -0.54]); }
      // Tap
      b.tube(0.012, 0.012, 0.06, BRASS, [0, 0.11, -0.13], {}, 8); for (let k = 0; k < 2; k++) b.soft(0.09, 0.014, 0.018, RED, [0, 0.142, -0.13], { r: [0, k * H, 0] }, 0.006); for (const z of [-0.06, 0.16]) b.ring(0.098, 0.01, INK, [0, 0.15, z]); b.soft(0.04, 0.06, 0.2, INK, [0, 0.07, 0.05], {}, 0.012);
      b.tube(0.026, 0.026, 0.01, WHITE, [-0.042, 0.035, -0.02], { r: ACROSS }, 12); b.box(0.012, 0.018, 0.004, RED, [-0.045, 0.041, -0.02]); grip(b, 0.03, -0.07);
    },
    clip: (b, m, t) => { b.ball(0.088, m, [0, 0.15, 0.155], { s: [1, 1, 0.55] }, 16); b.ball(0.088, m, [0, 0.15, -0.055], { s: [1, 1, 0.55] }, 16); for (const a of [0.2, 1.35, 1.8, 2.95, 4.71]) b.pipe(0.007, 0.007, 0.21, WHITE, [Math.cos(a) * 0.088, 0.15 + Math.sin(a) * 0.088, 0.05], 6); b.tube(0.03, 0.03, 0.03, t, [0, 0.245, 0.05], {}, 12); b.tube(0.036, 0.036, 0.016, INK, [0, 0.265, 0.05], {}, 12); },
    // Water sinks from the top
    round: (b, i) => { const y = -0.068 + i * 0.0195, w = 2 * Math.sqrt(Math.max(0, 0.081 ** 2 - y * y)); b.box(w, 0.0197, 0.205, i > 6 ? '#c9f2ff' : i % 2 ? '#4fc3ea' : '#45b8e2', [0, 0.15 + y, 0.05]); },
  },
  washer: {
    muzzle: -0.87, hold: [0, 0.0, -0.36], grab: [-0.05, 0.19, 0.02], exit: [-0.3, 1, 0.1], handle: [-0.09, 0.06, 0.03], pull: 0.05, pips: [0, 0.086, 0.23], n: 8,
    body: (b, m, t) => {
      b.soft(0.125, 0.15, 0.36, m, [0, 0.035, -0.02], {}, 0.04); b.soft(0.13, 0.022, 0.32, t, [0, 0.0, -0.02], {}, 0.008); slots(b, 0.064, 0.055, 0.09, 4, 0.024); b.tube(0.036, 0.036, 0.016, BRASS, [-0.066, 0.05, -0.1], { r: ACROSS }, 16); b.tube(0.029, 0.029, 0.02, WHITE, [-0.066, 0.05, -0.1], { r: ACROSS }, 16); b.box(0.021, 0.024, 0.005, RED, [-0.067, 0.058, -0.1], { r: [0.7, 0, 0] });
      b.pipe(0.045, 0.045, 0.2, m, [0, 0.07, -0.36], 16); for (let k = 0; k < 5; k++) b.ring(0.046, 0.006, INK, [0, 0.07, -0.285 - k * 0.036]); b.pipe(0.02, 0.02, 0.42, STEEL, [0, 0.07, -0.6], 12); b.pipe(0.011, 0.011, 0.34, BRASS, [0.034, 0.052, -0.58], 8); for (const z of [-0.52, -0.68]) b.box(0.06, 0.026, 0.016, INK, [0.014, 0.062, z]);
      b.pipe(0.05, 0.03, 0.09, t, [0, 0.07, -0.82], 16); b.pipe(0.018, 0.018, 0.092, INK, [0, 0.07, -0.823], 10); for (const s of [-1, 1]) b.soft(0.016, 0.05, 0.08, t, [s * 0.05, 0.07, -0.79], {}, 0.006);
      b.add(new THREE.TorusGeometry(0.075, 0.013, 8, 14, 3.4), INK, [0.03, -0.0, 0.18], { r: [0, H, 0.5] }); b.soft(0.05, 0.06, 0.14, t, [0, 0.04, 0.23], {}, 0.02); b.soft(0.058, 0.14, 0.04, INK, [0, 0.015, 0.31], {}, 0.016); for (const z of [-0.09, 0.13]) b.ring(0.077, 0.009, INK, [0, 0.19, z]); grip(b, 0.06, -0.1);
    },
    bolt: (b, m, t) => { b.box(0.03, 0.018, 0.04, t, [-0.075, 0.09, 0.03]); },
    clip: (b, m, t) => { for (const s of [-1, 1]) b.pipe(0.07, 0.07, 0.03, t, [0, 0.19, 0.02 + s * 0.115], 18); b.pipe(0.02, 0.035, 0.04, BRASS, [0, 0.19, -0.135], 12); for (const a of [0.1, 1.2, 1.95, 3.04, 4.71]) b.pipe(0.006, 0.006, 0.21, WHITE, [Math.cos(a) * 0.069, 0.19 + Math.sin(a) * 0.069, 0.02], 6); },
    round: (b, i) => { const y = -0.055 + i * 0.0157, w = 2 * Math.sqrt(Math.max(0, 0.063 ** 2 - y * y)); b.box(w, 0.0159, 0.202, i > 6 ? '#d3f5ff' : i % 2 ? '#4fc3ea' : '#45b8e2', [0, 0.19 + y, 0.02]); },
  },
  organ: {
    muzzle: -0.78, hold: [0, -0.1, -0.24], grab: [-0.1, 0.22, 0.0], exit: [-0.4, 0.9, 0], handle: [0.2, 0.05, 0.0], pull: 0.02, turns: true, pips: [0, 0.162, 0.075], port: [0.17, 0.05, -0.12], shell: 'brass', n: 6,
    body: (b, m, t) => {
      b.soft(0.31, 0.24, 0.36, m, [0, 0.045, -0.1], {}, 0.03); for (const y of [0.135, -0.045]) { b.box(0.318, 0.022, 0.368, t, [0, y, -0.1]); b.box(0.322, 0.006, 0.372, WOOD, [0, y - 0.018, -0.1]); }
      // Carved panels
      for (const s of [-1, 1]) { b.soft(0.008, 0.11, 0.24, t, [s * 0.156, 0.045, -0.1], {}, 0.004); b.soft(0.012, 0.085, 0.21, m, [s * 0.156, 0.045, -0.1], {}, 0.005); for (let k = -1; k <= 1; k++) { b.ball(0.018, t, [s * 0.162, 0.045, -0.1 + k * 0.06], { s: [0.4, 1, 1] }, 8); b.ball(0.007, RED, [s * 0.169, 0.045, -0.1 + k * 0.06], {}, 6); } for (const q of [-1, 1]) for (const y of [-0.05, 0.14]) b.ball(0.014, BRASS, [s * 0.155, y, -0.1 + q * 0.18], {}, 8); }
      for (let i = 0; i < 5; i++) { const x = -0.112 + i * 0.056, h = 0.34 + (2 - Math.abs(i - 2)) * 0.08; b.pipe(0.024, 0.024, h, t, [x, 0.06, -0.26 - h / 2], 12); b.pipe(0.018, 0.018, 0.012, INK, [x, 0.06, -0.262 - h], 10); for (const q of [0.12, 0.85]) b.ring(0.025, 0.005, WOOD, [x, 0.06, -0.26 - h * q]); b.soft(0.018, 0.008, 0.035, INK, [x, 0.083, -0.31], {}, 0.003); } b.soft(0.29, 0.03, 0.03, WOOD, [0, 0.03, -0.44], {}, 0.01);
      for (let i = 0; i < 4; i++) b.tube(0.012, 0.012, 0.08 + (i % 2) * 0.04, t, [-0.11 + i * 0.035, 0.18, -0.24], {}, 8); for (const s of [-1, 1]) b.soft(0.014, 0.09, 0.03, WOOD, [s * 0.115, 0.185, 0.0], {}, 0.005); b.soft(0.05, 0.05, 0.12, INK, [0, -0.1, -0.24], {}, 0.018); grip(b, 0.05, -0.15); b.soft(0.05, 0.06, 0.12, WOOD, [0, 0.0, 0.13], {}, 0.02); b.soft(0.06, 0.15, 0.04, WOOD, [0, -0.03, 0.2], {}, 0.016);
    },
    bolt: (b) => { b.tube(0.013, 0.013, 0.07, STEEL, [0.185, 0.05, 0.0], { r: ACROSS }, 8); b.box(0.016, 0.1, 0.022, STEEL, [0.222, 0.09, 0.0]); b.tube(0.012, 0.012, 0.06, WOOD, [0.255, 0.135, 0.0], { r: ACROSS }, 8); b.ball(0.024, RED, [0.29, 0.135, 0.0], {}, 10); },
    // Roll of punched paper music
    clip: (b) => { b.tube(0.012, 0.012, 0.22, BRASS, [0, 0.215, 0.0], { r: ACROSS }, 10); for (const s of [-1, 1]) b.tube(0.05, 0.05, 0.01, WOOD, [s * 0.1, 0.215, 0.0], { r: ACROSS }, 16); },
    round: (b, i) => { const r = 0.018 + i * 0.008; b.tube(r, r, 0.18, i % 2 ? '#fff6de' : '#f0e2bd', [0, 0.215, 0.0], { r: ACROSS }, 18); if (i > 1) for (let k = 0; k < 5; k++) b.box(0.012, 0.004, 0.01, INK, [-0.06 + k * 0.03, 0.215 + Math.cos(k + i) * r, Math.sin(k + i) * r], { r: [k + i, 0, 0] }); },
  },
  rocket: {
    muzzle: -0.8, hold: [0, -0.04, -0.3], grab: [-0.02, 0.12, 0.2], exit: [-0.35, 0.2, 1], handle: [0.09, 0.2, 0.05], pull: 0.05, pips: [0, 0.236, 0.07], n: 4, fixed: true,
    body: (b, m, t) => {
      b.pipe(0.1, 0.1, 0.72, m, [0, 0.12, -0.2], 22); b.pipe(0.122, 0.1, 0.06, t, [0, 0.12, -0.57], 22); b.pipe(0.088, 0.088, 0.065, INK, [0, 0.12, -0.572], 18); b.pipe(0.1, 0.125, 0.07, t, [0, 0.12, 0.17], 22); b.pipe(0.088, 0.1, 0.075, INK, [0, 0.12, 0.172], 18); for (const z of [-0.45, -0.1, 0.1]) b.ring(0.101, 0.01, t, [0, 0.12, z]);
      for (let k = 0; k < 7; k++) { const a = k * 2.4; b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 5), '#ffe27a', [Math.cos(a) * 0.1, 0.12 + Math.sin(a) * 0.1, -0.36 + k * 0.036], { r: [0, 0, a - H] }); }
      b.soft(0.03, 0.06, 0.09, INK, [-0.11, 0.21, -0.18], {}, 0.01); b.ring(0.032, 0.006, INK, [-0.11, 0.265, -0.21]); b.box(0.05, 0.004, 0.004, RED, [-0.11, 0.265, -0.21]); b.box(0.004, 0.05, 0.004, RED, [-0.11, 0.265, -0.21]);
      b.soft(0.05, 0.07, 0.07, INK, [0, -0.01, -0.3], {}, 0.018); b.soft(0.085, 0.05, 0.14, WOOD, [0, 0.0, 0.04], {}, 0.02); grip(b, 0.0, -0.08); b.tube(0.007, 0.007, 0.05, '#f4ead0', [0.02, 0.23, 0.13], { r: [0.4, 0, 0] }, 6); b.ball(0.012, '#ff9a2e', [0.02, 0.255, 0.14], {}, 6);
    },
    bolt: (b, m, t) => { b.box(0.024, 0.05, 0.02, STEEL, [0.085, 0.205, 0.05]); b.ball(0.016, t, [0.09, 0.235, 0.05], {}, 8); },
    clip: (b, m, t) => { b.pipe(0.055, 0.055, 0.2, '#fff6de', [0, 0.12, 0.02], 14); b.add(new THREE.ConeGeometry(0.062, 0.11, 14), RED, [0, 0.12, -0.13], { r: ALONG }); for (const s of [-1, 1]) b.box(0.1, 0.006, 0.05, t, [0, 0.12, 0.1], { r: [0, 0, s * 0.78] }); },
    // Spare fireworks on the side of the tube
    round: (b, i) => { const y = 0.19 - i * 0.052, x = -0.118 - Math.sin(((y - 0.12) / 0.1) * 1.2 + H) * 0.004; b.pipe(0.018, 0.018, 0.12, ['#ff7a59', '#f6c945', '#6fd0ff', '#ff86b3'][i], [x, y, 0.02], 10); b.add(new THREE.ConeGeometry(0.021, 0.04, 10), WHITE, [x, y, -0.06], { r: ALONG }); b.tube(0.003, 0.003, 0.05, WOOD, [x, y, 0.1], { r: ALONG }, 5); },
  },
};

const PAINT: Record<string, [string, string]> = {
  popper: ['#f4ead0', '#e8553a'], rattler: ['#5b4b9a', '#f6c945'], chugger: ['#2f7fb8', '#f4ead0'], knocker: ['#b8432f', '#39404f'],
  postcard: ['#3c8f63', '#e8553a'], lobber: ['#e98a2c', '#39404f'], honker: ['#f6c945', '#b8792a'], popcorn: ['#e8553a', '#ffffff'], woofer: ['#7b3fa0', '#ff7a59'], labeler: ['#1b8a84', '#f6c945'], hose: ['#58b6d8', '#f6c945'],
  corker: ['#2f7a4a', '#e8553a'], wrench: ['#e8553a', '#f6c945'], washer: ['#f6c945', '#2b3a6b'], organ: ['#8c2f39', '#f2c14e'], rocket: ['#2b3a6b', '#ff7a59'],
};
const GOLD: Paint = { p: 'solid', c: ['#ffc928', '#fff2b0', '#ffc928'] };
/** Skin number for the golden weapon a card or crate can give. It always shows, so others are warned. */
export const GOLDEN = -1;

const PIPS = 5, PIP = ['#ff4a36', '#ffb02e', '#8df06a', '#8df06a', '#8df06a'];
/** Geometry of steps that can be hidden from the end: `cut[n]` is how much to draw for the first n. */
interface Steps { geo: THREE.BufferGeometry; cut: number[] }
function steps(n: number, make: (b: Build, i: number) => void): Steps {
  const b = new Build(), cut = [0]; for (let i = 0; i < n; i++) { make(b, i); cut.push(b.count); }
  return { geo: b.geo(), cut };
}
interface Model { body: THREE.BufferGeometry; far: THREE.BufferGeometry; clip: THREE.BufferGeometry; bolt: THREE.BufferGeometry | null; rounds: Steps; pips: Steps }
const models = new Map<string, Model>();
function model(id: string): Model {
  let q = models.get(id); if (q) return q;
  const d = DEFS[id], make = (f: (b: Build, m: string, t: string) => void, coarse = false) => { const b = new Build(); b.coarse = coarse; b.main = '#fffffe'; b.trims = ['#fffffd']; f(b, b.main, b.trims[0]); return b.geo(); }, [x, y, z] = d.pips;
  q = {
    body: make((b, m, t) => { d.body(b, m, t); if (!d.melee) b.soft(0.04, 0.02, PIPS * 0.019 + 0.012, INK, [x, y - 0.008, z], {}, 0.006); }), far: make((b, m, t) => { d.body(b, m, t); d.bolt?.(b, m, t); }, true), clip: make(d.clip), bolt: d.bolt ? make(d.bolt) : null, rounds: steps(d.n || 1, d.melee ? (b) => b.box(0.004, 0.004, 0.004, INK, shaft(0.1)) : d.round),
    pips: steps(PIPS, (b, i) => b.box(0.026, 0.008, 0.013, PIP[i], [x, y + 0.003, z + ((PIPS - 1) / 2 - i) * 0.019])),
  };
  models.set(id, q); return q;
}
/** Same vertices, its own number of them to draw. */
const own = (g: THREE.BufferGeometry) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.boundingSphere = g.boundingSphere; return q; };

/** One weapon in somebody's hands. */
/** Weapons without a model of their own yet borrow the closest one. */
const STAND_IN: Record<string, string> = { spearhead: 'chugger', lifeline: 'rattler', sapper: 'knocker', ghost: 'postcard', bastion: 'organ' };

export class Gun {
  readonly mesh = new THREE.Group(); readonly muzzle: number; readonly def: Def;
  private clip = new THREE.Group(); private body: THREE.Mesh; private bolt: THREE.Mesh | null = null; private away = false; private rounds: THREE.Mesh; private pips: THREE.Mesh; private m: Model;
  private cycle = 9; private turn = 0; private shown = -1; private lit = -1; private was = 0; private thrown = true;
  /** Called when an empty case flies out, and when the old magazine drops. */
  onShell: ((kind: Shell) => void) | null = null; onDrop: ((clip: THREE.Object3D) => void) | null = null;

  constructor(readonly id: string, skin = 0) {
    if (!DEFS[id]) id = STAND_IN[id] ?? 'chugger';
    this.def = DEFS[id]; this.m = model(id); this.muzzle = this.def.muzzle;
    const [a, t] = PAINT[id], paint = paintMaterial((skin === GOLDEN ? GOLD : ITEMS[skin - 1]?.paint ?? { p: 'solid', c: [a, t, a] }) as Paint);
    this.rounds = new THREE.Mesh(own(this.m.rounds.geo), vinyl); this.pips = new THREE.Mesh(own(this.m.pips.geo), glow);
    this.clip.add(new THREE.Mesh(this.m.clip, paint)); (this.def.fixed ? this.mesh : this.clip).add(this.rounds); this.clip.visible = !this.def.loose;
    this.mesh.add(this.body = new THREE.Mesh(this.m.body, paint), this.clip, this.pips);
    if (this.m.bolt) this.mesh.add(this.bolt = new THREE.Mesh(this.m.bolt, paint));
    this.fill(1);
  }
  /** How many rounds and lights show for a share of the magazine. Never empty while one round is left. */
  fill(share: number) {
    const n = Math.min(this.def.n, Math.ceil(share * this.def.n - 1e-6)), l = Math.min(PIPS, Math.ceil(share * PIPS - 1e-6));
    if (n !== this.shown) { this.shown = n; this.rounds.geometry.setDrawRange(0, this.m.rounds.cut[n]); this.rounds.visible = n > 0; }
    if (l !== this.lit) { this.lit = l; this.pips.geometry.setDrawRange(0, this.m.pips.cut[l]); this.pips.visible = l > 0 && !this.away && !this.def.melee; }
  }
  /** Far away the small parts are left out. */
  set far(on: boolean) { if (on === this.away) return; this.away = on; this.body.geometry = on ? this.m.far : this.m.body; if (this.bolt) this.bolt.visible = !on; this.pips.visible = !on && this.lit > 0 && !this.def.melee; }
  fire() { this.cycle = 0; this.thrown = false; }
  /** How far into a blow a melee weapon is, 0 for the others. */
  get swing() { return this.def.melee ? swingAt(this.cycle) : 0; }
  /** Moves the parts. `reload` runs from 0 to 1. Returns where the left hand goes and how the weapon tilts. */
  update(dt: number, share: number, reload: number): Reload {
    const d = this.def, r = reloadAt(reload, d);
    this.cycle += dt;
    // A bolt snaps back with the shot. A pump or a long bolt is worked by hand a moment later.
    const c = d.manual ? (this.cycle - 0.16) / 0.42 : this.cycle / 0.09, k = c > 0 && c < 1 ? Math.sin(Math.PI * Math.sqrt(c)) : 0;
    if (!this.thrown && c > (d.manual ? 0.4 : 0)) { this.thrown = true; if (d.shell) this.onShell?.(d.shell); }
    const back = Math.max(k * (d.manual ? 1 : 0.7), r.bolt) * d.pull;
    if (this.bolt) {
      if (d.turns) { this.turn += (this.cycle < 0.25 ? 16 : 0) * dt + r.bolt * dt * 14; const [, y, z] = d.body === DEFS.organ.body ? [0, 0.05, 0] : [0, 0.06, 0]; this.bolt.rotation.x = this.turn; this.bolt.position.set(0, y - y * Math.cos(this.turn) + z * Math.sin(this.turn), z - y * Math.sin(this.turn) - z * Math.cos(this.turn)); }
      else this.bolt.position.z = back;
    }
    if (reload > 0.2 && this.was <= 0.2 && !d.loose && this.onDrop) {
      const old = this.clip.clone(), n = this.clip.children.indexOf(this.rounds);
      if (n >= 0) { const g = own(this.m.rounds.geo); g.setDrawRange(0, this.m.rounds.cut[this.shown]); (old.children[n] as THREE.Mesh).geometry = g; }
      this.onDrop(old);
    }
    this.was = reload;
    this.clip.visible = r.shown; this.clip.position.set(...r.clip);
    this.fill(reload <= 0 || reload >= 1 ? share : d.fixed ? (reload > 0.64 ? 1 : share) : reload > 0.3 ? 1 : share);
    if (d.manual && k && !d.turns && d.hold[2] === d.handle[2]) r.hand = [r.hand[0], r.hand[1], r.hand[2] + back];
    return r;
  }
  /** Where cases leave, in the weapon's own space. */
  get port(): P3 { return this.def.port ?? [0, 0, 0]; }
  dispose() { this.rounds.geometry.dispose(); this.pips.geometry.dispose(); }
}
export type { Shell };
