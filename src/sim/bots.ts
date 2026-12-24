// Bot decisions. Each bot produces the same command a human client sends.
import { BASIC, BTN, CLASSES, CROUCH, EYE, NADES, NADE_BITS, NADE_GRAVITY, SENTRY, SKILLS, WEAPONS } from './config.ts';
import type { Cmd } from './move.ts';
import { angDiff, lowOf, veiled, type Fighter, type World } from './world.ts';

const SKILL = [
  { react: 0.75, err: 0.085, turn: 4.5, burst: 0.45 },
  { react: 0.45, err: 0.05, turn: 6.5, burst: 0.6 },
  { react: 0.26, err: 0.028, turn: 10, burst: 0.8 },
];

export class Brain {
  private yaw = 0; private pitch = 0; private foe = -1; private seenT = 0; private lostT = 9; private lookT = 0;
  private goal = -1; private holdT = 0; private aim = -1; private aimT = 0; private stayT = 0; private strafe = 1; private strafeT = 0; private duck = false; private fly = false; private ex = 0; private ey = 0; private errT = 0;
  private stuckT = 0; private px = 0; private pz = 0; private sideT = 0; private wait = 0;
  private alarm: { x: number; z: number; t: number } | null = null; private nadeT = 0; private skillT = 0;

  /** Starts a new life. */
  wake(w: World, f: Fighter) {
    this.yaw = f.yaw; this.pitch = 0; this.foe = -1; this.goal = -1; this.aim = -1; this.stayT = 0; this.holdT = 0; this.alarm = null; this.seenT = 0; this.lostT = 9;
    this.nadeT = 3 + w.rand() * 5; this.skillT = 2 + w.rand() * 6; this.wait = w.rand() * (w.phase === 'live' ? 0.4 : 1.5);
  }
  /** Chooses a class for the next life. Usually takes the best one it can pay for, sometimes saves. */
  dress(w: World, f: Fighter) {
    const rich = CLASSES.map((c, i) => (c.price && c.price <= f.points ? i : -1)).filter((i) => i >= 0), i = rich.length && w.rand() < 0.4 ? w.pick(rich) : Math.floor(w.rand() * BASIC);
    w.chooseClass(f, i, Math.floor(w.rand() * CLASSES[i].arms.length));
  }
  /** Somebody took a point. */
  replan() { this.aimT = Math.min(this.aimT, 0.5); }
  onHurt(by: Fighter) { this.alarm = { x: by.x, z: by.z, t: 1.5 }; }

  think(w: World, f: Fighter, dt: number): Cmd {
    const c: Cmd = { seq: 0, mx: 0, mz: 0, yaw: this.yaw, pitch: this.pitch, ay: this.yaw, ap: this.pitch, b: 0, rt: 0 };
    if (w.phase !== 'live') return c;
    if (!f.alive) { if (!f.ready) { this.dress(w, f); w.deploy(f, this.landing(w, f)); } return c; }
    if ((this.wait -= dt) > 0) return c;

    const sk = SKILL[w.difficulty] ?? SKILL[1], gun = WEAPONS[f.weapon];
    let seen = this.look(w, f, dt);
    // A blade is no use against somebody far away or behind something.
    if (seen && gun.kind === 'melee' && (Math.hypot(seen.x - f.x, seen.z - f.z) > (Math.abs(angDiff(Math.atan2(-(f.x - seen.x), -(f.z - seen.z)), seen.yaw)) > 1 ? 18 : 12) || !w.map.clearWalk(f.x, f.z, seen.x, seen.z))) seen = null;
    const foe = seen ?? this.sentry(w, f); this.nadeT -= dt; this.skillT -= dt; if (!seen && foe) this.seenT += dt;
    let wantYaw = this.yaw, wantPitch = 0, gx = f.x, gz = f.z, moving = false;

    if (foe) {
      const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz);
      if ((this.errT -= dt) <= 0) {
        this.errT = 0.25 + w.rand() * 0.3;
        const calm = Math.hypot(f.vx, f.vz) < 1.5 ? 0.7 : 1;
        // Whoever is faster than a runner is hard to follow with the sights.
        const quick = 1 + Math.max(0, Math.hypot(foe.vx, foe.vz) - 6) * 0.35, e = sk.err * calm * quick * (gun.mag === 1 && gun.zoom > 2 ? 0.4 : 1) * (1 + 1 / (0.6 + this.seenT));
        this.ex = (w.rand() - 0.5) * 2 * e; this.ey = (w.rand() - 0.5) * e;
      }
      const drop = gun.shell ? d * 0.004 - 0.05 : gun.kind === 'lob' ? d * 0.012 : 0;
      wantYaw = Math.atan2(-dx, -dz) + this.ex;
      // Rockets go for the ground at somebody's feet.
      wantPitch = Math.atan2(foe.y + (gun.shell && gun.dmg > 100 && f.y > foe.y + 0.5 ? 0.2 : 1) - lowOf(foe) * 0.6 - f.y - EYE + lowOf(f), d) + this.ey + drop;
      const off = Math.abs(angDiff(wantYaw, this.yaw));
      const close = gun.kind === 'melee', reach = close ? gun.range * 0.88 : gun.kind === 'honk' ? gun.range * 0.8 : gun.range;
      if (this.seenT > sk.react && off < (close ? 0.45 : 0.12) && d < reach && (close || w.rand() < sk.burst)) c.b |= BTN.fire;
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
          const [sx, sz] = w.map.spawns[1 - f.squad][1], [nx, nz] = w.map.nextStep(f.x, f.z, w.map.cellAt(sx, sz));
          this.ex = Math.atan2(-(nx - f.x), -(nz - f.z)) + (w.rand() - 0.5) * 1.6;
        }
        wantYaw = this.ex;
      }
      if (f.ammo < w.magOf(f) * 0.4) c.b |= BTN.reload;
    }

    // In the air as long as there is something to shoot at, then down to fill the tank.
    const jet = SKILLS[CLASSES[f.cls].skill]; if (jet.id === 'jet') { this.fly = !!foe && f.cool < jet.cool * (this.fly ? 0.97 : 0.25); if (this.fly) c.b = (c.b | BTN.skill) & ~(BTN.crouch | BTN.slide); }

    const turn = sk.turn * dt;
    this.yaw += Math.max(-turn, Math.min(turn, angDiff(wantYaw, this.yaw) * Math.min(1, dt * 12)));
    this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 10);
    c.yaw = c.ay = this.yaw; c.pitch = c.ap = this.pitch;

    this.grenade(w, f, seen, c);
    if (jet.id !== 'jet' && f.cool <= 0 && this.skillT <= 0) { this.skillT = jet.id === 'blitz' ? 0.1 : 0.4 + w.rand() * 0.6; if (this.wants(w, f, seen, moving)) c.b |= BTN.skill; }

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
      if (burns(ax, az) && !burns(f.x, f.z)) c.mx = c.mz = 0;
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
    const skill = SKILLS[CLASSES[f.cls].skill].id;
    if (skill === 'dash') return foe ? f.hurtT < 1 || w.rand() < 0.25 : false;
    if (skill === 'blitz') return foe ? Math.hypot(foe.x - f.x, foe.z - f.z) > 3 : f.hurtT < 0.5;
    if (skill === 'cloak') return foe ? f.reloadT > 0 || f.hurtT < 1 : moving && w.rand() < 0.35;
    if (skill === 'siege') return !!foe && this.seenT > 0.6 && f.hurtT < 1.5;
    if (skill === 'heal') return w.mates(f).some((o) => o.alive && o.hp < 60 && Math.hypot(o.x - f.x, o.z - f.z) < 3.5);
    if (skill === 'sentry') return foe ? this.seenT > 0.3 && w.rand() < 0.5 : !moving && w.rand() < 0.4;
    if (skill === 'scan') return !foe && w.foes(f).some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 26);
    return !!foe && f.hurtT < 1;
  }

  private pickSide(w: World) { return w.rand() < 0.5 ? -1 : 1; }

  /** Throws whatever fits the moment: something that hurts at a known enemy, cover or glitter before entering a point. */
  private grenade(w: World, f: Fighter, foe: Fighter | null, c: Cmd) {
    if (this.nadeT > 0) return;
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
    const p = w.map.points[this.aim]; if (p && w.flags[this.aim].owner === 1 - f.squad && w.rand() < 0.4) throwAt(p.x, w.map.floorAt(p.x, p.z), p.z, ['flour', 'glitter']);
  }

  /** Nearest visible enemy, or null. Keeps a target for a moment after losing it. */
  private look(w: World, f: Fighter, dt: number): Fighter | null {
    if (f.blindT > 0.3) { this.seenT = 0; return null; }
    const clouds = w.clouds();
    let best: Fighter | null = null, bd = 60;
    for (const o of w.foes(f)) {
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d >= bd) continue;
      if (w.unseen(o, f.x, f.z)) continue;
      const a = Math.abs(angDiff(Math.atan2(-(o.x - f.x), -(o.z - f.z)), this.yaw));
      if (a > (o.id === this.foe ? 2 : 1.05) && d > 3) continue;
      if (!w.map.canSee(f.x, f.y + EYE - lowOf(f), f.z, o.x, o.y + 1.2 - lowOf(o), o.z) || veiled(clouds, f.x, f.y + EYE, f.z, o.x, o.y + 1, o.z)) continue;
      best = o; bd = d;
    }
    if (best) {
      if (best.id !== this.foe) { this.foe = best.id; this.seenT = 0; }
      this.seenT += dt; this.lostT = 0;
      return best;
    }
    if (this.foe >= 0 && (this.lostT += dt) < 1.2) { const o = w.fighters[this.foe]; if (o.alive) this.alarm = { x: o.x, z: o.z, t: 1 }; }
    if (this.lostT > 2) { this.foe = -1; this.seenT = 0; }
    return null;
  }

  /** Where this bot wants to be: near points that are not theirs, or that somebody is taking from them, and not all at the same one. */
  private plan(w: World, f: Fighter, from: (point: number) => number) {
    let best = 0, low = Infinity;
    w.flags.forEach((q, k) => {
      const mates = w.fighters.filter((o) => o !== f && !o.human && o.squad === f.squad && o.alive && o.brain.aim === k).length, foes = q.n[1 - f.squad], ours = q.owner === f.squad;
      // Steps on the way, plus what speaks against it.
      const cost = from(k) + mates * (ours ? 22 : 11) + (ours ? (foes ? 0 : 55) : 0) - (this.aim === k ? 8 : 0) + w.rand() * 14;
      if (cost < low) { low = cost; best = k; }
    });
    return best;
  }
  /** Where to come back: the point of ours that is closest to where it is needed, or the base. */
  private landing(w: World, f: Fighter) {
    const ways = [-1, ...w.flags.keys()].filter((k) => w.canSpawn(f.squad, k)), at = (k: number) => (k < 0 ? w.map.cellAt(...w.map.spawns[f.squad][0]) : w.map.points[k].cell);
    const far = (from: number, k: number) => w.map.distanceField(w.map.points[k].cell)[at(from)], goal = this.plan(w, f, (k) => Math.min(...ways.map((q) => far(q, k))));
    return ways.reduce((a, b) => (far(b, goal) < far(a, goal) ? b : a));
  }

  private objective(w: World, f: Fighter, dt: number): number {
    const here = w.map.cellAt(f.x, f.z);
    this.holdT -= dt; this.stayT -= dt;
    // Detour for a crate that is close by.
    for (const c of w.crates) if (c.y < 3 && (c.id + f.id) % 2 === 0 && w.pathLength(f, c.x, c.z) < 9) return w.map.cellAt(c.x, c.z);

    // Nearly out: fetch an ammo box.
    if (f.slot > 0 || f.ammo + f.spare < w.magOf(f)) {
      let best = -1, bd = 40;
      w.map.ammoSpots.forEach(([x, z], i) => { const d = w.boxes[i] > 0 ? 99 : w.pathLength(f, x, z); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) return w.map.cellAt(...w.map.ammoSpots[best]);
    }

    // Somebody who is taking a point sees it through, and one in four stays a while to guard it.
    const at = w.map.pointAt(f.x, f.z), q = w.flags[at]; let stay = q && at === this.aim && (q.owner !== f.squad || q.n[1 - f.squad] > 0);
    if (q && at === this.aim && !stay && this.stayT < -30) this.stayT = f.id % 4 === 3 ? 14 + w.rand() * 14 : 0;
    stay ||= at === this.aim && this.stayT > 0;
    if (!stay && ((this.aimT -= dt) <= 0 || this.aim < 0)) { this.aimT = 6 + w.rand() * 6; const old = this.aim; this.aim = this.plan(w, f, (k) => w.map.distanceField(w.map.points[k].cell)[here]); if (this.aim !== old) { this.goal = -1; this.stayT = -99; } }
    return this.hold(w, here, () => w.pick(w.map.points[this.aim].cells));
  }

  /** Walk to a cell, stay a few seconds, then choose another. */
  private hold(w: World, here: number, next: () => number) {
    if (this.goal < 0 || (here === this.goal && this.holdT <= 0)) { this.goal = next(); this.holdT = 1e9; }
    if (here === this.goal && this.holdT > 1e6) this.holdT = 2 + w.rand() * 4;
    return this.goal;
  }
}
