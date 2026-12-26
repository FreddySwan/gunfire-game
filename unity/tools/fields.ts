// The open maps: steppe, desert and an airfield in the snow, with roads for vehicles and belts of trees or rocks. Only the Unity game has them.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, GameMap, WALL, type Cell, type Prop, type Rect } from '../../src/sim/map.ts';
import { Soup, type Grid, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import type { House, Thing } from '../../src/client/town.ts';

/** Cells along one side, and how many of them the bank of earth around the map takes. */
const N = 150, EDGE = 3;
/** One half is planned, and the other one is the same, turned around the middle. */
const turn = ([x, y, w, h]: Rect): Rect => [N - x - w, N - y - h, w, h], both = (list: Rect[]) => list.flatMap((q) => [q, turn(q)]), spot = ([x, y]: Cell): Cell => [N - 1 - x, N - 1 - y], twice = (list: Cell[]) => list.flatMap((q) => [q, spot(q)]);
export const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** The first cells of open houses and of their twins on the other side. */
const twins = (plan: Plan): Cell[] => (plan.open ?? []).flatMap((q) => { const r = plan.houses.find(([x, y]) => x === q[0] && y === q[1])!, t = turn(r); return [q, [t[0], t[1]] as Cell]; });
type Ground = 'steppe' | 'desert' | 'snow';
/** Half of an open map, in cells. */
interface Plan {
  id: string; name: string; blurb: string; ground: Ground;
  /** Rows of trees or rocks that nobody gets through or sees through. */ belts: Rect[]; houses: Rect[]; /** Houses with rooms inside, by their first cell. */ open?: Cell[];
  /** Asphalt from the base to the middle, more asphalt with its width, and dirt roads around. */ road: Cell[]; more?: [Cell[], number][]; dirt: Cell[][];
  points: Cell[]; spawn: Cell[];
  /** Vehicles: which one and the cell. The number is its place in the list of the game: transport, machine gun, IFV, tank, helicopter, artillery. The last three only start there with the class they belong to. */ parked: [number, Cell][]; /** Where they look. */ yaw: number; /** Those that belong to nobody. */ lone: [number, Cell][];
  /** Launchers for missiles. */ tubes: Cell[]; /** Tanks for fuel. Everywhere else the same cells hold rocks. */ vats: Cell[]; ammo: Cell[]; crates: Cell[];
  /** How many groups of cover lie around. */ cover: number; seed: number; theme(old: { style: Record<string, unknown> }): unknown;
}
const T = (s: string, size: number, k = 1, c: P3 = [1, 1, 1]): Look => ({ s, size, c: c.map((v) => v * k) as P3 });

const PLANS: Plan[] = [
  {
    id: 'steppe', name: 'Wild Field', blurb: 'Open steppe with vehicles, five points', ground: 'steppe', cover: 215, seed: 0, yaw: -Math.PI / 4,
    belts: [[18, 96, 2, 16], [10, 72, 16, 2], [46, 60, 2, 18], [44, 92, 10, 2], [84, 118, 16, 2], [70, 98, 2, 11], [60, 128, 18, 2], [100, 130, 14, 2], [28, 34, 2, 7], [6, 60, 2, 10]],
    houses: [
      // Village in the middle
      [64, 88, 6, 5], [72, 82, 5, 6], [63, 70, 5, 6], [56, 78, 4, 6], [72, 92, 6, 4],
      // Farm, base, and houses on their own
      [36, 126, 7, 5], [33, 106, 6, 5], [6, 137, 10, 6], [6, 116, 6, 5], [30, 92, 4, 4], [112, 118, 5, 4], [60, 50, 4, 4],
      // Depot with containers
      [20, 44, 6, 2], [20, 48, 6, 2], [36, 56, 2, 6], [24, 58, 6, 2], [36, 40, 6, 3], [15, 53, 5, 6],
    ],
    open: [[64, 88], [72, 82], [63, 70], [72, 92], [33, 106], [112, 118], [6, 116]],
    road: [[20, 130], [34, 121], [48, 116], [60, 100], [61, 86], [74.5, 74.5]], dirt: [[[48, 116], [38, 90], [35, 82], [30, 50]], [[30, 50], [62, 38], [101, 33]], [[12, 124], [20, 130], [24, 142]], [[61, 86], [40, 84], [35, 82]]],
    points: [[48, 116], [30, 50], [75, 75], [119, 99], [101, 33]], spawn: [[10, 126], [13, 126], [10, 129], [13, 129], [10, 132], [13, 132], [16, 126], [16, 123]],
    parked: [[0, [21, 126]], [1, [20, 131]], [2, [21, 136]], [3, [27, 137]], [4, [30, 133]], [5, [33, 139]]], lone: [[1, [34, 54]]],
    tubes: [[46, 119], [33, 47], [70, 80], [17, 121], [40, 72], [80, 112], [62, 60]], vats: [[54, 110], [56, 110], [54, 108], [56, 108], [40, 52], [40, 54], [22, 52]],
    ammo: [[45, 113], [27, 52], [70, 72], [14, 135], [24, 84], [54, 136], [84, 124], [57, 108], [44, 44], [60, 66], [8, 100], [42, 98], [12, 62], [96, 142]],
    crates: [[51, 119], [33, 50], [78, 72], [28, 88], [58, 94], [66, 110], [90, 114], [42, 66], [16, 42], [52, 44], [70, 60], [8, 84], [76, 134]],
    theme: (old) => ({ kind: 'fair', photo: 'fair', floor: { base: ['grass', 3.4, 1.15], dirt: ['dry_ground_rocks', 4, 1], slab: ['asphalt_02', 3.6, 1], wet: 0 },
      style: { ...old.style, walls: [T('plastered_wall_04', 3.2, 1.65, [1.12, 1.05, 0.9]), T('plastered_wall_04', 3.2, 1.45, [1.08, 1, 0.84]), { s: 'blue_plaster_weathered', size: 2.2, c: [1.1, 1.1, 1.1] }, { s: 'damaged_plaster', size: 2.2, c: [1.25, 1.12, 0.9] }, { s: 'mixed_brick_wall', size: 1.8, c: [1.35, 1.35, 1.35] }, { s: 'red_brick_plaster_patch_02', size: 1.7 }], roof: { s: 'worn_corrugated_iron', size: 1.8, c: [0.85, 0.75, 0.68] }, tall: 0.12, lit: 0, halls: 0.5 },
      sun: [128, 34, '#ffe2b4', 5.2], sky: 0.66, fog: '#d3cdb6', haze: [80, 620], land: ['grass', [1.1, 1.08, 1]], hills: [34, false] }),
  },
  {
    id: 'dunes', name: 'Dust Plain', blurb: 'Desert with an old town and vehicles, five points', ground: 'desert', cover: 190, seed: 4000, yaw: -Math.PI / 2,
    belts: [[34, 84, 3, 15], [16, 40, 18, 3], [50, 88, 3, 14], [54, 48, 3, 10], [38, 126, 18, 3], [88, 122, 3, 12], [72, 98, 13, 3], [24, 28, 3, 9], [102, 104, 14, 3], [10, 112, 12, 3], [66, 138, 16, 3]],
    houses: [
      // Old town in the middle
      [62, 65, 6, 5], [70, 61, 5, 6], [58, 77, 5, 6], [63, 86, 6, 4], [52, 66, 5, 5],
      // Outpost, wells, base, and houses on their own
      [32, 55, 5, 4], [47, 56, 5, 4], [40, 70, 6, 3], [53, 109, 6, 5], [66, 122, 5, 4], [54, 122, 6, 2], [6, 56, 6, 5], [5, 88, 10, 6], [14, 48, 4, 4], [20, 100, 5, 4], [100, 118, 5, 5], [30, 18, 6, 5], [112, 132, 5, 4], [12, 128, 6, 5], [88, 134, 5, 4],
    ],
    open: [[62, 65], [70, 61], [58, 77], [52, 66], [32, 55], [53, 109], [63, 86], [6, 56], [66, 122], [100, 118]],
    road: [[20, 75], [30, 75], [48, 75], [56, 74], [74.5, 74.5]], dirt: [[[30, 75], [40, 62], [47, 50], [66, 33], [87, 31]], [[20, 75], [25, 96], [40, 114], [62, 118]], [[62, 118], [70, 94], [72, 84], [74.5, 74.5]], [[40, 62], [22, 62], [14, 72]]],
    points: [[40, 62], [62, 118], [75, 75], [87, 31], [109, 87]], spawn: [[9, 70], [9, 73], [9, 76], [9, 79], [12, 70], [12, 73], [12, 76], [12, 79]],
    parked: [[0, [19, 71]], [1, [19, 79]], [2, [25, 69]], [3, [26, 81]], [4, [20, 64]], [5, [14, 84]]], lone: [[1, [66, 114]]],
    tubes: [[43, 65], [59, 121], [70, 78], [16, 66], [38, 106], [88, 100], [56, 44]], vats: [[68, 113], [70, 113], [68, 111], [70, 111], [30, 60], [30, 62]],
    ammo: [[37, 59], [65, 121], [72, 70], [10, 82], [30, 92], [46, 118], [94, 126], [60, 100], [36, 46], [60, 58], [10, 104], [46, 82], [16, 34], [76, 132], [48, 24]],
    crates: [[43, 59], [59, 115], [78, 78], [26, 88], [56, 96], [44, 104], [94, 112], [50, 62], [20, 46], [64, 42], [66, 56], [10, 98], [28, 120], [60, 140]],
    theme: (old) => ({ kind: 'fair', photo: 'fair', floor: { base: ['coast_sand_01', 5, 1.12], dirt: ['dry_ground_rocks', 4, 1.12], slab: ['asphalt_02', 3.6, 1.35], wet: 0 },
      style: { ...old.style, walls: [T('plastered_wall_04', 3.2, 1.6, [1.3, 1.1, 0.82]), T('rough_plaster_broken', 1.8, 1.3, [1.1, 1, 0.84]), T('sandstone_blocks_05', 3, 1.05), T('white_sandstone_bricks', 2.2, 1.15, [1.12, 1, 0.86]), T('concrete_wall_008', 2.7, 1.15, [1.18, 1.02, 0.86]), T('cracked_concrete_wall', 1.5, 1, [1.1, 1, 0.88])], trim: T('sandstone_blocks_05', 3, 0.95), base: T('sandstone_blocks_05', 3, 0.8), roof: T('dry_ground_rocks', 4), paints: [[0.26, 0.4, 0.44], [0.46, 0.3, 0.17], [0.34, 0.38, 0.26]], frame: [0.36, 0.28, 0.2], tall: 0.22, lit: 0, halls: 0.25 },
      sun: [118, 48, '#fff0d4', 5.1], sky: 0.62, fog: '#dccfb2', haze: [70, 560], land: ['coast_sand_01', [1.15, 1.1, 1]], hills: [60, false] }),
  },
  {
    id: 'frost', name: 'White Airfield', blurb: 'Airfield in the snow with vehicles, five points', ground: 'snow', cover: 180, seed: 8000, yaw: 0,
    belts: [[25, 92, 2, 20], [36, 136, 12, 2], [84, 94, 2, 15], [90, 119, 14, 2], [109, 117, 2, 12], [8, 112, 12, 2], [67, 101, 2, 8], [130, 84, 2, 12], [98, 96, 2, 8], [40, 94, 10, 2], [6, 84, 10, 2]],
    houses: [
      // Hangars along the runway, the tower and containers
      [40, 83, 9, 6], [53, 83, 8, 6], [88, 83, 9, 6], [70, 84, 4, 4], [65, 93, 6, 2], [65, 97, 6, 2],
      // Village, radar station, base, and houses on their own
      [38, 106, 5, 5], [56, 100, 5, 4], [45, 113, 6, 5], [57, 114, 4, 5], [109, 93, 5, 5], [122, 104, 6, 4], [112, 106, 4, 4], [56, 138, 8, 5], [88, 138, 9, 5], [100, 128, 5, 5], [22, 124, 5, 5], [14, 96, 6, 5], [126, 126, 5, 5], [8, 134, 5, 4],
    ],
    open: [[38, 106], [56, 100], [45, 113], [109, 93], [122, 104], [14, 96], [57, 114], [100, 128], [22, 124]],
    road: [[75, 130], [76, 106], [80, 92], [80, 79], [74.5, 74.5]], more: [[[[22, 74.5], [127, 74.5]], 8.5]], dirt: [[[75, 124], [62, 110], [52, 108], [37, 98], [34, 84], [31, 74], [31, 49]], [[76, 114], [96, 111], [106, 102], [118, 100]], [[75, 130], [52, 132], [30, 118], [37, 98]]],
    points: [[52, 108], [118, 100], [75, 75], [31, 49], [97, 41]], spawn: [[70, 138], [73, 138], [76, 138], [79, 138], [70, 135], [73, 135], [76, 135], [79, 135]],
    parked: [[0, [69, 128]], [1, [82, 128]], [2, [88, 131]], [3, [64, 127]], [4, [92, 125]], [5, [82, 139]]], lone: [[1, [122, 98]]],
    tubes: [[55, 111], [115, 97], [70, 79], [72, 122], [32, 88], [92, 94], [100, 90]], vats: [[126, 96], [128, 96], [126, 98], [128, 98], [54, 92], [56, 92]],
    ammo: [[49, 105], [121, 103], [66, 80], [66, 134], [30, 104], [92, 104], [102, 114], [60, 122], [36, 90], [102, 88], [12, 90], [40, 132], [134, 112], [120, 134], [84, 80]],
    crates: [[55, 105], [115, 103], [84, 72], [34, 112], [78, 98], [96, 124], [62, 104], [18, 108], [30, 134], [104, 98], [130, 118], [46, 78], [112, 88], [70, 114]],
    theme: (old) => ({ kind: 'snow', photo: 'peak', floor: { base: ['snow_02', 2.4, 2.7], dirt: ['asphalt_snow', 2.2, 1.7], slab: ['asphalt_02', 3.6, 1.25], wet: 0, snow: true },
      style: { ...old.style, walls: [T('worn_corrugated_iron', 1.8, 1.1), T('weathered_planks', 2.2, 1.9), T('concrete_wall_006', 2.7, 1.1), T('factory_brick', 1.7, 0.95), T('plastered_wall_04', 3.2, 1.1)], roof: T('snow_02', 2.4, 1.2), paints: [[0.4, 0.18, 0.12], [0.24, 0.32, 0.38], [0.32, 0.36, 0.28]], frame: [0.26, 0.26, 0.25], tall: 0.15, lit: 0.12, halls: 0.6, snow: true },
      sun: [140, 36, '#fff1de', 4.2], sky: 0.8, fog: '#c5d2e0', haze: [60, 560], land: ['snow_02', [1.12, 1.14, 1.18]], hills: [80, true] }),
  },
];
/** What the ground of each kind of map brings along: the look of the bank around it, of stones, and of the grass. */
const EARTH: Record<Ground, { bank: Look; scar: Look; tufts: number }> = {
  steppe: { bank: { s: 'grass', size: 3.4, c: [1.05, 1.03, 0.95] }, scar: { s: 'dry_ground_rocks', size: 4, c: [0.95, 0.9, 0.8] }, tufts: 5200 },
  desert: { bank: { s: 'coast_sand_01', size: 5, c: [1.1, 1.05, 0.95] }, scar: { s: 'dry_ground_rocks', size: 4, c: [1.1, 1.02, 0.88] }, tufts: 2600 },
  snow: { bank: { s: 'snow_02', size: 2.4, c: [1.12, 1.14, 1.18] }, scar: { s: 'rock_face', size: 2.6, c: [0.95, 0.98, 1.05] }, tufts: 1700 },
};

// --- What grows and lies there ----------------------------------------------------------------------
export const LEAVES: Look = { s: 'foliage', size: 1.5 };
const BARK: Look = { s: 'straw', size: 1.1, c: [0.5, 0.45, 0.42] }, STONE: Look = { s: 'rock_face', size: 2.6, c: [1.15, 1.12, 1.05] }, STRAW: Look = { s: 'straw', size: 1.25, c: [1.05, 1, 0.92] };
const tone = (q: Look, r: number, g: number, b: number): Look => ({ ...q, c: [r, g, b] });
/** Lays a picture on a shape from the side that each triangle faces. `round` smooths the light. */
export function put(to: Soup, g: THREE.BufferGeometry, look: Look, light: (y: number) => number = () => 1) {
  const q = g.index ? g.toNonIndexed() : g; q.computeBoundingBox(); const p = q.getAttribute('position'), n = q.getAttribute('normal'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.clone().sub(a).cross(c.clone().sub(a)), [x, y, z] = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)], uv: number[] = [];
    for (const v of [a, b, c]) uv.push(...(y > x && y > z ? [v.x, v.z] : x > z ? [v.z, -v.y] : [v.x, -v.y]));
    to.tris([a, b, c].flatMap((v) => v.toArray()), [0, 1, 2].flatMap((k) => [n.getX(i + k), n.getY(i + k), n.getZ(i + k)]), uv, look, light((a.y + b.y + c.y) / 3));
  }
}
/** A lump with bumps: a crown of leaves, or a stone when `edge` keeps it closer to a box. */
export function lump(rx: number, ry: number, rz: number, x: number, y: number, z: number, seed: number, around: number, high: number, rough: number, edge = 0) {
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
export function twigs(to: Soup, many: number, rx: number, ry: number, rz: number, y: number, seed: number, look: Look) {
  for (let k = 0; k < many; k++) {
    const a = rnd(seed + k) * 6.283, h = rnd(seed + k + 0.3) * 1.8 - 0.8, w = Math.sqrt(Math.max(0, 1 - h * h)), n = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w), at = new THREE.Vector3(n.x * rx, y + n.y * ry, n.z * rz), s = 0.32 + rnd(seed + k + 0.6) * 0.34, t = new THREE.Vector3(-n.z, 0.5 - rnd(k), n.x).normalize().multiplyScalar(s), u = n.clone().multiplyScalar(0.85).add(new THREE.Vector3(0, 0.55, 0)).multiplyScalar(s * 1.3), P = [at.clone().sub(t), at.clone().add(t), at.clone().add(u)], uv = [rnd(k), 0, rnd(k) + s * 2, 0, rnd(k) + s, s * 1.5];
    // Both sides of a leaf get the light of the crown
    for (const o of [[0, 1, 2], [0, 2, 1]]) to.tris(o.flatMap((i) => P[i].toArray()), o.flatMap(() => n.toArray()), o.flatMap((i) => [uv[i * 2], uv[i * 2 + 1]]), look);
  }
}
/** Trees, bushes, rocks, bales and tufts of grass: a fine shape and a rough one for each name. */
function shapes(S: Surfaces, ground: Ground): Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]> {
  const all = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>(), make = (id: string, f: (to: Soup, fine: boolean) => void) => all.set(id, [true, false].map((fine) => { const s = new Soup(S); f(s, fine); return s.empty ? s.raw() : mergeVertices(s.raw()); }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
  const STONES = tone(STONE, ...({ steppe: [1.15, 1.1, 1], desert: [1.6, 2.15, 2.5], snow: [0.72, 0.9, 1.08] }[ground] as P3)), hue = (k: number): Look => tone(STONES, ...(STONES.c!.map((c) => c * (1 - k * 0.07)) as P3)); const under = (low: number, high: number) => (y: number) => 0.5 + 0.5 * Math.max(0, Math.min(1, (y - low) / (high - low)));
  for (let k = 0; k < 3; k++) {
    const g = tone(LEAVES, ...([[1.05, 1.1, 0.8], [1.25, 1.2, 0.72], [0.85, 1, 0.75]][k] as P3));
    // A poplar, tall and thin
    make(`poplar${k}`, (to, fine) => { const h = 8.6 + k * 0.9, r = 1.25 + k * 0.1; to.bar([0, 0, 0], [0, 2.4, 0], 0.17, BARK, fine ? 7 : 4, 0.8); put(to, lump(r, h * 0.44, r, 0, 1.3 + h * 0.44, 0, k * 3 + 1, fine ? 9 : 6, fine ? 9 : 5, 0.09), g, under(1, h * 0.7)); if (fine) twigs(to, 30, r, h * 0.44, r, 1.3 + h * 0.44, k * 91, g); });
    // A broad one with three crowns
    make(`oak${k}`, (to, fine) => { to.bar([0, 0, 0], [0.1, 3, 0], 0.24, BARK, fine ? 8 : 4, 0.8); for (const [x, y, z, r] of [[0, 4.9, 0, 2.2], [1.3, 4, 0.7, 1.55], [-1.1, 4.2, -0.9, 1.65]]) { put(to, lump(r, r * 0.8, r, x, y, z, x + k * 5 + 2, fine ? 10 : 6, fine ? 7 : 4, 0.1), g, under(2.6, 5.4)); } if (fine) twigs(to, 34, 2.5, 1.9, 2.5, 4.7, k * 57, g); });
    make(`bush${k}`, (to, fine) => { put(to, lump(1.5, 1.75, 1.5, 0, 1.45, 0, k * 7 + 3, fine ? 9 : 6, fine ? 6 : 4, 0.13), g, under(0, 2.4)); if (fine) twigs(to, 22, 1.5, 1.7, 1.5, 1.5, k * 33, g); });
    if (ground === 'desert') {
      // Ridges of rock, and palms
      make(`cliff${k}`, (to, fine) => { put(to, lump(1.75, 2.7, 1.75, 0, 1.9, 0, k * 17 + 5, fine ? 14 : 8, fine ? 11 : 6, 0.12, 0.6), hue(k), under(-0.4, 2.6)); put(to, lump(1.35, 1.1, 1.35, 0.9 - k * 0.7, 0.55, 0.8, k * 9 + 2, fine ? 10 : 6, fine ? 7 : 4, 0.12, 0.6), hue(k + 1), under(-0.3, 1.2)); });
      make(`palm${k}`, (to, fine) => {
        const h = 5.2 + k * 0.7, lean = 0.5 + k * 0.25, at = (t: number): P3 => [lean * t * t, h * t, 0], g = tone(LEAVES, 1.15, 1.2, 0.72); for (let q = 0; q < 4; q++) to.bar(at(q / 4), at((q + 1) / 4), 0.17 - q * 0.018, BARK, fine ? 7 : 4, 0.85);
        for (let q = 0; q < (fine ? 11 : 7); q++) { const a = q * 2.4 + k, up = 0.55 - (q % 3) * 0.3, side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), P = [0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(lean + Math.cos(a) * 2.7 * t, h + up * 2 * t - 2.1 * t * t, Math.sin(a) * 2.7 * t)); for (let i = 0; i < 3; i++) { const w = [0.12, 0.42, 0.36, 0.05], b = [P[i].clone().addScaledVector(side, w[i]), P[i].clone().addScaledVector(side, -w[i]), P[i + 1].clone().addScaledVector(side, -w[i + 1]), P[i + 1].clone().addScaledVector(side, w[i + 1])]; for (const o of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) to.tris(o.flatMap((v) => b[v].toArray()), o.flatMap(() => [0, 1, 0]), o.flatMap((v) => [v % 2 ? 0.4 : 0, i * 0.6]), g, 0.8 + i * 0.1); } }
      });
    }
    // Four skirts of branches around a stem
    if (ground === 'snow') make(`pine${k}`, (to, fine) => {
      const h = 6.6 + k * 0.9, g = tone(LEAVES, 0.62, 0.78, 0.62); to.bar([0, 0, 0], [0, 1.6, 0], 0.16, BARK, fine ? 6 : 4, 0.7);
      for (let q = 0; q < 4; q++) { const y = 0.9 + q * h * 0.2, r = 1.75 - q * 0.36, cone = new THREE.ConeGeometry(r, h * 0.36, fine ? 11 : 6, 1, true), p = cone.getAttribute('position'); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), m = p.getY(i) < 0 ? 1 + 0.16 * Math.sin(a * 5 + q + k) : 1; p.setXYZ(i, p.getX(i) * m, p.getY(i) + (p.getY(i) < 0 ? 0.18 * Math.sin(a * 5 + q) : 0), p.getZ(i) * m); } cone.computeVertexNormals(); put(to, cone.translate(0, y + h * 0.18, 0), g, under(0.5, h * 0.7)); }
      if (fine) twigs(to, 26, 1.4, h * 0.36, 1.4, h * 0.42, k * 71, g);
    });
    make(`stone${k}`, (to, fine) => put(to, lump(1.08, 0.68, 1.08, 0, 0.5, 0, k * 11 + 1, fine ? 12 : 7, fine ? 8 : 5, 0.09, 0.62), hue(k), under(-0.3, 0.6)));
    make(`crag${k}`, (to, fine) => put(to, lump(1.12, 1.75, 1.12, 0, 1.55, 0, k * 13 + 4, fine ? 13 : 7, fine ? 10 : 6, 0.1, 0.55), hue(k), under(-0.3, 1.4)));
  }
  const end = new THREE.CylinderGeometry(1, 1, 1, 18), bale = (to: Soup, fine: boolean, x: number, y: number, z: number, r: number, long: number, way: number) => { const g = fine ? end : new THREE.CylinderGeometry(1, 1, 1, 9); put(to, g.clone().scale(r, long, r).rotateZ(Math.PI / 2).rotateY(way).translate(x, y + r, z), STRAW, (h) => 0.6 + 0.4 * Math.min(1, h)); if (fine) for (const e of [-0.3, 0.3]) put(to, new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).scale(r * 1.008, 0.05, r * 1.008).rotateZ(Math.PI / 2).translate(e * long, 0, 0).rotateY(way).translate(x, y + r, z), tone(STRAW, 0.55, 0.5, 0.42)); };
  const square = (to: Soup, x: number, y: number, z: number, way: number, w = 1.92, h = 0.54, d = 0.92) => { to.box([x, y, z], w, h, d, way, STRAW, { dirt: 0.1, ao: y > 0.1 ? 1 : 0.85 }); for (const e of [-0.28, 0.28]) { const c = Math.cos(way), s = Math.sin(way); to.box([x + e * w * c, y - 0.004, z - e * w * s], 0.03, h + 0.008, d + 0.012, way, { s: 'plain', c: [0.2, 0.22, 0.3] }); } };
  make('hay0', (to, fine) => bale(to, fine, 0, 0, 0, 0.56, 1.75, 0.12)); make('hay1', (to) => { square(to, 0, 0, -0.47, 0.03); square(to, 0.05, 0, 0.47, -0.03); square(to, 0, 0.54, 0, 0.1); }); make('hay2', (to) => { square(to, -0.47, 0, 0, Math.PI / 2 + 0.04); square(to, 0.47, 0, 0.05, Math.PI / 2 - 0.04); square(to, 0, 0.54, 0.35, 0.1, 1.7); });
  make('stack0', (to, fine) => { bale(to, fine, 0, 0, -0.5, 0.55, 1.9, 0); bale(to, fine, 0, 0, 0.5, 0.55, 1.9, 0.05); bale(to, fine, 0, 0.98, 0, 0.56, 1.9, -0.04); }); make('stack1', (to) => { for (let y = 0; y < 4; y++) for (const e of [-0.47, 0.47]) { if (y % 2) square(to, e, y * 0.54, 0, Math.PI / 2 + e * 0.05); else square(to, 0, y * 0.54, e, e * 0.05); } }); make('stack2', (to) => { for (let y = 0; y < 4; y++) for (const e of [-0.47, 0.47]) if (y < 3 || e > 0) { if (y % 2) square(to, 0.03, y * 0.54, e, e * 0.08); else square(to, e, y * 0.54, 0, Math.PI / 2 + e * 0.06); } });
  make('chaff', (to) => { put(to, lump(1.05, 0.16, 1.05, 0, 0.02, 0, 3, 9, 4, 0.12), STRAW); put(to, lump(0.5, 0.3, 0.6, 0.4, 0.05, -0.3, 8, 7, 4, 0.12), STRAW); });
  for (let k = 0; k < 3; k++) make(`tuft${k}`, (to, fine) => { if (fine) for (let n = 0; n < 6; n++) { const a = n * 1.05 + k, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 0.3 + rnd(n + k * 9) * 0.32, w = 0.045, lean = 0.22; for (const s of [1, -1]) to.tris([x - Math.sin(a) * w * s, 0, z + Math.cos(a) * w * s, x + Math.sin(a) * w * s, 0, z - Math.cos(a) * w * s, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 0, 0.1, 0, 0.05, 0.3], tone(STRAW, ...({ steppe: [0.95 - k * 0.16, 1.02 - k * 0.05, 0.6], desert: [1.15, 1, 0.66 - k * 0.05], snow: [0.95, 0.88, 0.72] }[ground] as P3))); } });
  return all;
}
/** Metres between two places whose height is known, and how many there are in a row. */
const GRID = 4, ROW = (N * CELL) / GRID + 1;
/** How high the ground lies: `y` in rows of `w`. */
export interface Land { w: number; y: Float32Array }
/** Low hills on the steppe, dunes in the desert, and drifts beside the runway. Both halves are the same, and every house stands on even ground. */
function hills(ground: Ground, houses: Rect[]): Land {
  const y = new Float32Array(ROW * ROW), group = new Int32Array(ROW * ROW).fill(-1), soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
  // Cosines of what turns its sign on the other side are the same on both
  const shape: Record<Ground, (u: number, v: number) => number> = {
    steppe: (u, v) => 2.6 + 1.5 * Math.cos(0.05 * u + 0.029 * v) + 1.2 * Math.cos(0.027 * u - 0.058 * v) + 0.45 * Math.cos(0.1 * u + 0.075 * v + 1.1 * Math.sin(0.03 * v)),
    desert: (u, v) => 1.3 + 3.1 * (0.5 + 0.5 * Math.cos(0.082 * u + 0.034 * v + 0.9 * Math.sin(0.045 * v - 0.02 * u))) ** 1.7 + 1.3 * Math.cos(0.026 * u - 0.047 * v),
    snow: (u, v) => soft((Math.abs(v) - 14) / 34) * (2.5 + 1.6 * Math.cos(0.048 * u + 0.05 * v) + 1.2 * Math.cos(0.066 * u - 0.03 * v)),
  };
  for (let j = 0; j < ROW; j++) for (let i = 0; i < ROW; i++) { const x = i * GRID, z = j * GRID, far = Math.min(x, z, N * CELL - x, N * CELL - z); y[j * ROW + i] = Math.max(0, shape[ground](x - N, z - N)) * soft((far - 6) / 26); }
  // Whatever belongs together moves together: the edge, and the ground below a house and those right next to it
  const pad = new Uint8Array(ROW * ROW); for (const [x, z, w, h] of houses) for (let j = Math.max(0, Math.floor(((z - 1) * CELL) / GRID)); j <= Math.min(ROW - 1, Math.ceil(((z + h + 1) * CELL) / GRID)); j++) for (let i = Math.max(0, Math.floor(((x - 1) * CELL) / GRID)); i <= Math.min(ROW - 1, Math.ceil(((x + w + 1) * CELL) / GRID)); i++) pad[j * ROW + i] = 1;
  let groups = 1; const edge = (i: number, j: number) => i < 2 || j < 2 || i > ROW - 3 || j > ROW - 3;
  for (let n = 0; n < y.length; n++) {
    if (group[n] >= 0) continue; if (edge(n % ROW, Math.floor(n / ROW))) { group[n] = 0; continue; } const id = groups++; group[n] = id; if (!pad[n]) continue;
    const list = [n]; let sum = 0; for (let k = 0; k < list.length; k++) { sum += y[list[k]]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = list[k] + b * ROW + a; if (pad[q] && group[q] < 0 && !edge(q % ROW, Math.floor(q / ROW))) { group[q] = id; list.push(q); } } } for (const k of list) y[k] = sum / list.length;
  }
  /** Nowhere steeper than this, so that everybody and every vehicle gets up. */
  const STEEP = 0.62, move = new Float32Array(groups), count = new Float32Array(groups), pull = (a: number, b: number) => { const d = y[a] - y[b], over = Math.abs(d) - STEEP; if (over <= 0 || group[a] === group[b]) return; const m = (Math.sign(d) * over) / 2; move[group[a]] -= m; count[group[a]]++; move[group[b]] += m; count[group[b]]++; };
  for (let round = 0; round < 5000; round++) { move.fill(0); count.fill(0); for (let j = 0; j < ROW; j++) for (let i = 0; i < ROW; i++) { const n = j * ROW + i; if (i + 1 < ROW) pull(n, n + 1); if (j + 1 < ROW) pull(n, n + ROW); } for (let n = 0; n < y.length; n++) if (group[n] && count[group[n]]) y[n] += move[group[n]] / count[group[n]]; }
  let worst = 0; for (let n = 0; n < y.length - ROW; n++) if ((n + 1) % ROW) worst = Math.max(worst, Math.abs(y[n] - y[n + 1]), Math.abs(y[n] - y[n + ROW])); if (worst > 0.8) throw new Error(`${ground}: too steep, ${worst.toFixed(2)}`);
  return { w: ROW, y };
}
/** Everything about one open map. */
function field(plan: Plan) {
  const BELTS = both(plan.belts), HOUSES = both(plan.houses), POINTS = plan.points, SPAWN = plan.spawn, TUBES = twice(plan.tubes), VATS = twice(plan.vats), AMMO = twice(plan.ammo), CRATES = twice(plan.crates), soil = EARTH[plan.ground];
  const across = (q: Cell[]): Cell[] => [...q, ...q.slice(0, -1).reverse().map(spot)];
  const ROADS: { way: Cell[]; wide: number; hard: boolean }[] = [{ way: across(plan.road), wide: 3.6, hard: true }, ...(plan.more ?? []).map(([way, wide]) => ({ way, wide, hard: true })), ...plan.dirt.flatMap((q) => [q, q.map(spot)]).map((way) => ({ way, wide: 2.4, hard: false }))];
  const toRoad = (x: number, y: number, hard: boolean) => Math.min(...ROADS.filter((r) => r.hard === hard).flatMap(({ way, wide }) => way.slice(1).map((b, k) => { const a = way[k], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) - wide / 2; })));
  /** Which vehicle, where, where it looks, and whose it is. */
  const cars = ([[plan.parked, 0], [plan.lone, -1]] as [[number, Cell][], number][]).flatMap(([list, side]) => list.flatMap(([kind, at]) => [[kind, at, plan.yaw, side], [kind, spot(at), plan.yaw + Math.PI, side < 0 ? -1 : 1]] as [number, Cell, number, number][]))
    .map(([kind, [x, y], yaw, side]) => [kind, (x + 0.5) * CELL, (y + 0.5) * CELL, +yaw.toFixed(3), side]);
  const racks = TUBES.map(([x, y]) => [(x + 0.5) * CELL, (y + 0.5) * CELL]);
  /** Bales, rocks and barrels, wherever nothing else is planned. */
  function scatter(): Partial<Record<Prop, Cell[]>> {
    const props: Partial<Record<Prop, Cell[]>> = { vat: [...VATS] }, taken = new Uint8Array(N * N), free = (x: number, y: number) => x > EDGE + 1 && y > EDGE + 1 && x < N - EDGE - 2 && y < N - EDGE - 2 && !taken[y * N + x];
    const block = ([x, y, w, h]: Rect, r: number) => { for (let j = y - r; j < y + h + r; j++) for (let i = x - r; i < x + w + r; i++) if (i >= 0 && j >= 0 && i < N && j < N) taken[j * N + i] = 1; };
    for (const q of [...BELTS, ...HOUSES]) block(q, 2); for (const [x, y] of [...POINTS, ...VATS, ...TUBES, ...AMMO, ...CRATES]) block([x, y, 1, 1], 2); for (const [x, y] of [...SPAWN, ...SPAWN.map(spot)]) block([x, y, 1, 1], 3); for (const c of cars) block([Math.floor(c[1] / CELL), Math.floor(c[2] / CELL), 1, 1], 5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (toRoad(x + 0.5, y + 0.5, true) < 1.2 || toRoad(x + 0.5, y + 0.5, false) < 1) taken[y * N + x] = 1;
    const GROUPS: [Prop, number, number][][] = [[['counter', 0, 0], ['counter', 1, 0]], [['counter', 0, 0]], [['tall', 0, 0], ['crate', 1, 0]], [['crate', 0, 0], ['crate', 1, 0], ['tall', 0, 1]], [['vat', 0, 0], ['counter', 1, 0]], [['counter', 0, 0], ['counter', 0, 1], ['counter', 1, 1]], [['tall', 0, 0], ['tall', 1, 0]], [['crate', 0, 0]], [['counter', 0, 0], ['vat', 0, 1]], [['crate', 0, 0], ['crate', 0, 1]], [['barrel', 0, 0], ['crate', 1, 0]]];
    for (let n = 0, made = 0; n < 9000 && made < plan.cover; n++) {
      const x = Math.floor(rnd(n + plan.seed) * N), y = Math.floor(rnd(n + plan.seed + 0.37) * N); if (x + y < N - 1) continue;
      const swap = rnd(n + plan.seed + 0.71) < 0.5, group = GROUPS[Math.floor(rnd(n + plan.seed + 0.53) * GROUPS.length)].map(([p, i, j]): [Prop, number, number] => (swap ? [p, x + j, y + i] : [p, x + i, y + j]));
      if (!group.every(([, i, j]) => free(i, j) && i + j > N + 1)) continue; made++;
      for (const [p, i, j] of group) for (const c of [[i, j] as Cell, spot([i, j])]) { (props[p] ??= []).push(c); block([c[0], c[1], 1, 1], 3); }
    }
    return props;
  }
  // A plan with a house on a road or a post would be easy to miss
  const wrong = [...BELTS, ...HOUSES].filter(([x, y, w, h], k) => HOUSES.some(([a, b, c, d], n) => n !== k - BELTS.length && a < x + w && x < a + c && b < y + h && y < b + d) || Array.from({ length: w * h }, (_, q) => [x + (q % w), y + Math.floor(q / w)]).some(([i, j]) => Math.min(toRoad(i + 0.5, j + 0.5, true), toRoad(i + 0.5, j + 0.5, false)) < 0.4 || [...POINTS, ...TUBES, ...VATS, ...AMMO, ...CRATES, ...SPAWN].some(([a, b]) => a === i && b === j)));
  if (wrong.length) throw new Error(`${plan.id}: in the way of something: ${wrong.map((q) => `[${q}]`).join(' ')}`);
  const map = new GameMap({ id: plan.id, name: plan.name, blurb: plan.blurb, size: [N, N], open: [[EDGE, EDGE, N - 2 * EDGE, N - 2 * EDGE]], blocks: [...BELTS, ...HOUSES], props: scatter(), points: POINTS, spawns: [SPAWN, SPAWN.map(spot)], crates: CRATES, ammo: AMMO });

  /** Houses that stand where a belt of trees or the bank of earth is. */
  const wild = (h: House) => h.x < EDGE || h.y < EDGE || h.x >= N - EDGE || h.y >= N - EDGE || BELTS.some(([x, y, w, d]) => h.x >= x && h.x < x + w && h.y >= y && h.y < y + d);
  /** The model for a prop that the other maps show as a crate or a tank. */
  const modelFor = (prop: Prop, x: number, y: number, v: number) => (plan.ground === 'steppe' && prop === 'crate' ? `hay${v}` : plan.ground === 'steppe' && prop === 'tall' ? `stack${v}` : prop === 'counter' ? `stone${v}` : prop === 'vat' && !VATS.some(([a, b]) => a === x && b === y) ? `crag${v}` : `${prop}${v}`);

  /** Trees along the belts, tufts everywhere, a bank of earth around it all, and signs at the depots. */
  const grow = (map: GameMap, big: Grid, things: (Thing & { big?: boolean })[]) => {
    let n = 1; const r = () => rnd(n++ * 1.31);
    for (const [x, y, w, h] of BELTS) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const at = (s: number) => ({ x: (x + i + 0.5) * CELL + (r() - 0.5) * s, y: 0, z: (y + j + 0.5) * CELL + (r() - 0.5) * s, turn: r() * 6.283, big: true });
      if (plan.ground === 'desert') { if ((i + j * w) % 2 === 0) things.push({ model: `cliff${Math.floor(r() * 3)}`, ...at(0.7), size: [0.95 + r() * 0.3, 0.8 + r() * 0.55, 0.95 + r() * 0.3] }); continue; }
      if (plan.ground === 'snow') { things.push({ model: `pine${Math.floor(r() * 3)}`, ...at(0.9), size: 0.75 + r() * 0.5 }); continue; }
      things.push({ model: `bush${Math.floor(r() * 3)}`, ...at(0.5), size: [1, 0.95 + r() * 0.35, 1] }); if ((i + j) % 2 === 0) things.push({ model: `${(x * 7 + y) % 3 === 0 ? 'oak' : 'poplar'}${Math.floor(r() * 3)}`, ...at(0.9), size: 0.8 + r() * 0.3 });
    }
    for (let k = 0; k < soil.tufts; k++) { const x = Math.floor(EDGE + r() * (N - 2 * EDGE)), y = Math.floor(EDGE + r() * (N - 2 * EDGE)), c = y * N + x; if (map.heights[c] || toRoad(x + 0.5, y + 0.5, true) < 0.6 || toRoad(x + 0.5, y + 0.5, false) < 0.3 || map.pointAt((x + 0.5) * CELL, (y + 0.5) * CELL) >= 0) continue; things.push({ model: `tuft${Math.floor(r() * 3)}`, x: (x + r()) * CELL, y: 0, z: (y + r()) * CELL, turn: r() * 6.283, size: 0.7 + r() * 0.9 }); }
    // Palms or pines right at the houses, where nobody walks or drives
    if (plan.ground !== 'steppe') for (const [x, y, w, h] of HOUSES) for (let k = 0; k < 3; k++) {
      const side = Math.floor(r() * 4), t = 0.15 + r() * 0.7, i = side === 0 ? x - 0.3 : side === 1 ? x + w + 0.3 : x + w * t, j = side === 2 ? y - 0.3 : side === 3 ? y + h + 0.3 : y + h * t, c = Math.floor(j) * N + Math.floor(i); if (map.heights[c] || Math.min(toRoad(i, j, true), toRoad(i, j, false)) < 1) continue;
      things.push({ model: `${plan.ground === 'snow' ? 'pine' : 'palm'}${Math.floor(r() * 3)}`, x: i * CELL, y: 0, z: j * CELL, turn: r() * 6.283, size: plan.ground === 'snow' ? 0.5 + r() * 0.2 : 0.8 + r() * 0.35, big: true });
    }
    // Outside the bank a few trees stand on their own
    for (let k = 0; k < 90; k++) { const a = r() * 6.283, d = N * CELL * (0.72 + r() * 0.3), x = N + Math.cos(a) * d, z = N + Math.sin(a) * d; if (x > -14 && z > -14 && x < N * CELL + 14 && z < N * CELL + 14) continue; big.at(x, z); things.push({ model: `${plan.ground === 'steppe' ? (r() < 0.6 ? 'poplar' : 'oak') : plan.ground === 'snow' ? 'pine' : r() < 0.4 ? 'palm' : 'cliff'}${Math.floor(r() * 3)}`, x, y: -0.3, z, turn: r() * 6.283, size: 1 + r() * 0.5, big: true }); }
    // The bank: up on the inside, down on the outside
    const L = N * CELL, HIGH = [[2 * EDGE, 0], [2 * EDGE - 1.1, 1.5], [2 * EDGE - 2.4, 3.1], [2 * EDGE - 4, 3.7], [-1, 2.9], [-9, -0.4]], look = soil.bank, wave = (t: number, k: number) => (k === 0 || k === 5 ? 0 : (Math.sin(t * 0.21 + k) + Math.sin(t * 0.083 + k * 2.2)) * 0.28);
    for (let side = 0; side < 4; side++) for (let t = 0; t < L; t += 6) for (let k = 0; k < HIGH.length - 1; k++) {
      // Every ring is shorter the further inside it lies, so corners meet
      const P = (u: number, m: number): P3 => { const [d, y] = HIGH[m], v = Math.max(d, Math.min(L - d, u <= 0 ? d : u >= L ? L - d : u)), q = [[v, d], [L - d, v], [L - v, L - d], [d, L - v]][side]; return [q[0], y + wave(side * L + u, m) * (u <= 0 || u >= L ? 0 : 1), q[1]]; };
      const p = [P(t + 6, k), P(t, k), P(t, k + 1), P(t + 6, k + 1)], a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), b = new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0])), f = a.lengthSq() < 0.01 ? new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[1])) : a, m = f.clone().cross(b).normalize(); if (!Number.isFinite(m.x)) continue; const over = m.y < 0; if (over) m.negate();
      const mid = p.reduce((q, v) => [q[0] + v[0] / 4, q[1] + v[2] / 4], [0, 0]); big.at(Math.max(1, Math.min(L - 1, mid[0])), Math.max(1, Math.min(L - 1, mid[1]))).quad(over ? [p[1], p[0], p[3], p[2]] : p, m.toArray() as P3, (over ? [p[1], p[0], p[3], p[2]] : p).map((v) => [v[0] + v[1] * 0.7, v[2] + v[1] * 0.7]), k > 0 && k < 3 && Math.floor(t / 6 + side * 7) % 4 === 0 ? soil.scar : look, k === 0 ? [0.75, 0.75, 1, 1] : [1, 1, 1, 1]);
    }
  }
  /** Roads and yards. The picture of the ground has loose dirt in its first number and slabs in the second. */
  const paint = (ground: Uint8Array, X: number, Z: number, houses: House[], map: GameMap) => {
    const k = X / N, near = houses.filter((h) => !wild(h));
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) {
      const o = (j * X + i) * 4, x = (i + 0.5) / k, y = (j + 0.5) / k, wave = Math.sin(x * 1.7 + y * 0.6) * 0.12 + Math.sin(y * 2.3 - x) * 0.1, hard = toRoad(x, y, true) + wave * 0.3, soft = toRoad(x, y, false) + wave, yard = Math.min(9, ...near.map((h) => Math.hypot(Math.max(h.x - x, x - h.x - h.w, 0), Math.max(h.y - y, y - h.y - h.h, 0))));
      const edge = (d: number, w: number) => Math.max(0, Math.min(1, 0.5 - d / w)), cell = Math.floor(y) * N + Math.floor(x), prop = map.heights[cell] > 0 && map.heights[cell] < WALL;
      ground[o + 1] = 255 * Math.max(edge(hard, 0.5), map.pointAt(x * CELL, y * CELL) >= 0 ? 1 : 0); ground[o] = 255 * Math.min(1, Math.max(0.1, 0.95 * edge(soft, 0.9), 0.62 * edge(hard - 0.7, 1.6), 0.8 * edge(yard - 1.1, 1.6), prop ? 0.45 : 0));
    }
  }
  /** What is a road, for the small map: 3 asphalt, 4 dirt. */
  const lanes = Uint8Array.from(map.ground, (k, c) => (map.heights[c] ? k : toRoad((c % N) + 0.5, Math.floor(c / N) + 0.5, true) < 0 ? 3 : toRoad((c % N) + 0.5, Math.floor(c / N) + 0.5, false) < 0 ? 4 : k));
  const rooms = twins(plan), land = hills(plan.ground, HOUSES); return { map, land, lanes, cars, racks, wild, rooms: (h: House) => rooms.some(([x, y]) => x === h.x && y === h.y), modelFor, grow, paint, themeOf: (old: Record<string, never>) => plan.theme(old as never) as never, shapes: (S: Surfaces) => shapes(S, plan.ground) };
}
export const FIELDS = PLANS.map(field);
