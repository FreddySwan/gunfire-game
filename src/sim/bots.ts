// Bot decisions. Each bot produces the same command a human client sends.
import { BTN, EYE, OFFERS, RAIDER, WEAPONS } from './config.ts';
import { cellAt, cellCenter } from './map.ts';
import type { Cmd } from './move.ts';
import { angDiff, type Fighter, type World } from './world.ts';

const SKILL = [
  { react: 0.75, err: 0.085, turn: 4.5, burst: 0.45 },
  { react: 0.45, err: 0.05, turn: 6.5, burst: 0.6 },
  { react: 0.26, err: 0.028, turn: 10, burst: 0.8 },
];

/** The site bots attack this round is shared by the squad. */
const plans = new WeakMap<World, { round: number; site: number }>();
function planOf(w: World) {
  let p = plans.get(w);
  if (!p || p.round !== w.round) { p = { round: w.round, site: w.rand() < 0.5 ? 0 : 1 }; plans.set(w, p); }
  return p;
}

const callouts = new WeakMap<World, { squad: number; site: number; t: number }>();

export class Brain {
  private yaw = 0; private pitch = 0; private foe = -1; private seenT = 0; private lostT = 9; private lookT = 0;
  private goal = -1; private holdT = 0; private strafe = 1; private strafeT = 0; private ex = 0; private ey = 0; private errT = 0;
  private stuckT = 0; private px = 0; private pz = 0; private sideT = 0; private post = 0; private wait = 0;
  private alarm: { x: number; z: number; t: number } | null = null; private pickAt = 0;

  newRound(w: World, f: Fighter) {
    this.yaw = f.yaw; this.pitch = 0; this.foe = -1; this.goal = -1; this.holdT = 0; this.alarm = null; this.seenT = 0; this.lostT = 9;
    this.post = f.id % 4 === 3 ? 2 : f.id % 2;
    this.wait = w.rand() * 1.5; this.pickAt = 1 + w.rand() * 3;
  }
  replan() { this.goal = -1; this.holdT = 0; }
  onHurt(by: Fighter) { this.alarm = { x: by.x, z: by.z, t: 1.5 }; }

  think(w: World, f: Fighter, dt: number): Cmd {
    const c: Cmd = { seq: 0, mx: 0, mz: 0, yaw: this.yaw, pitch: this.pitch, ay: this.yaw, ap: this.pitch, b: 0, rt: 0 };
    if (w.phase === 'draw') {
      if (f.picked < 0 && (this.pickAt -= dt) <= 0) {
        w.chooseCard(f, Math.floor(w.rand() * 3));
        // Usually spends on the best thing it can afford, sometimes saves.
        const can = OFFERS.map((o, i) => (o.price <= f.points ? i : -1)).filter((i) => i >= 0);
        if (can.length && w.rand() < 0.65) w.chooseOffer(f, can[can.length - 1]);
      }
      return c;
    }
    if (!f.alive || w.phase === 'done') return c;
    if ((this.wait -= dt) > 0) return c;

    const sk = SKILL[w.difficulty] ?? SKILL[1], gun = WEAPONS[f.weapon];
    const foe = this.look(w, f, dt);
    let wantYaw = this.yaw, wantPitch = 0, gx = f.x, gz = f.z, moving = false;

    const using = w.canUse(f);
    const urgent = using && (!foe || (using === 'unplug' && w.bomb.t < 9) || f.using > 1.8);
    if (urgent) {
      c.b |= BTN.use;
    } else if (foe) {
      const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz);
      if ((this.errT -= dt) <= 0) {
        this.errT = 0.25 + w.rand() * 0.3;
        const calm = Math.hypot(f.vx, f.vz) < 1.5 ? 0.7 : w.roleOf(f.squad) !== RAIDER ? 0.88 : 1;
        const e = sk.err * calm * (1 + 1 / (0.6 + this.seenT));
        this.ex = (w.rand() - 0.5) * 2 * e; this.ey = (w.rand() - 0.5) * e;
      }
      const drop = gun.shell ? d * 0.004 - 0.05 : gun.kind === 'lob' ? d * 0.012 : 0;
      wantYaw = Math.atan2(-dx, -dz) + this.ex;
      wantPitch = Math.atan2(foe.y + 1 - f.y - EYE, d) + this.ey + drop;
      const off = Math.abs(angDiff(wantYaw, this.yaw));
      const empty = f.ammo + f.spare <= 0, reach = empty ? 2 : gun.kind === 'honk' ? gun.range * 0.8 : gun.range;
      if (this.seenT > sk.react && off < 0.12 && d < reach && w.rand() < sk.burst) c.b |= BTN.fire;
      if (this.seenT > sk.react + 0.6 && d > 7 && d < 17 && f.jars > 0 && w.rand() < 0.01) { c.b |= BTN.jar; }
      // Keep a comfortable distance while side-stepping.
      const like = empty ? 0 : gun.kind === 'honk' ? 4 : gun.range < 20 ? 6 : gun.pellets > 1 ? 5 : gun.zoom > 2 ? 24 : 12;
      if ((this.strafeT -= dt) <= 0) { this.strafeT = 0.5 + w.rand() * 0.9; this.strafe = this.pickSide(w); if (w.rand() < 0.08) c.b |= BTN.jump; }
      c.mx = this.strafe * 0.75; c.mz = d > like + 3 ? 0.7 : d < like - 4 ? -0.6 : 0;
    } else {
      const target = this.objective(w, f, dt);
      if (target >= 0 && target !== cellAt(f.x, f.z)) { [gx, gz] = w.map.nextStep(f.x, f.z, target); moving = true; }
      if (this.alarm && (this.alarm.t -= dt) > 0) wantYaw = Math.atan2(-(this.alarm.x - f.x), -(this.alarm.z - f.z));
      else if (moving) wantYaw = Math.atan2(-(gx - f.x), -(gz - f.z));
      else {
        // Holding: watch the way the other side comes from.
        if ((this.lookT -= dt) <= 0) {
          this.lookT = 1.2 + w.rand() * 1.8;
          const [sx, sz] = w.map.spawns[1 - w.roleOf(f.squad)][1], [nx, nz] = w.map.nextStep(f.x, f.z, cellAt(sx, sz));
          this.ex = Math.atan2(-(nx - f.x), -(nz - f.z)) + (w.rand() - 0.5) * 1.6;
        }
        wantYaw = this.ex;
      }
      if (f.ammo < w.magOf(f) * 0.4) c.b |= BTN.reload;
    }

    const turn = sk.turn * dt;
    this.yaw += Math.max(-turn, Math.min(turn, angDiff(wantYaw, this.yaw) * Math.min(1, dt * 12)));
    this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 10);
    c.yaw = c.ay = this.yaw; c.pitch = c.ap = this.pitch;

    if (moving) {
      const a = angDiff(Math.atan2(-(gx - f.x), -(gz - f.z)), this.yaw);
      c.mz = Math.cos(a); c.mx = -Math.sin(a);
      if ((this.stuckT += dt) > 0.8) {
        if (Math.hypot(f.x - this.px, f.z - this.pz) < 0.5) { this.sideT = 0.4; this.strafe = this.pickSide(w); c.b |= BTN.jump; }
        this.stuckT = 0; this.px = f.x; this.pz = f.z;
      }
      if ((this.sideT -= dt) > 0) c.mx = this.strafe;
      // Spread out from team-mates walking the same line.
      for (const o of w.fighters) if (o !== f && o.alive && o.squad === f.squad && o.id < f.id && Math.hypot(o.x - f.x, o.z - f.z) < 1.2) { c.mx *= 0.5; c.mz *= 0.5; }
    }
    return c;
  }

  private pickSide(w: World) { return w.rand() < 0.5 ? -1 : 1; }

  /** Nearest visible enemy, or null. Keeps a target for a moment after losing it. */
  private look(w: World, f: Fighter, dt: number): Fighter | null {
    const fog = w.twistIs('brine') ? 15 : 60;
    let best: Fighter | null = null, bd = fog;
    for (const o of w.foes(f)) {
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d >= bd) continue;
      const a = Math.abs(angDiff(Math.atan2(-(o.x - f.x), -(o.z - f.z)), this.yaw));
      if (a > (o.id === this.foe ? 2 : 1.05) && d > 3) continue;
      if (!w.map.canSee(f.x, f.y + EYE, f.z, o.x, o.y + 1.2, o.z)) continue;
      best = o; bd = d;
    }
    if (best) {
      if (best.id !== this.foe) { this.foe = best.id; this.seenT = 0; }
      this.seenT += dt; this.lostT = 0;
      const site = w.map.nearSite(best.x, best.z);
      if (w.mates(best).filter((o) => o.alive && Math.hypot(o.x - best.x, o.z - best.z) < 14).length > 1) callouts.set(w, { squad: f.squad, site, t: w.t });
      return best;
    }
    if (this.foe >= 0 && (this.lostT += dt) < 1.2) { const o = w.fighters[this.foe]; if (o.alive) this.alarm = { x: o.x, z: o.z, t: 1 }; }
    if (this.lostT > 2) { this.foe = -1; this.seenT = 0; }
    return null;
  }

  private objective(w: World, f: Fighter, dt: number): number {
    const b = w.bomb, raider = w.roleOf(f.squad) === RAIDER, here = cellAt(f.x, f.z);
    this.holdT -= dt;

    if (b.state === 'planted') {
      if (!raider) return cellAt(b.x, b.z);
      return this.hold(w, here, () => near(w, b.x, b.z));
    }
    if (raider && b.state === 'dropped') {
      const mates = w.mates(f).filter((o) => o.alive && !o.human);
      mates.sort((p, q) => w.pathLength(p, b.x, b.z) - w.pathLength(q, b.x, b.z));
      if (mates[0] === f) return cellAt(b.x, b.z);
    }
    // Detour for a crate that is close by, unless carrying.
    if (b.by !== f.id) for (const c of w.crates) if (c.y < 3 && (c.id + f.id) % 2 === 0 && w.pathLength(f, c.x, c.z) < 6) return cellAt(c.x, c.z);

    // Nearly out: fetch an ammo box unless carrying the Boombox.
    if (b.by !== f.id && f.ammo + f.spare < w.magOf(f)) {
      let best = -1, bd = 22;
      w.map.ammoSpots.forEach(([x, z], i) => { const d = w.boxes[i] > 0 ? 99 : w.pathLength(f, x, z); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) return cellAt(...w.map.ammoSpots[best]);
    }

    if (raider) {
      // One Raider without the Boombox wanders through mid to split the defence.
      const cells = this.post === 2 && b.by !== f.id && w.phaseT > 55 ? w.map.midCells : w.map.siteCells[planOf(w).site];
      return this.hold(w, here, () => w.pick(cells));
    }
    // Wardens rotate when a team-mate runs into the carrier's group.
    const call = callouts.get(w);
    if (call && call.squad === f.squad && w.t - call.t < 6 && call.site !== this.post) { this.post = call.site; this.goal = -1; }
    return this.hold(w, here, () => w.pick(this.post === 2 ? w.map.midCells : w.map.siteCells[this.post]));
  }

  /** Walk to a cell, stay a few seconds, then choose another. */
  private hold(w: World, here: number, next: () => number) {
    if (this.goal < 0 || (here === this.goal && this.holdT <= 0)) { this.goal = next(); this.holdT = 1e9; }
    if (here === this.goal && this.holdT > 1e6) this.holdT = 3 + w.rand() * 5;
    return this.goal;
  }
}

function near(w: World, x: number, z: number) {
  const cells = w.map.openCells(x - 11, z - 11, x + 11, z + 11).filter((c) => {
    const [cx, cz] = cellCenter(c);
    return w.map.canSee(cx, EYE, cz, x, 0.6, z);
  });
  return cells.length ? w.pick(cells) : cellAt(x, z);
}
