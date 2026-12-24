// Bot decisions. Each bot produces the same command a human client sends.
import { ASSAULT, BTN, CROUCH, ENGINEER, EYE, HEAVY, LIVE_TIME, MEDIC, NADES, NADE_BITS, NADE_GRAVITY, OFFERS, RAIDER, SENTRY, SNIPER, WEAPONS } from './config.ts';
import type { Cmd } from './move.ts';
import { angDiff, lowOf, veiled, type Fighter, type World } from './world.ts';

const SKILL = [
  { react: 0.75, err: 0.085, turn: 4.5, burst: 0.45 },
  { react: 0.45, err: 0.05, turn: 6.5, burst: 0.6 },
  { react: 0.26, err: 0.028, turn: 10, burst: 0.8 },
];

/** The site bots attack this round is shared by the squad. Two groups get their own way there, `via` a cell or -1. */
const plans = new WeakMap<World, { round: number; site: number; via: number[] }>();
function planOf(w: World) {
  let p = plans.get(w);
  if (!p || p.round !== w.round) { const site = w.rand() < 0.5 ? 0 : 1; p = { round: w.round, site, via: [0, 1].map(() => detour(w, site)) }; plans.set(w, p); }
  return p;
}

/** A place that makes the walk to a site different without making it much longer. */
function detour(w: World, site: number) {
  if (w.rand() < 0.25) return -1;
  const m = w.map, [x, z] = m.spawns[RAIDER][1], from = m.cellAt(x, z), to = m.distanceField(m.siteCells[site][0]), straight = to[from];
  const ways = m.crateSpots.map(([a, b]) => m.cellAt(a, b)).filter((c) => to[c] > 5 && m.distanceField(c)[from] + to[c] < straight * 1.5 + 4);
  return ways.length ? w.pick(ways) : -1;
}

const callouts = new WeakMap<World, { squad: number; site: number; t: number }>();

export class Brain {
  private yaw = 0; private pitch = 0; private foe = -1; private seenT = 0; private lostT = 9; private lookT = 0;
  private goal = -1; private holdT = 0; private strafe = 1; private strafeT = 0; private duck = false; private ex = 0; private ey = 0; private errT = 0;
  private stuckT = 0; private px = 0; private pz = 0; private sideT = 0; private post = 0; private wait = 0;
  private alarm: { x: number; z: number; t: number } | null = null; private pickAt = 0; private nadeT = 0; private viaDone = false; private skillT = 0;

  newRound(w: World, f: Fighter) {
    this.yaw = f.yaw; this.pitch = 0; this.foe = -1; this.goal = -1; this.holdT = 0; this.alarm = null; this.seenT = 0; this.lostT = 9;
    this.post = f.id % 4 === 3 ? 2 : f.id % 2;
    this.viaDone = false; this.nadeT = 3 + w.rand() * 5; this.skillT = 2 + w.rand() * 6; this.wait = w.rand() * 1.5; this.pickAt = 1 + w.rand() * 3;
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
    const seen = this.look(w, f, dt), foe = seen ?? this.sentry(w, f); this.nadeT -= dt; this.skillT -= dt; if (!seen && foe) this.seenT += dt;
    let wantYaw = this.yaw, wantPitch = 0, gx = f.x, gz = f.z, moving = false;

    const using = w.canUse(f);
    const urgent = using && (!foe || (using === 'disarm' && w.bomb.t < 9) || f.using > 1.8);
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
      wantPitch = Math.atan2(foe.y + 1 - lowOf(foe) * 0.6 - f.y - EYE + lowOf(f), d) + this.ey + drop;
      const off = Math.abs(angDiff(wantYaw, this.yaw));
      const close = gun.kind === 'melee', reach = close ? 2.2 : gun.kind === 'honk' ? gun.range * 0.8 : gun.range;
      if (this.seenT > sk.react && off < 0.12 && d < reach && w.rand() < sk.burst) c.b |= BTN.fire;
      // Keep a comfortable distance while side-stepping.
      const like = close ? 0 : gun.kind === 'honk' ? 4 : gun.range < 20 ? 6 : gun.pellets > 1 ? 5 : gun.zoom > 2 ? 24 : 12;
      if ((this.strafeT -= dt) <= 0) { this.strafeT = 0.5 + w.rand() * 0.9; this.strafe = this.pickSide(w); const r = w.rand(); if (r < 0.08) c.b |= BTN.jump; else if (r < 0.2 && d > 5) c.b |= BTN.slide; this.duck = r > 0.7 && d > 9 && !close && w.map.canSee(f.x, f.y + EYE - CROUCH.low, f.z, foe.x, foe.y + 1.1, foe.z); }
      if (this.duck) c.b |= BTN.crouch;
      // With only the wrench left there is one way to win: run up to them.
      if (close) { c.mx = d > 4 ? this.strafe * 0.35 : 0; c.mz = d > 1.4 ? 1 : 0; } else { c.mx = this.strafe * 0.75; c.mz = d > like + 3 ? 0.7 : d < like - 4 ? -0.6 : 0; }
    } else {
      const target = this.objective(w, f, dt);
      if (target >= 0 && target !== w.map.cellAt(f.x, f.z)) { [gx, gz] = w.map.nextStep(f.x, f.z, target); moving = true; }
      if (this.alarm && (this.alarm.t -= dt) > 0) wantYaw = Math.atan2(-(this.alarm.x - f.x), -(this.alarm.z - f.z));
      else if (moving) wantYaw = Math.atan2(-(gx - f.x), -(gz - f.z));
      else {
        // Holding: watch the way the other side comes from.
        if ((this.lookT -= dt) <= 0) {
          this.lookT = 1.2 + w.rand() * 1.8;
          const [sx, sz] = w.map.spawns[1 - w.roleOf(f.squad)][1], [nx, nz] = w.map.nextStep(f.x, f.z, w.map.cellAt(sx, sz));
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

    this.grenade(w, f, seen, c);
    if (f.cool <= 0 && this.skillT <= 0 && w.phase === 'live' && !urgent) { this.skillT = 0.4 + w.rand() * 0.6; if (this.wants(w, f, seen, moving)) c.b |= BTN.skill; }

    if (moving) {
      // A fence on the way is vaulted.
      const l = Math.hypot(gx - f.x, gz - f.z) || 1; if (w.map.fenceNear(f.x + ((gx - f.x) / l) * 0.5, f.z + ((gz - f.z) / l) * 0.5, 0.5)) c.b |= BTN.jump;
      const a = angDiff(Math.atan2(-(gx - f.x), -(gz - f.z)), this.yaw);
      c.mz = Math.cos(a); c.mx = -Math.sin(a);
      if ((this.stuckT += dt) > 0.8) {
        if (Math.hypot(f.x - this.px, f.z - this.pz) < 0.5) { this.sideT = 0.4; this.strafe = this.pickSide(w); c.b |= BTN.jump; }
        this.stuckT = 0; this.px = f.x; this.pz = f.z;
      }
      if ((this.sideT -= dt) > 0) c.mx = this.strafe;
      // Wait for burning sauce on the way to die down instead of walking into it.
      const ax = f.x + ((gx - f.x) / (Math.hypot(gx - f.x, gz - f.z) || 1)) * 1.6, az = f.z + ((gz - f.z) / (Math.hypot(gx - f.x, gz - f.z) || 1)) * 1.6;
      const burns = (x: number, z: number) => w.zones.some((q) => q.kind === 'sauce' && w.fighters[q.by].squad !== f.squad && Math.hypot(q.x - x, q.z - z) < q.r + 0.4);
      if (burns(ax, az) && !burns(f.x, f.z) && w.bomb.state !== 'planted') c.mx = c.mz = 0;
      // Spread out from team-mates walking the same line.
      for (const o of w.fighters) if (o !== f && o.alive && o.squad === f.squad && o.id < f.id && Math.hypot(o.x - f.x, o.z - f.z) < 1.2) { c.mx *= 0.5; c.mz *= 0.5; }
    }
    return c;
  }

  /** A sentry gun of the other side that can be shot at. It is treated like somebody standing there. */
  private sentry(w: World, f: Fighter): Fighter | null {
    const s = w.sentries.find((q) => w.fighters[q.by].squad !== f.squad && Math.hypot(q.x - f.x, q.z - f.z) < SENTRY.range + 4 && w.map.canSee(f.x, f.y + EYE, f.z, q.x, q.y + SENTRY.eye, q.z));
    return s ? ({ id: -2, x: s.x, y: s.y - 0.45, z: s.z, vx: 0, vz: 0, slide: 0 } as Fighter) : null;
  }

  /** Whether this is a good moment for the skill of the class. */
  private wants(w: World, f: Fighter, foe: Fighter | null, moving: boolean) {
    if (f.cls === ASSAULT) return foe ? f.hurtT < 1 || w.rand() < 0.25 : false;
    if (f.cls === MEDIC) return w.mates(f).some((o) => o.alive && o.hp < 60 && Math.hypot(o.x - f.x, o.z - f.z) < 3.5);
    if (f.cls === ENGINEER) return foe ? this.seenT > 0.3 && w.rand() < 0.5 : !moving && w.phaseT < LIVE_TIME - 14 && w.rand() < 0.4;
    if (f.cls === SNIPER) return !foe && w.foes(f).some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 26);
    return f.cls === HEAVY && !!foe && f.hurtT < 1;
  }

  private pickSide(w: World) { return w.rand() < 0.5 ? -1 : 1; }

  /** Throws whatever fits the moment: something that hurts at a known enemy, cover or glitter before entering a site. */
  private grenade(w: World, f: Fighter, foe: Fighter | null, c: Cmd) {
    if (this.nadeT > 0 || w.phase !== 'live' || c.b & BTN.use) return;
    const throwAt = (x: number, y: number, z: number, kinds: string[]) => {
      const d = Math.hypot(x - f.x, z - f.z), have = NADES.map((n, i) => i).filter((i) => f.nades[i] > 0 && kinds.includes(NADES[i].id));
      if (d < 6.5 || d > 20 || !have.length) return;
      const k = w.pick(have), v = NADES[k].speed, arc = 0.5 * Math.asin(Math.min(1, (NADE_GRAVITY * d * 0.8) / (v * v)));
      c.ay = Math.atan2(-(x - f.x), -(z - f.z)) + (w.rand() - 0.5) * 0.12; c.ap = Math.max(-0.2, arc - 0.2 + (y - f.y) / d); c.b = (c.b & ~BTN.fire) | BTN.jar | (k << NADE_BITS);
      this.nadeT = 6 + w.rand() * 9;
    };
    this.nadeT = 0.5;
    if (foe) { if (w.rand() < 0.3) throwAt(foe.x, foe.y, foe.z, ['jar', 'sauce', 'glitter']); return; }
    // Somebody just went behind a corner.
    if (this.foe >= 0 && this.lostT < 1.5 && this.alarm) { if (w.rand() < 0.4) throwAt(this.alarm.x, w.map.floorAt(this.alarm.x, this.alarm.z), this.alarm.z, ['jar', 'sauce']); return; }
    if (w.roleOf(f.squad) === RAIDER && w.bomb.state !== 'planted' && w.rand() < 0.5) { const s = w.map.sites[planOf(w).site]; throwAt((s.x0 + s.x1) / 2, w.map.floorAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2), (s.z0 + s.z1) / 2, ['flour', 'glitter']); }
  }

  /** Nearest visible enemy, or null. Keeps a target for a moment after losing it. */
  private look(w: World, f: Fighter, dt: number): Fighter | null {
    if (f.blindT > 0.3) { this.seenT = 0; return null; }
    const fog = w.twistIs('brine') ? 15 : 60, clouds = w.clouds();
    let best: Fighter | null = null, bd = fog;
    for (const o of w.foes(f)) {
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d >= bd) continue;
      const a = Math.abs(angDiff(Math.atan2(-(o.x - f.x), -(o.z - f.z)), this.yaw));
      if (a > (o.id === this.foe ? 2 : 1.05) && d > 3) continue;
      if (!w.map.canSee(f.x, f.y + EYE - lowOf(f), f.z, o.x, o.y + 1.2 - lowOf(o), o.z) || veiled(clouds, f.x, f.y + EYE, f.z, o.x, o.y + 1, o.z)) continue;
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
    const b = w.bomb, raider = w.roleOf(f.squad) === RAIDER, here = w.map.cellAt(f.x, f.z);
    this.holdT -= dt;

    if (b.state === 'planted') {
      if (!raider) return w.map.cellAt(b.x, b.z);
      return this.hold(w, here, () => near(w, b.x, b.z));
    }
    if (raider && b.state === 'dropped') {
      const mates = w.mates(f).filter((o) => o.alive && !o.human);
      mates.sort((p, q) => w.pathLength(p, b.x, b.z) - w.pathLength(q, b.x, b.z));
      if (mates[0] === f) return w.map.cellAt(b.x, b.z);
    }
    // Detour for a crate that is close by, unless carrying.
    if (b.by !== f.id) for (const c of w.crates) if (c.y < 3 && (c.id + f.id) % 2 === 0 && w.pathLength(f, c.x, c.z) < 9) return w.map.cellAt(c.x, c.z);

    // Nearly out: fetch an ammo box unless carrying the beacon.
    if (b.by !== f.id && (f.slot > 0 || f.ammo + f.spare < w.magOf(f))) {
      let best = -1, bd = 40;
      w.map.ammoSpots.forEach(([x, z], i) => { const d = w.boxes[i] > 0 ? 99 : w.pathLength(f, x, z); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) return w.map.cellAt(...w.map.ammoSpots[best]);
    }

    if (raider) {
      const via = planOf(w).via[f.id % 2];
      if (!this.viaDone && via >= 0 && w.phaseT > LIVE_TIME * 0.45 && w.map.distanceField(via)[here] > 3) return via;
      this.viaDone = true;
      // One Raider without the beacon wanders through mid to split the defence.
      const cells = this.post === 2 && b.by !== f.id && w.phaseT > LIVE_TIME * 0.5 ? w.map.midCells : w.map.siteCells[planOf(w).site];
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
    const [cx, cz] = w.map.cellCenter(c);
    return w.map.canSee(cx, w.map.floorAt(cx, cz) + EYE, cz, x, w.map.floorAt(x, z) + 0.6, z);
  });
  return cells.length ? w.pick(cells) : w.map.cellAt(x, z);
}
