// How a held weapon moves in the view. Kept free of rendering code so it can be tested.
import { ease } from './rig.ts';

/** Two filters in a row: a jump in the input changes neither the value nor its speed abruptly. */
class Soft {
  v = 0; private a = 0;
  to(x: number, rate: number, dt: number) { const e = ease(rate, dt); this.a += (x - this.a) * e; this.v += (this.a - this.v) * e; return this.v; }
}

/** Recoil: every shot pushes a spring, which rises within two frames and settles without swinging over. */
export class Kick {
  v = 0; private speed = 0;
  constructor(private rate = 24, private push = 0.8) {}
  /** `size` is 1 for a heavy weapon. */
  shot(size = 1) { this.speed += this.rate * Math.E * this.push * size; }
  update(dt: number) { const r = this.rate, e = Math.exp(-r * dt), q = (this.speed + r * this.v) * dt; this.speed = (this.speed - r * q) * e; this.v = (this.v + q) * e; return this.v; }
}

/** How hard a weapon jumps in the hands. Fast weapons shake, heavy ones buck. */
export const heft = (kick: number) => Math.min(1.2, 0.35 + kick * 16);

export interface Motion {
  /** Direction of view without recoil. */
  yaw: number; pitch: number;
  /** Pace over the ground from 0 to 1, whether the feet are on it, and the speed upwards. */
  pace: number; ground: boolean; up: number;
}

/**
 * Offsets of the weapon in the view. Touch events arrive unevenly, two in one frame and none in the next,
 * and the simulation moves in steps, so nothing here follows its input directly.
 */
export class Sway {
  /** Turning to the left and looking up, from -1 to 1. The weapon trails behind both. */
  turn = 0; tilt = 0;
  /** Steps: sideways, up, and how strong they are. */
  stepX = 0; stepY = 0; lift = 0;
  readonly kick = new Kick();
  /** Sideways part of the recoil, a little different with every shot. */
  readonly twist = new Kick(19, 0.8);
  private yaw = NaN; private pitch = 0; private phase = 0; private a = new Soft(); private b = new Soft(); private pace = new Soft(); private air = new Soft();

  update(m: Motion, dt: number) {
    if (Number.isNaN(this.yaw)) { this.yaw = m.yaw; this.pitch = m.pitch; }
    if (dt <= 0) return;
    const by = Math.atan2(Math.sin(m.yaw - this.yaw), Math.cos(m.yaw - this.yaw)) / dt, bp = (m.pitch - this.pitch) / dt; this.yaw = m.yaw; this.pitch = m.pitch;
    this.turn = Math.tanh(this.a.to(by, 16, dt) * 0.4); this.tilt = Math.tanh(this.b.to(bp, 16, dt) * 0.4);
    const k = this.pace.to(m.ground ? m.pace : 0, 14, dt); this.phase += dt * 9 * k;
    // Squared rather than folded over, so the weapon does not bounce off its lowest point.
    this.stepX = Math.cos(this.phase) * k; this.stepY = Math.sin(this.phase) ** 2 * k;
    this.lift = this.air.to(m.ground ? 0 : Math.max(-9, Math.min(7, m.up)), 13, dt); this.kick.update(dt); this.twist.update(dt);
  }
}
