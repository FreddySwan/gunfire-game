// The small things on the vehicles of cars.ts: tools, cables, hatches, grilles, lamps with cages, spare parts.
// `fine` things show from afar and change the outline, `near` ones only from close by.
import type { Look, P3 } from '../../src/client/soup.ts';
import { dark, BLACK, CANVAS, GLASS, IRON, LAMP, RED, RUBBER, TREAD, type Plates } from './cars.ts';

const AMBER: Look = { s: 'plain', c: [2.0, 0.85, 0.12], glow: 0.12 }, WHITE: Look = { s: 'plain', c: [1.15, 1.12, 1.02] }, WOOD: Look = { s: 'weathered_planks', size: 1, c: [0.95, 0.72, 0.45] }, OLIVE: Look = { s: 'green_metal_rust', size: 1.5, c: [2, 1.8, 1.45] }, BRASS: Look = { s: 'steel', size: 1, c: [0.85, 0.6, 0.25] }, ROPE: Look = { s: 'cloth', size: 0.4, c: [0.5, 0.43, 0.3] }, CABLE: Look = { s: 'steel', size: 0.4, c: [0.13, 0.13, 0.135] }, LENS: Look = { s: 'plain', c: [0.1, 0.24, 0.34], glow: 0.05 };
const SIDES = [-1, 1];

const path = (p: Plates, all: P3[], r: number, look: Look, seg = 6) => { for (let i = 0; i + 1 < all.length; i++) p.bar(all[i], all[i + 1], r, look, seg); };
/** Heads of bolts from one place to another. */
const bolts = (p: Plates, a: P3, b: P3, n: number, out: P3, look: Look, r = 0.016) => { if (!p.near) return; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5, q = a.map((v, k) => v + (b[k] - v) * t) as P3; p.can(q, q.map((v, k) => v + out[k] * 0.014) as P3, r, look, 6); } };
/** A line between two plates. */
const seam = (p: Plates, a: P3, b: P3, r = 0.006) => { if (p.near) p.bar(a, b, r, BLACK, 4); };
/** A handle: two feet and what one holds. */
const grab = (p: Plates, a: P3, b: P3, out: P3, look: Look = IRON, r = 0.012) => { const c = a.map((v, k) => v + out[k]) as P3, d = b.map((v, k) => v + out[k]) as P3; path(p, [a, c, d, b], r, look, 5); };
/** A lamp with bars in front of it. */
const lamp = (p: Plates, x: number, y: number, f: number, r: number) => { p.can([x, y, f - 0.06], [x, y, f], r * 1.18, IRON, 12); p.disc([x, y, f + 0.004], [0, 0, 1], r, LAMP, 12); if (!p.near) return; for (const e of [-0.5, 0, 0.5]) p.bar([x + e * r, y - r * 1.2, f + 0.05], [x + e * r, y + r * 1.2, f + 0.05], 0.009, IRON, 4); for (const e of SIDES) grab(p, [x - r * 1.2, y + e * r * 1.15, f], [x + r * 1.2, y + e * r * 1.15, f], [0, 0, 0.05], IRON, 0.009); };
/** Blocks of glass in a ring around a hatch, its lid with a hinge and a handle. */
const hatch = (p: Plates, x: number, y: number, f: number, r: number, look: Look, eyes = 6, from = -1.9, to = 1.9) => {
  p.can([x, y, f], [x, y + 0.045, f], r, look, 18); if (!p.near) return; p.can([x, y + 0.045, f], [x, y + 0.06, f], r * 0.8, dark(look, 0.85), 18); grab(p, [x - r * 0.3, y + 0.06, f], [x + r * 0.3, y + 0.06, f], [0, 0.05, 0]); p.can([x - r * 0.4, y + 0.05, f - r], [x + r * 0.4, y + 0.05, f - r], 0.03, IRON, 7);
  for (let k = 0; k < eyes; k++) { const a = from + ((to - from) * k) / Math.max(1, eyes - 1), s = Math.sin(a), c = Math.cos(a); p.block(x + s * r * 1.08, y, f + c * r * 1.08, 0.13, 0.11, 0.09, look, -a); p.block(x + s * (r * 1.08 + 0.043), y + 0.035, f + c * (r * 1.08 + 0.043), 0.1, 0.055, 0.012, GLASS, -a); }
};
/** Shovel, axe and crowbar beside each other. */
const tools = (p: Plates, x: number, y: number, f: number, s: number) => { if (!p.near) return; p.bar([x, y, f - 0.5], [x, y, f + 0.28], 0.016, WOOD, 6); p.block(x + s * 0.004, y - 0.075, f + 0.4, 0.014, 0.15, 0.26, IRON); p.bar([x, y - 0.17, f - 0.45], [x, y - 0.17, f + 0.35], 0.016, WOOD, 6); p.block(x + s * 0.004, y - 0.25, f + 0.33, 0.03, 0.13, 0.09, IRON); for (const e of [-0.25, 0.1]) p.block(x + s * 0.004, y - 0.21, f + e, 0.045, 0.25, 0.03, BLACK); };
/** A can with ribs for fuel or water. */
const jerry = (p: Plates, x: number, y: number, f: number, look: Look, flat = false) => { const w = flat ? 0.17 : 0.34, d = flat ? 0.34 : 0.17; p.block(x, y, f, w, 0.44, d, look); if (!p.near) return; const e: P3 = flat ? [0, 0, 1] : [1, 0, 0]; for (const k of [-0.11, 0, 0.11]) p.bar([x + e[0] * (k - 0.03), y + 0.47, f + e[2] * (k - 0.03)], [x + e[0] * (k + 0.03), y + 0.47, f + e[2] * (k + 0.03)], 0.014, look, 5); for (const s of SIDES) { const o: P3 = flat ? [s * (w / 2 + 0.004), 0, 0] : [0, 0, s * (d / 2 + 0.004)]; for (const g of SIDES) p.bar([x + o[0] - e[0] * 0.12, y + 0.22 - g * 0.15, f + o[2] - e[2] * 0.12], [x + o[0] + e[0] * 0.12, y + 0.22 + g * 0.15, f + o[2] + e[2] * 0.12], 0.009, dark(look, 0.8), 4); } };
/** A rolled up blanket with straps. */
const roll = (p: Plates, x: number, y: number, f: number, long: number, r: number, look: Look) => { p.can([x - long / 2, y, f], [x + long / 2, y, f], r, look, 10); if (p.near) for (const e of [-0.3, 0.3]) p.can([x + long * e - 0.02, y, f], [x + long * e + 0.02, y, f], r * 1.06, BLACK, 10); };
/** The toothed wheel that pulls a track, and the small rollers that carry it. */
const pull = (p: Plates, x: number, s: number, f: number, y: number, r: number, look: Look, roll: number[], top: number) => { p.can([x - s * 0.1, y, f], [x + s * 0.03, y, f], r, IRON, 14); p.can([x, y, f], [x + s * 0.06, y, f], r * 0.6, look, 12); if (!p.near) return; for (let k = 0; k < 11; k++) { const a = k * 0.571; p.bar([x + s * 0.01, y + Math.sin(a) * r * 0.9, f + Math.cos(a) * r * 0.9], [x + s * 0.01, y + Math.sin(a) * r * 1.14, f + Math.cos(a) * r * 1.14], 0.03, IRON, 4); } for (let k = 0; k < 8; k++) { const a = k * 0.785; p.can([x + s * 0.06, y + Math.sin(a) * r * 0.42, f + Math.cos(a) * r * 0.42], [x + s * 0.075, y + Math.sin(a) * r * 0.42, f + Math.cos(a) * r * 0.42], 0.018, IRON, 6); } for (const g of roll) p.can([x - s * 0.08, top, g], [x + s * 0.03, top, g], 0.085, RUBBER, 10); };
/** Bolts on the middle of every road wheel, with an arm behind it. */
const hubs = (p: Plates, x: number, s: number, all: number[], y: number, r: number) => { if (p.near) for (const f of all) for (let k = 0; k < 6; k++) { const a = k * 1.047; p.can([x, y + Math.sin(a) * r, f + Math.cos(a) * r], [x + s * 0.016, y + Math.sin(a) * r, f + Math.cos(a) * r], 0.02, IRON, 5); } };
/** Spare links of a track in a row along x. */
const links = (p: Plates, x: number, y: number, f: number, n: number, w: number, up = 0) => { for (let k = 0; k < n; k++) { p.block(x + (k - (n - 1) / 2) * w, y, f, w * 0.9, 0.1 + up, up ? 0.06 : 0.22, TREAD); if (p.near) p.block(x + (k - (n - 1) / 2) * w, y + (0.1 + up) * 0.4, f + (up ? 0.035 : 0), w * 0.6, 0.03, up ? 0.03 : 0.24, IRON); } };
/** Whip of an aerial on a spring. */
const whip = (p: Plates, x: number, y: number, f: number) => { p.can([x, y, f], [x, y + 0.1, f], 0.045, BLACK, 8); p.can([x, y + 0.1, f], [x, y + 0.22, f], 0.026, IRON, 7); };

export const jeepTrim = (p: Plates, paint: Look, gun: boolean) => {
  if (!p.fine) return; const soft = dark(paint, 0.72), dim = dark(paint, 0.5);
  // Bars in front, a winch, lamps behind bars, and a pipe for air that ends above the roof
  for (const s of SIDES) { path(p, [[s * 0.52, 0.5, 2.46], [s * 0.52, 1.02, 2.53], [s * 0.44, 1.2, 2.42]], 0.028, IRON, 7); path(p, [[s * 0.52, 0.72, 2.5], [s * 0.92, 0.72, 2.5], [s * 0.97, 0.98, 2.44], [s * 0.52, 1.02, 2.52]], 0.02, IRON, 6); lamp(p, s * 0.76, 0.9, 2.36, 0.095); p.block(s * 1.0, 0.92, 2.27, 0.09, 0.09, 0.06, AMBER); }
  p.bar([-0.44, 1.2, 2.42], [0.44, 1.2, 2.42], 0.028, IRON, 7); p.bar([-0.52, 0.8, 2.51], [0.52, 0.8, 2.51], 0.02, IRON, 6); p.can([-0.24, 0.56, 2.49], [0.24, 0.56, 2.49], 0.065, CABLE, 10); for (const s of SIDES) p.block(s * 0.27, 0.48, 2.49, 0.05, 0.17, 0.17, dim);
  path(p, [[1.1, 1.12, 1.45], [1.13, 1.22, 1.0], [1.08, 1.42, 0.86], [0.99, 1.92, 0.42]], 0.042, BLACK, 8); p.can([0.99, 1.9, 0.38], [0.99, 1.9, 0.52], 0.07, BLACK, 10);
  // Raised middle of the bonnet with its latches, frames around the glass, hinges, and what lies below
  p.pane([[-0.42, 1.165, 2.12], [0.42, 1.165, 2.12], [0.42, 1.262, 1.16], [-0.42, 1.262, 1.16]], [0, 1, 0.1], soft);
  p.bar([-1.02, 1.3, 0.93], [1.02, 1.3, 0.93], 0.028, soft, 6); p.bar([-0.9, 1.82, 0.47], [0.9, 1.82, 0.47], 0.026, soft, 6); p.bar([0, 1.32, 0.94], [0, 1.8, 0.49], 0.024, soft, 6);
  for (const s of SIDES) {
    p.bar([s * 1.04, 1.32, 0.9], [s * 0.9, 1.82, 0.46], 0.026, soft, 6); p.bar([s * 1.055, 1.33, 0.78], [s * 1.055, 1.33, -1.18], 0.016, soft, 5); p.bar([s * 0.935, 1.76, 0.42], [s * 0.935, 1.76, -1.18], 0.016, soft, 5); p.block(s * 1.07, 0.66, 0.26, 0.03, 0.5, 0.86, soft); p.block(s * 1.07, 0.66, -0.71, 0.03, 0.5, 0.8, soft);
    p.bar([s * 0.3, 0.47, 1.47], [s * 0.85, 0.47, 1.47], 0.055, IRON, 7); p.bar([s * 0.3, 0.47, -1.47], [s * 0.85, 0.47, -1.47], 0.055, IRON, 7); p.block(s * 0.94, 0.3, -2.13, 0.32, 0.42, 0.025, RUBBER); for (const f of [1.3, -1.62]) { p.can([s * 0.72, 0.5, f], [s * 0.6, 0.86, f], 0.055, IRON, 8); }
    p.block(s * 0.97, 0.9, -2.33, 0.1, 0.24, 0.05, RED);
  }
  p.can([0, 0.47, 1.3], [0, 0.47, 1.62], 0.15, IRON, 9); p.can([0, 0.47, -1.62], [0, 0.47, -1.3], 0.15, IRON, 9); path(p, [[-0.62, 0.42, -0.6], [-0.7, 0.42, -2.0], [-0.72, 0.4, -2.5]], 0.045, IRON, 7); whip(p, -0.88, 1.6, -1.6);
  if (!gun) { for (let k = 0; k < 4; k++) lamp(p, -0.42 + k * 0.28, 1.97, 0.42, 0.075); p.bar([-0.6, 1.9, 0.36], [0.6, 1.9, 0.36], 0.018, IRON, 5); for (const s of SIDES) { p.bar([s * 0.84, 1.98, 0.3], [s * 0.84, 1.98, -1.42], 0.018, IRON, 5); for (const f of [0.3, -0.5, -1.42]) p.bar([s * 0.84, 1.83, f], [s * 0.84, 1.98, f], 0.016, IRON, 5); } roll(p, 0, 2.02, -1.3, 1.3, 0.12, dark(CANVAS, 0.8)); }
  if (!p.near) return;
  for (const s of SIDES) {
    p.bar([s * 0.12, 1.33, 0.965], [s * 0.62, 1.5, 0.82], 0.01, BLACK, 4); bolts(p, [s * 1.085, 0.72, 0.62], [s * 1.085, 0.72, -0.1], 5, [s, 0, 0], IRON); bolts(p, [s * 1.085, 1.1, 0.62], [s * 1.085, 1.1, 0.04], 4, [s, 0, 0], IRON); bolts(p, [s * 1.085, 0.72, -0.38], [s * 1.085, 0.72, -1.05], 5, [s, 0, 0], IRON); for (const f of [0.7, -0.29]) for (const y of [0.74, 1.12]) p.can([s * 1.085, y - 0.05, f], [s * 1.085, y + 0.05, f], 0.022, dim, 6);
    p.block(s * 0.48, 1.24, 1.9, 0.05, 0.03, 0.1, BLACK); for (let k = 0; k < 5; k++) p.block(s * 0.72, 1.2 + k * 0.009, 1.78 - k * 0.09, 0.26, 0.022, 0.03, BLACK); p.block(s * 0.93, 0.4, 2.44, 0.05, 0.1, 0.05, IRON); grab(p, [s * 0.9, 1.88, 0.05], [s * 0.9, 1.88, -0.25], [0, 0.05, 0]); p.block(s * 1.12, 0.51, 0.35, 0.18, 0.012, 0.3, BLACK); p.block(s * 1.12, 0.51, -0.68, 0.18, 0.012, 0.3, BLACK);
    p.pane([[s * 1.066, 1.18, 1.66], [s * 1.066, 1.18, 1.36], [s * 1.066, 1.23, 1.36], [s * 1.066, 1.23, 1.66]].map(([x, y, f]): P3 => [x, y - 0.1, f - 0.6]), [s, 0, 0], WHITE);
  }
  tools(p, -1.09, 1.19, -1.62, -1); jerry(p, -0.42, 0.86, -2.5, OLIVE); jerry(p, -0.82, 0.86, -2.5, OLIVE); p.bar([-1.02, 1.12, -2.61], [-0.22, 1.12, -2.61], 0.014, BLACK, 4); seam(p, [-0.62, 1.29, -2.28], [0.62, 1.29, -2.28]); p.block(0.35, 1.08, -2.6, 0.12, 0.08, 0.04, IRON); path(p, [[-0.3, 0.56, 2.56], [0, 0.44, 2.6], [0.1, 0.4, 2.57]], 0.012, CABLE, 5); p.block(0, 1.02, 2.52, 0.34, 0.1, 0.012, WHITE);
};
/** On the ring of the gunner: boxes with belts, handles, bolts. */
export const ringTrim = (p: Plates, paint: Look) => { if (!p.near) return; for (let k = 0; k < 16; k++) { const a = k * 0.3927; p.can([Math.sin(a) * 0.56, 1.9, Math.cos(a) * 0.56], [Math.sin(a) * 0.56, 1.915, Math.cos(a) * 0.56], 0.02, IRON, 6); } for (const s of SIDES) for (const [a, h] of [[0.3, 0.12], [0.62, 0.12], [0.9, 0.12], [1.35, 0.12], [1.62, 0.3], [2.0, 0.3], [1.62, 0.48], [2.0, 0.48]]) { const x = Math.sin(a) * s, f = Math.cos(a), r = 0.835 - h * 0.05; p.can([x * r, 1.9 + h, f * r], [x * (r + 0.03), 1.9 + h, f * (r + 0.03)], 0.018, dark(paint, 0.6), 6); } p.block(-0.6, 1.9, -0.45, 0.2, 0.2, 0.3, OLIVE, 0.4); p.block(0.62, 1.9, -0.42, 0.2, 0.2, 0.3, OLIVE, -0.5); };

export const carrierTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.74), dim = dark(paint, 0.5), wheels = [-2.35, -1.45, -0.55, 0.35, 1.25, 2.1];
  for (const s of SIDES) {
    pull(p, s * 1.45, s, 2.78, 0.68, 0.24, dim, [-1.9, -0.6, 0.7], 0.88); p.can([s * 1.34, 0.6, -2.82], [s * 1.47, 0.6, -2.82], 0.25, dim, 14); hubs(p, s * 1.52, s, wheels, 0.36, 0.14); lamp(p, s * 1.12, 1.22, 2.84, 0.1); p.block(s * 0.9, 1.14, 2.76, 0.1, 0.12, 0.1, AMBER);
    // Bars that stop rockets along the back half, on arms
    for (let k = 0; k < 6; k++) p.bar([s * 1.74, 0.78 + k * 0.17, -3.1], [s * 1.74, 0.78 + k * 0.17, -0.6], 0.016, soft, 4); for (const f of [-3.1, -2.27, -1.43, -0.6]) { p.bar([s * 1.74, 0.76, f], [s * 1.74, 1.65, f], 0.02, soft, 5); for (const y of [0.9, 1.5]) p.bar([s * 1.44, y, f], [s * 1.74, y, f], 0.018, soft, 5); }
    p.block(s * 0.95, 0.72, -3.38, 0.42, 0.72, 0.2, soft); p.block(s * 1.24, 0.5, 3.02, 0.44, 0.3, 0.025, RUBBER); p.can([s * 0.52, 1.44, 2.32], [s * 0.72, 1.44, 2.32], 0.05, IRON, 7);
  }
  hatch(p, -0.6, 1.77, 1.0, 0.31, soft, 3, -0.6, 0.6); hatch(p, 0.55, 1.77, 1.05, 0.31, soft, 3, -0.6, 0.6); links(p, 0, 1.32, 2.52, 4, 0.24, 0.06); roll(p, -1.15, 2.05, -2.3, 0.34, 0.12, CANVAS);
  // The door behind with a window, hinges and a step, and the pipe of the engine
  p.block(0, 0.78, -3.33, 1.02, 0.78, 0.07, paint); p.block(0, 1.3, -3.375, 0.3, 0.14, 0.03, GLASS); p.block(0, 0.42, -3.38, 1.1, 0.05, 0.22, IRON); path(p, [[1.3, 1.45, 0.2], [1.62, 1.5, 0.1], [1.66, 1.5, -0.42]], 0.075, IRON, 9);
  path(p, [[-1.3, 1.5, 2.0], [-0.9, 1.36, 2.62], [0.9, 1.36, 2.62], [1.3, 1.5, 2.0]], 0.022, CABLE, 6); whip(p, -1.35, 1.68, -3.0);
  if (!p.near) return;
  for (const s of SIDES) { for (let k = 0; k < 6; k++) { const a = -3.05 + (k * 5.5) / 6; bolts(p, [s * 1.525, 0.8, a + 0.1], [s * 1.525, 1.26, a + 0.1], 3, [s, 0, 0], IRON); bolts(p, [s * 1.525, 0.8, a + 0.76], [s * 1.525, 1.26, a + 0.76], 3, [s, 0, 0], IRON); } grab(p, [s * 0.45, 1.0, -3.37], [s * 0.45, 1.3, -3.37], [0, 0, -0.06]); p.can([s * 0.53, 0.86, -3.36], [s * 0.53, 1.0, -3.36], 0.035, IRON, 7); p.can([s * 0.53, 1.3, -3.36], [s * 0.53, 1.44, -3.36], 0.035, IRON, 7); seam(p, [s * 1.2, 1.726, -3.1], [s * 1.2, 1.726, 1.5]); grab(p, [s * 1.3, 1.72, 1.2], [s * 1.3, 1.72, 0.85], [0, 0.06, 0]); p.block(s * 0.95, 1.1, -3.49, 0.1, 0.06, 0.03, IRON); }
  bolts(p, [-0.95, 1.12, 3.08], [0.95, 1.12, 3.08], 9, [0, 0.6, 0.8], IRON); for (const f of [-1.6, -2.1, -2.6]) seam(p, [-0.65, 1.775, f], [0.65, 1.775, f]); for (let k = 0; k < 9; k++) p.block(0.8, 1.785, -0.02 + k * 0.06, 0.6, 0.012, 0.025, BLACK); tools(p, -1.41, 1.66, 0.4, -1); p.block(-0.35, 1.02, 3.17, 0.5, 0.14, 0.02, WHITE);
};
export const carrierTurretTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.72), dim = dark(paint, 0.5);
  hatch(p, -0.38, 2.45, -0.35, 0.29, soft, 7); hatch(p, 0.42, 2.44, -0.42, 0.26, soft, 5); links(p, 0, 1.86, -1.42, 5, 0.2, 0.08); for (const s of SIDES) { path(p, [[s * 0.95, 1.86, -0.75], [s * 0.95, 1.86, -1.56], [0, 1.86, -1.56]], 0.018, IRON, 5); path(p, [[s * 0.9, 2.2, -0.8], [s * 0.95, 2.2, -1.56], [0, 2.2, -1.56]], 0.018, IRON, 5); for (const e of [0.95, 0.45]) p.bar([s * e, 1.86, -1.56], [s * e, 2.2, -1.56], 0.016, IRON, 5); } roll(p, -0.35, 2.32, -1.3, 0.8, 0.12, dark(CANVAS, 0.75)); jerry(p, 0.62, 1.88, -1.36, OLIVE);
  p.can([-0.05, 2.38, -0.85], [-0.05, 2.62, -0.85], 0.03, IRON, 7); p.block(-0.05, 2.62, -0.85, 0.22, 0.2, 0.2, dim); p.disc([-0.05, 2.72, -0.745], [0, 0, 1], 0.075, LENS, 12); for (const f of [-0.45, 0.3]) p.block(-1.08, 1.94, f, 0.33, 0.4, 0.07, dim);
  if (!p.near) return; for (const s of SIDES) { bolts(p, [s * 0.99, 1.84, 0.25], [s * 0.99, 1.84, -0.65], 6, [s, 0, 0], IRON); grab(p, [s * 0.88, 2.3, -0.1], [s * 0.88, 2.3, -0.45], [s * 0.06, 0.03, 0]); p.can([s * 0.55, 2.38, 0.62], [s * 0.55, 2.45, 0.62], 0.035, IRON, 7); } for (const y of [2.04, 2.2]) p.disc([-1.08, y, 0.492], [0, 0, 1], 0.045, RED, 10); bolts(p, [-0.22, 2.24, 1.21], [0.22, 2.24, 1.21], 4, [0, 0, 1], IRON); bolts(p, [-0.22, 2.0, 1.21], [0.22, 2.0, 1.21], 4, [0, 0, 1], IRON);
};
export const autocannonTrim = (p: Plates) => { if (!p.fine) return; for (let k = 0; k < 5; k++) p.can([0, 0, 1.6 + k * 0.1], [0, 0, 1.625 + k * 0.1], 0.062, IRON, 9); if (!p.near) return; for (const s of SIDES) for (const f of [2.2, 2.27]) p.disc([s * 0.0755, 0, f], [s, 0, 0], 0.024, IRON, 7); p.disc([0, 0, 2.353], [0, 0, 1], 0.045, { s: 'plain', c: [0.01, 0.01, 0.01] }, 10); p.disc([-0.17, 0.02, 1.453], [0, 0, 1], 0.014, IRON, 6); };

export const tankTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.72), dim = dark(paint, 0.48), wheels = [-2.45, -1.65, -0.85, -0.05, 0.75, 1.55, 2.3], up = (f: number) => 1.38 - (f - 1.7) * 0.25;
  for (const s of SIDES) {
    pull(p, s * 1.68, s, -2.98, 0.66, 0.27, dim, [], 0); p.can([s * 1.55, 0.62, 2.9], [s * 1.7, 0.62, 2.9], 0.26, dim, 14); hubs(p, s * 1.755, s, wheels, 0.39, 0.15); lamp(p, s * 1.25, 1.17, 3.02, 0.1); p.block(s * 1.02, 1.08, 2.94, 0.1, 0.11, 0.1, AMBER); p.block(s * 1.4, 0.56, 3.23, 0.58, 0.32, 0.025, RUBBER); p.block(s * 1.4, 0.36, -3.34, 0.58, 0.5, 0.025, RUBBER);
    // Bricks that burst against rockets: on the front plate and along the skirts
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) p.block(s * (0.2 + k * 0.34), up(2.02 + r * 0.3) - 0.02, 2.02 + r * 0.3, 0.31, 0.085, 0.26, r % 2 ? paint : soft); for (let k = 0; k < 6; k++) for (const y of [0.72, 1.04]) p.block(s * 1.785, y, -0.05 + k * 0.45, 0.1, 0.28, 0.4, (k + (y > 1 ? 1 : 0)) % 2 ? paint : soft);
    // Drums with fuel behind
    p.can([s * 0.2, 1.22, -3.62], [s * 0.98, 1.22, -3.62], 0.24, soft, 16); for (const e of [0.3, 0.88]) p.can([s * (e - 0.025), 1.22, -3.62], [s * (e + 0.025), 1.22, -3.62], 0.255, IRON, 16); p.bar([s * 0.3, 1.1, -3.4], [s * 0.3, 0.98, -3.62], 0.03, IRON, 6); p.bar([s * 0.88, 1.1, -3.4], [s * 0.88, 0.98, -3.62], 0.03, IRON, 6);
    path(p, [[s * 1.25, 1.42, 1.4], [s * 1.3, 1.42, -0.2], [s * 1.22, 1.42, -0.4], [s * 1.18, 1.42, 1.1]], 0.024, CABLE, 6);
  }
  hatch(p, 0.35, 1.42, 1.45, 0.3, soft, 3, -0.6, 0.6); links(p, 0, 0.72, 3.36, 5, 0.27, 0.06); p.block(-1.62, 1.12, -1.6, 0.18, 0.22, 0.9, IRON); for (const x of [-0.62, 0.62]) { p.can([x, 1.42, -2.3], [x, 1.46, -2.3], 0.42, dim, 20); if (p.near) for (let k = 0; k < 6; k++) p.bar([x - 0.38 * Math.cos(k * 0.52), 1.468, -2.3 - 0.38 * Math.sin(k * 0.52)], [x + 0.38 * Math.cos(k * 0.52), 1.468, -2.3 + 0.38 * Math.sin(k * 0.52)], 0.01, BLACK, 4); }
  if (!p.near) return;
  for (const s of SIDES) { for (let k = 0; k < 7; k++) bolts(p, [s * 1.746, 0.72, -3.1 + k * 0.843], [s * 1.746, 1.26, -3.1 + k * 0.843], 3, [s, 0, 0], IRON); grab(p, [s * 0.5, 1.38, 0.95], [s * 0.85, 1.38, 0.95], [0, 0.06, 0]); p.block(s * 1.4, 1.38, 1.0, 0.36, 0.12, 0.8, dim); p.block(s * 1.4, 1.45, 0.8, 0.12, 0.04, 0.04, IRON); p.block(s * 1.4, 1.45, 1.2, 0.12, 0.04, 0.04, IRON); for (let k = 0; k < 3; k++) bolts(p, [s * 0.1, up(2.02 + k * 0.3) + 0.066, 2.02 + k * 0.3], [s * 0.64, up(2.02 + k * 0.3) + 0.066, 2.02 + k * 0.3], 4, [0, 1, 0], IRON, 0.013); path(p, [[s * 0.75, 0.62, 3.2], [s * 0.75, 0.52, 3.32], [s * 0.75, 0.62, 3.36], [s * 0.75, 0.7, 3.28]], 0.026, IRON, 6); }
  for (let k = 0; k < 5; k++) p.block(-1.72, 1.15 + k * 0.035, -1.6, 0.02, 0.014, 0.8, BLACK); for (const f of [-1.5, -3.15]) seam(p, [-1, 1.43, f], [1, 1.43, f]); p.bar([-1.62, 1.41, -0.6], [-1.62, 1.41, 0.8], 0.018, WOOD, 6);
};
export const tankTurretTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.72), dim = dark(paint, 0.48);
  for (const s of SIDES) {
    for (let k = 0; k < 4; k++) for (const [y, less] of [[1.5, 0.98], [1.81, 0.93]]) { const t = 0.12 + k * 0.25; p.block(s * (0.46 + 0.96 * t + 0.08) * less, y, (2.2 - 1.05 * t + 0.07) * less, 0.33, 0.28, 0.14, (k + (y > 1.6 ? 1 : 0)) % 2 ? paint : soft, s * 0.83); }
    for (let k = 0; k < 4; k++) p.block(s * 1.55, 1.5, 0.85 - k * 0.3, 0.1, 0.32, 0.27, k % 2 ? paint : soft, s * -0.08); jerry(p, s * 1.6, 1.52, -1.0, OLIVE, true); for (let k = 0; k < 6; k++) p.bar([s * (1.5 - k * 0.27), 1.54, -2.63], [s * (1.5 - k * 0.27), 2.04, -2.63], 0.016, soft, 5); whip(p, s * 0.9, 2.12, -1.6);
  }
  hatch(p, -0.35, 2.29, -0.35, 0.35, soft, 8, -2.6, 2.6); hatch(p, 0.48, 2.23, -0.4, 0.29, soft, 4, -0.9, 0.9);
  // The commander's own sight, a box with thick doors for the gunner's, a sensor for the wind, and packs behind
  p.can([-0.75, 2.14, 0.45], [-0.75, 2.36, 0.45], 0.17, soft, 14); p.can([-0.75, 2.36, 0.45], [-0.75, 2.62, 0.45], 0.15, dim, 14); p.block(-0.75, 2.42, 0.585, 0.17, 0.14, 0.05, LENS); p.can([-0.75, 2.62, 0.45], [-0.75, 2.65, 0.45], 0.12, soft, 12); p.block(0.43, 2.14, 0.76, 0.035, 0.27, 0.16, soft); p.block(0.81, 2.14, 0.76, 0.035, 0.27, 0.16, soft); p.can([0.95, 2.14, -1.3], [0.95, 2.62, -1.3], 0.016, IRON, 5); p.can([0.95, 2.6, -1.3], [0.95, 2.7, -1.3], 0.04, BLACK, 8); roll(p, 0.1, 2.06, -2.4, 1.7, 0.15, CANVAS); roll(p, -0.2, 2.3, -2.3, 1.1, 0.12, dark(CANVAS, 0.7)); p.block(1.1, 1.95, -2.36, 0.42, 0.3, 0.36, OLIVE, 0.1);
  p.block(0, 1.6, 2.22, 0.5, 0.56, 0.12, dim); p.can([0.24, 1.92, 2.2], [0.24, 1.92, 2.3], 0.05, BLACK, 8);
  if (!p.near) return; for (const s of SIDES) { bolts(p, [s * 0.3, 1.66, 2.28], [s * 0.3, 2.08, 2.28], 4, [0, 0, 1], IRON); grab(p, [s * 1.3, 2.16, 0.2], [s * 1.36, 2.16, -0.2], [0, 0.06, 0]); p.can([s * 1.05, 2.16, 0.9], [s * 1.05, 2.24, 0.9], 0.04, IRON, 7); seam(p, [s * 0.05, 2.186, 0.9], [s * 1.2, 2.186, 0.9]); seam(p, [s * 0.05, 2.186, -1.45], [s * 1.2, 2.186, -1.45]); for (let k = 0; k < 4; k++) { const t = 0.12 + k * 0.25, x = 0.46 + 0.96 * t + 0.135, f = 2.2 - 1.05 * t + 0.125; bolts(p, [s * x * 0.97, 1.55, f * 0.97], [s * x * 0.97, 1.73, f * 0.97], 2, [s * 0.74, 0, 0.67], IRON, 0.018); } }
};
export const cannonTrim = (p: Plates, paint: Look) => { if (!p.fine) return; const soft = dark(paint, 0.6); for (const f of [2.2, 2.6, 2.92, 3.55, 3.95, 4.3]) p.can([0, 0, f], [0, 0, f + 0.05], f > 2.9 && f < 3.5 ? 0.135 : 0.1, soft, 14); if (!p.near) return; p.block(0, 0.1, 4.45, 0.05, 0.05, 0.08, IRON); for (let k = 0; k < 5; k++) p.can([0, 0, 1.66 + k * 0.09], [0, 0, 1.69 + k * 0.09], 0.15, dark(CANVAS, 0.6), 14); };
/** Frame and ammunition of the machine gun on a roof. */
export const machineTrim = (p: Plates, long: number) => { if (!p.fine) return; for (let k = 0; k < 7; k++) p.bar([-0.1 + k * 0.012, 0.03 - Math.abs(k - 3) * 0.008, -0.08 + (k % 2) * 0.01], [-0.1 + k * 0.012, 0.03 - Math.abs(k - 3) * 0.008, 0.08 + (k % 2) * 0.01], 0.011, BRASS, 5); if (!p.near) return; for (let k = 0; k < 6; k++) p.can([0, 0.01, 0.28 + k * 0.045], [0, 0.01, 0.295 + k * 0.045], 0.047, IRON, 8); grab(p, [0, 0.04, 0.3], [0, 0.04, 0.48], [0.05, 0.05, 0]); p.block(0, 0.1, 0.17, 0.02, 0.05, 0.04, IRON); p.block(0, 0.03, long - 0.18, 0.014, 0.06, 0.03, IRON); p.block(0.07, -0.02, -0.02, 0.03, 0.03, 0.16, IRON); };

export const heliTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.66), dim = dark(paint, 0.45), GREEN: Look = { s: 'plain', c: [0.1, 1.5, 0.3], glow: 0.3 };
  // Blades against wires above and below the nose, aerials, eyes for warnings, steps
  p.pane([[0, 2.85, 1.3], [0, 3.15, 1.55], [0, 3.1, 1.62], [0, 2.8, 1.5]], [1, 0, 0], IRON); p.pane([[0, 2.85, 1.3], [0, 3.15, 1.55], [0, 3.1, 1.62], [0, 2.8, 1.5]], [-1, 0, 0], IRON); p.hull([[-3.6, 2.0], [-3.3, 2.0], [-3.55, 2.42], [-3.7, 2.42]], () => 0.02, dim); p.hull([[-2.2, 0.98], [-1.9, 1.0], [-2.1, 0.62], [-2.25, 0.62]].reverse() as [number, number][], () => 0.02, dim);
  for (const s of SIDES) {
    p.block(s * 2.68, 1.43, 0.55, 0.05, 0.07, 0.14, s < 0 ? RED : GREEN); p.can([s * 0.5, 1.55, 3.55], [s * 0.62, 1.55, 3.68], 0.07, IRON, 9); p.block(s * 0.2, 2.76, -0.75, 0.3, 0.16, 0.7, soft);
    // Grilles of the engines, pipes that cool the exhaust, and flares in their racks
    for (let k = 0; k < 4; k++) p.block(s * 1.315, 2.12 + k * 0.1, -0.3, 0.02, 0.045, 0.6, BLACK); p.can([s * 1.06, 2.28, -1.72], [s * 1.2, 2.32, -2.15], 0.2, dim, 12); p.disc([s * 1.203, 2.321, -2.16], [s * 0.3, 0.05, -1], 0.15, BLACK, 12); p.block(s * 0.24, 1.6, -4.9, 0.1, 0.26, 0.4, dim); if (p.near) for (let k = 0; k < 12; k++) p.disc([s * 0.294, 1.65 + (k % 3) * 0.08, -5.05 + (k >> 2) * 0.12], [s, 0, 0], 0.028, BRASS, 6);
    // Fins and heads of the missiles, a gap for the ammunition, legs with springs
    for (const e of SIDES) for (const y of [0.92, 1.14]) { const x = s * 1.42 + e * 0.16; p.can([x, y, 0.88], [x, y, 0.93], 0.032, LENS, 8); for (const f of [-0.42, 0.42]) { p.block(x, y - 0.006, f, 0.24, 0.012, 0.13, soft); p.block(x, y - 0.12, f, 0.012, 0.24, 0.13, soft); } }
    p.can([s * 0.58, 1.05, 2.05], [s * 0.92, 0.56, 1.95], 0.04, BRASS, 7); p.can([s * 2.1, 1.0, 0.94], [s * 2.1, 1.0, 1.052], 0.245, dim, 16); p.can([s * 2.1, 1.0, -0.64], [s * 2.1, 1.0, -0.58], 0.245, dim, 16); p.block(s * 1.35, 1.6, -6.3, 0.04, 0.5, 0.6, soft);
  }
  p.can([0, 1.05, 4.3], [0, 1.0, 4.3], 0.25, dim, 12); p.disc([0.11, 1.17, 4.53], [0.3, 0, 1], 0.055, LENS, 9); p.disc([-0.1, 1.33, 4.535], [-0.2, 0, 1], 0.05, { s: 'plain', c: [0.5, 0.12, 0.05] }, 9); p.can([0, 2.05, -6.62], [0, 2.08, -7.1], 0.03, IRON, 5); p.can([0, 3.55, -6.85], [0, 3.64, -6.85], 0.05, { ...RED, glow: 0.3 }, 8);
  if (!p.near) return;
  for (const s of SIDES) {
    const w = (f: number) => (f > 2.6 ? 0.48 + (3.6 - f) * 0.07 : f > 1 ? 0.55 + (2.6 - f) * 0.031 : f > -1 ? 0.6 : 0.6 - (-1 - f) * 0.1125) + 0.004; for (const f of [2.0, 0.6, -0.4, -1.4, -2.3]) seam(p, [s * w(f), 1.45, f], [s * w(f), 1.85, f], 0.005); for (const f of [-4.1, -4.75, -5.6]) { const h = 0.27 - (-3.5 - f) * 0.0406 + 0.004; seam(p, [s * h, 1.78, f], [s * h, 1.92, f], 0.005); } seam(p, [s * w(0.6), 1.85, 0.6], [s * w(-1), 1.85, -1], 0.005);
    for (const f of [1.6, 0.2, -0.8]) bolts(p, [s * w(f), 1.52, f], [s * w(f), 1.8, f], 4, [s, 0, 0], soft, 0.011); grab(p, [s * 0.6, 1.72, 0.95], [s * 0.6, 1.72, 1.2], [s * 0.05, 0, 0]); p.block(s * 0.9, 0.98, 1.2, 0.26, 0.03, 0.2, IRON); for (const x of [0.95, 1.35, 1.75, 2.3]) seam(p, [s * x, 1.533, 0.6], [s * x, 1.533, -0.3], 0.005); bolts(p, [s * 0.8, 1.53, 0.5], [s * 2.4, 1.53, 0.5], 12, [0, 1, 0], soft, 0.011); p.block(s * 1.5, 1.525, -0.24, 1.5, 0.012, 0.02, BLACK); p.pane([[s * 0.29, 1.9, -4.15], [s * 0.29, 1.74, -4.15], [s * 0.26, 1.74, -4.6], [s * 0.26, 1.9, -4.6]], [s, 0, 0], WHITE); p.bar([s * 0.22, 2.4, 2.24], [s * 0.05, 2.78, 1.66], 0.009, BLACK, 4);
  }
};
export const rotorTrim = (p: Plates) => { if (!p.fine) return; p.can([0, -0.42, 0], [0, -0.34, 0], 0.32, IRON, 14); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a), at = (r: number, y: number, o: number): P3 => [s * r + c * o, y, c * r - s * o]; p.bar(at(0.3, -0.38, 0.14), at(0.75, 0, 0.16), 0.025, IRON, 6); p.can(at(0.25, 0.05, -0.15), at(0.8, 0.03, -0.17), 0.035, BRASS, 7); p.block(s * 1.05, -0.05, c * 1.05, 0.2, 0.1, 0.36, IRON, -a); if (p.near) for (const r of [0.95, 1.05, 1.15]) for (const o of [-0.06, 0.06]) { const q = at(r, 0.05, o); p.can(q, [q[0], 0.075, q[2]], 0.02, BRASS, 6); } } };
export const chinTrim = (p: Plates) => { if (!p.fine) return; path(p, [[0.16, 0.24, -0.2], [0.2, 0.3, -0.38], [0.14, 0.42, -0.5]], 0.055, IRON, 7); for (const s of SIDES) p.block(s * 0.16, -0.18, 0, 0.04, 0.42, 0.2, IRON); if (p.near) { for (let k = 0; k < 6; k++) p.can([0, 0, 0.3 + k * 0.07], [0, 0, 0.32 + k * 0.07], 0.07, BLACK, 8); p.can([0, -0.06, 0.2], [0, -0.06, 0.95], 0.016, IRON, 6); } };

export const lorryTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.7), dim = dark(paint, 0.46);
  for (const s of SIDES) {
    lamp(p, s * 0.95, 0.84, 4.6, 0.11); p.block(s * 1.17, 0.78, 4.57, 0.1, 0.12, 0.04, AMBER); for (const f of [3.35, 1.8, -1.95, -3.25]) { p.bar([s * 0.2, 0.55, f], [s * 0.95, 0.55, f], 0.07, IRON, 7); p.block(s * 0.62, 0.62, f, 0.1, 0.12, 0.95, IRON); }
    // Steps to the cabin, tanks for fuel and air, boxes with latches
    p.block(s * 1.18, 0.5, 2.7, 0.2, 0.04, 0.4, IRON); p.block(s * 1.18, 0.82, 2.66, 0.18, 0.04, 0.36, IRON); p.can([s * 1.1, 0.72, 0.75], [s * 1.1, 0.72, -0.05], 0.25, s > 0 ? soft : IRON, 14); p.block(s * 1.04, 0.5, -0.65, 0.42, 0.5, 0.95, soft); path(p, [[s * 1.27, 1.62, 3.0], [s * 1.34, 1.62, 3.0], [s * 1.3, 2.35, 2.92], [s * 1.22, 2.35, 2.92]], 0.018, IRON, 5); p.block(s * 1.05, 0.42, -4.0, 0.5, 0.6, 0.025, RUBBER); p.block(s * 1.05, 0.42, 2.45, 0.5, 0.5, 0.025, RUBBER);
    p.bar([s * 1.25, 1.24, -1.5], [s * 1.25, 1.24, -4.25], 0.03, dim, 5);
  }
  // A shade over the glass, lamps on the roof, a pipe behind the cabin and a roll of net
  p.pane([[-1.1, 2.6, 4.06], [1.1, 2.6, 4.06], [1.1, 2.5, 4.36], [-1.1, 2.5, 4.36]], [0, 1, 0.2], dim); p.pane([[-1.1, 2.59, 4.06], [1.1, 2.59, 4.06], [1.1, 2.49, 4.36], [-1.1, 2.49, 4.36]], [0, -1, 0], BLACK); for (const x of [-0.75, -0.25, 0.25, 0.75]) lamp(p, x, 2.73, 3.95, 0.075); p.can([1.05, 1.3, 2.68], [1.05, 2.95, 2.68], 0.075, IRON, 10); p.can([1.05, 1.75, 2.68], [1.05, 2.45, 2.68], 0.12, dim, 10); roll(p, -0.1, 2.36, 2.1, 1.9, 0.16, CANVAS); p.block(0.6, 2.22, 2.4, 0.5, 0.25, 0.3, OLIVE); hatch(p, -0.4, 2.62, 3.4, 0.32, soft, 0); p.can([-1.12, 1.14, 1.5], [-1.12, 2.0, 1.5], 0.09, { s: 'plain', c: [1.2, 0.1, 0.06] }, 9); path(p, [[-0.3, 0.7, 4.6], [0, 0.62, 4.68], [0.3, 0.7, 4.6]], 0.03, IRON, 6);
  if (!p.near) return;
  for (const s of SIDES) { p.block(s * 1.262, 1.56, 3.05, 0.03, 0.04, 0.18, IRON); for (const y of [1.2, 1.65]) p.can([s * 1.262, y, 3.95], [s * 1.262, y + 0.12, 3.95], 0.024, dim, 6); for (const e of [-0.35, 0.35]) p.block(s * 1.26, 0.82, -0.65 + e, 0.03, 0.12, 0.06, IRON); for (const e of [0.6, 0.35, 0.1]) p.can([s * 1.1, 0.72, e + 0.02], [s * 1.1, 0.72, e - 0.02], 0.262, IRON, 14); bolts(p, [s * 1.25, 1.13, 0.8], [s * 1.25, 1.13, -4.1], 18, [s, 0, 0], IRON); p.bar([s * 0.15, 1.82, 4.35], [s * 0.7, 2.2, 4.2], 0.011, BLACK, 4); seam(p, [s * 1.256, 1.05, 2.92], [s * 1.256, 1.75, 2.92]); p.block(s * 0.55, 0.94, 4.57, 0.05, 0.08, 0.09, IRON); }
  for (let k = 0; k < 5; k++) p.block(0, 1.3 + k * 0.12, 2.605, 1.8, 0.03, 0.012, BLACK); tools(p, -1.25, 1.02, -2.6, -1); p.block(0, 1.03, 4.56, 0.42, 0.11, 0.02, WHITE); p.block(0.35, 1.23, 1.7, 0.2, 0.9, 0.05, IRON); path(p, [[-0.6, 1.24, -0.2], [-0.45, 1.24, -1.2], [-0.4, 1.3, -2.3]], 0.03, BLACK, 6); path(p, [[-0.5, 1.24, -0.2], [-0.32, 1.24, -1.2], [-0.3, 1.3, -2.3]], 0.03, RED, 6);
};
/** Cylinders that raise the boxes, hoses, clamps and stripes. */
export const boxesTrim = (p: Plates, paint: Look) => {
  if (!p.fine) return; const soft = dark(paint, 0.55), YELLOW: Look = { s: 'plain', c: [1.6, 1.1, 0.12] }; for (const s of SIDES) { p.can([s * 0.4, -0.02, 0.4], [s * 0.4, -0.05, 1.5], 0.075, soft, 10); p.can([s * 0.4, -0.05, 1.5], [s * 0.4, 0, 2.3], 0.045, { s: 'steel', size: 1, c: [0.8, 0.8, 0.8] }, 9); for (const y of [0.24, 0.94]) for (const f of [0.0, 1.4, 2.9]) p.block(s * 0.845, y, f, 0.03, 0.32, 0.5, dark(paint, 0.88)); for (const y of [0.06, 0.76]) p.bar([s * 0.86, y + 0.32, -0.8], [s * 0.86, y + 0.32, 3.6], 0.016, soft, 5); p.block(s * 0.44, 1.41, -0.5, 0.3, 0.1, 0.5, soft); }
  for (const s of SIDES) for (const y of [0.06, 0.76]) { const x = s * 0.44; p.can([x, y + 0.32, -0.97], [x, y + 0.32, -1.05], 0.2, soft, 12); }
  if (!p.near) return; for (const s of SIDES) { for (let k = 0; k < 8; k++) p.block(s * (0.1 + k * 0.095), 0.72, 3.768, 0.05, 0.03, 0.01, k % 2 ? YELLOW : BLACK); for (const y of [0.1, 0.8]) for (const f of [-0.9, 0.6, 2.2, 3.7]) { p.block(s * 0.875, y + 0.24, f, 0.04, 0.09, 0.08, IRON); bolts(p, [s * 0.858, y + 0.05, f], [s * 0.858, y + 0.5, f], 2, [s, 0, 0], IRON); } p.pane([[s * 0.862, 0.5, 1.5], [s * 0.862, 0.5, 1.2], [s * 0.862, 0.32, 1.2], [s * 0.862, 0.32, 1.5]], [s, 0, 0], WHITE); path(p, [[s * 0.2, 0.0, -0.3], [s * 0.25, 0.02, -1.0], [s * 0.35, 0.3, -1.08]], 0.025, BLACK, 6); }
};
/** Rim, valve and marks on a tyre. */
export const wheelTrim = (p: Plates) => { if (!p.near) return; for (const s of SIDES) { for (let k = 0; k < 10; k++) { const a = k * 0.6283; p.can([s * 0.16, Math.sin(a) * 0.235, Math.cos(a) * 0.235], [s * 0.18, Math.sin(a) * 0.235, Math.cos(a) * 0.235], 0.013, IRON, 5); p.block(s * 0.155, Math.sin(a) * 0.39 - 0.02, Math.cos(a) * 0.39, 0.02, 0.04, 0.09, RUBBER); } p.can([s * 0.19, 0, 0], [s * 0.225, 0, 0], 0.05, BRASS, 8); } };
