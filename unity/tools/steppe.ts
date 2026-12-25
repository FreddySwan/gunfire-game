// The open map: steppe with a village, a farm on each side, depots, belts of trees and roads for vehicles. Only the Unity game has it.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, GameMap, WALL, type Cell, type MapDef, type Prop, type Rect } from '../../src/sim/map.ts';
import { Soup, type Grid, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import type { House, Thing } from '../../src/client/town.ts';

/** Cells along one side, and how many of them the bank of earth around the map takes. */
const N = 150, EDGE = 3;
/** The south-western half is planned, and the other one is the same, turned around the middle. */
const turn = ([x, y, w, h]: Rect): Rect => [N - x - w, N - y - h, w, h], both = (list: Rect[]) => list.flatMap((q) => [q, turn(q)]), spot = ([x, y]: Cell): Cell => [N - 1 - x, N - 1 - y], twice = (list: Cell[]) => list.flatMap((q) => [q, spot(q)]);

/** Rows of trees that nobody gets through or sees through. */
const BELTS = both([[18, 96, 2, 16], [10, 72, 16, 2], [46, 60, 2, 18], [44, 92, 10, 2], [84, 118, 16, 2], [70, 98, 2, 11], [60, 128, 18, 2], [100, 130, 14, 2], [28, 34, 2, 7], [6, 60, 2, 10]]);
const HOUSES = both([
  // Village in the middle
  [64, 88, 6, 5], [72, 82, 5, 6], [63, 70, 5, 6], [56, 78, 4, 6], [72, 92, 6, 4],
  // Farm, base, and houses on their own
  [36, 126, 7, 5], [33, 106, 6, 5], [6, 137, 10, 6], [6, 116, 6, 5], [30, 92, 4, 4], [112, 118, 5, 4], [60, 50, 4, 4],
  // Depot with containers
  [20, 44, 6, 2], [20, 48, 6, 2], [36, 56, 2, 6], [24, 58, 6, 2], [36, 40, 6, 3], [15, 53, 5, 6],
]);
/** Asphalt from base to base, and dirt roads around. Cells. */
const half: Cell[] = [[20, 130], [34, 121], [48, 116], [60, 100], [61, 86], [74.5, 74.5]], across = (q: Cell[]): Cell[] => [...q, ...q.slice(0, -1).reverse().map(spot)];
const DIRT_HALF: Cell[][] = [[[48, 116], [38, 90], [35, 82], [30, 50]], [[30, 50], [62, 38], [101, 33]], [[12, 124], [20, 130], [24, 142]], [[61, 86], [40, 84], [35, 82]]];
const ROADS: { way: Cell[]; wide: number; hard: boolean }[] = [{ way: across(half), wide: 3.6, hard: true }, ...DIRT_HALF.flatMap((q) => [q, q.map(spot)]).map((way) => ({ way, wide: 2.4, hard: false }))];
const toRoad = (x: number, y: number, hard: boolean) => Math.min(...ROADS.filter((r) => r.hard === hard).flatMap(({ way, wide }) => way.slice(1).map((b, k) => { const a = way[k], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) - wide / 2; })));

const POINTS: Cell[] = [[48, 116], [30, 50], [75, 75], [119, 99], [101, 33]], SPAWN: Cell[] = [[10, 126], [13, 126], [10, 129], [13, 129], [10, 132], [13, 132], [16, 126], [16, 123]];
/** Vehicles: which one, the cell, and where it looks. The number is its place in the list of the game: transport, machine gun, IFV, tank. */
const PARKED: [number, Cell][] = [[0, [21, 126]], [1, [20, 131]], [2, [21, 136]], [3, [27, 137]]], LONE: [number, Cell][] = [[1, [34, 54]]];
export const CARS = [...PARKED, ...LONE].flatMap(([kind, at], k) => [[kind, at, -Math.PI / 4, k < PARKED.length ? 0 : -1], [kind, spot(at), (3 * Math.PI) / 4, k < PARKED.length ? 1 : -1]] as [number, Cell, number, number][])
  .map(([kind, [x, y], yaw, side]) => [kind, (x + 0.5) * CELL, (y + 0.5) * CELL, +yaw.toFixed(3), side]);
/** Where launchers for missiles wait. */
const TUBES: Cell[] = twice([[46, 119], [33, 47], [70, 80], [17, 121], [40, 72], [80, 112], [62, 60]]);
export const RACKS = TUBES.map(([x, y]) => [(x + 0.5) * CELL, (y + 0.5) * CELL]);

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Tanks for fuel stand at the depots. Everywhere else the same cells hold rocks. */
const VATS = twice([[54, 110], [56, 110], [54, 108], [56, 108], [40, 52], [40, 54], [22, 52]]);
/** Bales, rocks and barrels, wherever nothing else is planned. */
function scatter(): Partial<Record<Prop, Cell[]>> {
  const props: Partial<Record<Prop, Cell[]>> = { vat: [...VATS] }, taken = new Uint8Array(N * N), free = (x: number, y: number) => x > EDGE + 1 && y > EDGE + 1 && x < N - EDGE - 2 && y < N - EDGE - 2 && !taken[y * N + x];
  const block = ([x, y, w, h]: Rect, r: number) => { for (let j = y - r; j < y + h + r; j++) for (let i = x - r; i < x + w + r; i++) if (i >= 0 && j >= 0 && i < N && j < N) taken[j * N + i] = 1; };
  for (const q of [...BELTS, ...HOUSES]) block(q, 2); for (const [x, y] of [...POINTS, ...VATS, ...TUBES, ...AMMO, ...CRATES]) block([x, y, 1, 1], 2); for (const [x, y] of [...SPAWN, ...SPAWN.map(spot)]) block([x, y, 1, 1], 3); for (const c of CARS) block([Math.floor(c[1] / CELL), Math.floor(c[2] / CELL), 1, 1], 5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (toRoad(x + 0.5, y + 0.5, true) < 1.2 || toRoad(x + 0.5, y + 0.5, false) < 1) taken[y * N + x] = 1;
  const GROUPS: [Prop, number, number][][] = [[['counter', 0, 0], ['counter', 1, 0]], [['counter', 0, 0]], [['tall', 0, 0], ['crate', 1, 0]], [['crate', 0, 0], ['crate', 1, 0], ['tall', 0, 1]], [['vat', 0, 0], ['counter', 1, 0]], [['counter', 0, 0], ['counter', 0, 1], ['counter', 1, 1]], [['tall', 0, 0], ['tall', 1, 0]], [['crate', 0, 0]], [['counter', 0, 0], ['vat', 0, 1]], [['crate', 0, 0], ['crate', 0, 1]], [['barrel', 0, 0], ['crate', 1, 0]]];
  for (let n = 0, made = 0; n < 9000 && made < 215; n++) {
    const x = Math.floor(rnd(n) * N), y = Math.floor(rnd(n + 0.37) * N); if (x + y < N - 1) continue;
    const swap = rnd(n + 0.71) < 0.5, group = GROUPS[Math.floor(rnd(n + 0.53) * GROUPS.length)].map(([p, i, j]): [Prop, number, number] => (swap ? [p, x + j, y + i] : [p, x + i, y + j]));
    if (!group.every(([, i, j]) => free(i, j) && i + j > N + 1)) continue; made++;
    for (const [p, i, j] of group) for (const c of [[i, j] as Cell, spot([i, j])]) { (props[p] ??= []).push(c); block([c[0], c[1], 1, 1], 3); }
  }
  return props;
}
const AMMO: Cell[] = twice([[45, 113], [27, 52], [70, 72], [14, 135], [24, 84], [54, 136], [84, 124], [57, 108], [44, 44], [60, 66], [8, 100], [42, 98], [12, 62], [96, 142]]);
const CRATES: Cell[] = twice([[51, 119], [33, 50], [78, 72], [28, 88], [58, 94], [66, 110], [90, 114], [42, 66], [16, 42], [52, 44], [70, 60], [8, 84], [76, 134]]);
const PLAN: MapDef = { id: 'steppe', name: 'Wild Field', blurb: 'Open steppe with vehicles, five points', size: [N, N], open: [[EDGE, EDGE, N - 2 * EDGE, N - 2 * EDGE]], blocks: [...BELTS, ...HOUSES], props: scatter(), points: POINTS, spawns: [SPAWN, SPAWN.map(spot)], crates: CRATES, ammo: AMMO };
export const STEPPE = new GameMap(PLAN);

/** The look of the place, as in level.ts. Two maps can share the photo of a sky. */
export function themeOf(valley: Record<string, never>): never {
  const old = valley as unknown as { style: { walls: Look[] } & Record<string, unknown> };
  return { kind: 'fair', photo: 'fair', floor: { base: ['grass', 3.4, 1.15], dirt: ['dry_ground_rocks', 4, 1], slab: ['asphalt_02', 3.6, 1], wet: 0 },
    style: { ...old.style, walls: [{ s: 'rough_plaster_broken', size: 1.8, c: [1.2, 1.2, 1.2] }, { s: 'blue_plaster_weathered', size: 2.2, c: [1.1, 1.1, 1.1] }, { s: 'damaged_plaster', size: 2.2, c: [1.25, 1.12, 0.9] }, { s: 'mixed_brick_wall', size: 1.8, c: [1.35, 1.35, 1.35] }, { s: 'red_brick_plaster_patch_02', size: 1.7 }], roof: { s: 'worn_corrugated_iron', size: 1.8, c: [0.85, 0.75, 0.68] }, tall: 0.12, lit: 0, halls: 0.5 },
    sun: [128, 34, '#ffe2b4', 5.2], sky: 0.66, fog: '#d3cdb6', haze: [80, 620], land: ['grass', [1.1, 1.08, 1]], hills: [34, false] } as never;
}

// --- What grows and lies there ----------------------------------------------------------------------
const LEAVES: Look = { s: 'foliage', size: 1.5 }, BARK: Look = { s: 'straw', size: 1.1, c: [0.5, 0.45, 0.42] }, STONE: Look = { s: 'rock_face', size: 2.6, c: [1.15, 1.12, 1.05] }, STRAW: Look = { s: 'straw', size: 1.25, c: [1.05, 1, 0.92] };
const tone = (q: Look, r: number, g: number, b: number): Look => ({ ...q, c: [r, g, b] });
/** Lays a picture on a shape from the side that each triangle faces. `round` smooths the light. */
function put(to: Soup, g: THREE.BufferGeometry, look: Look, light: (y: number) => number = () => 1) {
  const q = g.index ? g.toNonIndexed() : g; q.computeBoundingBox(); const p = q.getAttribute('position'), n = q.getAttribute('normal'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.clone().sub(a).cross(c.clone().sub(a)), [x, y, z] = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)], uv: number[] = [];
    for (const v of [a, b, c]) uv.push(...(y > x && y > z ? [v.x, v.z] : x > z ? [v.z, -v.y] : [v.x, -v.y]));
    to.tris([a, b, c].flatMap((v) => v.toArray()), [0, 1, 2].flatMap((k) => [n.getX(i + k), n.getY(i + k), n.getZ(i + k)]), uv, look, light((a.y + b.y + c.y) / 3));
  }
}
/** A lump with bumps: a crown of leaves, or a stone when `edge` keeps it closer to a box. */
function lump(rx: number, ry: number, rz: number, x: number, y: number, z: number, seed: number, around: number, high: number, rough: number, edge = 0) {
  const g = new THREE.SphereGeometry(1, around, high), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + rough * (Math.sin(v.x * 5 + seed) * Math.cos(v.y * 4.3 + seed * 2.1) + 0.6 * Math.sin(v.z * 7.1 + seed * 1.3 + v.y * 3)), m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); v.multiplyScalar(k * (1 + edge * (1 / m - 1)));
    p.setXYZ(i, x + v.x * rx, Math.max(-0.05, y + v.y * ry), z + v.z * rz);
  }
  g.computeVertexNormals();
  // The seam of the ball would show as a dark line
  const n = g.getAttribute('normal'); for (let j = 0; j <= high; j++) { const a = j * (around + 1), b = a + around, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
/** Small twigs that stick out of a crown and break up its outline. */
function twigs(to: Soup, many: number, rx: number, ry: number, rz: number, y: number, seed: number, look: Look) {
  for (let k = 0; k < many; k++) {
    const a = rnd(seed + k) * 6.283, h = rnd(seed + k + 0.3) * 1.8 - 0.8, w = Math.sqrt(Math.max(0, 1 - h * h)), n = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w), at = new THREE.Vector3(n.x * rx, y + n.y * ry, n.z * rz), s = 0.32 + rnd(seed + k + 0.6) * 0.34, t = new THREE.Vector3(-n.z, 0.5 - rnd(k), n.x).normalize().multiplyScalar(s), u = n.clone().multiplyScalar(0.85).add(new THREE.Vector3(0, 0.55, 0)).multiplyScalar(s * 1.3), P = [at.clone().sub(t), at.clone().add(t), at.clone().add(u)], uv = [rnd(k), 0, rnd(k) + s * 2, 0, rnd(k) + s, s * 1.5];
    // Both sides of a leaf get the light of the crown
    for (const o of [[0, 1, 2], [0, 2, 1]]) to.tris(o.flatMap((i) => P[i].toArray()), o.flatMap(() => n.toArray()), o.flatMap((i) => [uv[i * 2], uv[i * 2 + 1]]), look);
  }
}
/** Trees, bushes, rocks, bales and tufts of grass: a fine shape and a rough one for each name. */
export function shapes(S: Surfaces): Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]> {
  const all = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>(), make = (id: string, f: (to: Soup, fine: boolean) => void) => all.set(id, [true, false].map((fine) => { const s = new Soup(S); f(s, fine); return s.empty ? s.raw() : mergeVertices(s.raw()); }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
  const under = (low: number, high: number) => (y: number) => 0.5 + 0.5 * Math.max(0, Math.min(1, (y - low) / (high - low)));
  for (let k = 0; k < 3; k++) {
    const g = tone(LEAVES, ...([[1.05, 1.1, 0.8], [1.25, 1.2, 0.72], [0.85, 1, 0.75]][k] as P3));
    // A poplar, tall and thin
    make(`poplar${k}`, (to, fine) => { const h = 8.6 + k * 0.9, r = 1.25 + k * 0.1; to.bar([0, 0, 0], [0, 2.4, 0], 0.17, BARK, fine ? 7 : 4, 0.8); put(to, lump(r, h * 0.44, r, 0, 1.3 + h * 0.44, 0, k * 3 + 1, fine ? 9 : 6, fine ? 9 : 5, 0.09), g, under(1, h * 0.7)); if (fine) twigs(to, 30, r, h * 0.44, r, 1.3 + h * 0.44, k * 91, g); });
    // A broad one with three crowns
    make(`oak${k}`, (to, fine) => { to.bar([0, 0, 0], [0.1, 3, 0], 0.24, BARK, fine ? 8 : 4, 0.8); for (const [x, y, z, r] of [[0, 4.9, 0, 2.2], [1.3, 4, 0.7, 1.55], [-1.1, 4.2, -0.9, 1.65]]) { put(to, lump(r, r * 0.8, r, x, y, z, x + k * 5 + 2, fine ? 10 : 6, fine ? 7 : 4, 0.1), g, under(2.6, 5.4)); } if (fine) twigs(to, 34, 2.5, 1.9, 2.5, 4.7, k * 57, g); });
    make(`bush${k}`, (to, fine) => { put(to, lump(1.5, 1.75, 1.5, 0, 1.45, 0, k * 7 + 3, fine ? 9 : 6, fine ? 6 : 4, 0.13), g, under(0, 2.4)); if (fine) twigs(to, 22, 1.5, 1.7, 1.5, 1.5, k * 33, g); });
    make(`stone${k}`, (to, fine) => put(to, lump(1.08, 0.68, 1.08, 0, 0.5, 0, k * 11 + 1, fine ? 12 : 7, fine ? 8 : 5, 0.09, 0.62), tone(STONE, 1.15 - k * 0.1, 1.1 - k * 0.1, 1), under(-0.3, 0.6)));
    make(`crag${k}`, (to, fine) => put(to, lump(1.12, 1.75, 1.12, 0, 1.55, 0, k * 13 + 4, fine ? 13 : 7, fine ? 10 : 6, 0.1, 0.55), tone(STONE, 1.1, 1.06 - k * 0.05, 1 - k * 0.05), under(-0.3, 1.4)));
  }
  const end = new THREE.CylinderGeometry(1, 1, 1, 18), bale = (to: Soup, fine: boolean, x: number, y: number, z: number, r: number, long: number, way: number) => { const g = fine ? end : new THREE.CylinderGeometry(1, 1, 1, 9); put(to, g.clone().scale(r, long, r).rotateZ(Math.PI / 2).rotateY(way).translate(x, y + r, z), STRAW, (h) => 0.6 + 0.4 * Math.min(1, h)); if (fine) for (const e of [-0.3, 0.3]) put(to, new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).scale(r * 1.008, 0.05, r * 1.008).rotateZ(Math.PI / 2).translate(e * long, 0, 0).rotateY(way).translate(x, y + r, z), tone(STRAW, 0.55, 0.5, 0.42)); };
  const square = (to: Soup, x: number, y: number, z: number, way: number, w = 1.92, h = 0.54, d = 0.92) => { to.box([x, y, z], w, h, d, way, STRAW, { dirt: 0.1, ao: y > 0.1 ? 1 : 0.85 }); for (const e of [-0.28, 0.28]) { const c = Math.cos(way), s = Math.sin(way); to.box([x + e * w * c, y - 0.004, z - e * w * s], 0.03, h + 0.008, d + 0.012, way, { s: 'plain', c: [0.2, 0.22, 0.3] }); } };
  make('hay0', (to, fine) => bale(to, fine, 0, 0, 0, 0.56, 1.75, 0.12)); make('hay1', (to) => { square(to, 0, 0, -0.47, 0.03); square(to, 0.05, 0, 0.47, -0.03); square(to, 0, 0.54, 0, 0.1); }); make('hay2', (to) => { square(to, -0.47, 0, 0, Math.PI / 2 + 0.04); square(to, 0.47, 0, 0.05, Math.PI / 2 - 0.04); square(to, 0, 0.54, 0.35, 0.1, 1.7); });
  make('stack0', (to, fine) => { bale(to, fine, 0, 0, -0.5, 0.55, 1.9, 0); bale(to, fine, 0, 0, 0.5, 0.55, 1.9, 0.05); bale(to, fine, 0, 0.98, 0, 0.56, 1.9, -0.04); }); make('stack1', (to) => { for (let y = 0; y < 4; y++) for (const e of [-0.47, 0.47]) { if (y % 2) square(to, e, y * 0.54, 0, Math.PI / 2 + e * 0.05); else square(to, 0, y * 0.54, e, e * 0.05); } }); make('stack2', (to) => { for (let y = 0; y < 4; y++) for (const e of [-0.47, 0.47]) if (y < 3 || e > 0) { if (y % 2) square(to, 0.03, y * 0.54, e, e * 0.08); else square(to, e, y * 0.54, 0, Math.PI / 2 + e * 0.06); } });
  make('chaff', (to) => { put(to, lump(1.05, 0.16, 1.05, 0, 0.02, 0, 3, 9, 4, 0.12), STRAW); put(to, lump(0.5, 0.3, 0.6, 0.4, 0.05, -0.3, 8, 7, 4, 0.12), STRAW); });
  for (let k = 0; k < 3; k++) make(`tuft${k}`, (to, fine) => { if (fine) for (let n = 0; n < 6; n++) { const a = n * 1.05 + k, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 0.3 + rnd(n + k * 9) * 0.32, w = 0.045, lean = 0.22; for (const s of [1, -1]) to.tris([x - Math.sin(a) * w * s, 0, z + Math.cos(a) * w * s, x + Math.sin(a) * w * s, 0, z - Math.cos(a) * w * s, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 0, 0.1, 0, 0.05, 0.3], tone(STRAW, 0.95 - k * 0.16, 1.02 - k * 0.05, 0.6)); } });
  return all;
}
/** Houses that stand where a belt of trees or the bank of earth is. */
export const wild = (h: House) => h.x < EDGE || h.y < EDGE || h.x >= N - EDGE || h.y >= N - EDGE || BELTS.some(([x, y, w, d]) => h.x >= x && h.x < x + w && h.y >= y && h.y < y + d);
/** The model for a prop that the other maps show as a crate or a tank. */
export const modelFor = (prop: Prop, x: number, y: number, v: number) => (prop === 'crate' ? `hay${v}` : prop === 'tall' ? `stack${v}` : prop === 'counter' ? `stone${v}` : prop === 'vat' && !VATS.some(([a, b]) => a === x && b === y) ? `crag${v}` : `${prop}${v}`);

/** Trees along the belts, tufts everywhere, a bank of earth around it all, and signs at the depots. */
export function grow(map: GameMap, big: Grid, things: (Thing & { big?: boolean })[]) {
  let n = 1; const r = () => rnd(n++ * 1.31);
  for (const [x, y, w, h] of BELTS) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = (s: number) => ({ x: (x + i + 0.5) * CELL + (r() - 0.5) * s, y: 0, z: (y + j + 0.5) * CELL + (r() - 0.5) * s, turn: r() * 6.283, big: true });
    things.push({ model: `bush${Math.floor(r() * 3)}`, ...at(0.5), size: [1, 0.95 + r() * 0.35, 1] }); if ((i + j) % 2 === 0) things.push({ model: `${(x * 7 + y) % 3 === 0 ? 'oak' : 'poplar'}${Math.floor(r() * 3)}`, ...at(0.9), size: 0.8 + r() * 0.3 });
  }
  for (let k = 0; k < 5200; k++) { const x = Math.floor(EDGE + r() * (N - 2 * EDGE)), y = Math.floor(EDGE + r() * (N - 2 * EDGE)), c = y * N + x; if (map.heights[c] || toRoad(x + 0.5, y + 0.5, true) < 0.6 || toRoad(x + 0.5, y + 0.5, false) < 0.3 || map.pointAt((x + 0.5) * CELL, (y + 0.5) * CELL) >= 0) continue; things.push({ model: `tuft${Math.floor(r() * 3)}`, x: (x + r()) * CELL, y: 0, z: (y + r()) * CELL, turn: r() * 6.283, size: 0.7 + r() * 0.9 }); }
  // Outside the bank a few trees stand on their own
  for (let k = 0; k < 90; k++) { const a = r() * 6.283, d = N * CELL * (0.72 + r() * 0.3), x = N + Math.cos(a) * d, z = N + Math.sin(a) * d; if (x > -14 && z > -14 && x < N * CELL + 14 && z < N * CELL + 14) continue; big.at(x, z); things.push({ model: `${r() < 0.6 ? 'poplar' : 'oak'}${Math.floor(r() * 3)}`, x, y: -0.3, z, turn: r() * 6.283, size: 1 + r() * 0.5, big: true }); }
  // The bank: up on the inside, down on the outside
  const L = N * CELL, HIGH = [[2 * EDGE, 0], [2 * EDGE - 1.1, 1.5], [2 * EDGE - 2.4, 3.1], [2 * EDGE - 4, 3.7], [-1, 2.9], [-9, -0.4]], look: Look = { s: 'grass', size: 3.4, c: [1.05, 1.03, 0.95] }, wave = (t: number, k: number) => (k === 0 || k === 5 ? 0 : (Math.sin(t * 0.21 + k) + Math.sin(t * 0.083 + k * 2.2)) * 0.28);
  for (let side = 0; side < 4; side++) for (let t = 0; t < L; t += 6) for (let k = 0; k < HIGH.length - 1; k++) {
    // Every ring is shorter the further inside it lies, so corners meet
    const P = (u: number, m: number): P3 => { const [d, y] = HIGH[m], v = Math.max(d, Math.min(L - d, u <= 0 ? d : u >= L ? L - d : u)), q = [[v, d], [L - d, v], [L - v, L - d], [d, L - v]][side]; return [q[0], y + wave(side * L + u, m) * (u <= 0 || u >= L ? 0 : 1), q[1]]; };
    const p = [P(t + 6, k), P(t, k), P(t, k + 1), P(t + 6, k + 1)], a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), b = new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0])), f = a.lengthSq() < 0.01 ? new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[1])) : a, m = f.clone().cross(b).normalize(); if (!Number.isFinite(m.x)) continue; const over = m.y < 0; if (over) m.negate();
    const mid = p.reduce((q, v) => [q[0] + v[0] / 4, q[1] + v[2] / 4], [0, 0]); big.at(Math.max(1, Math.min(L - 1, mid[0])), Math.max(1, Math.min(L - 1, mid[1]))).quad(over ? [p[1], p[0], p[3], p[2]] : p, m.toArray() as P3, (over ? [p[1], p[0], p[3], p[2]] : p).map((v) => [v[0] + v[1] * 0.7, v[2] + v[1] * 0.7]), k > 0 && k < 3 && Math.floor(t / 6 + side * 7) % 4 === 0 ? { ...look, s: 'dry_ground_rocks', size: 4, c: [0.95, 0.9, 0.8] } : look, k === 0 ? [0.75, 0.75, 1, 1] : [1, 1, 1, 1]);
  }
}
/** Roads and yards. The picture of the ground has loose dirt in its first number and slabs in the second. */
export function paint(ground: Uint8Array, X: number, Z: number, houses: House[], map: GameMap) {
  const k = X / N, near = houses.filter((h) => !wild(h));
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) {
    const o = (j * X + i) * 4, x = (i + 0.5) / k, y = (j + 0.5) / k, wave = Math.sin(x * 1.7 + y * 0.6) * 0.12 + Math.sin(y * 2.3 - x) * 0.1, hard = toRoad(x, y, true) + wave * 0.3, soft = toRoad(x, y, false) + wave, yard = Math.min(9, ...near.map((h) => Math.hypot(Math.max(h.x - x, x - h.x - h.w, 0), Math.max(h.y - y, y - h.y - h.h, 0))));
    const edge = (d: number, w: number) => Math.max(0, Math.min(1, 0.5 - d / w)), cell = Math.floor(y) * N + Math.floor(x), prop = map.heights[cell] > 0 && map.heights[cell] < WALL;
    ground[o + 1] = 255 * Math.max(edge(hard, 0.5), map.pointAt(x * CELL, y * CELL) >= 0 ? 1 : 0); ground[o] = 255 * Math.min(1, Math.max(0.1, 0.95 * edge(soft, 0.9), 0.62 * edge(hard - 0.7, 1.6), 0.8 * edge(yard - 1.1, 1.6), prop ? 0.45 : 0));
  }
}
