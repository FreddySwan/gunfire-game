// The New Year map: a small square at night with a big tree, a market and lit windows. Only the Unity game has it.
// Everything that people can turn into in the hunt stands here many times, see DECOYS.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, GameMap, WALL, type Cell, type Prop, type Rect } from '../../src/sim/map.ts';
import { Soup, type Grid, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import type { House, Thing } from '../../src/client/town.ts';
import { LEAVES, lump, put, rnd, twigs } from './fields.ts';

/** Cells across and down. One half is planned, the other one is the same, turned around the middle. */
const W = 50, H = 54;
const turn = ([x, y, w, h]: Rect): Rect => [W - x - w, H - y - h, w, h], both = (list: Rect[]) => list.flatMap((q) => [q, turn(q)]), spot = ([x, y]: Cell): Cell => [W - 1 - x, H - 1 - y], twice = (list: Cell[]) => list.flatMap((q) => [q, spot(q)]);

const TREE: Rect = [23, 25, 4, 4];
const HOUSES = both([[7, 7, 5, 5], [15, 7, 6, 4], [24, 7, 5, 5], [32, 7, 4, 4], [39, 7, 5, 6], [7, 15, 4, 6], [39, 16, 4, 5]]), MIDDLE: Rect[] = [[7, 24, 3, 6], [40, 24, 3, 6]];
const RINKS = both([[28, 16, 8, 5]]), POINTS: Cell[] = [[17, 18], [30, 27], [32, 35]], SPAWN: Cell[] = [[14, 49], [17, 49], [20, 49], [23, 49], [26, 49], [29, 49], [32, 49], [35, 49]];
const AMMO = twice([[4, 23], [22, 13], [37, 22], [13, 13], [46, 13]]), CRATES = twice([[13, 23], [21, 21], [30, 13], [4, 13], [46, 20], [37, 4]]);
/** Stalls are as high as a man can not see over, trees in tubs a little lower, the rest is good to crouch behind. */
const PROPS: Partial<Record<Prop, Cell[]>> = {
  vat: twice([[14, 15], [16, 15], [20, 15], [12, 20], [12, 22], [26, 14], [37, 19], [4, 18]]),
  tall: twice([[18, 23], [22, 18], [26, 22], [4, 9], [13, 5], [22, 5], [30, 5], [46, 9], [36, 14], [5, 29]]),
  crate: twice([[15, 19], [24, 20], [37, 25], [12, 26], [31, 14], [9, 13], [45, 15], [4, 5], [40, 4], [21, 24], [27, 4]]),
  counter: twice([[27, 18], [27, 19], [20, 20], [16, 25], [34, 22], [5, 21], [44, 23], [18, 4], [34, 12]]),
};
/** What people can turn into: name, radius, height and model. */
export const DECOYS: [string, number, number, string][] = [['Red gift', 0.5, 0.8, 'gift0'], ['Tall gift', 0.45, 1.15, 'gift1'], ['Snowman', 0.5, 1.7, 'snowman0'], ['Candy cane', 0.3, 1.75, 'cane0'], ['Little fir', 0.65, 1.95, 'fir0'], ['Barrel', 0.45, 1.05, 'keg0'], ['Lantern', 0.28, 1.35, 'lantern0'], ['Sack of presents', 0.5, 1.15, 'sack0'], ['Firewood', 0.6, 0.75, 'logs0'], ['Nutcracker', 0.32, 1.6, 'soldier0']];

const map = new GameMap({ id: 'yule', name: 'New Year Square', blurb: 'Small square with a New Year tree, three points', size: [W, H], open: [[3, 3, W - 6, H - 6]], blocks: [TREE, ...HOUSES, ...MIDDLE], ice: RINKS, props: PROPS, points: POINTS, spawns: [SPAWN, SPAWN.map(spot)], crates: CRATES, ammo: AMMO });
const free = (x: number, y: number) => x > 2 && y > 2 && x < W - 3 && y < H - 3 && !map.heights[y * W + x];
for (const [x, y] of [...POINTS, ...SPAWN, ...SPAWN.map(spot), ...AMMO, ...CRATES]) if (!free(x, y)) throw new Error(`yule: ${x}, ${y} is not free`);
/** Places all over the map that bots know the way to. */
const POSTS = ([[4, 4], [13, 9], [22, 9], [30, 9], [37, 9], [46, 4], [13, 13], [20, 13], [29, 13], [37, 15], [45, 18], [5, 14], [4, 27], [12, 18], [17, 21], [24, 17], [37, 23], [21, 27], [12, 28]] as Cell[]).flatMap((q) => [q, spot(q)]).filter(([x, y]) => free(x, y));

/** Kind, x, y, z and turn of everything that somebody could be. Each kind stands about equally often, mostly along walls and beside other things. */
const ITEMS: number[][] = []; {
  const taken = [...POINTS, ...SPAWN, ...SPAWN.map(spot), ...AMMO, ...CRATES].map(([x, y]) => [(x + 0.5) * CELL, (y + 0.5) * CELL]);
  for (let n = 0; n < 6000 && ITEMS.length < 150; n++) {
    const x = Math.floor(3 + rnd(n) * (W - 6)), y = Math.floor(3 + rnd(n + 0.31) * (H - 6)); if (!free(x, y) || map.ground[y * W + x] === 1) continue;
    const sides = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([a, b]) => !free(x + a, y + b)); if (!sides.length && rnd(n + 0.77) < 0.8) continue;
    // Close to whatever it stands beside, so that streets stay wide enough
    const [a, b] = sides[Math.floor(rnd(n + 0.13) * sides.length)] ?? [0, 0], shift = (d: number, k: number) => (d ? d * 0.38 : (rnd(n + k) - 0.5) * 1.2), kind = ITEMS.length % DECOYS.length;
    const px = (x + 0.5) * CELL + shift(a, 0.41), pz = (y + 0.5) * CELL + shift(b, 0.59); if (taken.some(([i, j]) => Math.hypot(i - px, j - pz) < 1.7)) continue;
    taken.push([px, pz]); ITEMS.push([kind, +px.toFixed(2), 0, +pz.toFixed(2), +(rnd(n + 0.93) * 6.283).toFixed(2)]);
  }
}

// --- Shapes -----------------------------------------------------------------------------------------
const P = (r: number, g: number, b: number, more: Partial<Look> = {}): Look => ({ s: 'plain', c: [r, g, b], ...more });
const RED = P(0.55, 0.03, 0.035), GREEN = P(0.03, 0.24, 0.09), GOLD = P(0.85, 0.5, 0.1), WHITE = P(0.8, 0.84, 0.9), BLUE = P(0.05, 0.14, 0.42), BLACK = P(0.02, 0.02, 0.025), WOOD: Look = { s: 'weathered_planks', size: 1.6, c: [1.5, 1.2, 0.9] }, DARK: Look = { s: 'weathered_planks', size: 1.3, c: [0.95, 0.68, 0.45] };
const LAMPS: P3[] = [[1, 0.5, 0.12], [1, 0.08, 0.05], [0.1, 0.75, 0.2], [0.12, 0.35, 1], [1, 0.72, 0.3]], lamp = (n: number): Look => P(...LAMPS[n % LAMPS.length], { glow: 0.34 }), WARM = P(1, 0.55, 0.18, { glow: 0.34 });
const ball = (to: Soup, r: number, x: number, y: number, z: number, look: Look, fine: boolean, seg = 10) => put(to, new THREE.SphereGeometry(r, fine ? seg : 6, fine ? Math.ceil(seg * 0.7) : 4).translate(x, y, z), look);
const round = (to: Soup, r0: number, r1: number, h: number, y: number, look: Look, seg = 12, x = 0, z = 0) => put(to, new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y + h / 2, z), look);
/** Branches in skirts around a stem, from `y0` to `y0 + h`. */
function fir(to: Soup, fine: boolean, h: number, wide: number, y0: number, rows: number, tint: Look) {
  for (let q = 0; q < rows; q++) {
    const t = q / rows, r = wide * (1 - t * 0.86), high = (h / rows) * 1.75, y = y0 + h * t, cone = new THREE.ConeGeometry(r, high, fine ? 18 : 9, 1, true), p = cone.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), m = 1 + 0.12 * Math.sin(a * 7 + q * 2); p.setXYZ(i, p.getX(i) * m, p.getY(i) + 0.07 * high * Math.sin(a * 7 + q), p.getZ(i) * m); }
    cone.computeVertexNormals(); put(to, cone.translate(0, y + high / 2, 0), tint, (v) => 0.55 + 0.45 * Math.min(1, Math.max(0, (v - y) / high)));
  }
}
const NEEDLES: Look = { ...LEAVES, c: [0.5, 0.78, 0.55] };
function gift(to: Soup, w: number, h: number, look: Look, band: Look, x = 0, y = 0, z = 0, way = 0) {
  to.box([x, y, z], w, h, w, way, look); to.box([x, y, z], w * 1.02, h * 1.01, w * 0.16, way, band); to.box([x, y, z], w * 0.16, h * 1.01, w * 1.02, way, band); to.box([x, y + h * 0.78, z], w * 1.07, h * 0.24, w * 1.07, way, look);
  for (const a of [0.6, 2.2, 3.9, 5.3]) to.bar([x, y + h, z], [x + Math.cos(a) * w * 0.27, y + h + w * 0.2, z + Math.sin(a) * w * 0.27], w * 0.055, band, 5);
}
/** String of lamps between two places, hanging through by `sag`. */
function garland(S: (x: number, z: number) => Soup, a: P3, b: P3, sag: number, step: number, from: number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t], n = Math.max(3, Math.round(L / 2.2));
  for (let k = 0; k < n; k++) { const p = at(k / n); S(p[0], p[2]).bar(p, at((k + 1) / n), 0.014, BLACK, 3); }
  for (let k = 1; k < L / step; k++) { const p = at((k * step) / L); S(p[0], p[2]).box([p[0], p[1] - 0.17, p[2]], 0.11, 0.15, 0.11, 0.5, lamp(k + from)); }
}

function shapes(S: Surfaces): Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]> {
  const all = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>(), make = (id: string, f: (to: Soup, fine: boolean) => void) => all.set(id, [true, false].map((fine) => { const s = new Soup(S); f(s, fine); return mergeVertices(s.raw()); }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
  // The tree in the middle of the square, with lamps along a spiral and a star on top
  make('tree', (to, fine) => {
    round(to, 3.9, 3.7, 0.7, 0, DARK, fine ? 24 : 12); round(to, 0.45, 0.4, 2.6, 0.5, { s: 'straw', size: 1.1, c: [0.5, 0.42, 0.36] }, 10); fir(to, fine, 13.4, 4.1, 1.7, 8, NEEDLES); if (fine) twigs(to, 90, 3, 5.4, 3, 6.6, 5, NEEDLES);
    const edge = (t: number) => 4.05 * (1 - t * 0.86) + 0.12, many = 190;
    for (let k = 0; k < many; k++) { const t = 1 - Math.pow(1 - k / many, 0.62), a = k * 0.42, r = edge(t) * 0.94, y = 2.1 + t * 13; to.box([Math.cos(a) * r, y, Math.sin(a) * r], 0.17, 0.2, 0.17, a, lamp(k)); }
    for (let k = 0; k < 64; k++) { const t = 1 - Math.pow(1 - rnd(k + 0.2), 0.62), a = k * 2.4, r = edge(t) * 0.97; ball(to, 0.24 + rnd(k) * 0.1, Math.cos(a) * r, 1.95 + t * 12.6, Math.sin(a) * r, [RED, GOLD, BLUE, WHITE][k % 4], fine, 8); }
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + Math.PI / 2, tip: P3 = [Math.cos(a) * 1.05, 16.1 + Math.sin(a) * 1.05, 0]; to.bar([0, 16.1, 0], tip, 0.14, P(1, 0.62, 0.12, { glow: 0.67 }), 4); }
    for (let k = 0; k < 18; k++) { const a = k * 0.349, w = 0.6 + rnd(k) * 0.6; gift(to, w, w * (0.7 + rnd(k + 0.5) * 0.6), [RED, GREEN, BLUE, WHITE][k % 4], [GOLD, RED, WHITE][k % 3], Math.cos(a) * 3.1, 0.7, Math.sin(a) * 3.1, a); }
  });
  for (let k = 0; k < 3; k++) {
    // A stall of the market
    make(`stall${k}`, (to, fine) => {
      const roof = [RED, GREEN, BLUE][k]; to.box([0, 0, 0], 1.84, 1, 1.84, 0, WOOD); to.box([0, 1, 0], 1.98, 0.07, 1.98, 0, DARK); for (const x of [-0.86, 0.86]) for (const z of [-0.86, 0.86]) to.box([x, 1, z], 0.1, 1.5, 0.1, 0, DARK);
      to.box([0, 1.07, 0], 1.5, 1.4, 0.06, k * 1.571, WOOD);
      for (let n = 0; n < 4; n++) { const a = (n * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), Q = (x: number, y: number, z: number): P3 => [x * c + z * s, y, -x * s + z * c]; for (let i = 0; i < 6; i++) { const u = (i / 6) * 2 - 1, v = ((i + 1) / 6) * 2 - 1; to.quad([Q(u * 1.12, 2.42, 1.12), Q(v * 1.12, 2.42, 1.12), Q(v * 0.1, 3.2, 0.1), Q(u * 0.1, 3.2, 0.1)], [s * 0.57, 0.6, c * 0.57], [[0, 0], [1, 0], [1, 1], [0, 1]], i % 2 ? WHITE : roof); to.quad([Q(u * 1.12, 2.24, 1.12), Q(v * 1.12, 2.24, 1.12), Q(v * 1.12, 2.42, 1.12), Q(u * 1.12, 2.42, 1.12)], [s, 0, c], [[0, 0], [1, 0], [1, 1], [0, 1]], i % 2 ? WHITE : roof); } if (fine) for (let i = 0; i < 5; i++) to.box(Q(-0.9 + i * 0.45, 2.13, 1.06), 0.08, 0.1, 0.08, 0.6, lamp(i + n)); }
      if (fine) for (let n = 0; n < 8; n++) { const a = n * 0.785 + 0.3; if (n % 2) ball(to, 0.13, Math.cos(a) * 0.72, 1.2, Math.sin(a) * 0.72, [RED, GOLD, GREEN][n % 3], true, 8); else gift(to, 0.26, 0.22, [BLUE, RED][n % 2], GOLD, Math.cos(a) * 0.72, 1.07, Math.sin(a) * 0.72, a); }
    });
    make(`potted${k}`, (to, fine) => { to.box([0, 0, 0], 1.3, 0.62, 1.3, 0, DARK); to.box([0, 0.52, 0], 1.4, 0.1, 1.4, 0, WOOD); fir(to, fine, 1.75 + k * 0.1, 0.95, 0.6, 4, NEEDLES); for (let n = 0; n < 16; n++) { const t = n / 16, a = n * 1.1 + k, r = 0.92 * (1 - t * 0.8); to.box([Math.cos(a) * r, 0.75 + t * 1.6, Math.sin(a) * r], 0.08, 0.1, 0.08, a, lamp(n + k)); } });
    make(`parcel${k}`, (to) => gift(to, 1.55, 1.08, [RED, BLUE, GREEN][k], [GOLD, WHITE, RED][k], 0, 0, 0, 0.05));
    // Snow that was pushed together
    make(`drift${k}`, (to, fine) => put(to, lump(1.05, 0.72, 1.05, 0, 0.42, 0, k * 11 + 1, fine ? 13 : 8, fine ? 8 : 5, 0.07, 0.5), WHITE));
    make(`far${k}`, (to, fine) => fir(to, fine, 6.6 + k, 1.9, 0.5, 5, NEEDLES));
  }
  make('gift0', (to) => gift(to, 0.84, 0.66, RED, GOLD)); make('gift1', (to) => gift(to, 0.68, 0.98, GREEN, RED));
  make('snowman0', (to, fine) => {
    ball(to, 0.46, 0, 0.38, 0, WHITE, fine, 14); ball(to, 0.33, 0, 0.94, 0, WHITE, fine, 12); ball(to, 0.23, 0, 1.36, 0, WHITE, fine, 12); to.bar([0, 1.36, 0.2], [0, 1.33, 0.48], 0.03, P(0.9, 0.3, 0.03), 5); for (const x of [-0.08, 0.08]) to.box([x, 1.41, 0.2], 0.04, 0.04, 0.05, 0, BLACK); for (const y of [0.82, 0.96, 1.08]) to.box([0, y, 0.315], 0.05, 0.05, 0.05, 0, BLACK);
    round(to, 0.25, 0.25, 0.1, 1.14, RED, 12); round(to, 0.27, 0.27, 0.03, 1.52, BLACK, 12); round(to, 0.17, 0.18, 0.24, 1.53, BLACK, 12); for (const e of [-1, 1]) to.bar([e * 0.28, 1, 0], [e * 0.66, 1.26, 0.1], 0.018, DARK, 4);
  });
  make('cane0', (to, fine) => { round(to, 0.27, 0.22, 0.1, 0, WHITE, 10); const at = (t: number): P3 => (t < 0.68 ? [0, 0.08 + t * 2.05, 0] : (() => { const a = ((t - 0.68) / 0.32) * Math.PI * 1.1; return [0.22 - Math.cos(a) * 0.22, 1.474 + Math.sin(a) * 0.24, 0] as P3; })()), n = 18; for (let k = 0; k < n; k++) to.bar(at(k / n), at((k + 1.05) / n), 0.075, k % 2 ? WHITE : RED, fine ? 9 : 5); });
  make('fir0', (to, fine) => { round(to, 0.26, 0.32, 0.34, 0, RED, 10); fir(to, fine, 1.45, 0.66, 0.32, 4, NEEDLES); for (let n = 0; n < 14; n++) { const t = n / 14, a = n * 1.15, r = 0.63 * (1 - t * 0.82); to.box([Math.cos(a) * r, 0.44 + t * 1.3, Math.sin(a) * r], 0.055, 0.07, 0.055, a, lamp(n)); } });
  make('keg0', (to, fine) => { const seg = fine ? 14 : 8; round(to, 0.36, 0.43, 0.5, 0, WOOD, seg); round(to, 0.43, 0.36, 0.5, 0.5, WOOD, seg); for (const [y, r] of [[0.12, 0.4], [0.47, 0.445], [0.82, 0.4]]) round(to, r, r, 0.06, y, P(0.16, 0.15, 0.15), seg); });
  make('lantern0', (to) => { to.box([0, 0, 0], 0.46, 0.08, 0.46, 0, BLACK); to.box([0, 0.08, 0], 0.09, 0.72, 0.09, 0, BLACK); to.box([0, 0.78, 0], 0.36, 0.05, 0.36, 0, BLACK); to.box([0, 0.83, 0], 0.26, 0.32, 0.26, 0, WARM); for (const x of [-0.15, 0.15]) for (const z of [-0.15, 0.15]) to.box([x, 0.83, z], 0.03, 0.32, 0.03, 0, BLACK); to.box([0, 1.15, 0], 0.4, 0.05, 0.4, 0, BLACK); to.box([0, 1.2, 0], 0.2, 0.09, 0.2, 0, BLACK); });
  make('sack0', (to, fine) => { put(to, lump(0.5, 0.5, 0.46, 0, 0.42, 0, 4, fine ? 12 : 7, fine ? 8 : 5, 0.05, 0.25), RED); round(to, 0.27, 0.2, 0.12, 0.78, GOLD, 10); round(to, 0.2, 0.33, 0.2, 0.88, RED, 10); gift(to, 0.24, 0.22, GREEN, GOLD, 0.08, 0.96, 0.04, 0.4); ball(to, 0.1, -0.14, 1.08, -0.05, GOLD, fine, 8); });
  make('logs0', (to, fine) => { for (const [x, y] of [[-0.32, 0.14], [0, 0.14], [0.32, 0.14], [-0.16, 0.41], [0.16, 0.41], [0, 0.66]]) { to.bar([x, y, -0.5], [x, y, 0.5], 0.155, DARK, fine ? 8 : 5); for (const e of [-1, 1]) put(to, new THREE.CircleGeometry(0.15, 8).rotateY(e > 0 ? 0 : Math.PI).translate(x, y, e * 0.5), P(0.6, 0.42, 0.22)); } });
  make('soldier0', (to) => { round(to, 0.3, 0.28, 0.1, 0, GREEN, 10); for (const e of [-1, 1]) { round(to, 0.09, 0.08, 0.5, 0.1, BLUE, 8, e * 0.11); round(to, 0.055, 0.05, 0.5, 0.68, RED, 7, e * 0.27); } round(to, 0.19, 0.22, 0.56, 0.58, RED, 12); round(to, 0.21, 0.21, 0.06, 0.66, GOLD, 12); for (const y of [0.8, 0.92, 1.04]) to.box([0, y, 0.2], 0.05, 0.05, 0.05, 0, GOLD); round(to, 0.15, 0.15, 0.22, 1.14, P(0.72, 0.42, 0.26), 12); to.box([0, 1.13, 0.13], 0.16, 0.09, 0.06, 0, WHITE); for (const x of [-0.06, 0.06]) to.box([x, 1.27, 0.14], 0.035, 0.04, 0.03, 0, BLACK); round(to, 0.16, 0.19, 0.24, 1.35, BLACK, 12); to.box([0, 1.42, 0.17], 0.08, 0.1, 0.04, 0, GOLD); });
  return all;
}

const wild = (h: House) => h.x >= TREE[0] && h.x < TREE[0] + TREE[2] && h.y >= TREE[1] && h.y < TREE[1] + TREE[3];
const modelFor = (prop: Prop, _x: number, _y: number, v: number) => ({ vat: `stall${v}`, tall: `potted${v}`, crate: `parcel${v}`, counter: `drift${v}`, barrel: 'keg0', ride: 'keg0' })[prop];
const grow = (map: GameMap, big: Grid, things: (Thing & { big?: boolean })[]) => {
  things.push({ model: 'tree', x: W * CELL / 2, y: 0, z: H * CELL / 2, turn: 0, big: true });
  for (const [k, x, y, z, way] of ITEMS) things.push({ model: DECOYS[k][3], x, y, z, turn: way, big: true });
  const S = (x: number, z: number) => big.at(x, z), solid = (i: number, j: number) => map.heights[j * W + i] === WALL, cx = W * CELL / 2, cz = H * CELL / 2;
  // Strings of lamps from the tree to the houses, and across the streets
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39; let d = 6; while (d < 40 && !solid(Math.floor((cx + Math.cos(a) * d) / CELL), Math.floor((cz + Math.sin(a) * d) / CELL))) d += 0.5; garland(S, [cx + Math.cos(a) * 2.6, 6.4, cz + Math.sin(a) * 2.6], [cx + Math.cos(a) * d, 4.2, cz + Math.sin(a) * d], 0.6, 0.9, k); }
  for (let j = 4; j < H - 4; j += 3) for (let i = 2; i < W - 3; i++) if (solid(i, j) && !solid(i + 1, j)) { let n = 1; while (!solid(i + n, j)) n++; if (n > 2 && n < 9) garland(S, [(i + 1) * CELL, 3.9, (j + 0.5) * CELL], [(i + n) * CELL, 3.9, (j + 0.5) * CELL], 0.35, 0.8, j); i += n - 1; }
  for (let i = 5; i < W - 4; i += 4) for (let j = 2; j < H - 3; j++) if (solid(i, j) && !solid(i, j + 1)) { let n = 1; while (!solid(i, j + n)) n++; if (n > 2 && n < 9) garland(S, [(i + 0.5) * CELL, 3.9, (j + 1) * CELL], [(i + 0.5) * CELL, 3.9, (j + n) * CELL], 0.35, 0.8, i); j += n - 1; }
  // A forest behind the houses
  for (let k = 0; k < 70; k++) { const a = rnd(k) * 6.283, d = 1.05 + rnd(k + 0.4) * 0.35, x = cx + Math.cos(a) * W * CELL * 0.72 * d, z = cz + Math.sin(a) * H * CELL * 0.72 * d; if (x > -3 && z > -3 && x < W * CELL + 3 && z < H * CELL + 3) continue; things.push({ model: `far${k % 3}`, x, y: -0.2, z, turn: k, size: 1 + rnd(k + 0.8) * 0.5, big: true }); }
};
/** Trodden snow in the streets and slabs around the tree. */
const paint = (ground: Uint8Array, X: number, Z: number) => {
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const o = (j * X + i) * 4, x = ((i + 0.5) / X) * W, y = ((j + 0.5) / Z) * H, d = Math.hypot(x - W / 2, y - H / 2) + Math.sin(x * 2 + y) * 0.2; ground[o + 1] = Math.max(ground[o + 1], 255 * Math.max(0, Math.min(1, (5.2 - d) * 2)) * (0.75 + 0.25 * Math.sin(x * 3) * Math.sin(y * 3))); }
};
const T = (s: string, size: number, k = 1, c: P3 = [1, 1, 1]): Look => ({ s, size, c: c.map((v) => v * k) as P3 });
const themeOf = (old: { style: Record<string, unknown> }) => ({
  kind: 'snow', photo: 'bazaar', floor: { base: ['snow_02', 2.4, 1.6], dirt: ['asphalt_snow', 2.2, 1.4], slab: ['concrete_pavement', 1.8, 1], wet: 0, snow: true },
  style: { ...old.style, walls: [T('plastered_wall_04', 3.2, 1.1, [1.2, 0.95, 0.7]), T('factory_brick', 1.7, 1.1), T('weathered_planks', 2.2, 1.9, [1.1, 0.85, 0.65]), T('plastered_wall_04', 3.2, 1.05, [0.7, 0.9, 1.05]), T('red_brick_plaster_patch_02', 1.7, 1)], trim: T('weathered_planks', 2.2, 1.7), roof: T('snow_02', 2.4, 1.2), paints: [[0.5, 0.12, 0.1], [0.14, 0.34, 0.22], [0.16, 0.24, 0.4]], frame: [0.7, 0.68, 0.64], tall: 0.5, lit: 0.9, halls: 0, boxes: undefined, snow: true },
  sun: [152, 40, '#9fb4e8', 0.9], sky: 0.16, fog: '#1b2233', haze: [30, 300], land: ['snow_02', [0.9, 0.95, 1.05]], hills: [40, true],
});
export const yule = { map, lanes: map.ground, cars: [], racks: [], wild, modelFor, grow, paint, themeOf, shapes, posts: POSTS.map(([x, y]) => y * W + x), items: ITEMS, dim: 0.42, bright: 3, firm: true };
