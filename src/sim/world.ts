// The authoritative match. No rendering, no networking, no timers of its own:
// call step() at TICK and read the state back.
import {
  AMMO_RESPAWN, BODY_R, BONK, BOOM_TIME, BTN, CRATE_LOOT, DRAW_TIME, EYE, GRAVITY, HEAD_R, HEAD_Y, LIVE_TIME, OVER_TIME,
  OFFERS, PERKS, PLANT_TIME, POINTS, RAIDER, SQUAD_SIZE, SWAP_AFTER, TICK, TWISTS, UNPLUG_TIME, WARDEN, WEAPONS, WIN_ROUNDS, lookSize,
  type Card, type Look, type Role,
} from './config.ts';
import { MAPS, cellAt, type GameMap } from './map.ts';
import { moveBody, type Body, type Cmd, type MoveEnv } from './move.ts';
import { Brain } from './bots.ts';
import { dress, randomGear, type Gear } from './items.ts';

export type Phase = 'draw' | 'live' | 'over' | 'done';
export type GameEvent = { e: string; [k: string]: unknown };

export interface Fighter extends Body {
  id: number; squad: 0 | 1; name: string; human: boolean; brain: Brain;
  yaw: number; pitch: number; hp: number; armor: number; alive: boolean;
  weapon: number; gold: boolean; perk: number; look: Look; gear: Gear; ammo: number; spare: number; heat: number; slowT: number; markT: number; reloadT: number; fireT: number; fireHeld: boolean;
  jars: number; jarT: number; rushT: number; wobbled: boolean; using: number; badLuck: number;
  cards: Card[]; picked: number; points: number; buy: number; kills: number; deaths: number; hurtT: number;
  trail: { t: number; x: number; y: number; z: number }[];
  queue: Cmd[]; ack: number; credit: number;
}

interface Jar { id: number; by: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; dmg: number; contact: boolean; blast: number }
export interface Crate { id: number; x: number; z: number; y: number }
export interface Boombox { state: 'none' | 'held' | 'dropped' | 'planted' | 'done'; x: number; y: number; z: number; by: number; t: number; site: number; prog: number }

const PI2 = Math.PI * 2;
/** Longest delay that shots are corrected for: the trip to the server plus the client's playback delay. */
const REWIND = 0.4;
export const angDiff = (a: number, b: number) => { const d = (a - b) % PI2; return d > Math.PI ? d - PI2 : d < -Math.PI ? d + PI2 : d; };
export const dirOf = (yaw: number, pitch: number): [number, number, number] =>
  [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
/** Fire rate multiplier for weapons that speed up while the trigger is held. */
export const rampOf = (w: { ramp?: boolean }, heat: number) => (w.ramp ? 0.7 + heat * 1.3 : 1);
/** Shot spread right now. The crosshair shows this same number. `v` is ground speed in m/s. */
export function spreadOf(w: { spread: number; run: number; bloom: number }, v: number, ground: boolean, zoom: boolean, heat: number) {
  const running = Math.max(0, Math.min(1, (v - 0.8) / 4));
  return (w.spread * (1 + (w.run - 1) * running) * (1 + w.bloom * heat) + (ground || !w.spread ? 0 : 0.03)) * (zoom ? 0.55 : 1);
}
const perkIs = (f: Fighter, id: string) => PERKS[f.perk]?.id === id;

/** Commands kept while a connection stalls, half a second's worth. */
export const BACKLOG = 15;

export class World {
  t = 0; phase: Phase = 'draw'; phaseT = DRAW_TIME; round = 0; score: [number, number] = [0, 0];
  twist = 0; winner = -1; reason = '';
  fighters: Fighter[] = [];
  jars: Jar[] = []; crates: Crate[] = [];
  /** Ammo boxes: seconds until each one is back. 0 means it is there. */
  boxes: number[] = [];
  bomb: Boombox = { state: 'none', x: 0, y: 0, z: 0, by: -1, t: 0, site: -1, prog: 0 };
  reveal = [0, 0];
  events: GameEvent[] = [];
  difficulty: number; rand: () => number; readonly map: GameMap;
  private nextId = 1; private crateT = 0;

  constructor(names: string[], difficulty = 1, rand: () => number = Math.random, map: GameMap = MAPS[0]) {
    this.map = map;
    this.difficulty = difficulty; this.rand = rand;
    for (let i = 0; i < SQUAD_SIZE * 2; i++) {
      this.fighters.push({
        id: i, squad: (i < SQUAD_SIZE ? 0 : 1), name: names[i], human: false, brain: new Brain(),
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, held: false,
        yaw: 0, pitch: 0, hp: 100, armor: 0, alive: true, weapon: 0, gold: false, perk: 0, look: [0, 0, 0, 0], gear: [], ammo: 0, spare: 0, heat: 0, slowT: 0, markT: 0, reloadT: 0, fireT: 0, fireHeld: false,
        jars: 1, jarT: 0, rushT: 0, wobbled: false, using: 0, badLuck: 0, cards: [], picked: -1, points: 0, buy: -1, kills: 0, deaths: 0, hurtT: 9,
        trail: [], queue: [], ack: 0, credit: 0,
      });
    }
    // Bots show off a few skins too, all from the lower ranks.
    for (const f of this.fighters) { f.gear = randomGear(this.rand); f.look = dress(this.randomLook(), f.gear); }
    this.startRound();
  }
  randomLook(): Look { return lookSize.map((n, i) => (i && this.rand() < 0.4 ? 0 : Math.floor(this.rand() * n))) as Look; }

  get swapped() { return this.round > SWAP_AFTER; }
  roleOf(squad: number): Role { return (this.swapped ? 1 - squad : squad) as Role; }
  squadOf(role: Role) { return this.swapped ? 1 - role : role; }
  twistIs(id: string) { return TWISTS[this.twist].id === id; }
  mates(f: Fighter) { return this.fighters.filter((o) => o.squad === f.squad); }
  foes(f: Fighter) { return this.fighters.filter((o) => o.squad !== f.squad && o.alive); }
  emit(e: string, o: Record<string, unknown> = {}) { this.events.push({ e, ...o }); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.rand() * a.length)]; }

  // --- Rounds -------------------------------------------------------------

  private startRound() {
    this.round++;
    this.phase = 'draw'; this.phaseT = DRAW_TIME; this.reason = ''; this.winner = -1;
    this.jars = []; this.crates = []; this.boxes = this.map.ammoSpots.map(() => 0); this.reveal = [0, 0];
    this.twist = this.round === 1 ? 0 : 1 + Math.floor(this.rand() * (TWISTS.length - 1));
    this.crateT = 8;
    const seat = [0, 0];
    for (const f of this.fighters) {
      const role = this.roleOf(f.squad), [x, z] = this.map.spawns[role][seat[f.squad]++];
      Object.assign(f, {
        x, z, y: 0, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, yaw: this.map.spawnYaw(x, z), pitch: 0,
        hp: 100, armor: 0, alive: true, jars: 1, jarT: 0, rushT: 0, wobbled: false, using: 0, reloadT: 0, fireT: 0, hurtT: 9, picked: -1, buy: -1, trail: [], heat: 0, slowT: 0, markT: 0,
      });
      f.cards = this.drawCards(f);
      f.brain.newRound(this, f);
    }
    // A human raider carries the Boombox when there is one.
    const raiders = this.fighters.filter((f) => this.roleOf(f.squad) === RAIDER);
    const humans = raiders.filter((f) => f.human);
    const c = this.pick(humans.length && this.rand() < 0.6 ? humans : raiders);
    this.bomb = { state: 'held', x: c.x, y: 0, z: c.z, by: c.id, t: 0, site: -1, prog: 0 };
    this.emit('round', { n: this.round, twist: this.twist });
  }

  /** How many rounds this squad is behind. Trailing squads get better odds. */
  private behind(f: Fighter) { return Math.max(0, this.score[1 - f.squad] - this.score[f.squad]); }

  private drawCards(f: Fighter): Card[] {
    const bag: number[] = [], role = this.roleOf(f.squad);
    WEAPONS.forEach((w, i) => { if (w.side === undefined || w.side === role) for (let n = 0; n < w.weight * 10; n++) bag.push(i); });
    const out: Card[] = [];
    while (out.length < 3) {
      const w = this.pick(bag), k = Math.floor(this.rand() * PERKS.length);
      if (out.some((c) => c.w === w || c.k === k)) continue;
      out.push({ w, k, gold: this.rand() < 0.08 + this.behind(f) * 0.05 });
    }
    return out;
  }

  chooseCard(f: Fighter, i: number) {
    if (this.phase !== 'draw' || !f.cards[i]) return;
    f.picked = i;
    const c = f.cards[i];
    f.perk = c.k;
    f.armor = perkIs(f, 'padded') ? 45 : 0;
    this.equip(f);
  }
  /** Picks an offer for this round, or -1 for none. It is paid for when the round starts, so changing your mind is free. */
  chooseOffer(f: Fighter, i: number) {
    if (this.phase !== 'draw' || (i >= 0 && !(f.points >= OFFERS[i]?.price))) return;
    if (f.picked < 0) this.chooseCard(f, 0);
    f.buy = i; this.equip(f);
  }
  private equip(f: Fighter) {
    const c = f.cards[f.picked]; if (OFFERS[f.buy]?.w === -1 && c.gold) f.buy = -1;
    const o = OFFERS[f.buy]; if (o && o.w >= 0) this.arm(f, o.w, false); else this.arm(f, c.w, c.gold || !!o);
  }
  private earn(f: Fighter, n: number) { f.points += n; this.emit('points', { i: f.id, n }); }

  arm(f: Fighter, w: number, gold: boolean) {
    f.weapon = w; f.gold = gold; f.ammo = this.magOf(f); f.spare = f.ammo * WEAPONS[w].spare; f.reloadT = 0; f.fireT = 0.25; f.heat = 0;
  }
  magOf(f: Fighter) { return Math.round(WEAPONS[f.weapon].mag * (f.gold ? 1.5 : 1)); }

  private endRound(squad: number, reason: string) {
    if (this.phase !== 'live') return;
    this.phase = 'over'; this.phaseT = OVER_TIME; this.winner = squad; this.reason = reason;
    this.score[squad]++;
    // The losing side gets a little more, so it can catch up.
    for (const f of this.fighters) this.earn(f, f.squad === squad ? POINTS.win : POINTS.loss);
    for (const f of this.fighters) f.badLuck = f.alive || f.squad === squad ? 0 : Math.min(4, f.badLuck + 1);
    this.emit('over', { squad, reason });
  }

  // --- Luck ---------------------------------------------------------------

  luckOf(f: Fighter) {
    let c = 0.08 + this.behind(f) * 0.03 + f.badLuck * 0.025 + (perkIs(f, 'clover') ? 0.15 : 0);
    if (this.twistIs('luck')) c *= 3;
    return Math.min(0.55, c);
  }

  // --- Step ---------------------------------------------------------------

  envOf(f: Fighter): MoveEnv {
    return {
      speed: WEAPONS[f.weapon].speed * (perkIs(f, 'slippers') ? 1.15 : 1) * (f.rushT > 0 ? 1.35 : 1) * (this.twistIs('sugar') ? 1.3 : 1) * (f.slowT > 0 ? 0.6 : 1),
      gravity: this.twistIs('moon') ? GRAVITY * 0.35 : GRAVITY,
      jumps: perkIs(f, 'springy') ? 2 : 1,
      frozen: this.phase === 'draw' || this.phase === 'done' || !f.alive || f.using > 0,
    };
  }

  step() {
    const dt = TICK;
    this.t += dt;
    this.phaseT -= dt;
    if (this.phase === 'draw') {
      if (this.phaseT <= 0) this.goLive();
    } else if (this.phase === 'over' && this.phaseT <= 0) {
      const max = Math.max(...this.score);
      if (max >= WIN_ROUNDS) { this.phase = 'done'; this.phaseT = 0; this.emit('done', { squad: this.score[0] > this.score[1] ? 0 : 1 }); } else this.startRound();
    }

    for (const f of this.fighters) {
      if (f.human) {
        // One command per tick on average, with a burst after a stall in the connection.
        f.credit = Math.min(BACKLOG, f.credit + 1);
        while (f.queue.length && f.credit >= 1) { f.credit--; const c = f.queue.shift()!; this.apply(f, c, dt); f.ack = c.seq; }
      } else this.apply(f, f.brain.think(this, f, dt), dt);
      f.trail.push({ t: this.t, x: f.x, y: f.y, z: f.z });
      if (f.trail.length > 20) f.trail.shift();
      f.rushT = Math.max(0, f.rushT - dt); f.slowT = Math.max(0, f.slowT - dt); f.markT = Math.max(0, f.markT - dt); f.hurtT += dt;
    }
    this.stepJars(dt);
    if (this.phase === 'live') { this.stepBomb(dt); this.stepCrates(dt); this.checkEnd(); }
    this.reveal = this.reveal.map((r) => Math.max(0, r - dt));
  }

  private goLive() {
    for (const f of this.fighters) { if (f.picked < 0) this.chooseCard(f, Math.floor(this.rand() * 3)); f.points -= OFFERS[f.buy]?.price ?? 0; }
    this.phase = 'live'; this.phaseT = LIVE_TIME;
    for (let n = 0; n < 4; n++) this.dropCrate();
    this.emit('live');
  }

  private checkEnd() {
    const alive = (r: Role) => this.fighters.some((f) => f.alive && this.roleOf(f.squad) === r);
    const R = this.squadOf(RAIDER), D = this.squadOf(WARDEN);
    if (!alive(WARDEN)) return this.endRound(R, 'All Wardens knocked out');
    if (this.bomb.state === 'planted') return;
    if (!alive(RAIDER)) return this.endRound(D, 'All Raiders knocked out');
    if (this.phaseT <= 0) this.endRound(D, 'Time ran out');
  }

  apply(f: Fighter, c: Cmd, dt: number) {
    if (!f.alive) return;
    f.yaw = c.yaw; f.pitch = Math.max(-1.45, Math.min(1.45, c.pitch));
    f.jarT = Math.max(0, f.jarT - dt); f.fireT = Math.max(0, f.fireT - dt);
    this.useBomb(f, (c.b & BTN.use) !== 0, dt);
    const landing = f.y;
    moveBody(this.map, f, c, this.envOf(f), dt);
    if (landing > f.y + 3) f.y = Math.max(f.y, 0);
    if (this.phase !== 'live' && this.phase !== 'over') return;

    const w = WEAPONS[f.weapon], fire = (c.b & BTN.fire) !== 0 && f.using <= 0;
    if (f.reloadT > 0) {
      f.reloadT -= dt;
      if (f.reloadT <= 0) { const n = Math.min(this.magOf(f) - f.ammo, f.spare); f.reloadT = 0; f.ammo += n; f.spare -= n; }
    } else if (f.spare > 0 && (f.ammo <= 0 || ((c.b & BTN.reload) && f.ammo < this.magOf(f)))) {
      f.reloadT = w.reload; this.emit('reload', { i: f.id });
    } else if (f.ammo <= 0) {
      if (fire && f.fireT <= 0) { f.fireT = BONK.wait; this.bonk(f, c); }
    } else if (fire && f.fireT <= 0 && (w.auto || !f.fireHeld)) {
      f.fireT = 1 / (w.rate * rampOf(w, f.heat)); f.ammo--;
      this.shoot(f, c);
    }
    f.heat = Math.max(0, Math.min(1, f.heat + (fire && f.ammo > 0 && f.reloadT <= 0 ? dt / 1.6 : -dt * 1.5)));
    f.fireHeld = fire;
    if ((c.b & BTN.jar) && f.jars > 0 && f.jarT <= 0) {
      f.jars--; f.jarT = 0.8;
      this.launch(f, c, 13, 60, 1.5, false);
    }
  }

  // --- Weapons ------------------------------------------------------------

  private launch(f: Fighter, c: Cmd, speed: number, dmg: number, fuse: number, contact: boolean, blast = 4.2) {
    const [dx, dy, dz] = dirOf(c.ay, Math.min(1.4, c.ap + (speed > 30 ? 0.02 : 0.12)));
    this.jars.push({ id: this.nextId++, by: f.id, x: f.x + dx * 0.5, y: f.y + EYE + dy * 0.3, z: f.z + dz * 0.5, vx: dx * speed + f.vx * 0.4, vy: dy * speed + (speed > 30 ? 0 : 1.5), vz: dz * speed + f.vz * 0.4, fuse, dmg, contact, blast });
    this.emit('throw', { i: f.id });
  }

  private bonk(f: Fighter, c: Cmd) {
    this.emit('bonk', { i: f.id });
    const [dx, dy, dz] = dirOf(c.ay, c.ap), hit = this.hitFighter(f, f.x, f.y + EYE, f.z, dx, dy, dz, BONK.range, c.rt);
    if (!hit || this.map.raycast(f.x, f.y + EYE, f.z, dx, dy, dz, hit.t)) return;
    hit.f.vx += dx * 7; hit.f.vz += dz * 7;
    this.hurt(hit.f, f, BONK.dmg, false, hit.f.x, hit.f.y + 1.2, hit.f.z);
  }

  private shoot(f: Fighter, c: Cmd) {
    const w = WEAPONS[f.weapon], power = f.gold ? 1.25 : 1;
    const spread = spreadOf(w, Math.hypot(f.vx, f.vz), f.ground, (c.b & BTN.zoom) !== 0, f.heat);
    if (w.kind === 'lob') { this.emit('shot', { i: f.id, w: f.weapon, p: [] }); this.launch(f, { ...c, ay: c.ay + (this.rand() - 0.5) * 2 * spread, ap: c.ap + (this.rand() - 0.5) * 2 * spread }, w.shell ?? 21, w.dmg * power, 2.2, true, w.blast); return; }
    if (w.kind === 'honk') { this.honk(f, c, w.dmg * power, w.range); return; }
    const p: number[] = [];
    const dealt = new Map<number, { d: number; head: boolean; x: number; y: number; z: number }>();
    for (let n = 0; n < w.pellets; n++) {
      const a = this.rand() * PI2, r = Math.sqrt(this.rand()) * spread;
      let [dx, dy, dz] = dirOf(c.ay + Math.cos(a) * r, c.ap + Math.sin(a) * r);
      let ox = f.x, oy = f.y + EYE, oz = f.z, left = w.range;
      for (let bounce = 0; bounce < (this.twistIs('bouncy') ? 4 : 1); bounce++) {
        const wall = this.map.raycast(ox, oy, oz, dx, dy, dz, left);
        const far = wall ? wall.t : left;
        if (w.pierce) {
          // The note keeps going: hurt everyone on the line, then draw it to the wall.
          const seen = new Set<number>();
          for (let q; (q = this.hitFighter(f, ox, oy, oz, dx, dy, dz, far, c.rt, seen));) {
            seen.add(q.f.id); const o = dealt.get(q.f.id) ?? { d: 0, head: false, x: ox + dx * q.t, y: oy + dy * q.t, z: oz + dz * q.t };
            o.d += w.dmg * power * (q.head ? 1.8 : 1); o.head ||= q.head; dealt.set(q.f.id, o);
          }
        }
        const hit = w.pierce ? null : this.hitFighter(f, ox, oy, oz, dx, dy, dz, far, c.rt);
        const t = hit ? hit.t : far, ex = ox + dx * t, ey = oy + dy * t, ez = oz + dz * t;
        p.push(+ox.toFixed(2), +oy.toFixed(2), +oz.toFixed(2), +ex.toFixed(2), +ey.toFixed(2), +ez.toFixed(2));
        if (hit) {
          const fall = Math.max(0.55, 1 - Math.max(0, t - w.range * 0.35) / w.range);
          const o = dealt.get(hit.f.id) ?? { d: 0, head: false, x: ex, y: ey, z: ez };
          o.d += w.dmg * power * fall * (hit.head ? 1.8 : 1); o.head ||= hit.head;
          dealt.set(hit.f.id, o);
          break;
        }
        if (!wall) break;
        left -= t; ox = ex + wall.nx * 0.02; oy = ey + wall.ny * 0.02; oz = ez + wall.nz * 0.02;
        if (wall.nx) dx = -dx; else if (wall.ny) dy = -dy; else dz = -dz;
      }
    }
    this.emit('shot', { i: f.id, w: f.weapon, p });
    for (const [id, o] of dealt) {
      const q = this.fighters[id]; this.hurt(q, f, o.d, o.head, o.x, o.y, o.z);
      if (w.slow) q.slowT = w.slow; if (w.mark) q.markT = w.mark;
    }
  }

  private hitFighter(by: Fighter, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, rt: number, skip?: Set<number>) {
    let best: { f: Fighter; t: number; head: boolean } | null = null;
    const hr = HEAD_R * (this.twistIs('noggin') ? 2 : 1), hy = HEAD_Y + (hr - HEAD_R);
    for (const f of this.fighters) {
      if (!f.alive || f.squad === by.squad || skip?.has(f.id)) continue;
      const p = by.human ? this.past(f, rt) : f;
      const lx = p.x - ox, ly = p.y + hy - oy, lz = p.z - oz;
      const m = lx * dx + ly * dy + lz * dz, d2 = lx * lx + ly * ly + lz * lz - m * m;
      if (m > 0 && d2 < hr * hr) {
        const t = m - Math.sqrt(hr * hr - d2);
        if (t < max && (!best || t < best.t)) best = { f, t: Math.max(0, t), head: true };
      }
      // Body: vertical cylinder.
      const a = dx * dx + dz * dz, b = lx * dx + lz * dz, q = b * b - a * (lx * lx + lz * lz - BODY_R * BODY_R);
      if (a > 1e-6 && q > 0) {
        const t = (b - Math.sqrt(q)) / a, y = oy + dy * t;
        if (t > 0 && t < max && y > p.y && y < p.y + 1.25 && (!best || t < best.t)) best = { f, t, head: false };
      }
    }
    return best;
  }

  /** Where a fighter was at server time `rt`, at most REWIND seconds ago. */
  private past(f: Fighter, rt: number) {
    const t = Math.max(this.t - REWIND, Math.min(this.t, rt || this.t));
    for (let i = f.trail.length - 1; i > 0; i--) {
      const a = f.trail[i - 1], b = f.trail[i];
      if (a.t <= t) {
        const k = Math.min(1, (t - a.t) / (b.t - a.t));
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      }
    }
    return f;
  }

  private honk(f: Fighter, c: Cmd, dmg: number, range: number) {
    this.emit('honk', { i: f.id, w: f.weapon, yaw: +c.ay.toFixed(2), pitch: +c.ap.toFixed(2) });
    const [dx, dy, dz] = dirOf(c.ay, c.ap);
    for (const o of this.foes(f)) {
      const lx = o.x - f.x, ly = o.y - f.y, lz = o.z - f.z, d = Math.hypot(lx, ly, lz) || 1;
      if (d > range || (lx * dx + ly * dy + lz * dz) / d < 0.85) continue;
      const wall = this.map.raycast(f.x, f.y + EYE, f.z, lx / d, ly / d, lz / d, d);
      if (wall) continue;
      const k = 1 - (d / range) * 0.6;
      o.vx += (lx / d) * 19 * k; o.vz += (lz / d) * 19 * k; o.vy = 5; o.ground = false; o.using = 0;
      this.hurt(o, f, dmg * k, false, o.x, o.y + 1, o.z);
    }
  }

  hurt(to: Fighter, by: Fighter | null, dmg: number, head: boolean, x: number, y: number, z: number) {
    if (!to.alive || this.phase !== 'live') return;
    const lucky = !!by && by !== to && this.rand() < this.luckOf(by);
    let d = Math.round(dmg * (lucky ? 2 : 1));
    const soak = Math.min(to.armor, Math.round(d * 0.7));
    to.armor -= soak; d -= soak; to.hp -= d; to.hurtT = 0;
    this.emit('hit', { by: by?.id ?? -1, to: to.id, d: d + soak, l: lucky, h: head, x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1) });
    if (by && by !== to) to.brain.onHurt(by);
    if (to.hp > 0) return;
    if (perkIs(to, 'wobble') && !to.wobbled) {
      to.wobbled = true;
      if (this.rand() < 0.5) { to.hp = 25; this.emit('wobble', { i: to.id }); return; }
    }
    to.hp = 0; to.alive = false; to.deaths++; to.using = 0;
    if (by && by !== to) { by.kills++; this.earn(by, POINTS.ko); if (perkIs(by, 'snack')) by.hp = Math.min(100, by.hp + 40); }
    this.emit('ko', { by: by?.id ?? -1, to: to.id, w: by?.weapon ?? -1, l: lucky, h: head });
    if (this.bomb.state === 'held' && this.bomb.by === to.id) {
      Object.assign(this.bomb, { state: 'dropped', x: to.x, y: Math.max(0, this.map.heightAt(to.x, to.z)), z: to.z, by: -1 });
      this.emit('dropped');
    }
    if (perkIs(to, 'party')) this.explode(to.x, to.y + 0.8, to.z, 4.5, 75, to);
  }

  private explode(x: number, y: number, z: number, r: number, dmg: number, by: Fighter) {
    this.emit('boom', { x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1), r });
    for (const f of this.fighters) {
      if (!f.alive || (f.squad === by.squad && f !== by)) continue;
      const dx = f.x - x, dy = f.y + 0.8 - y, dz = f.z - z, d = Math.hypot(dx, dy, dz) || 0.1;
      if (d > r) continue;
      if (d > 0.6 && this.map.raycast(x, y + 0.2, z, dx / d, dy / d, dz / d, d - 0.3)) continue;
      const k = 1 - (d / r) * 0.75;
      f.vx += (dx / d) * 8 * k; f.vz += (dz / d) * 8 * k; f.vy = Math.max(f.vy, 4 * k); f.ground = false;
      this.hurt(f, by, dmg * k * (f === by ? 0.5 : 1), false, f.x, f.y + 1, f.z);
    }
  }

  private stepJars(dt: number) {
    for (const j of [...this.jars]) {
      j.fuse -= dt; j.vy -= (this.twistIs('moon') ? 6 : 16) * dt;
      const d = Math.hypot(j.vx, j.vy, j.vz) * dt || 1e-6, s = dt / d;
      const h = this.map.raycast(j.x, j.y, j.z, j.vx * s, j.vy * s, j.vz * s, d);
      let pop = j.fuse <= 0;
      if (h) {
        if (j.contact && !this.twistIs('bouncy')) pop = true;
        j.x += j.vx * s * Math.max(0, h.t - 0.02); j.y += j.vy * s * Math.max(0, h.t - 0.02); j.z += j.vz * s * Math.max(0, h.t - 0.02);
        if (h.nx) j.vx *= -0.5; else if (h.nz) j.vz *= -0.5; else { j.vy *= -0.45; j.vx *= 0.7; j.vz *= 0.7; }
      } else { j.x += j.vx * dt; j.y += j.vy * dt; j.z += j.vz * dt; }
      const by = this.fighters[j.by];
      if (j.contact && this.foes(by).some((o) => Math.hypot(o.x - j.x, o.y + 0.9 - j.y, o.z - j.z) < 0.95)) pop = true;
      if (pop) { this.jars.splice(this.jars.indexOf(j), 1); this.explode(j.x, Math.max(0.1, j.y), j.z, j.blast, j.dmg, by); }
    }
  }

  // --- Boombox ------------------------------------------------------------

  canUse(f: Fighter): 'plant' | 'unplug' | null {
    if (this.phase !== 'live' || !f.alive || !f.ground) return null;
    const b = this.bomb, role = this.roleOf(f.squad);
    if (role === RAIDER && b.state === 'held' && b.by === f.id && this.map.siteAt(f.x, f.z) >= 0) return 'plant';
    if (role === WARDEN && b.state === 'planted' && Math.hypot(b.x - f.x, b.z - f.z) < 1.9) return 'unplug';
    return null;
  }

  private useBomb(f: Fighter, on: boolean, dt: number) {
    const what = on ? this.canUse(f) : null;
    if (!what) { f.using = 0; return; }
    // Only one Warden can work on the plug at a time.
    if (what === 'unplug' && this.fighters.some((o) => o !== f && o.alive && o.squad === f.squad && o.using > f.using)) { f.using = 0; return; }
    if (f.using === 0) this.emit('use', { i: f.id, what });
    f.using += dt;
    const need = (what === 'plant' ? PLANT_TIME : UNPLUG_TIME) / (perkIs(f, 'hands') ? 2 : 1);
    if (f.using < need) return;
    f.using = 0;
    if (what === 'plant') {
      this.bomb = { state: 'planted', x: f.x, y: f.y, z: f.z, by: f.id, t: BOOM_TIME, site: this.map.siteAt(f.x, f.z), prog: 0 };
      this.emit('plant', { i: f.id, site: this.bomb.site }); this.earn(f, POINTS.goal);
      for (const o of this.fighters) o.brain.replan();
    } else {
      this.bomb.state = 'done';
      this.emit('unplug', { i: f.id }); this.earn(f, POINTS.goal);
      this.endRound(f.squad, 'Boombox unplugged');
    }
  }

  private stepBomb(dt: number) {
    const b = this.bomb;
    if (b.state === 'held') { const f = this.fighters[b.by]; b.x = f.x; b.y = f.y; b.z = f.z; }
    if (b.state === 'dropped') {
      const f = this.fighters.find((o) => o.alive && this.roleOf(o.squad) === RAIDER && Math.hypot(o.x - b.x, o.z - b.z) < 1.3);
      if (f) { b.state = 'held'; b.by = f.id; this.emit('pickup', { i: f.id }); }
    }
    if (b.state === 'planted') {
      b.t -= dt;
      if (b.t <= 0) {
        b.state = 'done';
        this.emit('finale', { x: +b.x.toFixed(1), y: +b.y.toFixed(1), z: +b.z.toFixed(1) });
        this.endRound(this.squadOf(RAIDER), 'The Boombox dropped the beat');
        for (const f of this.fighters) if (f.alive && Math.hypot(f.x - b.x, f.z - b.z) < 13) { f.alive = false; f.hp = 0; this.emit('ko', { by: -1, to: f.id, w: -1, l: false, h: false }); }
      }
    }
  }

  // --- Crates -------------------------------------------------------------

  private dropCrate() {
    const free = this.map.crateSpots.filter(([x, z]) => this.map.heightAt(x, z) === 0 && !this.crates.some((c) => c.x === x && c.z === z));
    if (!free.length) return;
    const [x, z] = this.pick(free);
    this.crates.push({ id: this.nextId++, x, z, y: 14 });
  }

  private stepCrates(dt: number) {
    if (this.twistIs('crates') && (this.crateT -= dt) <= 0) { this.crateT = 5; this.dropCrate(); }
    this.boxes.forEach((left, i) => {
      if (left > 0) { this.boxes[i] = Math.max(0, left - dt); return; }
      const [x, z] = this.map.ammoSpots[i], f = this.fighters.find((o) => o.alive && Math.hypot(o.x - x, o.z - z) < 1.2 && o.y < 1.2 && this.refill(o, 1));
      if (f) { this.boxes[i] = AMMO_RESPAWN; this.emit('ammo', { i: f.id, x, z }); }
    });
    for (const c of [...this.crates]) {
      c.y = Math.max(0, c.y - 7 * dt);
      const f = c.y < 0.5 && this.fighters.find((o) => o.alive && Math.hypot(o.x - c.x, o.z - c.z) < 1.25 && o.y < 1.2);
      if (f) { this.crates.splice(this.crates.indexOf(c), 1); this.open(f, c); }
    }
  }

  /** Adds spare magazines up to one and a half times the starting amount. False when there is no room. */
  refill(f: Fighter, mags: number) {
    const mag = this.magOf(f), max = mag * Math.max(2, WEAPONS[f.weapon].spare) * 1.5;
    if (f.spare >= max) return false;
    f.spare = Math.min(max, f.spare + mag * mags); return true;
  }

  private open(f: Fighter, c: Crate) {
    // Squads that are behind reroll the two bad results once.
    let loot = this.pick(CRATE_LOOT);
    if ((loot === 'dud' || loot === 'spring') && this.behind(f) > 0) loot = this.pick(CRATE_LOOT);
    if (loot === 'heal') f.hp = Math.min(100, f.hp + 50);
    if (loot === 'armor') f.armor = Math.min(100, f.armor + 50);
    // The weapon picked before the round stays. It only gets better.
    if (loot === 'golden') this.arm(f, f.weapon, true); else this.refill(f, 1);
    if (loot === 'reveal') this.reveal[f.squad] = 7;
    if (loot === 'rush') f.rushT = 9;
    if (loot === 'jars') f.jars += 2;
    if (loot === 'spring') { f.vy = 13; f.ground = false; f.jumps = 9; }
    this.emit('crate', { i: f.id, loot, x: c.x, z: c.z });
  }

  // --- Seats --------------------------------------------------------------

  seatHuman(id: number, name: string, look?: Look, gear: Gear = []) {
    const f = this.fighters[id];
    Object.assign(f, { human: true, name, queue: [], ack: 0, credit: 3 });
    if (look) { f.gear = gear; f.look = dress(look, gear); }
  }
  seatBot(id: number, name: string) {
    const f = this.fighters[id];
    f.human = false; f.name = name; f.queue = []; f.using = 0;
    f.brain.newRound(this, f);
    if (this.phase === 'draw' && f.picked < 0) this.chooseCard(f, 0);
  }
  pathLength(f: Fighter, x: number, z: number) { return this.map.distanceField(cellAt(x, z))[cellAt(f.x, f.z)]; }
}
