// Works out which parts of a town can be seen over and between its houses. Everything else stays away from the graphics card.
import { CELL, WALL, type GameMap } from '../sim/map.ts';

/** Directions looked into. Far away the lines are up to a cell and a half apart, so every question also covers the cells next to it. */
const RAYS = 400, COS = Float64Array.from({ length: RAYS }, (_, k) => Math.cos(((k + 0.5) / RAYS) * Math.PI * 2)), SIN = Float64Array.from({ length: RAYS }, (_, k) => Math.sin(((k + 0.5) / RAYS) * Math.PI * 2));

export class Sight {
  /** How steeply one must look up at a cell to see something in it, as height per metre. Infinity where no line arrived. */
  private need: Float32Array; private x = NaN; private y = 0; private z = 0; private blind = true;
  /** `highest` is the top of the tallest thing on the map. */
  constructor(private map: GameMap, private highest: number) { this.need = new Float32Array(map.w * map.h).fill(Infinity); }

  /** Looks around from a place. False if it has hardly moved and nothing had to be done. */
  from(x: number, y: number, z: number) {
    if (Math.abs(x - this.x) + Math.abs(y - this.y) + Math.abs(z - this.z) < 0.1) return false;
    this.x = x; this.y = y; this.z = z; const { w: W, h: H, heights } = this.map, need = this.need, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    // Outside the map or inside a house there is nothing to go by.
    this.blind = ci < 0 || cj < 0 || ci >= W || cj >= H || (heights[cj * W + ci] === WALL && y < WALL); if (this.blind) return true;
    need.fill(Infinity);
    for (let k = 0; k < RAYS; k++) {
      const dx = COS[k], dz = SIN[k], si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = Math.abs(CELL / dx), az = Math.abs(CELL / dz);
      let i = ci, j = cj, d = 0, slope = -Infinity, tx = ((dx > 0 ? i + 1 : i) * CELL - x) / dx, tz = ((dz > 0 ? j + 1 : j) * CELL - z) / dz;
      while (i >= 0 && j >= 0 && i < W && j < H) {
        const c = j * W + i; if (slope < need[c]) need[c] = slope;
        if (heights[c] === WALL) { const s = (WALL - y) / Math.max(d, 0.01); if (s > slope) slope = s; }
        if (tx < tz) { d = tx; tx += ax; i += si; } else { d = tz; tz += az; j += sj; }
        if (y + slope * d > this.highest) break;
      }
    }
    return true;
  }
  /** Can anything be seen that stands within these metres and reaches up to `top`? */
  sees(x0: number, z0: number, x1: number, z1: number, top: number) {
    if (this.blind) return true; const { w: W, h: H } = this.map, i0 = Math.floor(x0 / CELL) - 1, j0 = Math.floor(z0 / CELL) - 1, i1 = Math.floor(x1 / CELL) + 1, j1 = Math.floor(z1 / CELL) + 1;
    // Things outside the walls of the map are always shown.
    if (i0 < -2 || j0 < -2 || i1 > W + 1 || j1 > H + 1) return true;
    for (let j = Math.max(0, j0); j <= j1 && j < H; j++) for (let i = Math.max(0, i0); i <= i1 && i < W; i++) {
      const s = this.need[j * W + i]; if (s === Infinity) continue; if (s === -Infinity) return true;
      const d = Math.hypot((i + 0.5) * CELL - this.x, (j + 0.5) * CELL - this.z); if (top >= this.y + s * (s > 0 ? Math.max(0, d - CELL * 1.5) : d + CELL * 1.5)) return true;
    }
    return false;
  }
}
