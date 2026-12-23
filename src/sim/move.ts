// Player movement. The server and the client's prediction run this same code.
import { ASSAULT, BODY_R, BTN, DASH, JUMP_V, LEDGE, SKILLS, SLIDE, SPRINT, WALK } from './config.ts';
import { CELL, STEP, TALL, WALL, type GameMap } from './map.ts';

export interface Cmd {
  seq: number; mx: number; mz: number; yaw: number; pitch: number; b: number;
  /** Aim direction from the eye. Differs from yaw/pitch in third person. */
  ay: number; ap: number;
  /** Server time the client was looking at, for lag compensation. */
  rt: number;
}
export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  ground: boolean; jumps: number; held: boolean;
  /** Seconds of slide left, or below zero while the next one is not ready. */
  slide: number;
  /** Seconds of running straight ahead, which build up to a sprint. */
  run: number;
  /** Seconds until the skill of the class is ready, and seconds of a dash left. They are here because a dash is predicted. */
  cool: number; dash: number;
}
export interface MoveEnv { speed: number; gravity: number; jumps: number; frozen: boolean; /** Whether the skill button dashes. */ dash?: boolean }

const PAD_V = 10.5;

/** Highest thing in the way of the last floorUnder call, 0 when nothing was. */
let ledge = 0;
function floorUnder(map: GameMap, x: number, z: number, feet: number, r: number) {
  let h = 0, blocked = false; const W = map.w, H = map.h; ledge = 0;
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
  const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = i < 0 || j < 0 || i >= W || j >= H ? WALL : map.heights[j * W + i];
    if (!c) continue;
    const px = Math.max(i * CELL, Math.min(x, (i + 1) * CELL)), pz = Math.max(j * CELL, Math.min(z, (j + 1) * CELL));
    if ((px - x) ** 2 + (pz - z) ** 2 >= r * r) continue;
    // Building tops are out of bounds, however high a jump goes.
    if (c === WALL || c > feet + STEP) { blocked = true; ledge = Math.max(ledge, c); } else h = Math.max(h, c);
  }
  return blocked ? -1 : h;
}

export function moveBody(map: GameMap, b: Body, c: Cmd, env: MoveEnv, dt: number) {
  let mx = env.frozen ? 0 : c.mx, mz = env.frozen ? 0 : c.mz;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw);

  // Sprint: any shot, aim, turn away or slower pace ends it.
  const straight = m > 0.9 && mz > 0.6 && !(c.b & (BTN.fire | BTN.zoom)) && !env.frozen;
  b.run = straight ? Math.min(SPRINT.after + SPRINT.ramp, b.run + dt) : 0;
  const v = WALK * env.speed * (1 + sprintOf(b) * SPRINT.boost);
  const tx = (mx * k - mz * s) * v, tz = (-mx * s - mz * k) * v;

  // Slide: a burst along the current direction that wears off by itself.
  if (b.slide > 0) { b.slide -= dt; if (b.slide <= 0 || env.frozen || !b.ground) b.slide = -SLIDE.wait; } else if (b.slide < 0) b.slide = Math.min(0, b.slide + dt);
  const pace = Math.hypot(b.vx, b.vz);
  if ((c.b & BTN.slide) && b.slide === 0 && b.ground && !env.frozen && pace > SLIDE.need) {
    const want = Math.hypot(tx, tz), dx = want > 1 ? tx / want : b.vx / pace, dz = want > 1 ? tz / want : b.vz / pace, go = SLIDE.speed * Math.min(1.25, Math.max(0.8, env.speed));
    b.slide = SLIDE.time; b.vx = dx * go; b.vz = dz * go;
  }

  // Dash: full speed one way for a moment, then most of it is gone.
  b.cool = Math.max(0, b.cool - dt);
  if (b.dash > 0 && ((b.dash -= dt) <= 1e-6 || env.frozen)) { b.dash = 0; b.vx *= 0.4; b.vz *= 0.4; }
  if (env.dash && (c.b & BTN.skill) && b.cool <= 0 && !env.frozen) {
    const want = Math.hypot(tx, tz), dx = want > 1 ? tx / want : -s, dz = want > 1 ? tz / want : -k;
    b.vx = dx * DASH; b.vz = dz * DASH; b.dash = SKILLS[ASSAULT].time; b.cool = SKILLS[ASSAULT].cool; b.slide = Math.min(0, b.slide);
  }

  const floor = map.floorAt(b.x, b.z), g = b.ground && b.y < floor + 0.1 ? map.ground[Math.max(0, map.cellAt(b.x, b.z))] : 0;
  const a = b.dash > 0 ? 0 : Math.min(1, dt * (b.slide > 0 ? 1.5 : g === 1 ? 2.6 : b.ground ? 14 : 3.5));
  b.vx += (tx - b.vx) * a;
  b.vz += (tz - b.vz) * a;

  const jump = !env.frozen && (c.b & BTN.jump) !== 0, stood = b.ground;
  if (jump && !b.held && (b.ground || b.jumps < env.jumps)) {
    b.vy = JUMP_V; b.jumps = b.ground ? 1 : b.jumps + 1; b.ground = false;
  }
  b.held = jump;
  if (g === 2 && !env.frozen) { b.vy = PAD_V; b.jumps = 1; b.ground = false; }

  let wall = 0;
  const nx = b.x + b.vx * dt;
  if (floorUnder(map, nx, b.z, b.y, BODY_R) >= 0) b.x = nx; else { if (Math.abs(tx) > 1) wall = Math.max(wall, ledge); b.vx = 0; }
  const nz = b.z + b.vz * dt;
  if (floorUnder(map, b.x, nz, b.y, BODY_R) >= 0) b.z = nz; else { if (Math.abs(tz) > 1) wall = Math.max(wall, ledge); b.vz = 0; }
  // Pull up onto a ledge when jumping against it. One push is enough to clear the edge.
  const rise = wall - b.y;
  if (!b.ground && b.vy < 3.2 && wall && wall - floor <= TALL + 0.01 && wall < WALL - 0.3 && rise > STEP && rise <= LEDGE) b.vy = Math.sqrt(2 * env.gravity * (rise + 0.12));

  if (b.dash > 0 && b.vy <= 0) b.vy = 0; else b.vy -= env.gravity * dt;
  b.y += b.vy * dt;
  const f = Math.max(0, floorUnder(map, b.x, b.z, b.y - b.vy * dt, BODY_R));
  // Going down stairs keeps the feet on the floor instead of hopping from step to step.
  if (b.vy <= 0 && (b.y <= f || (stood && b.ground && b.y - f <= STEP))) { b.y = f; b.vy = 0; b.ground = true; b.jumps = 0; } else b.ground = false;
}
/** How much of the sprint has built up, 0 to 1. */
export const sprintOf = (b: { run: number }) => Math.max(0, Math.min(1, (b.run - SPRINT.after) / SPRINT.ramp));
