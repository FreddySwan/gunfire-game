// Houses that people can go into: two floors with stairs, doors, windows and some furniture. They are put together from upright boxes, which are at once
// what is drawn, what stops people and bullets, and what an explosion tears out. The rules know every box as one of the things that stand on the map.
import * as THREE from 'three';
import { CELL } from '../../src/sim/map.ts';
import { Grid, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import type { House } from '../../src/client/town.ts';

/** What a box is: `post` and `roof` always stay. `glass` breaks from anything, `wood` also from bullets, the rest only from explosions. */
export type Stuff = 'post' | 'roof' | 'wall' | 'floor' | 'stair' | 'wood' | 'glass';
export interface Block { what: Stuff; lo: P3; hi: P3; /** Health of what bullets can break. */ hp: number; g: THREE.BufferGeometry | null }

/** Height of the upper floor, of the roof above it, and of the edge around the roof. Walls and slabs are this thick. */
const UP = 3.2, ROOF = 6.4, TOP = 6.75, WALL = 0.26, SLAB = 0.2;
export const DEN = TOP;
const HP: Record<Stuff, number> = { post: 0, roof: 0, wall: 500, floor: 500, stair: 500, wood: 70, glass: 1 };
const PLANK: Look = { s: 'brown_planks_09', size: 1.6, c: [0.95, 0.9, 0.82] }, BOARD: Look = { s: 'weathered_planks', size: 1.3, c: [1.15, 1, 0.85] }, CLOTH: Look = { s: 'hessian_230', size: 0.8, c: [0.95, 1.05, 1.2] }, RED: Look = { s: 'hessian_230', size: 0.8, c: [1.5, 0.62, 0.5] };
const METAL: Look = { s: 'green_metal_rust', size: 1.2, c: [1, 1, 1], metal: 0.3 }, WHITE: Look = { s: 'rough_plaster_broken', size: 2, c: [1.25, 1.22, 1.15] }, SLABS: Look = { s: 'concrete_wall_006', size: 2.4, c: [1, 1, 1] };
/** How bright it is inside. No lamp and no sun gets there, only what comes in through the windows. */
const IN = 0.62;

export function den(S: Surfaces, h: House, seed: number): Block[] {
  const out: Block[] = [], X = h.x * CELL, Z = h.y * CELL, W = h.w * CELL, D = h.h * CELL, rnd = (n: number) => { const s = Math.sin(seed * 91.7 + n * 37.3) * 43758.5453; return s - Math.floor(s); };
  /** Shows one side of a box where it can be seen: `[look, brightness]` for the six sides in the order west, east, north, south, down, up. */
  const block = (what: Stuff, lo: P3, hi: P3, look: Look | ((side: number) => [Look, number] | null), more: Block['hp'] = HP[what]) => {
    const soup = new Grid(S, 1e6).at(0, 0), [x0, y0, z0] = lo, [x1, y1, z1] = hi;
    const sides: [P3[], P3, (p: P3) => [number, number]][] = [
      [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], (p) => [p[2], -p[1]]], [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], (p) => [-p[2], -p[1]]],
      [[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], (p) => [-p[0], -p[1]]], [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], (p) => [p[0], -p[1]]],
      [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], (p) => [p[0], p[2]]], [[[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], (p) => [p[0], p[2]]],
    ];
    if (what !== 'glass') sides.forEach(([p, n, st], k) => { const q = typeof look === 'function' ? look(k) : ([look, IN * (k === 5 ? 1 : k === 4 ? 0.7 : 0.85)] as [Look, number]); if (q) soup.quad(p, n, p.map((v) => { const [a, b] = st(v); return [a - X, b] as [number, number]; }), q[0], p.map((v) => q[1] * (v[1] < 0.05 ? 0.8 : 1)), [0, 0, 0, 0]); });
    out.push({ what, lo, hi, hp: more, g: soup.empty ? null : soup.raw() });
  };
  /** A piece of an outer wall: plaster of the house outside, white inside. `side` is where outside lies: 0 west, 1 east, 2 north, 3 south. */
  const outer = (side: number) => (k: number): [Look, number] => (k === side ? [h.wall, 1] : k === (side ^ 1) ? [WHITE, IN] : [WHITE, k === 4 ? 0.45 : 0.7]);
  /** One bay of a wall two metres long that begins at `t`. */
  const bay = (side: number, t: number, y: number, kind: 'wall' | 'window' | 'door') => {
    const high = y ? ROOF - SLAB : UP - SLAB, a0 = t + (t === 0 ? WALL : 0), long = side < 2 ? D : W, a1 = t + CELL - (t + CELL >= long ? WALL : 0);
    const put = (what: Stuff, u0: number, u1: number, v0: number, v1: number, thin = false) => {
      const d0 = thin ? WALL / 2 - 0.015 : 0, d1 = thin ? WALL / 2 + 0.015 : WALL, [n0, n1] = side === 0 || side === 2 ? [d0, d1] : [(side === 1 ? W : D) - d1, (side === 1 ? W : D) - d0];
      block(what, side < 2 ? [X + n0, v0, Z + u0] : [X + u0, v0, Z + n0], side < 2 ? [X + n1, v1, Z + u1] : [X + u1, v1, Z + n1], outer(side));
    };
    const mid = t + CELL / 2;
    if (kind === 'wall') { put('wall', a0, a1, y, y + 1.45); put('wall', a0, a1, y + 1.45, high); return; }
    const half = kind === 'door' ? 0.68 : 0.62, sill = kind === 'door' ? 0 : 0.92, lintel = kind === 'door' ? 2.2 : 2.25;
    if (sill) put('wall', a0, a1, y, y + sill);
    put('wall', a0, mid - half, y + sill, y + lintel); put('wall', mid + half, a1, y + sill, y + lintel); put('wall', a0, a1, y + lintel, high);
    if (kind === 'window') put('glass', mid - half, mid + half, y + sill, y + lintel, true);
  };
  // Corners hold the house up whatever happens
  for (const [cx, cz] of [[0, 0], [W - WALL, 0], [0, D - WALL], [W - WALL, D - WALL]]) block('post', [X + cx, 0, Z + cz], [X + cx + WALL, ROOF - SLAB, Z + cz + WALL], (k) => (k > 3 ? null : [h.wall, (k === 0 && cx) || (k === 1 && !cx) || (k === 2 && cz) || (k === 3 && !cz) ? IN : 1]));
  // The stairs run along the west wall, so that one stays whole there. Doors are in the middle of the south and the north side
  const doors = [Math.floor(h.w / 2), Math.min(h.w - 1, Math.floor(h.w / 2) + (rnd(1) < 0.5 ? 1 : 0))];
  for (let side = 0; side < 4; side++) for (let n = 0; n < (side < 2 ? h.h : h.w); n++) {
    const end = n === 0 || n === (side < 2 ? h.h : h.w) - 1;
    bay(side, n * CELL, 0, side > 1 && n === doors[side - 2] ? 'door' : side === 0 || (end && rnd(side * 9 + n) < 0.7) || rnd(side * 9 + n + 40) < 0.3 ? 'wall' : 'window');
    bay(side, n * CELL, UP, (side === 0 && n < 3) || (end && rnd(side * 9 + n + 80) < 0.5) ? 'wall' : 'window');
  }
  // The floor below never breaks and stops nobody, so it is only drawn. The one above has a hole for the stairs
  const first = out.length;
  block('roof', [X + 0.02, -0.1, Z + 0.02], [X + W - 0.02, 0.02, Z + D - 0.02], (k) => (k === 5 ? [PLANK, IN] : null));
  for (let j = 0; j < h.h; j++) for (let i = 0; i < h.w; i++) {
    if (i === 0 && (j === 1 || j === 2)) continue;
    const lo: P3 = [X + Math.max(WALL, i * CELL), UP - SLAB, Z + Math.max(WALL, j * CELL)], hi: P3 = [X + Math.min(W - WALL, (i + 1) * CELL), UP, Z + Math.min(D - WALL, (j + 1) * CELL)];
    block('floor', lo, hi, (k) => (k === 5 ? [PLANK, IN * 1.1] : k === 4 ? [WHITE, IN * 0.7] : [SLABS, 0.5]));
  }
  for (let j = 0; j < h.h; j += 2) for (let i = 0; i < h.w; i += 2) block('roof', [X + i * CELL, ROOF - SLAB, Z + j * CELL], [X + Math.min(W, (i + 2) * CELL), ROOF, Z + Math.min(D, (j + 2) * CELL)], (k) => (k === 5 ? [SLABS, 1] : k === 4 ? [WHITE, IN * 0.7] : [h.wall, 0.95]));
  for (const [x0, z0, x1, z1] of [[0, 0, W, 0.2], [0, D - 0.2, W, D], [0, 0.2, 0.2, D - 0.2], [W - 0.2, 0.2, W, D - 0.2]]) block('roof', [X + x0, ROOF, Z + z0], [X + x1, TOP, Z + z1], (k) => (k === 4 ? null : [k === 5 ? SLABS : h.wall, 1]));
  // Ten steps and a rail beside the hole
  const run = 0.37, wide = 1.25;
  for (let k = 0; k < 10; k++) block('stair', [X + WALL, Math.max(0, (k + 1) * 0.32 - 0.45), Z + CELL + 0.1 + k * run], [X + WALL + wide, (k + 1) * 0.32, Z + CELL + 0.1 + (k + 1) * run + (k === 9 ? 0.12 : 0)], (q) => [q === 5 ? PLANK : BOARD, IN * (q === 5 ? 1 : 0.8)]);
  block('wood', [X + CELL - 0.02, UP, Z + CELL], [X + CELL + 0.05, UP + 0.95, Z + CELL * 3 - 0.3], BOARD); block('wood', [X + WALL, UP, Z + CELL - 0.06], [X + CELL, UP + 0.95, Z + CELL + 0.01], BOARD);
  // An inner wall on both floors with a way through, where the house is wide enough
  if (h.w > 4) for (const y of [0, UP]) { const x = X + 3 * CELL, gap = Math.floor(rnd(y + 5) * (h.h - 2)) + 1; for (let j = 0; j < h.h; j++) { if (j === gap) continue; const z0 = Z + Math.max(WALL, j * CELL), z1 = Z + Math.min(D - WALL, (j + 1) * CELL), high = (y || 0) + UP - SLAB; for (const [a, b] of [[y, y + 1.45], [y + 1.45, high]]) block('wall', [x - 0.07, a, z0], [x + 0.07, b, z1], WHITE); } }
  // Furniture stands along the east wall and in the corners, away from doors and stairs
  const E = X + W - WALL - 0.05, N0 = Z + WALL + 0.05, S0 = Z + D - WALL - 0.05;
  const table = (x: number, y: number, z: number) => block('wood', [x - 0.75, y, z - 0.45], [x + 0.75, y + 0.78, z + 0.45], BOARD), chair = (x: number, y: number, z: number) => block('wood', [x - 0.22, y, z - 0.22], [x + 0.22, y + 0.48, z + 0.22], PLANK);
  const shelf = (y: number, z: number) => block('wood', [E - 0.42, y, z - 0.6], [E, y + 1.9, z + 0.6], PLANK), bed = (y: number, z0: number) => { block('wood', [E - 2, y, z0], [E, y + 0.32, z0 + 0.95], BOARD); block('wood', [E - 1.96, y + 0.32, z0 + 0.03], [E - 0.04, y + 0.5, z0 + 0.92], rnd(z0) < 0.5 ? CLOTH : RED); block('wood', [E - 0.5, y + 0.5, z0 + 0.12], [E - 0.08, y + 0.6, z0 + 0.82], WHITE); };
  const zMid = Z + D / 2, xIn = X + (h.w > 4 ? 4.6 : 3) * CELL - 1;
  table(xIn, 0, zMid + 0.2); chair(xIn - 0.2, 0, zMid - 0.75); chair(xIn + 0.3, 0, zMid + 1.1);
  block('wood', [E - 0.65, 0, N0], [E, 0.85, N0 + 1.9], METAL); shelf(0, S0 - 0.65);
  bed(UP, N0); if (h.h > 4) bed(UP, S0 - 1); shelf(UP, zMid); block('wood', [X + WALL + 0.05, UP, S0 - 0.55], [X + WALL + 1.3, UP + 0.8, S0], METAL);
  // The planks below are nothing one could touch
  out[first].hi = [...out[first].hi]; out[first].hi[1] = 0;
  return out;
}
