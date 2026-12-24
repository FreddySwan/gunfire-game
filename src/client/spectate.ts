// Watching team-mates after a knockout. Kept free of rendering code so it can be tested.
import { angDiff } from '../sim/world.ts';
import { trail } from './rig.ts';

/** How closely the picture follows whoever is watched. Two filters at this rate delay it by less than a tenth of a second. */
const RATE = 24;
/** A longer way than this between two frames is a new place, not a movement. */
const LEAP = 3;

/** Two followers in a row. Neither a jump of the input nor a sudden change of its speed shows as a jerk. */
class Line {
  private in = 0; private a = 0; private was = 0; v = 0;
  set(x: number) { this.in = this.a = this.was = this.v = x; }
  to(x: number, dt: number) { const a = trail(this.a, this.in, x, RATE, dt); this.v = trail(this.v, this.was, a, RATE, dt); this.in = x; this.a = this.was = a; return this.v; }
}

/**
 * The place and direction of the one figure that the camera stays close to.
 * Updates are rounded to a centimetre and come 15 to 30 times a second, which nobody
 * sees on a figure across the street, but which shakes one that fills the screen.
 */
export class Steady {
  private lines = Array.from({ length: 5 }, () => new Line()); private id = -1; private yaw = 0;
  drop() { this.id = -1; }
  /** Changes x, y, z, yaw and pitch of a row. Returns true when the view cuts to somebody or somewhere else. */
  follow(row: number[], dt: number) {
    const [px, py, pz, pyaw, pitch] = this.lines, cut = row[0] !== this.id || Math.hypot(row[1] - px.v, row[2] - py.v, row[3] - pz.v) > LEAP;
    if (cut) { this.id = row[0]; this.yaw = row[4]; [row[1], row[2], row[3], row[4], row[5]].forEach((v, i) => this.lines[i].set(v)); return true; }
    // Turning goes on counting past a full circle, so the filters never see it start over.
    this.yaw += angDiff(row[4], this.yaw);
    row[1] = px.to(row[1], dt); row[2] = py.to(row[2], dt); row[3] = pz.to(row[3], dt); row[4] = pyaw.to(this.yaw, dt); row[5] = pitch.to(row[5], dt); return false;
  }
}

/** The next seat, or the one before with `step` -1, that can be watched. -1 when nobody is left. */
export function nextSeat(from: number, step: 1 | -1, first: number, count: number, ok: (i: number) => boolean) {
  const at = from >= first && from < first + count ? from - first : step > 0 ? -1 : 0;
  for (let k = 1; k <= count; k++) { const i = first + (((at + step * k) % count) + count) % count; if (ok(i)) return i; }
  return -1;
}
