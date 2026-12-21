// Player movement. The server and the client's prediction run this same code.
import { BODY_R, BTN, JUMP_V, WALK } from './config.ts';
import { CELL, H, W, WALL, cellAt, type GameMap } from './map.ts';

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
}
export interface MoveEnv { speed: number; gravity: number; jumps: number; frozen: boolean }

const STEP = 0.35;
const PAD_V = 10.5;

function floorUnder(map: GameMap, x: number, z: number, feet: number, r: number) {
  let h = 0, blocked = false;
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
  const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = i < 0 || j < 0 || i >= W || j >= H ? WALL : map.heights[j * W + i];
    if (!c) continue;
    const px = Math.max(i * CELL, Math.min(x, (i + 1) * CELL)), pz = Math.max(j * CELL, Math.min(z, (j + 1) * CELL));
    if ((px - x) ** 2 + (pz - z) ** 2 >= r * r) continue;
    // Building tops are out of bounds, however high a jump goes.
    if (c === WALL || c > feet + STEP) blocked = true; else h = Math.max(h, c);
  }
  return blocked ? -1 : h;
}

export function moveBody(map: GameMap, b: Body, c: Cmd, env: MoveEnv, dt: number) {
  let mx = env.frozen ? 0 : c.mx, mz = env.frozen ? 0 : c.mz;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = WALK * env.speed;
  const tx = (mx * k - mz * s) * v, tz = (-mx * s - mz * k) * v;
  const g = b.ground && b.y < 0.1 ? map.ground[Math.max(0, cellAt(b.x, b.z))] : 0;
  const a = Math.min(1, dt * (g === 1 ? 2.6 : b.ground ? 14 : 3.5));
  b.vx += (tx - b.vx) * a;
  b.vz += (tz - b.vz) * a;

  const jump = !env.frozen && (c.b & BTN.jump) !== 0;
  if (jump && !b.held && (b.ground || b.jumps < env.jumps)) {
    b.vy = JUMP_V; b.jumps = b.ground ? 1 : b.jumps + 1; b.ground = false;
  }
  b.held = jump;
  if (g === 2 && !env.frozen) { b.vy = PAD_V; b.jumps = 1; b.ground = false; }

  const nx = b.x + b.vx * dt;
  if (floorUnder(map, nx, b.z, b.y, BODY_R) >= 0) b.x = nx; else b.vx = 0;
  const nz = b.z + b.vz * dt;
  if (floorUnder(map, b.x, nz, b.y, BODY_R) >= 0) b.z = nz; else b.vz = 0;

  b.vy -= env.gravity * dt;
  b.y += b.vy * dt;
  const f = Math.max(0, floorUnder(map, b.x, b.z, b.y - b.vy * dt, BODY_R));
  if (b.y <= f && b.vy <= 0) { b.y = f; b.vy = 0; b.ground = true; b.jumps = 0; } else b.ground = false;
}
