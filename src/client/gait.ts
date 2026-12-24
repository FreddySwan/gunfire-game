// How a runner's legs move: the path of each foot below the hips, from the push off the ground over a high knee to the next step.
// No rendering code, so it can be tested. Lengths are metres, angles radians, `x` points where the runner goes.
import { clamp } from './anim.ts';

/** Thigh, shin and foot of the figures. The ball of the foot is where it rolls over while the heel comes up. */
export const LEG = { thigh: 0.42, shin: 0.451, ankle: 0.097, ball: 0.064, tread: 0.065 };
/** One foot: the ankle ahead of the hips and above the floor, how far the foot and its toes point up. */
export interface Foot { x: number; y: number; pitch: number; toes: number }
/** `drive` is 0 for running backwards, 1 for a run and 2 for a sprint. */
interface Style { front: number; path: number; /** Extra height of the swinging foot. */ clear: number; /** Moment of the swing, thigh, knee and ankle in degrees. */ keys: [number, number, number, number][] }
const STYLES: Style[] = [
  { front: 0.27, path: 0.66, clear: 0.07, keys: [[0, -22, 16, -12], [0.18, -14, 58, 0], [0.4, 14, 92, 6], [0.6, 33, 86, 10], [0.8, 34, 48, 10], [1, 20, 10, 0]] },
  { front: 0.29, path: 0.76, clear: 0, keys: [[0, -27, 14, -20], [0.16, -22, 62, -18], [0.36, 14, 106, -4], [0.55, 46, 98, 4], [0.7, 53, 72, 6], [0.86, 40, 28, 4], [1, 22, 10, -2]] },
  { front: 0.29, path: 0.8, clear: 0, keys: [[0, -30, 12, -26], [0.15, -24, 70, -22], [0.34, 20, 124, -4], [0.53, 62, 112, 6], [0.68, 71, 84, 8], [0.85, 48, 28, 4], [1, 22, 10, -4]] },
];
const RAD = Math.PI / 180, soft = (k: number) => k * k * (3 - 2 * k);
/** A smooth curve through the keys. */
function along(keys: number[][], t: number, col: number) {
  let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++;
  const a = keys[i - 1], b = keys[i], h = b[0] - a[0], k = clamp((t - a[0]) / h), slope = (n: number) => { const p = keys[Math.max(0, n - 1)], q = keys[Math.min(keys.length - 1, n + 1)]; return (q[col] - p[col]) / (q[0] - p[0]); };
  const k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * a[col] + (k3 - 2 * k2 + k) * h * slope(i - 1) + (3 * k2 - 2 * k3) * b[col] + (k3 - k2) * h * slope(i);
}
/** Middle height of the hips over the floor, and how far they go up and down. */
export const HIPS = 0.92, BOUNCE = 0.03;

/** On the ground, `k` from landing to push-off: the foot stays where it is, so it moves back below the hips at an even pace. */
function ground(s: Style, k: number): Foot {
  const roll = soft(clamp((k - 0.42) / 0.58)), pitch = 0.07 * (1 - soft(clamp(k / 0.2))) - 1.05 * roll, tip = soft(clamp((k - 0.8) / 0.2)), bx = s.front + LEG.ball - s.path * k, by = LEG.tread + 0.045 * tip, up = LEG.ankle - LEG.tread;
  return { x: bx - LEG.ball * Math.cos(pitch) - up * Math.sin(pitch), y: by - LEG.ball * Math.sin(pitch) + up * Math.cos(pitch), pitch, toes: -0.5 * tip };
}
/** In the air, `k` from push-off to landing. */
function swing(s: Style, k: number): Foot {
  const at = (t: number): Foot => { const th = along(s.keys, t, 1) * RAD, sh = th - along(s.keys, t, 2) * RAD, pitch = sh + along(s.keys, t, 3) * RAD; return { x: LEG.thigh * Math.sin(th) + LEG.shin * Math.sin(sh), y: HIPS - LEG.thigh * Math.cos(th) - LEG.shin * Math.cos(sh), pitch, toes: pitch }; };
  const f = at(k), off = (from: Foot, to: Foot, w: number) => { f.x += (to.x - from.x) * w; f.y += (to.y - from.y) * w; f.pitch += (to.pitch - from.pitch) * w; f.toes += (to.toes - from.toes) * w; };
  // Both ends meet the ground exactly
  off(at(0), ground(s, 1), 1 - soft(clamp(k / 0.35))); off(at(1), ground(s, 0), soft(clamp((k - 0.7) / 0.3))); f.y += s.clear * Math.sin(Math.PI * k); return f;
}
const N = 48, table = STYLES.map((s) => ({ s, ground: Array.from({ length: N + 1 }, (_, i) => ground(s, i / N)), swing: Array.from({ length: N + 1 }, (_, i) => swing(s, i / N)) }));
const mixed = (a: Foot, b: Foot, k: number): Foot => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, toes: a.toes + (b.toes - a.toes) * k });
const read = (t: Foot[], k: number) => { const q = clamp(k) * N, i = Math.min(N - 1, Math.floor(q)); return mixed(t[i], t[i + 1], q - i); };

/** Metres covered by two steps. Faster runners mostly take longer steps, not more of them. */
export const strideOf = (speed: number, backwards = false) => (backwards ? clamp(1 + 0.37 * speed, 1.8, 3.4) : clamp(1 + 0.43 * speed, 2.2, 4.7));
const pathOf = (drive: number) => { const i = Math.min(1, Math.floor(drive)); return STYLES[i].path + (STYLES[i + 1].path - STYLES[i].path) * (drive - i); };
/** Share of the cycle that one foot is on the ground. */
export const dutyOf = (drive: number, stride: number) => pathOf(drive) / stride;
/** `t` is the place in the cycle, which starts when this foot lands. */
export function footAt(t: number, drive: number, duty: number): Foot {
  t -= Math.floor(t); const i = Math.min(1, Math.floor(drive)), of = (n: number) => (t < duty ? read(table[n].ground, t / duty) : read(table[n].swing, (t - duty) / (1 - duty)));
  return mixed(of(i), of(i + 1), drive - i);
}
/** Hips are lowest in the middle of a step and highest in the air. */
export const hipsAt = (t: number, duty: number) => HIPS - BOUNCE * Math.cos(4 * Math.PI * (t - duty / 2));
/** 1 when the right knee is in front, -1 when the left one is. `t` starts when the right foot lands. */
export const kneeSide = (t: number) => Math.cos(2 * Math.PI * (t - 0.77));
