// Camera smoothing. Kept free of rendering code so it can be tested.
import type { GameMap } from '../sim/map.ts';

/** Share of the remaining distance to cover this frame, whatever the frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** One step of a follower whose target moved evenly from `was` to `now`. Exact for any frame length, so uneven frames do not shake it. */
export const trail = (cur: number, was: number, now: number, rate: number, dt: number) => {
  if (dt <= 0) return cur;
  const lag = (now - was) / (dt * rate); return now - lag + (cur - was + lag) * Math.exp(-rate * dt);
};

export class Rig {
  back = 3.1; side = 0.72; y = 0; zoom = 1; x = 0; camY = 0; z = 0; private fx = NaN; private fz = NaN; private tx = 0; private tz = 0;
  /** Follows the lowered eyes of a slide. */
  private low = 0;
  duck(low: number, dt: number) { this.low += (low - this.low) * ease(12, dt); }
  get drop() { return this.low; }
  reset(y: number) { this.fx = NaN; this.y = y; this.back = 3.1; this.side = 0.72; }

  /** Softens steps, landings and crate edges without lagging behind a jump. */
  height(y: number, dt: number) {
    this.y += (y - this.y) * ease(14, dt);
    this.y = Math.max(y - 0.45, Math.min(y + 0.45, this.y));
    return this.y;
  }

  third(map: GameMap, x: number, y: number, z: number, yaw: number, pitch: number, zoom: number, dt: number) {
    // The camera trails its player by a few centimetres, which hides the small
    // corrections and direction changes that would otherwise shake the whole view.
    if (!(Math.hypot(x - this.fx, z - this.fz) < 3)) { this.fx = this.tx = x; this.fz = this.tz = z; }
    this.fx = trail(this.fx, this.tx, x, 20, dt); this.fz = trail(this.fz, this.tz, z, 20, dt); this.tx = x; this.tz = z; x = this.fx; z = this.fz;
    const s = Math.sin(yaw), c = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), py = this.height(y, dt) + 1.72 - this.low;
    const free = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, d: number, gap: number) => {
      const h = map.raycast(ox, oy, oz, dx, dy, dz, d + gap); return h ? Math.max(0, h.t - gap) : d;
    };
    // `hard` is the first wall behind the player. `soft` looks wider, so the move
    // towards the player starts before a corner arrives instead of on it.
    const wide = zoom > 1 ? 0.62 : 0.72, sideHard = free(x, py, z, c, 0, -s, wide, 0.2);
    const beside = this.side; this.side += (Math.min(wide, free(x, py, z, c, 0, -s, wide, 0.45)) - this.side) * ease(10, dt);
    const side = this.side = Math.max(Math.min(this.side, sideHard), beside - 9 * dt), sx = x + c * side, sz = z - s * side;
    const far = zoom > 1 ? 1.9 : 3.1, dx = s * cp, dy = -sp, dz = c * cp;
    const hard = free(sx, py, sz, dx, dy, dz, far, 0.15);
    let soft = hard;
    for (const o of [-0.9, -0.45, 0.45, 0.9]) {
      // Fan out from the shoulder, so nearby corners count before they block.
      const a = Math.atan2(o, far), ca = Math.cos(a), sa = Math.sin(a);
      soft = Math.min(soft, Math.max(0.5, free(sx, py, sz, dx * ca + dz * sa, dy, dz * ca - dx * sa, far, 0.25)));
    }
    const was = this.back; this.back += (soft - this.back) * ease(soft < this.back ? 14 : 4, dt);
    // A corner can still cut in suddenly. Pull in at a limited speed: walls are
    // invisible from inside, so a few frames within one look better than a jump.
    const back = this.back = Math.max(Math.min(this.back, hard), was - 14 * dt);
    this.x = sx + dx * back; this.camY = Math.max(0.25, py + dy * back); this.z = sz + dz * back;
    return back;
  }
}
