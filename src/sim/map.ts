// Grid maps. Every cell has a height, so collision, bullets and bot navigation
// all read from the same array. All maps share one grid size.

export const CELL = 2;
export const W = 32;
export const H = 36;
export const WALL = 4;
export const LOW = 1.1;
export const TALL = 2.2;
export const VAT = 3.2;

export type Prop = 'crate' | 'tall' | 'barrel' | 'vat' | 'counter' | 'ride';
export interface Box { x: number; y: number; prop: Prop }
export interface Site { name: string; x0: number; z0: number; x1: number; z1: number }
export interface Hit { t: number; nx: number; ny: number; nz: number }
type Cell = [number, number];
/** x, y, width, height in cells */
type Rect = [number, number, number, number];

const PROP_H: Record<Prop, number> = { crate: LOW, tall: TALL, barrel: LOW, vat: VAT, counter: LOW, ride: VAT };
const mid = ([x, y]: Cell): [number, number] => [(x + 0.5) * CELL, (y + 0.5) * CELL];

export const cellAt = (x: number, z: number) => {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
};
export const cellCenter = (c: number): [number, number] => mid([c % W, Math.floor(c / W)]);

interface MapDef {
  id: string; name: string; blurb: string;
  open: Rect[]; props: Partial<Record<Prop, Cell[]>>;
  sites: [Rect, Rect];
  /** By role: Raiders, then Wardens. */
  spawns: [Cell[], Cell[]];
  crates: Cell[]; ammo: Cell[]; middle: Rect; ice?: Rect[]; pads?: Cell[];
}

export class GameMap {
  readonly id: string; readonly name: string; readonly blurb: string;
  readonly heights = new Float32Array(W * H).fill(WALL);
  /** 1 slippery ice, 2 bounce pad */
  readonly ground = new Uint8Array(W * H);
  readonly props: Box[] = [];
  readonly sites: Site[]; readonly spawns: [number, number][][]; readonly crateSpots: [number, number][]; readonly ammoSpots: [number, number][];
  readonly pads: Cell[]; readonly ice: Rect[];
  readonly siteCells: number[][]; readonly midCells: number[];
  private fields = new Map<number, Uint16Array>();

  constructor(d: MapDef) {
    this.id = d.id; this.name = d.name; this.blurb = d.blurb; this.pads = d.pads ?? []; this.ice = d.ice ?? [];
    for (const [x, y, w, h] of d.open) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.heights[j * W + i] = 0;
    for (const [prop, cells] of Object.entries(d.props) as [Prop, Cell[]][]) for (const [x, y] of cells) { this.heights[y * W + x] = PROP_H[prop]; this.props.push({ x, y, prop }); }
    for (const [x, y, w, h] of this.ice) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.ground[j * W + i] = 1;
    for (const [x, y] of this.pads) this.ground[y * W + x] = 2;
    this.sites = d.sites.map(([x, y, w, h], i) => ({ name: 'AB'[i], x0: x * CELL, z0: y * CELL, x1: (x + w) * CELL, z1: (y + h) * CELL }));
    this.spawns = d.spawns.map((s) => s.map(mid)); this.crateSpots = d.crates.map(mid); this.ammoSpots = d.ammo.map(mid);
    this.siteCells = this.sites.map((s) => this.openCells(s.x0, s.z0, s.x1, s.z1));
    const [mx, my, mw, mh] = d.middle; this.midCells = this.openCells(mx * CELL, my * CELL, (mx + mw) * CELL, (my + mh) * CELL);
  }

  siteAt(x: number, z: number) { return this.sites.findIndex((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1); }
  /** The site whose centre is closest. */
  nearSite(x: number, z: number) {
    const d = this.sites.map((s) => Math.hypot((s.x0 + s.x1) / 2 - x, (s.z0 + s.z1) / 2 - z));
    return d[0] < d[1] ? 0 : 1;
  }
  /** Yaw that looks from a spawn along the way to the middle of the map. */
  spawnYaw(x: number, z: number) {
    const [nx, nz] = this.nextStep(x, z, this.midCells[Math.floor(this.midCells.length / 2)]);
    return Math.atan2(-(nx - x), -(nz - z));
  }
  heightAt(x: number, z: number) { const c = cellAt(x, z); return c < 0 ? WALL : this.heights[c]; }

  /** Marches a ray through the grid. Returns the first solid surface within `max`. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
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
      if (tx < tz) { i += si; tx += tdx; nx = -si; nz = 0; } else { j += sj; tz += tdz; nz = -sj; nx = 0; }
    }
    return null;
  }

  canSee(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz) || 1;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
  }

  /** Steps from every walkable cell to `target`, cached per target. */
  distanceField(target: number): Uint16Array {
    let f = this.fields.get(target);
    if (f) return f;
    f = new Uint16Array(W * H).fill(65535);
    f[target] = 0;
    const q = [target];
    for (let n = 0; n < q.length; n++) {
      const c = q[n], x = c % W;
      for (const [d, ok] of [[-1, x > 0], [1, x < W - 1], [-W, c >= W], [W, c < W * (H - 1)]] as [number, boolean][]) {
        if (ok && this.heights[c + d] === 0 && f[c + d] === 65535) { f[c + d] = f[c] + 1; q.push(c + d); }
      }
    }
    this.fields.set(target, f);
    return f;
  }

  /** True when a body can walk straight between two points on the floor. */
  clearWalk(ax: number, az: number, bx: number, bz: number, r = 0.5) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4) || 1;
    for (let k = 1; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      if (this.heightAt(x - r, z - r) || this.heightAt(x + r, z - r) || this.heightAt(x - r, z + r) || this.heightAt(x + r, z + r)) return false;
    }
    return true;
  }

  /** Next point to walk to on the way to `target`. */
  nextStep(x: number, z: number, target: number): [number, number] {
    const f = this.distanceField(target);
    let c = cellAt(x, z);
    if (c < 0) return cellCenter(target);
    if (f[c] === 65535) {
      // Standing on a crate: step to the closest reachable neighbour.
      let best = c, bd = 65535;
      for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (f[c + d] < bd) { bd = f[c + d]; best = c + d; }
      return cellCenter(best);
    }
    let out = cellCenter(c), first = true;
    for (let n = 0; n < 7 && f[c] > 0; n++) {
      for (const d of [-1, 1, -W, W]) if (f[c + d] === f[c] - 1) { c += d; break; }
      const p = cellCenter(c);
      if (!first && !this.clearWalk(x, z, p[0], p[1])) break;
      out = p; first = false;
    }
    return out;
  }

  /** Walkable cells within a rectangle given in metres. */
  openCells(x0: number, z0: number, x1: number, z1: number) {
    const out: number[] = [];
    for (let c = 0; c < W * H; c++) {
      const [x, z] = cellCenter(c);
      if (this.heights[c] === 0 && x > x0 && x < x1 && z > z0 && z < z1) out.push(c);
    }
    return out;
  }
}

export const MAPS: GameMap[] = [
  new GameMap({
    id: 'brine', name: 'Brine Works', blurb: 'Seaside pickle factory, three lanes',
    open: [[12, 1, 8, 4], [8, 3, 4, 3], [20, 3, 4, 3], [2, 5, 9, 8], [21, 5, 9, 8], [14, 5, 4, 4], [12, 9, 8, 8], [11, 9, 1, 3], [20, 9, 1, 3],
      [3, 13, 4, 12], [25, 13, 4, 12], [14, 17, 4, 8], [2, 25, 28, 3], [11, 28, 10, 6], [7, 19, 7, 2], [18, 15, 7, 2], [7, 14, 3, 3], [22, 19, 3, 3]],
    props: {
      vat: [[5, 8], [6, 8], [15, 12], [16, 12], [15, 13], [16, 13]],
      crate: [[3, 6], [9, 10], [8, 6], [4, 11], [12, 15], [19, 10], [14, 20], [17, 23], [5, 17], [28, 6], [22, 11], [23, 8], [26, 18], [9, 26], [22, 25], [8, 15], [14, 6]],
      tall: [[4, 6], [9, 11], [27, 6], [12, 16], [23, 7], [17, 22], [6, 23], [25, 23], [28, 14]],
      barrel: [[2, 12], [29, 12], [19, 16], [3, 15], [12, 9], [25, 26], [5, 26]],
      counter: [[25, 9], [26, 9], [27, 9], [13, 2], [18, 2]],
    },
    sites: [[3, 7, 6, 5], [23, 6, 6, 6]],
    spawns: [[[13, 31], [15, 31], [17, 31], [19, 31]], [[14, 3], [15, 3], [16, 3], [17, 3]]],
    crates: [[9, 14], [23, 20], [13, 12], [18, 12], [3, 9], [28, 10], [10, 19], [21, 15], [3, 26], [28, 26], [15, 8]],
    ammo: [[8, 9], [22, 7], [14, 11], [6, 19], [27, 21], [15, 26], [17, 6]],
    middle: [12, 9, 8, 8],
  }),
  new GameMap({
    id: 'fair', name: 'Wobbly Fair', blurb: 'Funfair at dusk, open middle, bounce pads',
    open: [[2, 28, 8, 6], [22, 2, 8, 6], [2, 3, 10, 9], [20, 24, 10, 9], [9, 12, 14, 12], [3, 12, 4, 16], [25, 8, 4, 16], [12, 4, 10, 4], [10, 28, 10, 4],
      [7, 16, 2, 3], [23, 17, 2, 3], [15, 8, 3, 4], [14, 24, 3, 4]],
    props: {
      ride: [[14, 16], [15, 16], [16, 16], [17, 16], [14, 17], [15, 17], [16, 17], [17, 17], [14, 18], [15, 18], [16, 18], [17, 18], [14, 19], [15, 19], [16, 19], [17, 19]],
      vat: [[7, 6], [24, 29]],
      crate: [[4, 5], [9, 9], [10, 13], [21, 14], [10, 22], [21, 21], [3, 18], [28, 16], [16, 5], [15, 30], [22, 26], [27, 31], [12, 20], [19, 15], [27, 9], [4, 26]],
      tall: [[5, 5], [10, 14], [21, 22], [6, 20], [25, 14], [26, 31], [13, 6], [18, 29]],
      barrel: [[3, 10], [28, 25], [12, 12], [19, 23], [22, 18], [9, 17], [19, 4], [12, 31]],
      counter: [[7, 9], [8, 9], [23, 26], [24, 26], [15, 13], [16, 13], [15, 22], [16, 22]],
    },
    sites: [[3, 4, 7, 7], [23, 25, 6, 7]],
    spawns: [[[2, 32], [3, 32], [4, 32], [5, 32]], [[24, 7], [25, 7], [26, 7], [27, 7]]],
    crates: [[12, 17], [19, 18], [16, 10], [15, 26], [3, 14], [28, 21], [17, 6], [14, 29], [10, 5], [21, 30]],
    ammo: [[8, 4], [23, 31], [13, 14], [18, 21], [4, 20], [27, 14], [11, 6], [16, 28]],
    middle: [9, 12, 14, 12],
    pads: [[11, 15], [20, 20], [5, 23], [26, 12]],
  }),
  new GameMap({
    id: 'peak', name: 'Snowcone Peak', blurb: 'Mountain ice cream plant, slippery pond',
    open: [[1, 14, 5, 8], [26, 14, 5, 8], [12, 3, 9, 8], [11, 25, 10, 8], [2, 5, 3, 9], [5, 5, 7, 3], [27, 6, 3, 8], [21, 6, 6, 3],
      [2, 22, 3, 9], [5, 28, 6, 3], [27, 22, 3, 8], [21, 27, 6, 3], [6, 16, 20, 4], [12, 14, 8, 8], [13, 11, 2, 3], [18, 11, 2, 3], [12, 22, 2, 3], [17, 22, 3, 3],
      [7, 8, 3, 8], [23, 20, 3, 7]],
    props: {
      vat: [[16, 6], [15, 29], [16, 29]],
      crate: [[13, 4], [19, 9], [13, 9], [19, 27], [12, 31], [7, 13], [25, 24], [9, 16], [22, 19], [3, 9], [28, 11], [3, 26], [28, 25], [12, 15], [19, 20], [8, 28]],
      tall: [[14, 4], [18, 31], [9, 5], [23, 8], [23, 27], [7, 19], [24, 16], [12, 26]],
      barrel: [[20, 4], [12, 7], [20, 32], [4, 16], [27, 19], [19, 14], [12, 21]],
      counter: [[18, 5], [19, 5], [13, 28], [18, 28]],
    },
    sites: [[13, 4, 7, 6], [12, 26, 8, 6]],
    spawns: [[[2, 16], [2, 17], [2, 18], [2, 19]], [[29, 16], [29, 17], [29, 18], [29, 19]]],
    crates: [[8, 10], [24, 22], [15, 15], [16, 20], [3, 6], [28, 28], [10, 18], [21, 17], [17, 9], [14, 31]],
    ammo: [[14, 6], [17, 31], [11, 17], [20, 18], [2, 11], [29, 23], [8, 6], [22, 28]],
    middle: [10, 14, 12, 8],
    ice: [[13, 16, 6, 4]],
  }),
];
/** Map choice meaning "pick one at random when the match starts". */
export const RANDOM_MAP = -1;
