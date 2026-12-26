// The boss of the raids: a machine on two legs, as tall as three people. It looks towards f, the ground is y = 0.
// The torso turns on the hips, both arms rise and sink together, and every leg has four parts that Garage.cs puts in their places.
import type { Plates } from './cars.ts';
import { BLACK, dark, GLASS, IRON, LAMP, RED, RUBBER } from './looks.ts';
import type { Look, P3 } from '../../src/client/soup.ts';

const HIDE: Look = { s: 'green_metal_rust', size: 2.6, c: [2.15, 2.05, 1.75] }, WORN = dark(HIDE, 0.78), DIM = dark(HIDE, 0.5), RUST: Look = { s: 'green_metal_rust', size: 1.6, c: [2.3, 0.75, 0.5] }, STEEL: Look = { s: 'steel', size: 1, c: [0.42, 0.43, 0.42] }, GLOW: Look = { s: 'plain', c: [0.25, 0.75, 1.9], glow: 0.55 }, HAZE: Look = { s: 'plain', c: [0.1, 0.3, 0.85], glow: 0.3 }, AMBER: Look = { s: 'plain', c: [2, 1.2, 0.15], glow: 0.4 };
const both = (f: (s: number) => void) => { f(-1); f(1); };
/** Bolts along a line. */
const bolts = (p: Plates, a: P3, b: P3, n: number, way: P3, r = 0.022) => { if (p.near) for (let k = 0; k < n; k++) { const t = n > 1 ? k / (n - 1) : 0, q = a.map((v, i) => v + (b[i] - v) * t) as P3; p.can(q, q.map((v, i) => v + way[i] * 0.02) as P3, r, IRON, 6); } };
/** A piston: a wide sleeve and a bright rod. */
const piston = (p: Plates, a: P3, b: P3, r: number) => { const m = a.map((v, i) => v + (b[i] - v) * 0.55) as P3; p.can(a, m, r, WORN, 9); p.can(m, b, r * 0.6, { s: 'steel', size: 1, c: [0.95, 0.95, 0.95] }, 8); };

/** The hips, which stay with the legs. */
export const hips = (p: Plates) => {
  p.loft([[-0.55, 0.42, 2.3, 2.8], [-0.2, 0.6, 2.2, 2.9], [0.3, 0.6, 2.2, 2.9], [0.6, 0.4, 2.35, 2.8]], DIM);
  p.can([0, 2.85, 0], [0, 3.1, 0], 0.62, IRON, 20); p.can([0, 2.95, 0], [0, 3.05, 0], 0.7, WORN, 20);
  p.can([-0.98, 2.55, 0], [0.98, 2.55, 0], 0.24, IRON, 14);
  both((s) => { p.can([s * 0.62, 2.55, 0], [s * 0.74, 2.55, 0], 0.34, WORN, 14); piston(p, [s * 0.4, 2.3, -0.5], [s * 0.66, 2.75, -0.55], 0.07); });
  if (!p.fine) return;
  both((s) => { p.bar([s * 0.22, 2.32, 0.6], [s * 0.3, 2.02, 0.68], 0.03, BLACK, 6); p.bar([s * 0.3, 2.02, 0.68], [s * 0.1, 1.98, 0.7], 0.03, BLACK, 6); p.can([s * 0.2, 2.2, 0.62], [s * 0.2, 2.2, 0.7], 0.09, IRON, 8); });
};

export const torso = (p: Plates) => {
  // The shell, like an egg that was cut from plates
  p.loft([[-1.3, 0.7, 3.45, 4.65], [-0.95, 1.05, 3.15, 5.0], [-0.1, 1.24, 2.98, 5.2], [0.65, 1.12, 2.98, 5.12], [1.12, 0.86, 3.08, 4.92], [1.3, 0.62, 3.2, 4.72]], HIDE);
  p.loft([[1.0, 0.72, 2.96, 3.35], [1.36, 0.56, 3.0, 3.36], [1.52, 0.34, 3.08, 3.3]], WORN);
  // Dark red stripes over the shoulders
  both((s) => { p.pane([[s * 1.02, 5.03, 0.62], [s * 1.02, 5.03, 0.2], [s * 1.13, 4.72, 0.2], [s * 1.12, 4.72, 0.62]].map(([x, y, f]): P3 => [x + s * 0.03, y + 0.03, f]), [s, 0.6, 0], RUST); p.pane([[s * 1.25, 3.75, 0.55], [s * 1.255, 3.75, -0.1], [s * 1.255, 4.35, -0.1], [s * 1.2, 4.35, 0.55]].map(([x, y, f]): P3 => [x + s * 0.02, y, f]), [s, 0, 0], RUST); });
  // The cockpit: two bright panes, one above the other, in a heavy frame
  p.loft([[1.2, 0.56, 3.42, 4.68], [1.46, 0.5, 3.48, 4.6], [1.6, 0.4, 3.56, 4.46]], HAZE);
  p.pane([[-0.33, 4.08, 1.612], [0.33, 4.08, 1.612], [0.3, 4.42, 1.612], [-0.3, 4.42, 1.612]], [0, 0, 1], GLOW); p.pane([[-0.3, 3.62, 1.612], [0.3, 3.62, 1.612], [0.33, 3.98, 1.612], [-0.33, 3.98, 1.612]], [0, 0, 1], GLOW);
  const frame: [P3, P3][] = [[[-0.42, 4.03, 1.6], [0.42, 4.03, 1.6]], [[-0.3, 4.48, 1.6], [0.3, 4.48, 1.6]], [[-0.3, 3.55, 1.6], [0.3, 3.55, 1.6]]]; for (const [a, b] of frame) p.bar(a, b, 0.045, WORN, 6);
  both((s) => { p.bar([s * 0.42, 4.03, 1.6], [s * 0.3, 4.48, 1.6], 0.045, WORN, 6); p.bar([s * 0.42, 4.03, 1.6], [s * 0.3, 3.55, 1.6], 0.045, WORN, 6); p.bar([s * 0.3, 4.48, 1.6], [s * 0.44, 4.72, 1.2], 0.05, WORN, 6); p.bar([s * 0.3, 3.55, 1.6], [s * 0.46, 3.4, 1.2], 0.05, WORN, 6); p.bar([s * 0.42, 4.03, 1.6], [s * 0.6, 4.05, 1.2], 0.05, WORN, 6); });
  // Somebody sits behind the glass
  p.block(0, 3.62, 1.55, 0.26, 0.42, 0.13, { s: 'plain', c: [0.03, 0.08, 0.2] }); p.block(0, 4.1, 1.55, 0.17, 0.2, 0.13, { s: 'plain', c: [0.03, 0.08, 0.2] });
  // Lamps below, and a plate like a brow above
  both((s) => { p.can([s * 0.5, 3.14, 1.3], [s * 0.5, 3.14, 1.5], 0.1, IRON, 12); p.disc([s * 0.5, 3.14, 1.505], [0, 0, 1], 0.082, LAMP, 12); p.can([s * 0.62, 3.32, 1.18], [s * 0.62, 3.32, 1.36], 0.06, IRON, 10); p.disc([s * 0.62, 3.32, 1.365], [0, 0, 1], 0.048, AMBER, 10); p.hull([[0.95, 4.86], [1.5, 4.66], [1.52, 4.74], [0.95, 5.0]], () => 0.2, WORN, s * 0.36); });
  p.can([0, 3.0, 1.42], [0, 3.0, 1.62], 0.085, IRON, 12); p.disc([0, 3.0, 1.625], [0, 0, 1], 0.06, GLOW, 10);
  // Shoulders for the arms
  both((s) => { p.can([s * 1.1, 4.15, 0], [s * 1.5, 4.15, 0], 0.4, IRON, 16); p.can([s * 1.14, 4.15, 0], [s * 1.28, 4.15, 0], 0.52, WORN, 16); });
  // The back: engine, grilles and two chimneys
  p.loft([[-1.85, 0.5, 3.6, 4.5], [-1.7, 0.7, 3.45, 4.75], [-1.1, 0.8, 3.4, 4.9]], WORN); both((s) => { p.block(s * 0.72, 4.75, -1.0, 0.34, 0.75, 0.5, DIM); for (let k = 0; k < (p.fine ? 5 : 0); k++) p.block(s * 0.72, 4.84 + k * 0.12, -1.0, 0.37, 0.05, 0.53, BLACK); p.can([s * 0.5, 4.6, -1.55], [s * 0.5, 5.35, -1.7], 0.09, IRON, 10); p.can([s * 0.5, 5.2, -1.67], [s * 0.5, 5.4, -1.71], 0.11, BLACK, 10); });
  // The dome with eyes on top
  p.can([0.12, 5.15, 0.2], [0.12, 5.36, 0.2], 0.2, IRON, 14); p.loft([[0.0, 0.14, 5.36, 5.6], [0.12, 0.22, 5.3, 5.7], [0.32, 0.22, 5.3, 5.7], [0.46, 0.15, 5.36, 5.62]], WORN, 0.12); p.disc([0.12, 5.5, 0.468], [0, 0, 1], 0.1, GLASS, 14);
  if (!p.fine) return;
  p.disc([0.12, 5.5, 0.474], [0, 0, 1], 0.035, RED, 8); p.block(-0.42, 5.14, 0.15, 0.5, 0.2, 0.55, WORN); p.block(-0.42, 5.3, 0.15, 0.3, 0.06, 0.3, DIM);
  for (const [x, f, h] of [[-0.55, -0.75, 1.5], [0.62, -0.7, 1.9]]) { p.can([x, 5.0, f], [x, 5.2, f], 0.04, BLACK, 6); p.bar([x, 5.2, f], [x + 0.05, 5.2 + h, f - 0.18], 0.011, BLACK, 5); }
  both((s) => {
    // Hatches, seams, handles, hoses and launchers for smoke
    p.block(s * 0.62, 4.98, -0.25, 0.42, 0.16, 0.6, WORN); p.pane([[s * 1.245, 3.2, 0.3], [s * 1.255, 3.2, -0.5], [s * 1.255, 3.62, -0.5], [s * 1.23, 3.62, 0.3]].map(([x, y, f]): P3 => [x + s * 0.012, y + 0.12, f]), [s, 0, 0], WORN);
    for (const y of [3.3, 3.55, 3.8]) p.can([s * 1.12, y, 0.72], [s * 1.38, y + 0.1, 0.92], 0.075, y === 3.55 ? RUST : IRON, 9);
    p.bar([s * 0.95, 4.93, 0.95], [s * 0.98, 5.12, 0.7], 0.018, IRON, 5); p.bar([s * 0.98, 5.12, 0.7], [s * 1.0, 5.14, 0.3], 0.018, IRON, 5);
    p.bar([s * 1.0, 3.35, -0.85], [s * 1.2, 3.0, -0.6], 0.045, RUBBER, 7); p.bar([s * 1.2, 3.0, -0.6], [s * 0.8, 2.92, -0.3], 0.045, RUBBER, 7);
    p.block(s * 0.98, 3.62, 1.0, 0.05, 0.42, 0.1, BLACK); p.bar([s * 1.0, 3.68, 1.1], [s * 1.0, 3.98, 1.1], 0.02, RED, 5);
    bolts(p, [s * 0.75, 3.4, 1.22], [s * 0.75, 4.6, 1.2], 6, [0, 0, 1]); bolts(p, [s * 1.25, 3.05 + 0.3, -0.55], [s * 1.25, 4.6, -0.55], 7, [s, 0, 0]); bolts(p, [s * 0.2, 5.13, 0.6], [s * 0.85, 5.02, 0.6], 4, [0, 1, 0]);
  });
  for (let k = 0; k < 5; k++) p.block(0, 3.78 + k * 0.13, -1.87, 0.72, 0.05, 0.05, BLACK);
  p.pane([[0.62, 3.78, 1.31], [0.8, 3.78, 1.22], [0.8, 3.94, 1.22], [0.62, 3.94, 1.31]].map(([x, y, f]): P3 => [x, y, f + 0.02]), [0.4, 0, 1], RED);
};

/** Both arms around their shoulders: to the right the housing of the gun, to the left a box with twelve missiles and a short cannon below. */
export const arms = (p: Plates) => {
  const X = 2.0;
  // Upper arms
  both((s) => { p.can([s * 1.42, 0, 0], [s * 1.68, 0, 0], 0.32, WORN, 14); p.loft([[-0.42, 0.2, -0.42, 0.34], [0, 0.26, -0.5, 0.42], [0.4, 0.2, -0.42, 0.34]], HIDE, s * 1.78); });
  // The gun: a drum, a cage around the barrels and an ammunition box behind it
  p.loft([[-0.75, 0.34, -0.42, 0.32], [-0.5, 0.46, -0.52, 0.42], [0.25, 0.46, -0.52, 0.42], [0.42, 0.36, -0.42, 0.32]], WORN, X); p.can([X, -0.05, 0.4], [X, -0.05, 0.72], 0.34, IRON, 18); p.can([X, -0.05, 0.7], [X, -0.05, 0.78], 0.29, BLACK, 18);
  p.hull([[-0.55, 0.36], [0.95, 0.42], [1.15, 0.3], [1.15, 0.24], [0.95, 0.34], [-0.55, 0.26]].reverse() as [number, number][], () => 0.44, HIDE, X); for (const s of [-1, 1]) p.hull([[-0.5, -0.45], [0.8, -0.35], [1.1, -0.05], [1.1, 0.3], [0.7, 0.4], [-0.5, 0.36]].reverse() as [number, number][], () => 0.035, s > 0 ? RUST : HIDE, X + s * 0.47);
  p.can([X, -0.5, 0.2], [X, -0.5, 1.0], 0.12, IRON, 12); p.disc([X, -0.5, 1.005], [0, 0, 1], 0.08, BLACK, 10); p.block(X, 0.42, -0.35, 0.5, 0.42, 0.6, DIM);
  // The missiles
  p.block(-X, -0.36, 0.05, 0.92, 0.78, 1.35, WORN); p.block(-X, 0.42, 0.05, 0.8, 0.06, 1.2, HIDE); p.block(-X, -0.4, 0.72, 0.98, 0.86, 0.1, HIDE);
  for (let k = 0; k < 12; k++) { const x = -X - 0.33 + (k % 4) * 0.22, y = -0.24 + Math.floor(k / 4) * 0.25; p.disc([x, y, 0.774], [0, 0, 1], 0.1, BLACK, 12); if (p.fine) { p.can([x, y, 0.72], [x, y, 0.79], 0.07, STEEL, 9); p.disc([x, y, 0.795], [0, 0, 1], 0.045, RUST, 8); } }
  p.can([-X, -0.58, -0.2], [-X, -0.58, 0.95], 0.13, IRON, 12); p.disc([-X, -0.58, 0.955], [0, 0, 1], 0.09, BLACK, 10); p.can([-X - 0.22, 0.56, 0.1], [-X - 0.22, 0.56, 0.62], 0.075, IRON, 10); p.disc([-X - 0.22, 0.56, 0.625], [0, 0, 1], 0.055, AMBER, 10);
  if (!p.fine) return;
  // A belt from the box to the drum, cables and bolts
  for (let k = 0; k < 9; k++) { const a = k / 8; p.block(X - 0.5 - Math.sin(a * Math.PI) * 0.12, 0.5 - a * 0.55, -0.25 + a * 0.7, 0.05, 0.05, 0.1, { s: 'plain', c: [0.75, 0.5, 0.15] }); }
  both((s) => { p.bar([s * 1.35, -0.3, -0.3], [s * 1.62, -0.6, -0.35], 0.04, RUBBER, 7); p.bar([s * 1.62, -0.6, -0.35], [s * X, -0.5, -0.5], 0.04, RUBBER, 7); piston(p, [s * 1.4, -0.32, 0.2], [s * 1.7, -0.42, 0.45], 0.06); });
  bolts(p, [-X - 0.47, -0.28, -0.45], [-X - 0.47, -0.28, 0.6], 6, [-1, 0, 0]); bolts(p, [-X - 0.47, 0.3, -0.45], [-X - 0.47, 0.3, 0.6], 6, [-1, 0, 0]); bolts(p, [X + 0.51, 0.28, -0.35], [X + 0.51, 0.3, 0.85], 6, [1, 0, 0]);
};

/** Five barrels around the middle. They turn while they fire. */
export const barrels = (p: Plates) => {
  for (let k = 0; k < 5; k++) { const a = (k * Math.PI * 2) / 5, x = Math.cos(a) * 0.17, y = Math.sin(a) * 0.17; p.can([x, y, 0.7], [x, y, 1.95], 0.062, IRON, 10); p.can([x, y, 1.78], [x, y, 2.0], 0.078, BLACK, 10); }
  p.can([0, 0, 0.7], [0, 0, 1.7], 0.05, IRON, 8); for (const f of [1.05, 1.6]) p.can([0, 0, f], [0, 0, f + 0.07], 0.26, WORN, 16);
};

/** From the hip down to the knee. */
export const thigh = (p: Plates) => {
  p.can([-0.26, 0, 0], [0.26, 0, 0], 0.3, IRON, 14); p.loft([[-0.3, 0.2, -1.0, 0.12], [0.05, 0.27, -1.1, 0.26], [0.34, 0.22, -1.02, 0.14]], WORN); p.loft([[0.28, 0.27, -0.98, 0.2], [0.46, 0.22, -0.9, 0.1]], HIDE);
  p.can([-0.24, -1.15, 0], [0.24, -1.15, 0], 0.2, IRON, 12);
  if (!p.fine) return; both((s) => { piston(p, [s * 0.2, -0.1, -0.34], [s * 0.16, -1.05, -0.24], 0.055); p.block(s * 0.275, -0.75, 0.05, 0.03, 0.5, 0.3, HIDE); bolts(p, [s * 0.292, -0.7, 0.05], [s * 0.292, -0.3, 0.05], 3, [s, 0, 0]); }); for (let k = 0; k < 3; k++) p.block(0, -0.9 + k * 0.1, 0.45, 0.36, 0.04, 0.05, BLACK);
};
/** From the knee back to the heel. */
export const shin = (p: Plates) => {
  p.loft([[-0.2, 0.15, -1.1, -0.05], [0, 0.2, -1.15, 0.12], [0.22, 0.15, -1.0, 0.05]], RUST); p.loft([[0.16, 0.24, -0.62, 0.24], [0.36, 0.18, -0.5, 0.14]], HIDE); p.can([-0.22, -1.15, 0], [0.22, -1.15, 0], 0.17, IRON, 12);
  if (!p.fine) return; both((s) => { piston(p, [s * 0.2, -0.1, -0.2], [s * 0.18, -1.0, -0.18], 0.045); p.can([s * 0.2, 0, 0], [s * 0.29, 0, 0], 0.13, STEEL, 10); });
};
/** From the heel down to the foot. */
export const heel = (p: Plates) => { p.loft([[-0.13, 0.12, -0.74, 0.05], [0.14, 0.14, -0.74, 0.08]], DIM); both((s) => p.can([s * 0.14, 0, 0], [s * 0.22, 0, 0], 0.13, STEEL, 10)); if (p.fine) piston(p, [0, -0.05, -0.2], [0, -0.66, -0.16], 0.05); };
/** The foot stands on y = 0: a sole, two toes with thick plates over them, and a claw behind. */
export const foot = (p: Plates) => {
  p.can([-0.2, 0.36, 0], [0.2, 0.36, 0], 0.17, IRON, 12); p.loft([[-0.35, 0.2, 0.06, 0.34], [0.1, 0.32, 0.06, 0.44], [0.5, 0.3, 0.06, 0.34]], DIM);
  both((s) => { p.hull([[0.05, 0], [0.92, 0], [0.98, 0.12], [0.05, 0.12]], () => 0.17, BLACK, s * 0.22); p.hull([[0.08, 0.12], [0.98, 0.12], [0.94, 0.24], [0.55, 0.52], [0.16, 0.56]], () => 0.16, HIDE, s * 0.22); if (p.fine) { p.can([s * 0.22, 0.42, 0.18], [s * 0.26, 0.76, 0.02], 0.075, s > 0 ? RUST : IRON, 9); bolts(p, [s * 0.39, 0.2, 0.25], [s * 0.39, 0.2, 0.8], 4, [s, 0, 0]); p.block(s * 0.22, 0.26, 0.93, 0.26, 0.05, 0.05, IRON); } });
  p.hull([[-0.62, 0], [0, 0], [0, 0.14], [-0.45, 0.24], [-0.6, 0.12]], () => 0.14, WORN);
};
