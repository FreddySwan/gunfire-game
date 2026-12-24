// Recorded movements of a person: turns of 22 joints, mixed and played at any speed. No rendering code, so it can be tested.
export type Q = [number, number, number, number];
interface Head { joints: string[]; up: number[]; fps: number; grip: Record<'Right' | 'Left', { turn: Q; palm: [number, number, number] }>; clips: Record<string, [at: number, frames: number, seconds: number]> }
export interface Clip { n: number; sec: number; turns: Int16Array; hips: Int16Array }

export const JOINTS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const;
export const COUNT = JOINTS.length;
/** Number of a joint. */
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])) as Record<(typeof JOINTS)[number], number>;
/** The joint above each one. */
export const UP = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 0, 10, 11, 12, 3, 14, 15, 16, 0, 18, 19, 20];

export class Clips {
  readonly grip: Head['grip']; private clips = new Map<string, Clip>();
  constructor(buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Head; this.grip = head.grip;
    for (const [name, [at, f, sec]] of Object.entries(head.clips)) this.clips.set(name, { n: f, sec, turns: new Int16Array(buf.slice(4 + n + at, 4 + n + at + f * COUNT * 8)), hips: new Int16Array(buf.slice(4 + n + at + f * COUNT * 8, 4 + n + at + f * COUNT * 8 + f * 6)) });
  }
  get(name: string) { const c = this.clips.get(name); if (!c) throw new Error(`No clip ${name}`); return c; }
}

/** A posture that is mixed together from several clips. Shares are given one after the other and add up by themselves. */
export class Mix {
  readonly q = new Float32Array(COUNT * 4); readonly hips = new Float32Array(3); private sum = 0;
  start() { this.q.fill(0); this.hips.fill(0); this.sum = 0; return this; }
  /** Adds a clip at `t`, a share of its length. Loops go round, the others stop at their end. `from` and `to` limit it to some joints. */
  add(c: Clip, t: number, w: number, loop = true, from = 0, to: number = COUNT) {
    if (w <= 0.001) return this;
    const k = (loop ? t - Math.floor(t) : Math.max(0, Math.min(1, t))) * (c.n - 1), a = Math.min(c.n - 2, Math.floor(k)), f = k - a, u = (w * (1 - f)) / 32767, v = (w * f) / 32767, A = a * COUNT * 4, B = A + COUNT * 4, { q } = this, s = c.turns;
    for (let j = from; j < to; j++) {
      const o = j * 4; let x = s[A + o] * u + s[B + o] * v, y = s[A + o + 1] * u + s[B + o + 1] * v, z = s[A + o + 2] * u + s[B + o + 2] * v, r = s[A + o + 3] * u + s[B + o + 3] * v;
      if (q[o] * x + q[o + 1] * y + q[o + 2] * z + q[o + 3] * r < 0) { x = -x; y = -y; z = -z; r = -r; }
      q[o] += x; q[o + 1] += y; q[o + 2] += z; q[o + 3] += r;
    }
    if (from === 0) { for (let i = 0; i < 3; i++) this.hips[i] += (c.hips[a * 3 + i] * (1 - f) + c.hips[a * 3 + 3 + i] * f) * (w / 8000); this.sum += w; }
    return this;
  }
  /** Makes proper turns of the sums. The file stores w first, the result has it last. */
  end() {
    const { q } = this;
    for (let j = 0; j < COUNT; j++) { const o = j * 4, w = q[o], x = q[o + 1], y = q[o + 2], z = q[o + 3], l = Math.hypot(w, x, y, z); if (l < 1e-6) { q[o] = q[o + 1] = q[o + 2] = 0; q[o + 3] = 1; } else { q[o] = x / l; q[o + 1] = y / l; q[o + 2] = z / l; q[o + 3] = w / l; } }
    if (this.sum > 0) for (let i = 0; i < 3; i++) this.hips[i] /= this.sum;
    return this;
  }
}
