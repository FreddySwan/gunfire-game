// Houses that people can go into: two floors with stairs, doors, windows and some furniture. They are put together from upright boxes, which are at once
// what is drawn, what stops people and bullets, and what an explosion tears out. The rules know every box as one of the things that stand on the map.
import * as THREE from 'three';
import { CELL } from '../../src/sim/map.ts';
import { Grid, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import type { House } from '../../src/client/town.ts';
import { part, PIECES, type Tone } from './parts.ts';

/** What a box is: `post` and `roof` always stay. `glass` breaks from anything, `wood` also from bullets, the rest only from explosions. */
export type Stuff = 'post' | 'roof' | 'wall' | 'floor' | 'stair' | 'wood' | 'glass';
export interface Block { what: Stuff; lo: P3; hi: P3; /** Health of what bullets can break. */ hp: number; g: THREE.BufferGeometry | null; /** Scans that stand for it or hang on it, close by and from far away, and where. */ more?: [[THREE.BufferGeometry, THREE.BufferGeometry], THREE.Matrix4][] }

/** Height of the upper floor, of the roof above it, and of the edge around the roof. Walls and slabs are this thick. */
const UP = 3.2, ROOF = 6.4, TOP = 6.75, WALL = 0.26, SLAB = 0.2;
export const DEN = TOP;
const HP: Record<Stuff, number> = { post: 0, roof: 0, wall: 500, floor: 500, stair: 500, wood: 70, glass: 1 };
const PLANK: Look = { s: 'brown_planks_09', size: 1.6, c: [0.95, 0.9, 0.82] }, BOARD: Look = { s: 'weathered_planks', size: 1.3, c: [1.15, 1, 0.85] };
const WHITE: Look = { s: 'plastered_wall_04', size: 3, c: [1.5, 1.42, 1.25] }, SLABS: Look = { s: 'concrete_wall_006', size: 2.4, c: [1, 1, 1] };
/** How bright it is inside. No lamp and no sun gets there, only what comes in through the windows. */
const IN = 0.62;

/** Paint of the frames, and what covers the walls inside. */
const FRAMES: P3[] = [[1.6, 1.55, 1.4], [0.42, 0.62, 0.8], [0.75, 0.45, 0.27], [0.45, 0.66, 0.45]], INSIDE: Look[] = [[1.55, 1.42, 1.15], [1.15, 1.4, 1.5], [1.25, 1.45, 1.1], [1.6, 1.3, 1.05]].map((c) => ({ s: 'plastered_wall_04', size: 3, c: c as P3 }));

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
  const inside = INSIDE[Math.floor(rnd(61) * INSIDE.length)], frame = FRAMES[Math.floor(rnd(62) * FRAMES.length)], m4 = (x: number, y: number, z: number, turn: number, s: P3 = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(...s));
  /** A piece of an outer wall: plaster of the house outside, white inside. `side` is where outside lies: 0 west, 1 east, 2 north, 3 south. */
  const outer = (side: number) => (k: number): [Look, number] => (k === side ? [h.wall, 1] : k === (side ^ 1) ? [inside, IN] : [WHITE, k === 4 ? 0.45 : 0.7]);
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
    if (kind === 'window') {
      // The frame hangs on the wall above the window
      const above = out[out.length - 1], o = 0, P: P3 = side < 2 ? [X + (side ? W - o : o), 0, Z + mid] : [X + mid, 0, Z + (side === 3 ? D - o : o)]; above.more = [[part(S, 'sash', { c: frame, open: true, dirt: 0.1 }), m4(P[0], y + 0.68, P[2], [-Math.PI / 2, Math.PI / 2, Math.PI, 0][side], [1.42, 0.93, 1])]];
    } else if (kind === 'door') { const g = new Grid(S, 1e6).at(0, 0), t = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][side], P = (u: number, v: number): P3 => (side < 2 ? [X + (side ? W : 0), v, Z + mid + u] : [X + mid + u, v, Z + (side === 3 ? D : 0)]), look: Look = { s: 'brown_planks_09', size: 0.8, c: frame }; for (const e of [-1, 1]) g.box(P(e * (half + 0.07), 0), 0.15, lintel + 0.05, WALL + 0.12, t, look, {}); g.box(P(0, lintel), 2 * half + 0.42, 0.16, WALL + 0.16, t, look, {}); const q = g.raw(); out[out.length - 1].more = [[[q, q], m4(0, 0, 0, 0)]]; }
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
    const g = new Grid(S, 1e6).at(0, 0); g.box([(lo[0] + hi[0]) / 2, lo[1] - 0.13, (lo[2] + hi[2]) / 2], hi[0] - lo[0], 0.14, 0.13, 0, { ...PLANK, c: [0.6, 0.5, 0.42] }, { open: 'lru', ao: 0.55 }); const q = g.raw(); out[out.length - 1].more = [[[q, q], m4(0, 0, 0, 0)]];
  }
  for (let j = 0; j < h.h; j += 2) for (let i = 0; i < h.w; i += 2) block('roof', [X + i * CELL, ROOF - SLAB, Z + j * CELL], [X + Math.min(W, (i + 2) * CELL), ROOF, Z + Math.min(D, (j + 2) * CELL)], (k) => (k === 5 ? [SLABS, 1] : k === 4 ? [WHITE, IN * 0.7] : [h.wall, 0.95]));
  for (const [x0, z0, x1, z1] of [[0, 0, W, 0.2], [0, D - 0.2, W, D], [0, 0.2, 0.2, D - 0.2], [W - 0.2, 0.2, W, D - 0.2]]) block('roof', [X + x0, ROOF, Z + z0], [X + x1, TOP, Z + z1], (k) => (k === 4 ? null : [k === 5 ? SLABS : h.wall, 1]));
  // Ten steps and a rail beside the hole
  const run = 0.37, wide = 1.25;
  for (let k = 0; k < 10; k++) block('stair', [X + WALL, Math.max(0, (k + 1) * 0.32 - 0.45), Z + CELL + 0.1 + k * run], [X + WALL + wide, (k + 1) * 0.32, Z + CELL + 0.1 + (k + 1) * run + (k === 9 ? 0.12 : 0)], (q) => [q === 5 ? PLANK : BOARD, IN * (q === 5 ? 1 : 0.8)]);
  block('wood', [X + CELL - 0.02, UP, Z + CELL], [X + CELL + 0.05, UP + 0.95, Z + CELL * 3 - 0.3], BOARD); block('wood', [X + WALL, UP, Z + CELL - 0.06], [X + CELL, UP + 0.95, Z + CELL + 0.01], BOARD);
  // An inner wall on both floors with a way through, where the house is wide enough
  if (h.w > 4) for (const y of [0, UP]) { const x = X + 3 * CELL, gap = Math.floor(rnd(y + 5) * (h.h - 2)) + 1; for (let j = 0; j < h.h; j++) { if (j === gap) continue; const z0 = Z + Math.max(WALL, j * CELL), z1 = Z + Math.min(D - WALL, (j + 1) * CELL), high = (y || 0) + UP - SLAB; for (const [a, b] of [[y, y + 1.45], [y + 1.45, high]]) block('wall', [x - 0.07, a, z0], [x + 0.07, b, z1], WHITE); } }
  // Furniture stands along the walls and in the corners, away from doors and stairs. A quarter turn to the left looks west
  const E = X + W - WALL - 0.04, N0 = Z + WALL + 0.04, S0 = Z + D - WALL - 0.04, SOUTH = 0, NORTH = Math.PI, WEST = -Math.PI / 2, zMid = Z + D / 2, xIn = X + (h.w > 4 ? 4.6 : 3) * CELL - 1, pick = <A>(n: number, ...of: A[]) => of[Math.floor(rnd(n) * of.length)];
  /** Puts a scan somewhere. `turn` is a quarter turn or anything between, then only its middle stops people. */
  const set = (name: string, x: number, y: number, z: number, turn: number, k = 1, tone: Tone = {}, hp = 70) => { const [w, high, d] = PIECES[name].size, c = Math.abs(Math.cos(turn)), q = Math.abs(Math.sin(turn)), a = (w * c + d * q) * k / 2, b = (w * q + d * c) * k / 2; out.push({ what: 'wood', lo: [x - a, y, z - b], hi: [x + a, y + high * k, z + b], hp, g: null, more: [[part(S, name, { light: IN * 1.15, ...tone }), m4(x, y, z, turn, [k, k, k])]] }); };
  /** With its back to a wall: `side` is where that wall lies. */
  const back = (name: string, side: 'east' | 'south' | 'north', t: number, y: number, k = 1, tone: Tone = {}) => { const d = PIECES[name].size[2] * k / 2; if (side === 'east') set(name, E - d, y, t, WEST, k, tone); else set(name, t, y, side === 'south' ? S0 - d : N0 + d, side === 'south' ? NORTH : SOUTH, k, tone); };
  const rug = (x: number, y: number, z: number, w: number, d: number, c: P3) => { const g = new Grid(S, 1e6).at(0, 0); for (const [k, m, up] of [[1, 0.55, 0.012], [0.88, 1, 0.017], [0.6, 0.7, 0.022]]) g.quad([[x - w * k, y + up, z + d * k], [x + w * k, y + up, z + d * k], [x + w * k, y + up, z - d * k], [x - w * k, y + up, z - d * k]], [0, 1, 0], [[-w, d], [w, d], [w, -d], [-w, -d]], { s: 'hessian_230', size: 0.6, c: c.map((v) => v * m) as P3 }, [IN, IN, IN, IN]); const q = g.raw(); return [[q, q], m4(0, 0, 0, 0)] as [[THREE.BufferGeometry, THREE.BufferGeometry], THREE.Matrix4]; };
  const RUGS: P3[] = [[1.5, 0.4, 0.3], [0.45, 0.65, 0.95], [1.3, 0.9, 0.5], [0.5, 0.8, 0.55]];
  // Kitchen and living room below
  const round = zMid + 0.2, long_ = rnd(20) < 0.5; set(long_ ? 'table' : 'dining', xIn, 0, round, 0, long_ ? 0.78 : 0.8); set('chair', xIn - 0.35, 0, round - 0.78, 0.15, 0.92); set('chair', xIn + 0.35, 0, round + 0.8, NORTH + 0.2, 0.92);
  back('stove', 'east', N0 + 0.3, 0); back('cabinet', 'east', N0 + 1.2, 0, 1); back(pick(21, 'hutch', 'shelf'), 'east', S0 - 0.75, 0, 0.98);
  if (h.h > 4) back(pick(22, 'sofa', 'couch'), 'east', zMid + 0.1, 0); if (h.w > 4) back('shelf', 'south', X + WALL + 0.95, 0, 0.95);
  out[first].more = [rug(xIn, 0.02, round, 1.5, 1.1, pick(23, ...RUGS)), ...(h.h > 4 ? [rug(E - 1.3, 0.02, zMid + 0.1, 0.55, 0.9, pick(24, ...RUGS))] : [])];
  // Bedrooms above
  back(pick(25, 'bed', 'bed', 'cot'), 'east', N0 + 0.8, UP); back('stand', 'east', N0 + 1.9, UP); if (h.h > 4) { back(pick(26, 'cot', 'daybed'), 'east', S0 - 0.75, UP); back('hutch', 'east', zMid + 0.3, UP, 0.97); } else back('cabinet', 'east', S0 - 0.8, UP);
  back('cabinet', 'south', X + WALL + 0.7, UP, 0.9);
  if (h.w > 4) { back('sofa', 'south', X + 2.2 * CELL, UP); back('stand', 'north', X + 2.1 * CELL, UP); const [, high] = PIECES.stand.size; set('tv', X + 2.1 * CELL, UP + high, N0 + 0.24, SOUTH); }
  if (h.w > 5) { back('desk', 'north', X + W - 5 + 0.7, UP, 0.8); set('seat', X + W - 5 + 0.7, UP, N0 + 1.05, NORTH + 0.3); }
  // The planks below are nothing one could touch
  out[first].hi = [...out[first].hi]; out[first].hi[1] = 0;
  return out;
}
