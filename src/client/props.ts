// Things that stand on the maps, one function per kind. Each is built around its
// own middle with the floor at 0 and fills the space that stops bullets.
import type { Prop } from '../sim/map.ts';
import { Build, type V3 } from './build.ts';
import { memo } from './models.ts';
import { AMBER, BONE, DARK_OLIVE, GUN, INK, KHAKI, OLIVE, STEEL } from './palette.ts';

export type Ground = 'works' | 'fair' | 'snow';
export type Standing = Exclude<Prop, 'ride'>;
const FLAT: V3 = [Math.PI / 2, 0, 0], rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };
/** A few shades of each prop, so a row of them does not look copied. */
export const SHADES = 3;

/** Wooden ammunition crate: boards, a painted frame, rope handles and a stencil. */
function crate(b: Build, [x, y0, z]: V3, ground: Ground, n: number, upper: boolean) {
  const board = { works: ['#94794a', '#866c40', '#a08556'], fair: ['#a88b5c', '#9a7d50', '#b5986a'], snow: ['#8b7a5c', '#7d6d50', '#98876a'] }[ground][n], edge = { works: '#4f5736', fair: '#6f5836', snow: '#4d5a5c' }[ground], y = y0 + 0.55, gap = '#24261d', mark = ground === 'fair' ? '#4a3a22' : BONE;
  b.box(1.92, 1.04, 1.92, board, [x, y, z]);
  for (const s of [-1, 1]) {
    b.box(2, 0.15, 2, edge, [x, y + s * 0.475, z]); for (const t of [-1, 1]) b.box(0.16, 1.08, 0.16, edge, [x + s * 0.92, y, z + t * 0.92]);
    for (const q of [-0.13, 0.13]) { b.box(1.66, 0.018, 0.012, gap, [x, y + q, z + s * 0.958]); b.box(0.012, 0.018, 1.66, gap, [x + s * 0.958, y + q, z]); }
    for (const t of [-1, 1]) for (const v of [-1, 1]) { b.box(0.17, 0.17, 0.012, GUN, [x + t * 0.915, y + v * 0.465, z + s * 1.001]); b.box(0.012, 0.17, 0.17, GUN, [x + s * 1.001, y + v * 0.465, z + t * 0.915]); }
    // Stencil: three bars and a chevron, then a handle
    for (let k = 0; k < 3; k++) { b.box(0.08, 0.26, 0.008, mark, [x - 0.5 + k * 0.13, y - 0.02, z + s * 0.963]); b.box(0.008, 0.26, 0.08, mark, [x + s * 0.963, y - 0.02, z - 0.5 + k * 0.13]); }
    for (const t of [-1, 1]) { b.box(0.24, 0.07, 0.008, mark, [x + 0.42 + t * 0.075, y - 0.02, z + s * 0.963], { r: [0, 0, t * -0.7] }); b.box(0.008, 0.07, 0.24, mark, [x + s * 0.963, y - 0.02, z + 0.42 + t * 0.075], { r: [t * 0.7, 0, 0] }); }
    b.soft(0.5, 0.06, 0.06, KHAKI, [x, y + 0.27, z + s * 0.985], {}, 0.025); b.soft(0.06, 0.06, 0.5, KHAKI, [x + s * 0.985, y + 0.27, z], {}, 0.025);
  }
  for (let q = -1; q <= 1; q++) b.box(1.98, 0.008, 0.02, gap, [x, y + 0.551, z + q * 0.5]);
  if (ground === 'snow' && !upper) b.soft(1.86, 0.07, 1.8, '#f2f6f8', [x, y + 0.56, z], {}, 0.03);
}

/** Fuel drum. Red with a warning band everywhere, because it explodes. */
function drum(b: Build, [x, y, z]: V3, ground: Ground, n: number) {
  const c = ['#a33d27', '#8f3423', '#b04a2d'][n], up = [x, y + 0.5, z] as V3;
  b.tube(0.8, 0.8, 1, c, up, {}, 20); for (const h of [0.03, 0.35, 0.67, 0.98]) b.ring(0.8, 0.035, c, [x, y + h, z], { r: FLAT }); b.tube(0.74, 0.74, 0.03, GUN, [x, y + 0.995, z], {}, 20);
  b.tube(0.1, 0.1, 0.05, STEEL, [x + 0.42, y + 1.02, z], {}, 10); b.tube(0.05, 0.05, 0.05, STEEL, [x - 0.45, y + 1.02, z + 0.1], {}, 8);
  // Warning band with slanted marks on four sides
  b.tube(0.808, 0.808, 0.2, AMBER, up, {}, 20); for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; b.box(0.09, 0.22, 0.01, INK, [x + Math.sin(a) * 0.81, y + 0.5, z + Math.cos(a) * 0.81], { r: [0, a, 0.5] }); }
  if (ground === 'snow') b.ball(0.7, '#f2f6f8', [x, y + 1.0, z], { s: [1, 0.14, 1] }, 14);
}

/** Three rows of sandbags with an ammunition tin on top. */
function bags(b: Build, [x, y, z]: V3, ground: Ground, n: number) {
  const c = { works: ['#a89468', '#9a8760', '#b39f74'], fair: ['#b79a68', '#a88b5c', '#c2a675'], snow: ['#8d9488', '#80887d', '#99a094'] }[ground];
  // Rounded less finely than other things, because there are so many of them. The middle ones cannot be seen.
  const fine = b.coarse; b.coarse = true;
  for (let row = 0; row < 4; row++) for (let line = -1; line <= 1; line++) for (let k = 0; k < 3; k++) {
    if (row < 3 && !line && k === 1) continue;
    const q = row * 9 + line * 3 + k + n * 40, off = row % 2 ? 0.16 : -0.16; b.soft(0.68, 0.29, 0.66, c[Math.floor(rnd(q) * 3)], [x - 0.64 + k * 0.64 + (k === 1 ? off * 0.4 : 0), y + 0.14 + row * 0.262, z + line * 0.63], { r: [0, (rnd(q + 5) - 0.5) * 0.14, (rnd(q + 9) - 0.5) * 0.06] }, 0.13);
  }
  b.coarse = fine;
  if (n === 1) { b.soft(0.5, 0.2, 0.26, OLIVE, [x + 0.3, y + 1.15, z], { r: [0, 0.3, 0] }, 0.02); b.box(0.52, 0.03, 0.28, DARK_OLIVE, [x + 0.3, y + 1.22, z], { r: [0, 0.3, 0] }); }
  if (ground === 'snow') for (const s of [-1, 1]) b.ball(0.5, '#f2f6f8', [x + s * 0.4, y + 1.07, z + s * 0.2], { s: [1.1, 0.16, 1.2] }, 10);
}

/** Tall fuel tank with a ladder, pipes and a gauge. */
function tank(b: Build, [x, y, z]: V3, ground: Ground, n: number) {
  const c = { works: ['#66704b', '#7b8070', '#66704b'], fair: ['#a98f63', '#8d5a38', '#a98f63'], snow: ['#9aa6a8', '#b05a2c', '#9aa6a8'] }[ground][n];
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.18, 0.5, 0.18, GUN, [x + s * 0.72, y + 0.25, z + t * 0.72]); b.box(1.9, 0.12, 1.9, GUN, [x, y + 0.08, z]); b.tube(0.72, 0.72, 0.4, INK, [x, y + 0.3, z], {}, 16);
  b.tube(0.97, 0.97, 2.35, c, [x, y + 1.65, z], {}, 24); b.tube(0.55, 0.97, 0.3, c, [x, y + 2.97, z], {}, 24); b.tube(0.3, 0.3, 0.1, GUN, [x, y + 3.15, z], {}, 12); for (const h of [0.52, 1.3, 2.05, 2.78]) b.ring(0.965, 0.025, STEEL, [x, y + h, z], { r: FLAT });
  b.tube(0.976, 0.976, 0.3, AMBER, [x, y + 1.02, z], {}, 24); for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; b.box(0.13, 0.33, 0.01, INK, [x + Math.sin(a) * 0.978, y + 1.02, z + Math.cos(a) * 0.978], { r: [0, a, 0.6] }); }
  for (const s of [-1, 1]) b.box(0.04, 2.5, 0.04, GUN, [x + s * 0.17, y + 1.65, z + 0.99]); for (let k = 0; k < 8; k++) b.box(0.32, 0.035, 0.035, GUN, [x, y + 0.6 + k * 0.3, z + 0.99]);
  b.tube(0.07, 0.07, 2.4, STEEL, [x - 0.92, y + 1.3, z + 0.36], {}, 8); b.ring(0.12, 0.022, '#a63a28', [x - 0.99, y + 1.35, z + 0.36], { r: [0, Math.PI / 2, 0] }); b.tube(0.15, 0.15, 0.05, BONE, [x + 0.7, y + 1.75, z + 0.7], { r: [Math.PI / 2, 0, -Math.PI / 4] }, 14); b.box(0.02, 0.11, 0.01, '#a63a28', [x + 0.72, y + 1.78, z + 0.722], { r: [0, Math.PI / 4, 0.6] });
  if (ground === 'snow') b.ball(0.85, '#f2f6f8', [x, y + 3.05, z], { s: [1, 0.2, 1] }, 14);
}

/** Adds a prop to a larger model. `shade` picks one of the variants. */
export function drawProp(b: Build, kind: Standing, ground: Ground, shade = 0, at: V3 = [0, 0, 0]) {
  const n = Math.floor(shade) % SHADES;
  if (kind === 'crate') crate(b, at, ground, n, false);
  else if (kind === 'tall') { crate(b, at, ground, n, true); crate(b, [at[0], at[1] + 1.1, at[2]], ground, (n + 1) % SHADES, false); }
  else if (kind === 'barrel') drum(b, at, ground, n); else if (kind === 'counter') bags(b, at, ground, n); else tank(b, at, ground, n);
}
/** One prop by itself, for whatever has to vanish or move on its own. */
export const propGeo = (kind: Standing, ground: Ground, shade = 0) => memo(`prop${kind}${ground}${Math.floor(shade) % SHADES}`, () => { const b = new Build(); drawProp(b, kind, ground, shade); return b.geo(); });
