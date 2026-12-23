// Timelines and joint maths for hands, legs and weapons. No rendering code, so it can be tested.
export type P3 = [number, number, number];

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 0 before `a`, 1 after `b`, smooth in between. */
export const ramp = (k: number, a: number, b: number) => { const q = clamp((k - a) / (b - a)); return q * q * (3 - 2 * q); };
export const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Follows points in order. Every point has the time it is reached at. */
export function path(k: number, keys: [number, P3][]): P3 {
  if (k <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (k <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], ramp(k, keys[i - 1][0], keys[i][0]));
  return keys[keys.length - 1][1];
}

/** Where a weapon is held and how it is loaded, in its own space. */
export interface Handling {
  /** Left hand while aiming. */
  hold: P3;
  /** Left hand on the magazine, and which way the magazine comes out. */
  grab: P3; exit: P3;
  /** Handle that is pulled to load the first round, and how far back it goes. */
  handle: P3; pull: number;
  /** Single rounds are pushed in, nothing is taken out. */
  loose?: boolean;
}
export interface Reload { hand: P3; clip: P3; shown: boolean; tilt: number; tap: number; bolt: number; grip: number }

/** Moments of a reload, as a share of its length: the old magazine is let go, the new one is in the hand, and it clicks in. */
export const LET_GO = 0.2, FETCHED = 0.4, SEATED = 0.64;
const POUCH: P3 = [-0.3, -0.42, 0.24], NONE: P3 = [0, 0, 0];

export function reloadAt(k: number, h: Handling): Reload {
  if (k <= 0 || k >= 1) return { hand: h.hold, clip: NONE, shown: !h.loose, tilt: 0, tap: 0, bolt: 0, grip: 0 };
  const out = plus(h.grab, h.exit, 0.3), back: P3 = [h.handle[0], h.handle[1], h.handle[2] + h.pull];
  const hand = path(k, [[0, h.hold], [0.1, h.grab], [LET_GO, out], [0.33, POUCH], [FETCHED, POUCH], [0.56, out], [SEATED, h.grab], [0.7, h.grab], [0.78, h.handle], [0.85, back], [0.89, h.handle], [1, h.hold]]);
  const held = (k > 0.1 && k < LET_GO) || (k >= FETCHED && k < SEATED), loose = !!h.loose;
  return {
    hand, clip: held && !(loose && k < FETCHED) ? plus(hand, h.grab, -1) : NONE,
    shown: loose ? k >= FETCHED && k < 0.7 : k < LET_GO || k >= FETCHED,
    tilt: ramp(k, 0, 0.12) * (1 - ramp(k, 0.86, 1)), tap: Math.max(0, 1 - Math.abs(k - SEATED - 0.01) / 0.05),
    bolt: k < 0.85 ? ramp(k, 0.78, 0.85) : 1 - ramp(k, 0.85, 0.88), grip: ramp(k, 0, 0.08) * (1 - ramp(k, 0.92, 1)),
  };
}

/** A blow with a melee weapon, `t` seconds after it began: up for a moment, down hard, then slowly back. From -0.3 to 1. */
export const swingAt = (t: number) => (t < 0.07 ? -0.3 * ramp(t, 0, 0.07) : t < 0.17 ? -0.3 + 1.3 * ramp(t, 0.07, 0.17) : 1 - ramp(t, 0.2, 0.52));

/** Elbow or knee between two ends. `pole` says which way it points. */
export function bend(s: P3, t: P3, pole: P3, a: number, b: number): P3 {
  let dx = t[0] - s[0], dy = t[1] - s[1], dz = t[2] - s[2]; const far = Math.hypot(dx, dy, dz) || 1e-6; dx /= far; dy /= far; dz /= far;
  // Out of reach: both halves stretch evenly instead of letting go.
  if (far >= a + b - 1e-4) { const q = (far * a) / (a + b); return [s[0] + dx * q, s[1] + dy * q, s[2] + dz * q]; }
  const d = Math.max(far, Math.abs(a - b) + 1e-3), along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  const dot = pole[0] * dx + pole[1] * dy + pole[2] * dz; let px = pole[0] - dx * dot, py = pole[1] - dy * dot, pz = pole[2] - dz * dot; const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
  return [s[0] + dx * along + px * out, s[1] + dy * along + py * out, s[2] + dz * along + pz * out];
}

export const THIGH = 0.38, SHIN = 0.35, SOLE = 0.05;
/** Height of the hips while standing. */
export const HIP = THIGH + SHIN + SOLE;
export interface Leg { thigh: number; knee: number }
/** One leg of a run or walk. `ph` is the step cycle and `k` how fast it goes, from 0 to 1. Knees bend while the leg swings forward. */
export const stride = (ph: number, k: number): Leg => ({ thigh: (Math.sin(ph) * (0.42 + 0.4 * k) + 0.1 * k) * Math.min(1, k * 2.5), knee: 0.12 + (0.1 + 1.25 * Math.max(0, Math.cos(ph - 0.25)) * (0.5 + 0.5 * k)) * Math.min(1, k * 2.5) });
/** A leg that carries a hip lowered by `drop`. */
export const squat = (drop: number): Leg => { const a = Math.acos(clamp(1 - drop / (THIGH + SHIN), 0, 1)); return { thigh: a, knee: a * 2 }; };
/** How far the sole is below the hip. */
export const reach = (l: Leg) => THIGH * Math.cos(l.thigh) + SHIN * Math.cos(l.thigh - l.knee) + SOLE;

/** Setting the beacon down or switching it off, `k` from 0 to 1. The space is the kneeling person's: the floor in front is at `floor`. */
export interface Work { kneel: number; box: P3; spin: number; right: P3; left: P3; onBack: boolean }
/** The box goes down a little to the right, where the third-person camera sees it past the body. */
export const PLANT_SIDE = 0.26;
const BACK: P3 = [0, 0.33, 0.34];
export function plantAt(k: number, t: number, floor: number): Work {
  const front: P3 = [PLANT_SIDE, floor, -0.55], kneel = ramp(k, 0, 0.1);
  const box = path(k, [[0, BACK], [0.1, BACK], [0.2, [0.62, 0.3, 0.1]], [0.31, [0.3, 0.12, -0.55]], [0.38, front], [1, front]]);
  const tap = Math.max(0, Math.sin(t * 13)) * ramp(k, 0.46, 0.5), side = Math.sin(Math.floor((t * 13) / (Math.PI * 2)) * 2.3) * 0.15;
  const onBox = (x: number, y: number, z = 0): P3 => [box[0] + x, box[1] + y, box[2] + z];
  return {
    kneel, box, spin: Math.PI + Math.sin(ramp(k, 0.1, 0.38) * Math.PI) * 0.7, onBack: k < 0.1,
    // The right hand brings the box over the shoulder, presses the buttons and hits play. The left one steadies it and pulls the aerial out.
    right: k < 0.1 ? mix([0.25, 0.05, -0.4], [0.24, 0.42, 0.3], kneel) : k < 0.4 ? onBox(0.2, 0.36) : mix(mix(onBox(0.2, 0.36), onBox(side, 0.47 - tap * 0.07, 0.14), ramp(k, 0.4, 0.47)), onBox(0, 0.4 + 0.22 * ramp(k, 0.9, 0.95) * (1 - ramp(k, 0.96, 0.99)), 0.14), ramp(k, 0.88, 0.92)),
    left: k < 0.2 ? [-0.3, -0.1 * kneel, -0.25] : k < 0.38 ? mix([-0.3, -0.1, -0.25], onBox(-0.3, 0.28), ramp(k, 0.24, 0.34)) : path(k, [[0.38, onBox(-0.3, 0.28)], [0.44, onBox(-0.3, 0.46)], [0.54, onBox(-0.42, 0.72)], [0.62, onBox(-0.34, 0.34)], [1, onBox(-0.34, 0.34)]]),
  };
}
export function disarmAt(k: number, t: number, box: P3): Work {
  const kneel = ramp(k, 0, 0.07), pull = ramp(k, 0.9, 0.97), twist = Math.sin(t * 5), hold = ramp(k, 0.03, 0.1);
  const on = (x: number, y: number, z: number): P3 => [box[0] + x, box[1] + y, box[2] + z], rest: P3 = [0.2, 0, -0.35];
  return { kneel, box, spin: Math.PI, onBack: false, right: mix(rest, on(0.14 + twist * 0.03, 0.2 + Math.cos(t * 5) * 0.03 + pull * 0.35, 0.16 + pull * 0.3), hold), left: mix([-0.25, 0, -0.3], on(-0.24, 0.5 + Math.sin(t * 2.5) * 0.01, 0.02), hold) };
}
