// Grid maps. Every cell has a height, so collision, bullets and bot navigation
// all read from the same array. Maps have their own size and can have raised floors.

import { FENCE, POINT } from './config.ts';
import { grow } from './layout.ts';

export const CELL = 2;
export const WALL = 4;
export const LOW = 1.1;
export const TALL = 2.2;
export const VAT = 3.2;
/** Highest step anybody walks up without jumping. */
export const STEP = 0.35;

export type Prop = 'crate' | 'tall' | 'barrel' | 'vat' | 'counter' | 'ride';
export interface Box { x: number; y: number; prop: Prop; base: number }
/** A fence stands on the west or north edge of a cell. Rails let bullets and looks through, a barrier stops both. */
export interface Fence { x: number; y: number; side: 'w' | 'n'; solid: boolean }
/** A place that both sides fight over. `cells` is the floor inside its circle. */
export interface Point { name: string; x: number; z: number; cell: number; cells: number[] }
export interface Hit { t: number; nx: number; ny: number; nz: number }
export type Cell = [number, number];
/** x, y, width, height in cells */
export type Rect = [number, number, number, number];
/** Direction that stairs climb in, as seen on the map with north at the top. */
type Way = 'n' | 's' | 'e' | 'w';

const PROP_H: Record<Prop, number> = { crate: LOW, tall: TALL, barrel: LOW, vat: VAT, counter: LOW, ride: VAT };
const mid = ([x, y]: Cell): [number, number] => [(x + 0.5) * CELL, (y + 0.5) * CELL];

export interface MapDef {
  id: string; name: string; blurb: string; size: Cell;
  /** Raised floors, and stairs that climb to `top` from the ground. */
  raised?: [Rect, number][]; stairs?: [Rect, Way, number][];
  open: Rect[];
  /** More ways cut through the walls, and buildings that stand in open places. */
  alleys?: Rect[]; blocks?: Rect[];
  /** How much wider than its plan the map is. */
  grown?: number;
  props: Partial<Record<Prop, Cell[]>>;
  /** Capture points, by letter. */
  points: Cell[];
  /** By role: Raiders, then Wardens. */
  spawns: [Cell[], Cell[]];
  crates: Cell[]; ammo: Cell[]; ice?: Rect[]; pads?: Cell[]; fences?: Fence[];
}

export class GameMap {
  readonly id: string; readonly name: string; readonly blurb: string; private readonly def: MapDef;
  /** Size in cells. */
  readonly w: number; readonly h: number;
  /** How much wider than its plan the map is. Scenery that is placed by hand follows it. */
  readonly k: number;
  /** Top of whatever stands in a cell: the floor itself, a prop on it, or a wall. */
  readonly heights: Float32Array;
  /** Floor height alone. The same as `heights` wherever somebody can walk. */
  readonly floor: Float32Array;
  /** 1 slippery ice, 2 bounce pad */
  readonly ground: Uint8Array;
  readonly props: Box[] = [];
  readonly points: Point[]; readonly spawns: [number, number][][]; readonly crateSpots: [number, number][]; readonly ammoSpots: [number, number][];
  readonly pads: Cell[]; readonly ice: Rect[];
  readonly fences: Fence[];
  /** West and north edge of every cell: 0 free, 1 rails, 2 a barrier. */
  private edges: Uint8Array;
  /** Number of the capture point that a cell belongs to, plus one. Walls cut a circle off. */
  private inside: Uint8Array;
  /** Whether somebody could walk on a cell when the map was whole. Paths always go by this, so breaking a crate costs nothing. */
  private way: Uint8Array;
  private fields = new Map<number, Uint16Array>();
  /** Prop in a cell, as a number in `props`. */
  private propIn = new Map<number, number>();
  /** Props that are gone, one digit for four of them. Only copies made with fork() change. */
  broken = '';

  constructor(d: MapDef) {
    this.def = d; this.id = d.id; this.name = d.name; this.blurb = d.blurb; this.k = d.grown ?? 1; this.pads = d.pads ?? []; this.ice = d.ice ?? []; this.fences = d.fences ?? [];
    const W = this.w = d.size[0], H = this.h = d.size[1];
    this.heights = new Float32Array(W * H).fill(WALL); this.floor = new Float32Array(W * H); this.ground = new Uint8Array(W * H);
    const lay = ([x, y, w, h]: Rect, v: (i: number, j: number) => number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.heights[j * W + i] = this.floor[j * W + i] = v(i, j); };
    for (const q of d.open) lay(q, () => 0);
    for (const [q, top] of d.raised ?? []) lay(q, () => top);
    for (const [q, way, top] of d.stairs ?? []) {
      const [x, y, w, h] = q, n = way === 'n' || way === 's' ? h : w;
      lay(q, (i, j) => (top * (way === 'n' ? y + h - j : way === 's' ? j - y + 1 : way === 'e' ? i - x + 1 : x + w - i)) / (n + 1));
    }
    for (const [x, y, w, h] of d.blocks ?? []) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { this.heights[j * W + i] = WALL; this.floor[j * W + i] = 0; }
    for (const [prop, cells] of Object.entries(d.props) as [Prop, Cell[]][]) for (const [x, y] of cells) { const base = this.floor[y * W + x]; this.heights[y * W + x] = base + PROP_H[prop]; this.propIn.set(y * W + x, this.props.length); this.props.push({ x, y, prop, base }); }
    for (const [x, y, w, h] of this.ice) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.ground[j * W + i] = 1;
    this.edges = new Uint8Array(W * H * 2); for (const q of this.fences) this.edges[(q.y * W + q.x) * 2 + (q.side === 'w' ? 0 : 1)] = q.solid ? 2 : 1;
    for (const [x, y] of this.pads) this.ground[y * W + x] = 2;
    this.way = new Uint8Array(W * H); this.heights.forEach((v, c) => { this.way[c] = +(v === this.floor[c]); });
    this.spawns = d.spawns.map((s) => s.map(mid)); this.crateSpots = d.crates.map(mid); this.ammoSpots = d.ammo.map(mid);
    this.inside = new Uint8Array(W * H);
    this.points = d.points.map((c, n) => {
      const [x, z] = mid(c), cell = c[1] * W + c[0], q = [cell]; this.inside[cell] = n + 1;
      for (let k = 0; k < q.length; k++) for (const o of [-1, 1, -W, W]) { const e = q[k] + o, [a, b] = this.cellCenter(e); if (!this.inside[e] && this.heights[e] !== WALL && Math.hypot(a - x, b - z) < POINT.r + CELL * 0.7) { this.inside[e] = n + 1; q.push(e); } }
      return { name: 'ABCDEFG'[n], x, z, cell, cells: q.filter((e) => { const [a, b] = this.cellCenter(e); return this.open(e) && Math.hypot(a - x, b - z) < POINT.r - 0.6; }) };
    });
  }

  /** A copy whose props can break. The paths of the intact map are shared. */
  fork() { const m = new GameMap(this.def); m.fields = this.fields; return m; }
  /** The prop standing in a cell, or -1. */
  propAt(c: number) { const n = this.propIn.get(c) ?? -1; return n >= 0 && this.standing(n) ? n : -1; }
  standing(n: number) { return !((parseInt(this.broken[n >> 2] ?? '0', 16) >> (n & 3)) & 1); }
  /** Removes exactly the props in the list and puts all others back. */
  setBroken(mask: string) {
    if (mask === this.broken) return;
    this.broken = mask;
    this.props.forEach((p, n) => { const c = p.y * this.w + p.x; this.heights[c] = this.standing(n) ? p.base + PROP_H[p.prop] : p.base; });
  }
  /** Takes one prop away, or puts it back. */
  breakProp(n: number, gone = true) { const d = Array.from({ length: Math.ceil(this.props.length / 4) }, (_, i) => parseInt(this.broken[i] ?? '0', 16)); if (gone) d[n >> 2] |= 1 << (n & 3); else d[n >> 2] &= ~(1 << (n & 3)); this.setBroken(d.map((v) => v.toString(16)).join('')); }
  /** How far a ray that enters a prop at `t` travels until it comes out again. */
  through(n: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number) {
    const p = this.props[n], x = p.x * CELL, z = p.y * CELL, out = (o: number, d: number, a: number, b: number) => (d > 1e-9 ? (b - o) / d : d < -1e-9 ? (a - o) / d : Infinity);
    return Math.max(t, Math.min(out(ox, dx, x, x + CELL), out(oz, dz, z, z + CELL), out(oy, dy, p.base, p.base + PROP_H[p.prop])));
  }

  cellAt(x: number, z: number) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  cellCenter(c: number): [number, number] { return mid([c % this.w, Math.floor(c / this.w)]); }
  /** Whether a cell is floor, without a wall or prop on it. */
  open(c: number) { return c >= 0 && this.heights[c] === this.floor[c]; }
  floorAt(x: number, z: number) { const c = this.cellAt(x, z); return c < 0 ? 0 : this.floor[c]; }

  /** The capture point whose circle covers a place, or -1. */
  pointAt(x: number, z: number) { const c = this.cellAt(x, z), n = c < 0 ? -1 : this.inside[c] - 1; return n >= 0 && Math.hypot(this.points[n].x - x, this.points[n].z - z) < POINT.r ? n : -1; }
  /** Yaw that looks along the way to the closest capture point, other than the one somebody stands at. */
  spawnYaw(x: number, z: number) {
    const here = this.cellAt(x, z), far = (p: Point) => { const d = this.distanceField(p.cell)[here]; return d < 7 ? 65535 : d; };
    const [nx, nz] = this.nextStep(x, z, this.points.reduce((a, b) => (far(b) < far(a) ? b : a)).cell);
    return Math.atan2(-(nx - x), -(nz - z));
  }
  /** What stands between a cell and one next to it: 0 nothing, 1 rails, 2 a barrier. */
  between(a: number, b: number) { const d = b - a; return this.edges[d === 1 ? b * 2 : d === -1 ? a * 2 : d > 0 ? b * 2 + 1 : a * 2 + 1] ?? 0; }
  /** The closest fence within `r`: the nearest point on it, its top, how far away it is and which way it runs. */
  fenceNear(x: number, z: number, r: number): { x: number; z: number; top: number; d: number; along: 'x' | 'z' } | null {
    if (!this.fences.length) return null;
    let best = null, bd = r; const W = this.w, H = this.h, i0 = Math.max(0, Math.floor((x - r) / CELL)), i1 = Math.min(W - 1, Math.floor((x + r) / CELL) + 1), j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(H - 1, Math.floor((z + r) / CELL) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const n of [0, 1]) {
      const c = j * W + i; if (!this.edges[c * 2 + n]) continue;
      const px = n ? Math.max(i * CELL, Math.min(x, (i + 1) * CELL)) : i * CELL, pz = n ? j * CELL : Math.max(j * CELL, Math.min(z, (j + 1) * CELL)), d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, top: Math.max(this.floor[c], this.floor[c - (n ? W : 1)]) + FENCE, d, along: n ? 'x' as const : 'z' as const }; }
    }
    return best;
  }
  heightAt(x: number, z: number) { const c = this.cellAt(x, z); return c < 0 ? WALL : this.heights[c]; }

  /** Marches a ray through the grid. Returns the first solid surface within `max`. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
    const W = this.w, H = this.h;
    let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = dx ? Math.abs(CELL / dx) : Infinity, tdz = dz ? Math.abs(CELL / dz) : Infinity;
    let tx = dx ? ((dx > 0 ? (i + 1) * CELL : i * CELL) - ox) / dx : Infinity;
    let tz = dz ? ((dz > 0 ? (j + 1) * CELL : j * CELL) - oz) / dz : Infinity;
    let t0 = 0, nx = 0, nz = 0;
    for (let n = 0; n < 200; n++) {
      const t1 = Math.min(tx, tz, max);
      const inside = i >= 0 && j >= 0 && i < W && j < H;
      const h = inside ? this.heights[j * W + i] : -1;
      if (inside) {
        if (oy + dy * t0 < h - 1e-6) return { t: t0, nx, ny: nx || nz ? 0 : 1, nz };
        if (dy < 0) {
          const tt = (h - oy) / dy;
          if (tt >= t0 && tt <= t1) return { t: tt, nx: 0, ny: 1, nz: 0 };
        }
      }
      if (t1 >= max) return null;
      t0 = t1;
      // A barrier on the edge that the ray crosses now
      const c = j * W + i, to = tx < tz ? c + si : c + sj * W;
      if (inside && this.edges[(tx < tz ? Math.max(c, to) * 2 : Math.max(c, to) * 2 + 1)] === 2 && oy + dy * t0 < Math.max(this.floor[c], this.floor[to]) + FENCE) return { t: t0, nx: tx < tz ? -si : 0, ny: 0, nz: tx < tz ? 0 : -sj };
      if (tx < tz) { i += si; tx += tdx; nx = -si; nz = 0; } else { j += sj; tz += tdz; nz = -sj; nx = 0; }
    }
    return null;
  }

  canSee(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz) || 1;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
  }

  /** Steps from every walkable cell to `target` on the whole map, cached per target. Raised floors can be dropped off, but only climbed by stairs. A fence takes as long as a few steps. */
  distanceField(target: number): Uint16Array {
    let f = this.fields.get(target);
    if (f) return f;
    const W = this.w, H = this.h;
    f = new Uint16Array(W * H).fill(65535);
    f[target] = 0;
    // Cells wait in the row of their distance, because a fence adds more than one step.
    const rows: number[][] = [[target]], ways = [-1, 1, -W, W];
    for (let n = 0; n < rows.length; n++) for (const c of rows[n] ?? []) {
      if (f[c] !== n) continue; const x = c % W;
      for (let k = 0; k < 4; k++) {
        const d = ways[k]; if (k === 0 ? x === 0 : k === 1 ? x === W - 1 : k === 2 ? c < W : c >= W * (H - 1)) continue;
        if (!this.way[c + d] || this.floor[c] - this.floor[c + d] > STEP) continue; const to = n + this.cost(c, c + d); if (to < f[c + d]) { f[c + d] = to; (rows[to] ??= []).push(c + d); }
      }
    }
    // Every place that somebody walks to adds one. The oldest are forgotten, but not those of the capture points.
    if (this.fields.size > 250) for (const k of this.fields.keys()) if (!this.points.some((p) => p.cell === k)) { this.fields.delete(k); break; }
    this.fields.set(target, f);
    return f;
  }

  /** Steps from one cell to the next. */
  private cost(a: number, b: number) { return this.between(a, b) ? 4 : 1; }
  /** True when a body can walk straight between two points on the floor. */
  clearWalk(ax: number, az: number, bx: number, bz: number, r = 0.5) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4) || 1; let was = this.floorAt(ax, az);
    for (let k = 1; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      // Asked thousands of times a second, so nothing is made here that would have to be cleaned up.
      for (let q = 0; q < 4; q++) { const c = this.cellAt(q & 1 ? x + r : x - r, q & 2 ? z + r : z - r); if (!this.open(c) || this.floor[c] - was > STEP) return false; }
      if (this.fenceNear(x, z, r * 0.9)) return false;
      was = this.floorAt(x, z);
    }
    return true;
  }

  /** Next point to walk to on the way to `target`. */
  nextStep(x: number, z: number, target: number): [number, number] {
    const f = this.distanceField(target), W = this.w, walk = (a: number, b: number) => this.floor[b] - this.floor[a] <= STEP;
    let c = this.cellAt(x, z);
    if (c < 0) return this.cellCenter(target);
    if (f[c] === 65535) {
      // Standing on a crate or where one was: step to the closest reachable neighbour.
      let best = c, bd = 65535;
      for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (f[c + d] < bd && (this.open(c) ? walk(c, c + d) : true)) { bd = f[c + d]; best = c + d; }
      return this.cellCenter(best);
    }
    let out = this.cellCenter(c), first = true;
    for (let n = 0; n < 7 && f[c] > 0; n++) {
      for (const d of [-1, 1, -W, W]) if (f[c + d] === f[c] - this.cost(c, c + d) && walk(c, c + d)) { c += d; break; }
      const p = this.cellCenter(c);
      if (!first && !this.clearWalk(x, z, p[0], p[1])) break;
      out = p; first = false;
    }
    return out;
  }

  /** Walkable cells within a rectangle given in metres. */
  openCells(x0: number, z0: number, x1: number, z1: number) {
    const out: number[] = [];
    for (let c = 0; c < this.w * this.h; c++) {
      const [x, z] = this.cellCenter(c);
      if (this.open(c) && x > x0 && x < x1 && z > z0 && z < z1) out.push(c);
    }
    return out;
  }
}

const VALLEY = 58, YARD: Cell[] = [[23, 55], [26, 55], [29, 55], [32, 55], [35, 55]];
/** The same place seen from the other side of a square plan. */
const turned = ([x, y]: Cell): Cell => [VALLEY - 1 - x, VALLEY - 1 - y], twice = (a: Cell[]) => [...a, ...a.map(turned)], both = (a: Rect[]) => [...a, ...a.map(([x, y, w, h]): Rect => [VALLEY - x - w, VALLEY - y - h, w, h])];

// All numbers below are cells of a plan. The full size of a map comes from grow().
export const MAPS: GameMap[] = [
  new GameMap(grow({
    id: 'brine', name: 'Fuel Depot', blurb: 'Tank farm at sunset, three lanes', size: [32, 36],
    open: [[12, 1, 8, 4], [8, 3, 4, 3], [20, 3, 4, 3], [2, 5, 9, 8], [21, 5, 9, 8], [14, 5, 4, 4], [12, 9, 8, 8], [11, 9, 1, 3], [20, 9, 1, 3],
      [3, 13, 4, 12], [25, 13, 4, 12], [14, 17, 4, 8], [2, 25, 28, 3], [11, 28, 10, 6], [7, 19, 7, 2], [18, 15, 7, 2], [7, 14, 3, 3], [22, 19, 3, 3]],
    alleys: [[9.5, 21, 1.3, 4], [20, 17, 1.3, 8], [18, 20, 4, 1.2]],
    blocks: [[15, 29, 2, 1], [11, 26, 1.5, 1], [20, 26, 1.5, 1], [7.5, 9.8, 1.3, 1.2], [24.6, 6.7, 1.4, 1.2], [26.5, 10.6, 1.3, 1], [13, 14.6, 1.2, 1.2], [17.5, 10.2, 1.3, 1.1], [4.5, 19.5, 1.2, 2], [26.3, 15.5, 1.2, 2], [15.4, 18.5, 1.2, 2]],
    props: {
      vat: [[5, 8], [6, 8], [15, 12], [16, 12], [15, 13], [16, 13]],
      crate: [[3, 6], [9, 10], [8, 6], [4, 11], [12, 15], [19, 10], [14, 20], [17, 23], [5, 17], [28, 6], [22, 11], [23, 8], [26, 18], [9, 26], [22, 25], [8, 15], [14, 6]],
      tall: [[4, 6], [9, 11], [27, 6], [12, 16], [23, 7], [17, 22], [6, 23], [25, 23], [28, 14]],
      barrel: [[2, 12], [29, 12], [19, 16], [3, 15], [12, 9], [25, 26], [5, 26]],
      counter: [[25, 9], [26, 9], [27, 9], [13, 2], [18, 2]],
    },
    points: [[4, 16], [15, 18], [27, 16]],
    spawns: [[[13, 31], [15, 31], [17, 31], [19, 31]], [[14, 3], [15, 3], [16, 3], [17, 3]]],
    crates: [[9, 14], [23, 20], [13, 12], [18, 12], [3, 9], [28, 10], [10, 19], [21, 15], [3, 26], [28, 26], [15, 8]],
    ammo: [[8, 9], [22, 7], [14, 11], [6, 19], [27, 21], [15, 26], [17, 6]],
  }, 2.1)),
  new GameMap(grow({
    id: 'fair', name: 'Proving Ground', blurb: 'Desert test site, open middle, launch pads', size: [32, 36],
    open: [[2, 28, 8, 6], [22, 2, 8, 6], [2, 3, 10, 9], [20, 24, 10, 9], [9, 12, 14, 12], [3, 12, 4, 16], [25, 8, 4, 16], [12, 4, 10, 4], [10, 28, 10, 4],
      [7, 16, 2, 3], [23, 17, 2, 3], [15, 8, 3, 4], [14, 24, 3, 4]],
    alleys: [[20.5, 8, 1.3, 4], [10.5, 24, 1.3, 4]],
    blocks: [[5.5, 8.3, 1.3, 1.3], [10, 7, 1, 1.4], [25.8, 27.3, 1.4, 1.3], [21.5, 28.3, 1.2, 1.5], [11.2, 17.5, 1.3, 1.8], [19.6, 16.2, 1.3, 1.8], [13, 21.6, 1.3, 1.2], [17.8, 12.9, 1.3, 1.2], [6.5, 29.3, 1.5, 1.4], [24, 3.7, 1.5, 1.3], [4.4, 15.5, 1.2, 1.8], [26.4, 18.3, 1.2, 1.8], [17.5, 5.4, 1.6, 1.2], [12.5, 29.3, 1.6, 1.3]],
    props: {
      ride: [[14, 16], [15, 16], [16, 16], [17, 16], [14, 17], [15, 17], [16, 17], [17, 17], [14, 18], [15, 18], [16, 18], [17, 18], [14, 19], [15, 19], [16, 19], [17, 19]],
      vat: [[7, 6], [24, 29]],
      crate: [[4, 5], [9, 9], [10, 13], [21, 14], [10, 22], [21, 21], [3, 18], [28, 16], [16, 5], [15, 30], [22, 26], [27, 31], [12, 20], [19, 15], [27, 9], [4, 26]],
      tall: [[5, 5], [10, 14], [21, 22], [6, 20], [25, 14], [26, 31], [13, 6], [18, 29]],
      barrel: [[3, 10], [28, 25], [12, 12], [19, 23], [22, 18], [9, 17], [19, 4], [12, 31]],
      counter: [[7, 9], [8, 9], [23, 26], [24, 26], [15, 13], [16, 13], [15, 22], [16, 22]],
    },
    points: [[4, 17], [16, 13], [15, 22], [27, 18], [15, 30]],
    spawns: [[[2, 32], [3, 32], [4, 32], [5, 32]], [[24, 7], [25, 7], [26, 7], [27, 7]]],
    crates: [[12, 17], [19, 18], [16, 10], [15, 26], [3, 14], [28, 21], [17, 6], [14, 29], [10, 5], [21, 30]],
    ammo: [[8, 4], [23, 31], [13, 14], [18, 21], [4, 20], [27, 14], [11, 6], [16, 28]],
    pads: [[11, 15], [20, 20], [5, 23], [26, 12]],
  }, 2.1)),
  new GameMap(grow({
    id: 'peak', name: 'Summit Post', blurb: 'Mountain outpost, frozen pond', size: [32, 36],
    open: [[1, 14, 5, 8], [26, 14, 5, 8], [12, 3, 9, 8], [11, 25, 10, 8], [2, 5, 3, 9], [5, 5, 7, 3], [27, 6, 3, 8], [21, 6, 6, 3],
      [2, 22, 3, 9], [5, 28, 6, 3], [27, 22, 3, 8], [21, 27, 6, 3], [6, 16, 20, 4], [12, 14, 8, 8], [13, 11, 2, 3], [18, 11, 2, 3], [12, 22, 2, 3], [17, 22, 3, 3],
      [7, 8, 3, 8], [23, 20, 3, 7]],
    alleys: [[20, 12, 7, 1.2], [5, 24, 7, 1.2], [24, 9, 1.2, 7], [8.5, 20, 1.2, 8]],
    blocks: [[14, 7.3, 1.3, 1.2], [18.4, 7, 1.2, 1.1], [14.2, 26.8, 1.4, 1.1], [17.6, 29.8, 1.2, 1.2], [8.6, 17.3, 1.6, 1.4], [21.8, 17.2, 1.6, 1.4], [8, 11, 1, 1.5], [23.9, 22, 1.1, 1.2]],
    props: {
      vat: [[16, 6], [15, 29], [16, 29]],
      crate: [[13, 4], [19, 9], [13, 9], [19, 27], [12, 31], [7, 13], [25, 24], [9, 16], [22, 19], [3, 9], [28, 11], [3, 26], [28, 25], [12, 15], [19, 20], [8, 28]],
      tall: [[14, 4], [18, 31], [9, 5], [23, 8], [23, 27], [7, 19], [24, 16], [12, 26]],
      barrel: [[20, 4], [12, 7], [20, 32], [4, 16], [27, 19], [19, 14], [12, 21]],
      counter: [[18, 5], [19, 5], [13, 28], [18, 28]],
    },
    points: [[16, 7], [15, 17], [16, 28]],
    spawns: [[[2, 16], [2, 17], [2, 18], [2, 19]], [[29, 16], [29, 17], [29, 18], [29, 19]]],
    crates: [[8, 10], [24, 22], [15, 15], [16, 20], [3, 6], [28, 28], [10, 18], [21, 17], [17, 9], [14, 31]],
    ammo: [[14, 6], [17, 31], [11, 17], [20, 18], [2, 11], [29, 23], [8, 6], [22, 28]],
    ice: [[13, 16, 6, 4]],
  }, 2.5)),
  new GameMap(grow({
    id: 'harbour', name: 'Old Harbour', blurb: 'Long quay, tunnels and a raised loading dock', size: [44, 50],
    open: [
      // Raider yard, the way west and the tunnels to B
      [15, 42, 14, 6], [4, 42, 11, 3], [3, 33, 6, 10], [5, 25, 3, 8], [8, 27, 10, 3],
      // B, with its back door to the Wardens
      [2, 9, 13, 12], [5, 21, 3, 4], [15, 11, 4, 3], [15, 17, 3, 2],
      // Middle
      [18, 17, 6, 25], [17, 10, 7, 7],
      // Warden yard
      [15, 3, 13, 7],
      // The long quay, its gate and the way up to A
      [29, 43, 9, 3], [35, 34, 7, 12], [37, 29, 3, 5], [35, 17, 7, 12],
      // Short way from the middle
      [24, 25, 6, 3], [28, 21, 3, 5],
      // Wardens to A
      [28, 5, 3, 3],
    ],
    raised: [[[31, 4, 11, 9], 1.2], [[27, 12, 4, 6], 1.2]],
    stairs: [[[28, 5, 3, 3], 'e', 1.2], [[36, 13, 4, 4], 'n', 1.2], [[28, 18, 3, 3], 'n', 1.2]],
    alleys: [[9, 35, 9, 1.5], [12, 36.5, 3, 3], [24, 32, 13, 1.5], [11, 21, 1.5, 6]],
    blocks: [[25.5, 43.5, 2, 1.5], [5, 12.4, 2, 1.2], [9.5, 17, 2, 1], [20, 20, 2, 2.5], [20, 31, 2, 3], [20, 37, 2, 2], [19.5, 12, 2.5, 2], [25, 5.4, 1.5, 1.5], [37.5, 19.5, 2, 2], [38, 26, 1.5, 1.5], [37.5, 36, 2, 3], [38, 41, 1.5, 2], [5, 37, 2, 2.5], [36.5, 7.5, 2, 1.5]],
    props: {
      vat: [[7, 14], [8, 14], [7, 15], [8, 15], [21, 8], [38, 23]],
      crate: [[3, 11], [12, 10], [4, 18], [12, 18], [16, 12], [19, 14], [22, 19], [18, 24], [22, 30], [19, 35], [23, 38], [6, 28], [12, 27], [15, 29], [5, 36], [7, 40], [35, 21], [40, 19], [36, 27], [40, 32], [36, 37], [40, 41], [31, 45], [33, 7], [39, 5], [36, 10], [28, 14], [26, 27], [18, 44], [25, 46], [20, 5], [25, 8], [34, 11]],
      tall: [[4, 11], [13, 18], [21, 24], [18, 30], [22, 35], [41, 23], [35, 24], [36, 38], [10, 29], [18, 14], [3, 36], [17, 4]],
      barrel: [[2, 20], [14, 9], [23, 25], [23, 17], [35, 34], [41, 28], [15, 42], [28, 47], [8, 33], [41, 12], [31, 4], [24, 13], [5, 44]],
      counter: [[10, 13], [10, 16], [35, 5], [36, 5], [24, 4]],
    },
    points: [[8, 14], [20, 26], [37, 9], [38, 35], [5, 36]],
    spawns: [[[19, 45], [21, 45], [23, 45], [21, 47]], [[19, 6], [21, 6], [23, 6], [19, 8]]],
    crates: [[6, 26], [20, 27], [38, 31], [29, 23], [3, 9], [40, 10], [20, 40], [37, 19], [16, 18], [13, 28], [38, 44]],
    ammo: [[13, 11], [41, 5], [6, 34], [39, 36], [23, 22], [29, 13], [17, 15], [19, 33], [6, 22]],
    pads: [[27, 26], [36, 18]],
  }, 1.8)),
  new GameMap(grow({
    id: 'bazaar', name: 'Night Bazaar', blurb: 'Town under curfew, a balcony and a busy middle', size: [50, 44],
    open: [
      [1, 18, 7, 9],
      // North: back streets to B
      [4, 8, 3, 10], [4, 5, 14, 4], [15, 9, 3, 4], [18, 5, 7, 3],
      // B and the Wardens' ways in
      [25, 2, 12, 11], [37, 4, 9, 3], [43, 7, 3, 11],
      // Middle street, with the underpass to B
      [8, 20, 11, 5], [18, 17, 10, 11], [28, 20, 7, 4], [20, 12, 3, 5], [23, 12, 2, 3],
      // Market between the middle, B and the Wardens
      [35, 16, 4, 9], [36, 13, 3, 3], [39, 19, 3, 3],
      // Warden yard
      [42, 18, 7, 9],
      // South: ramp and balcony to A
      [3, 27, 3, 12], [6, 32, 10, 4], [16, 32, 6, 3], [6, 37, 4, 3],
      // A
      [22, 30, 13, 11], [24, 28, 3, 2], [35, 25, 3, 6], [35, 33, 11, 3], [43, 27, 3, 6],
    ],
    raised: [[[13, 37, 9, 3], 1.2], [[22, 36, 2, 5], 1.2]],
    stairs: [[[10, 37, 3, 3], 'e', 1.2], [[24, 38, 3, 3], 'w', 1.2]],
    alleys: [[11, 9, 1.5, 11], [12.5, 12.5, 3, 2.5], [12, 25, 1.5, 7], [29, 13, 1.5, 7], [30, 24, 1.5, 6]],
    blocks: [[5.3, 21.5, 1.2, 2], [28, 9, 1.5, 1.5], [33, 5, 1, 2], [19.3, 18.3, 1.5, 1.5], [25.7, 25.2, 1.3, 1.3], [19.3, 25.3, 1.5, 1.2], [25.5, 18, 1.2, 1.5], [11.5, 21.7, 3, 1.6], [30.5, 21.4, 2, 1.2], [43.5, 21.5, 1.2, 2], [26.5, 32.5, 1.5, 1.5], [31.5, 36, 1.5, 1.3], [9.5, 33.3, 2, 1.4], [9, 6.3, 2.5, 1.4]],
    props: {
      ride: [[22, 21], [23, 21], [24, 21], [22, 22], [23, 22], [24, 22], [22, 23], [23, 23], [24, 23]],
      vat: [[30, 7], [31, 7], [29, 35], [29, 36]],
      crate: [[5, 11], [9, 6], [14, 8], [16, 11], [21, 6], [26, 4], [34, 3], [27, 10], [34, 11], [40, 5], [44, 10], [11, 21], [14, 23], [19, 18], [26, 26], [30, 21], [33, 23], [36, 18], [38, 23], [4, 31], [8, 33], [12, 34], [18, 33], [23, 32], [33, 31], [26, 36], [33, 38], [36, 28], [40, 34], [44, 30], [16, 38], [6, 20], [46, 20], [20, 15]],
      tall: [[27, 4], [35, 11], [13, 20], [19, 26], [27, 18], [35, 20], [3, 34], [32, 31], [34, 38], [12, 5], [7, 38], [43, 15]],
      barrel: [[4, 5], [24, 7], [36, 2], [25, 12], [27, 27], [18, 22], [37, 13], [22, 30], [34, 40], [45, 35], [15, 32], [2, 26], [48, 18], [21, 39]],
      counter: [[10, 24], [15, 20], [36, 24], [30, 12], [31, 12], [27, 40], [28, 40], [37, 35]],
    },
    points: [[30, 7], [7, 34], [22, 25], [36, 19], [27, 34]],
    spawns: [[[2, 20], [2, 22], [2, 24], [4, 22]], [[47, 20], [47, 22], [47, 24], [45, 22]]],
    crates: [[5, 14], [21, 13], [16, 7], [20, 24], [26, 19], [32, 22], [37, 15], [14, 33], [20, 38], [36, 30], [44, 13], [30, 9]],
    ammo: [[11, 7], [35, 6], [9, 22], [37, 21], [4, 36], [24, 40], [33, 33], [25, 17], [44, 28]],
    pads: [[5, 9], [36, 27]],
  }, 1.8)),
  new GameMap(grow({
    id: 'glacier', name: 'Glacier Station', blurb: 'Frozen yard under a high platform, very long halls', size: [46, 48],
    open: [
      // Yards of both squads
      [2, 39, 10, 7], [34, 11, 10, 7],
      // West and north halls to A
      [3, 17, 3, 22], [6, 26, 3, 4], [37, 3, 4, 8], [17, 3, 20, 3], [27, 6, 3, 3],
      [3, 5, 14, 12],
      // South and east halls to B
      [12, 41, 18, 3], [16, 38, 3, 3], [40, 18, 3, 14], [37, 24, 3, 3],
      [30, 32, 14, 12],
      // Frozen yard and its exits
      [14, 15, 18, 18], [9, 31, 5, 3], [9, 34, 3, 5], [32, 14, 2, 3], [10, 17, 4, 3], [19, 6, 3, 9], [32, 28, 2, 4], [24, 33, 3, 8],
    ],
    raised: [[[19, 21, 8, 6], 1.2], [[27, 23, 13, 3], 1.2]],
    stairs: [[[19, 27, 3, 3], 'n', 1.2], [[24, 18, 3, 3], 's', 1.2], [[37, 26, 3, 3], 'n', 1.2]],
    alleys: [[6, 22, 8, 1.5], [32, 19.5, 8, 1.5], [20, 33, 1.5, 8], [23, 6, 1.5, 9], [24.5, 10, 3.5, 2.5]],
    blocks: [[11.5, 12.2, 1.6, 1.3], [4.2, 9, 1.2, 2], [15.5, 16.2, 2, 1.5], [29.3, 27.5, 1.6, 1.4], [16, 28.5, 1.6, 1.6], [21.5, 16.2, 2, 1.4], [9.5, 40.5, 1.3, 1.5], [40.5, 14, 1.8, 1.5], [32.6, 38.5, 1.5, 1.5], [40, 36.5, 1, 2]],
    props: {
      vat: [[9, 10], [10, 10], [36, 37], [37, 37], [22, 23], [23, 23]],
      crate: [[4, 7], [14, 7], [6, 14], [13, 13], [20, 4], [29, 3], [21, 10], [16, 17], [29, 17], [15, 24], [17, 30], [28, 29], [30, 21], [4, 22], [5, 33], [8, 27], [38, 7], [41, 21], [42, 28], [32, 34], [41, 35], [33, 41], [40, 42], [15, 42], [22, 41], [27, 43], [25, 36], [10, 35], [20, 25], [25, 22], [5, 41], [39, 13], [31, 26], [34, 23]],
      tall: [[5, 7], [13, 14], [25, 5], [30, 17], [16, 24], [18, 30], [3, 27], [42, 29], [41, 36], [33, 42], [19, 43], [35, 16], [10, 43], [28, 30], [19, 11]],
      barrel: [[3, 16], [16, 5], [36, 5], [31, 15], [14, 32], [24, 38], [43, 43], [30, 32], [43, 17], [2, 39], [21, 14], [27, 19], [11, 33]],
      counter: [[7, 8], [12, 11], [34, 35], [39, 39]],
    },
    points: [[9, 11], [18, 40], [20, 26], [28, 5], [35, 39]],
    spawns: [[[4, 42], [6, 42], [8, 42], [6, 44]], [[36, 11], [37, 11], [39, 11], [38, 13]]],
    crates: [[7, 28], [20, 8], [28, 7], [38, 25], [17, 39], [25, 34], [15, 19], [30, 30], [4, 12], [42, 40], [23, 20], [11, 32]],
    ammo: [[4, 30], [24, 4], [41, 24], [20, 42], [12, 8], [35, 40], [17, 27], [29, 19], [26, 24]],
    ice: [[15, 19, 4, 5], [28, 18, 3, 5], [22, 28, 6, 4]],
  }, 1.8)),
  new GameMap(grow({
    id: 'valley', name: 'Iron Valley', blurb: 'Factory town, the largest map, five points', size: [VALLEY, VALLEY],
    // Both halves are the same plan, turned around the middle.
    open: both([
      // Yard, the road in front of it and the square with the closest point
      [20, 50, 18, 7], [5, 46, 48, 4], [23, 37, 12, 9],
      // Avenues to the west and the east
      [4, 30, 6, 16], [48, 30, 6, 16], [3, 23, 13, 12],
      // Side streets
      [13, 34, 4, 13], [41, 34, 4, 13], [16, 38, 8, 3], [34, 38, 8, 3],
      // Middle
      [21, 22, 16, 14], [26, 34, 6, 4], [15, 27, 7, 4],
    ]),
    raised: [[[26, 26, 6, 6], 1.2]],
    stairs: [[[27.5, 32, 3, 3], 'n', 1.2], [[27.5, 23, 3, 3], 's', 1.2], [[23, 27.5, 3, 3], 'e', 1.2], [[32, 27.5, 3, 3], 'w', 1.2]],
    alleys: both([[10, 40, 4, 1.5], [44, 41, 5, 1.5], [18.5, 30, 1.5, 9]]),
    blocks: both([[24.5, 40, 2, 2], [31.3, 42, 2, 2], [22, 32.5, 2, 2], [34, 32.5, 2, 2], [5, 31.5, 2, 1.6], [12.3, 24.6, 2, 2], [12.6, 31.5, 1.6, 2], [6.2, 37, 1.6, 3], [25, 52.4, 2, 1.4], [31, 52.4, 2, 1.4], [11, 47.2, 3, 1.4], [43, 47.2, 3, 1.4], [27, 47.4, 4, 1.2], [50, 36, 1.6, 3], [14.3, 41.5, 1.3, 2]]),
    props: {
      vat: twice([[8, 25], [9, 25], [33, 39], [33, 40], [21, 51], [36, 51]]),
      crate: twice([[7, 33], [14, 28], [8, 30], [5, 41], [8, 44], [16, 36], [15, 45], [24, 38], [29, 43], [33, 45], [20, 48], [36, 47], [43, 38], [42, 44], [52, 33], [49, 41], [24, 24], [22, 28], [18, 39], [38, 39], [18, 28], [28, 36]]),
      tall: twice([[6, 27], [13, 29], [9, 36], [16, 42], [27, 44], [25, 34], [41, 41], [51, 44], [23, 47], [37, 53]]),
      barrel: twice([[4, 35], [15, 24], [17, 47], [34, 37], [44, 35], [53, 38], [22, 23], [30, 50]]),
      counter: twice([[8, 28], [9, 28], [27, 41], [28, 41], [24, 30], [46, 48]]),
    },
    points: [[9, 28], [29, 41], [29, 29], [28, 16], [48, 29]],
    spawns: [YARD, YARD.map(turned)],
    crates: twice([[11, 30], [6, 39], [14, 39], [20, 39], [30, 39], [38, 48], [50, 40], [22, 34], [9, 48]]),
    ammo: twice([[5, 24], [7, 43], [25, 45], [35, 35], [47, 46], [16, 33], [29, 51]]),
  }, 2.1)),
];
/** Map choice meaning "pick one at random when the match starts". */
export const RANDOM_MAP = -1;
/** The map a new player starts with. */
export const LARGEST = MAPS.findIndex((m) => m.id === 'valley');
