// Brine Works: a grid map. Every cell has a height, so collision, bullets and
// bot navigation all read from the same array.

export const CELL = 2;
export const W = 32;
export const H = 36;
export const WALL = 4;
export const LOW = 1.1;
export const TALL = 2.2;

export type Prop = 'wall' | 'crate' | 'tall' | 'barrel' | 'vat' | 'counter';
export interface Box { x: number; y: number; prop: Prop }

export const heights = new Float32Array(W * H).fill(WALL);
export const props: Box[] = [];

const carve = (x: number, y: number, w: number, h: number) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) heights[j * W + i] = 0;
};

carve(12, 1, 8, 4);    // warden spawn
carve(8, 3, 4, 3);     // spawn to A
carve(20, 3, 4, 3);    // spawn to B
carve(2, 5, 9, 8);     // site A
carve(21, 5, 9, 8);    // site B
carve(14, 5, 4, 4);    // spawn to mid
carve(12, 9, 8, 8);    // mid yard
carve(11, 9, 1, 3);    // mid to A door
carve(20, 9, 1, 3);    // mid to B door
carve(3, 13, 4, 12);   // west lane
carve(25, 13, 4, 12);  // east lane
carve(14, 17, 4, 8);   // lower mid
carve(2, 25, 28, 3);   // south street
carve(11, 28, 10, 6);  // raider spawn
carve(7, 19, 7, 2);    // west link
carve(18, 15, 7, 2);   // east link
carve(7, 14, 3, 3);    // west nook
carve(22, 19, 3, 3);   // east nook

const put = (prop: Prop, h: number, cells: [number, number][]) => {
  for (const [x, y] of cells) { heights[y * W + x] = h; props.push({ x, y, prop }); }
};
put('vat', 3.2, [[5, 8], [6, 8], [15, 12], [16, 12], [15, 13], [16, 13]]);
put('crate', LOW, [[3, 6], [9, 10], [8, 6], [4, 11], [12, 15], [19, 10], [14, 20], [17, 23], [5, 17], [28, 6], [22, 11], [23, 8], [26, 18], [9, 26], [22, 25], [8, 15], [14, 6]]);
put('tall', TALL, [[4, 6], [9, 11], [27, 6], [12, 16], [23, 7], [17, 22], [6, 23], [25, 23], [28, 14]]);
put('barrel', LOW, [[2, 12], [29, 12], [19, 16], [3, 15], [12, 9], [25, 26], [5, 26]]);
put('counter', LOW, [[25, 9], [26, 9], [27, 9], [13, 2], [18, 2]]);

export interface Site { name: string; x0: number; z0: number; x1: number; z1: number }
export const SITES: Site[] = [
  { name: 'A', x0: 3 * CELL, z0: 7 * CELL, x1: 9 * CELL, z1: 12 * CELL },
  { name: 'B', x0: 23 * CELL, z0: 6 * CELL, x1: 29 * CELL, z1: 12 * CELL },
];
export const siteAt = (x: number, z: number) =>
  SITES.findIndex((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);

const mid = (x: number, y: number): [number, number] => [(x + 0.5) * CELL, (y + 0.5) * CELL];
/** Spawns by role: raiders in the south, wardens in the north. */
export const SPAWNS: [number, number][][] = [
  [mid(13, 31), mid(15, 31), mid(17, 31), mid(19, 31)],
  [mid(14, 3), mid(15, 3), mid(16, 3), mid(17, 3)],
];
export const CRATE_SPOTS: [number, number][] = [
  mid(9, 14), mid(23, 20), mid(13, 12), mid(18, 12), mid(3, 9), mid(28, 10), mid(10, 19), mid(21, 15), mid(3, 26), mid(28, 26), mid(15, 8),
];

export const cellAt = (x: number, z: number) => {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
};
export const heightAt = (x: number, z: number) => {
  const c = cellAt(x, z);
  return c < 0 ? WALL : heights[c];
};
export const cellCenter = (c: number): [number, number] => mid(c % W, Math.floor(c / W));

export interface Hit { t: number; nx: number; ny: number; nz: number }

/** Marches a ray through the grid. Returns the first solid surface within `max`. */
export function raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
  let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL);
  const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const tdx = dx ? Math.abs(CELL / dx) : Infinity, tdz = dz ? Math.abs(CELL / dz) : Infinity;
  let tx = dx ? ((dx > 0 ? (i + 1) * CELL : i * CELL) - ox) / dx : Infinity;
  let tz = dz ? ((dz > 0 ? (j + 1) * CELL : j * CELL) - oz) / dz : Infinity;
  let t0 = 0, nx = 0, nz = 0;
  for (let n = 0; n < 200; n++) {
    const t1 = Math.min(tx, tz, max);
    const inside = i >= 0 && j >= 0 && i < W && j < H;
    const h = inside ? heights[j * W + i] : -1;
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

export function canSee(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const d = Math.hypot(dx, dy, dz) || 1;
  return !raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
}

// --- Navigation -----------------------------------------------------------

const fields = new Map<number, Uint16Array>();
/** Steps from every walkable cell to `target`, cached per target. */
export function distanceField(target: number): Uint16Array {
  let f = fields.get(target);
  if (f) return f;
  f = new Uint16Array(W * H).fill(65535);
  f[target] = 0;
  const q = [target];
  for (let n = 0; n < q.length; n++) {
    const c = q[n], x = c % W;
    for (const [d, ok] of [[-1, x > 0], [1, x < W - 1], [-W, c >= W], [W, c < W * (H - 1)]] as [number, boolean][]) {
      if (ok && heights[c + d] === 0 && f[c + d] === 65535) { f[c + d] = f[c] + 1; q.push(c + d); }
    }
  }
  fields.set(target, f);
  return f;
}

/** True when a body can walk straight between two points on the floor. */
export function clearWalk(ax: number, az: number, bx: number, bz: number, r = 0.5) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4) || 1;
  for (let k = 1; k <= n; k++) {
    const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
    if (heightAt(x - r, z - r) || heightAt(x + r, z - r) || heightAt(x - r, z + r) || heightAt(x + r, z + r)) return false;
  }
  return true;
}

/** Next point to walk to on the way to `target`. */
export function nextStep(x: number, z: number, target: number): [number, number] {
  const f = distanceField(target);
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
    if (!first && !clearWalk(x, z, p[0], p[1])) break;
    out = p; first = false;
  }
  return out;
}

/** Walkable cells within a rectangle given in metres. */
export function openCells(x0: number, z0: number, x1: number, z1: number) {
  const out: number[] = [];
  for (let c = 0; c < W * H; c++) {
    const [x, z] = cellCenter(c);
    if (heights[c] === 0 && x > x0 && x < x1 && z > z0 && z < z1) out.push(c);
  }
  return out;
}
