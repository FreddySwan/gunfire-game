// The authoritative match. No rendering, no networking, no timers of its own:
// call step() at TICK and read the state back.
import {
  AMMO_RESPAWN, ASSIST_TIME, AURA, AUTO_DEPLOY, BACK, BARREL, BODY_R, BODY_TOP, BTN, BY_NADE, BY_SENTRY, CHAIN_TIME, CLASSES, CLOAK_NEAR, CRATE_LOOT, CROUCH, DAZZLE, EYE, GRAVITY, GUARD, HEAD_R, HEAD_Y, HEAL_RATE, HOLD_EVERY, LUCK, MATCH_TIME, MEDIC, MELEE, MEND_TIME, NADES, NADE_BITS, NADE_GRAVITY,
  POINT, POINTS, RAIDER, READY_TIME, RESPAWN_TIME, REST, SAFE_TIME, SCAN_RANGE, SCORE_GOAL, SENTRY, SKILLS, SLIDE, SLOT_BITS, SNIPER, SQUAD_SIZE, SWITCH_TIME, TICK, TOUGH, WARDEN, WEAPONS, ZONES, loadTime, lookSize, type Look,
} from './config.ts';
import { CELL, MAPS, type GameMap } from './map.ts';
import { moveBody, type Body, type Cmd, type MoveEnv } from './move.ts';
import { Brain } from './bots.ts';
import { dress, randomGear, type Gear } from './items.ts';

export type Phase = 'ready' | 'live' | 'done';
export type GameEvent = { e: string; [k: string]: unknown };

/** A weapon somebody carries. The one in the hands is also spread over the fighter itself, which is the copy that counts. */
export interface Pack { w: number; gold: boolean; ammo: number; spare: number }

export interface Fighter extends Body {
  id: number; squad: 0 | 1; name: string; human: boolean; brain: Brain;
  yaw: number; pitch: number; hp: number; armor: number; alive: boolean;
  weapon: number; gold: boolean; look: Look; gear: Gear; ammo: number; spare: number; heat: number; slowT: number; markT: number; reloadT: number; fireT: number;
  /** Main weapon, pistol and melee weapon, and which one is in the hands. `forced` when the last one ran dry by itself. */
  packs: Pack[]; slot: number; forced: boolean;
  /** Number in CLASSES with the number of the main weapon in its `arms`, the choice for the next life, and the last free class. */
  cls: number; arm: number; nextCls: number; nextArm: number; base: [cls: number, arm: number];
  /** Seconds since the last knockout, whether they want back in, and where: a capture point, or -1 for the base. */
  downT: number; ready: boolean; at: number;
  /** Seconds that nothing hurts them after coming back. */
  safeT: number;
  /** Grenades left of each kind, in the order of NADES. */
  nades: number[]; blindT: number; hitBy: Map<number, number>; chain: number; chainT: number; assists: number;
  jarT: number; rushT: number; points: number; kills: number; deaths: number; hurtT: number;
  /** Seconds that the skill of the class still works. */
  actT: number;
  trail: { t: number; x: number; y: number; z: number; low: number }[];
  queue: Cmd[]; ack: number; credit: number;
}

interface Jar { id: number; by: number; kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; dmg: number; contact: boolean; blast: number;
  /** What it is called when it knocks somebody out, and whether it leaves a fire. */
  w: number; burn?: boolean }
/** Placed by an engineer. */
export interface Sentry { id: number; by: number; x: number; y: number; z: number; yaw: number; hp: number; t: number; fireT: number }
/** `y` is the height above the floor while it falls. */
export interface Crate { id: number; x: number; z: number; y: number }
/** What a smoke grenade, a fire or a medic leaves behind. */
export interface Zone { id: number; kind: 'flour' | 'sauce' | 'care'; by: number; x: number; y: number; z: number; r: number; t: number }
/** A capture point: who holds it (-1 for nobody), and how far it leans, from -1 for all Raiders to 1 for all Wardens. `n` counts who stands there. */
export interface Flag { owner: number; lean: number; n: [number, number] }

const PI2 = Math.PI * 2;
/** Longest delay that shots are corrected for: the trip to the server plus the client's playback delay. */
const REWIND = 0.4;
/** Where a grenade leaves the hand and how fast. The aiming line uses this too. */
export function tossFrom(f: { x: number; y: number; z: number; vx: number; vz: number; slide: number; crouch?: number }, yaw: number, pitch: number, speed: number) {
  const [dx, dy, dz] = dirOf(yaw, Math.min(1.4, pitch + 0.12));
  return { x: f.x + dx * 0.5, y: f.y + EYE - lowOf(f) + dy * 0.3, z: f.z + dz * 0.5, vx: dx * speed + f.vx * 0.4, vy: dy * speed + 1.5, vz: dz * speed + f.vz * 0.4 };
}
/** Moves a grenade by one step and bounces it. Returns what it touched. */
export function fly(map: GameMap, j: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, gravity: number, dt: number) {
  j.vy -= gravity * dt;
  const d = Math.hypot(j.vx, j.vy, j.vz) * dt || 1e-6, s = dt / d, h = map.raycast(j.x, j.y, j.z, j.vx * s, j.vy * s, j.vz * s, d), go = h ? s * Math.max(0, h.t - 0.02) : dt;
  j.x += j.vx * go; j.y += j.vy * go; j.z += j.vz * go;
  if (h) { if (h.nx) j.vx *= -0.5; else if (h.nz) j.vz *= -0.5; else { j.vy *= -0.45; j.vx *= 0.7; j.vz *= 0.7; } }
  return h;
}
export const angDiff = (a: number, b: number) => { const d = (a - b) % PI2; return d > Math.PI ? d - PI2 : d < -Math.PI ? d + PI2 : d; };
export const dirOf = (yaw: number, pitch: number): [number, number, number] =>
  [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
/** Fire rate multiplier for weapons that speed up while the trigger is held. */
export const rampOf = (w: { ramp?: boolean }, heat: number) => (w.ramp ? 0.7 + heat * 1.3 : 1);
/** Shot spread right now. The crosshair shows this same number. `v` is ground speed in m/s, `crouch` how far down the shooter is, from 0 to 1. */
export function spreadOf(w: { spread: number; run: number; bloom: number }, v: number, ground: boolean, zoom: boolean, heat: number, crouch = 0) {
  const running = Math.max(0, Math.min(1, (v - 0.8) / 4));
  return (w.spread * (1 + (w.run - 1) * running) * (1 + w.bloom * heat) + (ground || !w.spread ? 0 : 0.03)) * (zoom ? 0.55 : 1) * (1 - (1 - CROUCH.calm) * crouch);
}
/** What a class adds to the way it moves. The client's prediction uses this too. */
export function gearOf(cls: number): Partial<MoveEnv> { const c = CLASSES[cls], s = SKILLS[c.skill]; return { dash: s.id === 'dash' || s.id === 'blitz' ? s.cool : undefined, jet: s.id === 'jet' ? s : undefined, heavy: c.heavy }; }
/** How far a sliding or crouching body is lowered. Eyes, head and body all go down by this much. */
export const lowOf = (b: { slide: number; crouch?: number }) => Math.max(b.slide > 0 ? SLIDE.low : 0, (b.crouch ?? 0) * CROUCH.low);
/** Whether a flour cloud hides one point from the other. Each cloud is x, y, z, radius. */
export function veiled(clouds: readonly (readonly number[])[], ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d2 = dx * dx + dy * dy + dz * dz || 1e-6;
  return clouds.some(([x, y, z, r]) => { const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / d2)); return Math.hypot(ax + dx * k - x, ay + dy * k - y, az + dz * k - z) < r * 0.85; });
}

/** Commands kept while a connection stalls, half a second's worth. */
export const BACKLOG = 15;

export class World {
  t = 0; phase: Phase = 'ready'; phaseT = READY_TIME; score: [number, number] = [0, 0]; winner = -1; reason = '';
  fighters: Fighter[] = [];
  jars: Jar[] = []; zones: Zone[] = []; sentries: Sentry[] = []; crates: Crate[] = [];
  /** Ammo boxes: seconds until each one is back. 0 means it is there. */
  boxes: number[] = [];
  flags: Flag[];
  reveal = [0, 0];
  events: GameEvent[] = [];
  difficulty: number; rand: () => number; readonly map: GameMap;
  private nextId = 1; private crateT = 0; private held = [0, 0];
  /** Damage every prop can still take, 0 for those that cannot break. */
  private tough: number[] = [];
  /** Broken props and the seconds until they stand again. */
  private mends: [number, number][] = [];

  constructor(names: string[], difficulty = 1, rand: () => number = Math.random, map: GameMap = MAPS[0]) {
    this.map = map.fork(); this.flags = map.points.map(() => ({ owner: -1, lean: 0, n: [0, 0] }));
    this.boxes = map.ammoSpots.map(() => 0); this.tough = map.props.map((p) => TOUGH[p.prop]?.hp ?? 0);
    this.difficulty = difficulty; this.rand = rand;
    for (let i = 0; i < SQUAD_SIZE * 2; i++) {
      this.fighters.push({
        id: i, squad: (i < SQUAD_SIZE ? 0 : 1), name: names[i], human: false, brain: new Brain(),
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, held: false, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0, actT: 0,
        yaw: 0, pitch: 0, hp: 100, armor: 0, alive: true, weapon: 0, gold: false, look: [0, 0, 0, 0], gear: [], ammo: 0, spare: 0, heat: 0, slowT: 0, markT: 0, reloadT: 0, fireT: 0, packs: [], slot: 0, forced: false, cls: 0, arm: 0, nextCls: 0, nextArm: 0, base: [0, 0], downT: 0, ready: false, at: -1, safeT: 0,
        nades: NADES.map(() => 1), blindT: 0, hitBy: new Map(), chain: 0, chainT: 0, assists: 0, jarT: 0, rushT: 0, points: 0, kills: 0, deaths: 0, hurtT: 9,
        trail: [], queue: [], ack: 0, credit: 0,
      });
    }
    // Bots show off a few skins too, all from the lower ranks.
    for (const f of this.fighters) { f.brain.dress(this, f); f.gear = randomGear(this.rand); f.look = dress(this.randomLook(), f.gear); this.spawn(f); }
  }
  randomLook(): Look { return lookSize.map((n, i) => (i && this.rand() < 0.4 ? 0 : Math.floor(this.rand() * n))) as Look; }

  mates(f: Fighter) { return this.fighters.filter((o) => o.squad === f.squad); }
  foes(f: Fighter) { return this.fighters.filter((o) => o.squad !== f.squad && o.alive); }
  emit(e: string, o: Record<string, unknown> = {}) { this.events.push({ e, ...o }); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.rand() * a.length)]; }

  // --- Lives --------------------------------------------------------------

  /** Before the match it counts at once. Later it waits for the next life, where a class with a price is paid for. */
  chooseClass(f: Fighter, i: number, arm = 0) {
    const c = CLASSES[i]; if (!c || c.price > f.points) return;
    f.nextCls = i; f.nextArm = c.arms[arm] === undefined ? 0 : arm; if (!c.price) f.base = [i, f.nextArm];
    if (this.phase === 'ready') this.kit(f);
  }
  /** Says where to come back, and that somebody is ready to. Before the match only the second part matters. */
  deploy(f: Fighter, at: number) { f.at = this.flags[at] ? at : -1; f.ready = true; }
  /** Whether a squad can come back at a point: they hold it and nobody is taking it from them. */
  canSpawn(squad: number, at: number) { const q = this.flags[at]; return at < 0 || (q?.owner === squad && !q.n[1 - squad]); }

  /** Class, weapons and armor for a new life. */
  private kit(f: Fighter) {
    if (CLASSES[f.nextCls].price > f.points) [f.nextCls, f.nextArm] = f.base;
    const c = CLASSES[f.nextCls]; f.points -= c.price; f.cls = f.nextCls; f.arm = f.nextArm; f.armor = c.armor; f.hp = c.hp; f.nades = NADES.map(() => (c.price ? 0 : 1)); f.cool = f.actT = 0; this.arm(f, c.arms[f.arm], false);
    // The next life is free again unless they ask for more.
    if (c.price) [f.nextCls, f.nextArm] = f.base;
  }
  private spawn(f: Fighter) {
    const at = this.canSpawn(f.squad, f.at) ? f.at : -1, [x, z] = at < 0 ? this.map.spawns[f.squad].reduce((a, b) => (this.crowd(b) < this.crowd(a) ? b : a)) : this.landing(f, at);
    Object.assign(f, {
      x, z, y: this.map.floorAt(x, z), vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0, actT: 0, yaw: this.map.spawnYaw(x, z), pitch: 0,
      alive: true, blindT: 0, chain: 0, chainT: 0, jarT: 0, rushT: 0, fireT: 0, hurtT: 9, trail: [], heat: 0, slowT: 0, markT: 0, downT: 0, ready: false, at: -1, safeT: this.phase === 'live' ? SAFE_TIME : 0,
    });
    f.hitBy.clear(); this.kit(f); f.brain.wake(this, f);
    if (this.phase === 'live') this.emit('spawn', { i: f.id, at });
  }
  /** How many people stand close to a place. */
  private crowd([x, z]: [number, number]) { return this.fighters.reduce((n, o) => n + +(o.alive && Math.hypot(o.x - x, o.z - z) < 1.5), 0); }
  /** A free place near a point, away from enemies and out of their sight. */
  private landing(f: Fighter, at: number): [number, number] {
    const p = this.map.points[at], d = this.map.distanceField(p.cell), foes = this.foes(f), all = this.map.openCells(p.x - 22, p.z - 22, p.x + 22, p.z + 22).filter((c) => d[c] > 3 && d[c] < 12);
    let best: [number, number] = this.map.cellCenter(p.cell), top = -Infinity;
    for (let n = 0; n < 24 && all.length; n++) {
      const [x, z] = this.map.cellCenter(this.pick(all)), y = this.map.floorAt(x, z) + EYE; let q = -this.crowd([x, z]) * 100;
      for (const o of foes) { const far = Math.hypot(o.x - x, o.z - z); q -= Math.max(0, 40 - far); if (far < 60 && this.map.canSee(o.x, o.y + EYE, o.z, x, y, z)) q -= 45; }
      if (q > top) { top = q; best = [x, z]; }
    }
    return best;
  }
  private earn(f: Fighter, n: number) { f.points += n; this.emit('points', { i: f.id, n }); }

  /** Full health of somebody. */
  full(f: Fighter) { return CLASSES[f.cls].hp; }

  arm(f: Fighter, w: number, gold: boolean) {
    const second = CLASSES[f.cls].p; f.packs = [w, ...(second < 0 ? [] : [second]), ...(WEAPONS[w].kind === 'melee' ? [] : [MELEE])].map((q, i) => { const p = { w: q, gold: !i && gold, ammo: 0, spare: 0 }; p.ammo = this.magOf(p); p.spare = p.ammo * WEAPONS[q].spare; return p; });
    f.forced = false; this.hold(f, 0); f.fireT = 0.25;
  }
  private hold(f: Fighter, slot: number) { const p = f.packs[slot]; f.slot = slot; f.weapon = p.w; f.gold = p.gold; f.ammo = p.ammo; f.spare = p.spare; f.reloadT = 0; f.heat = 0; f.fireT = SWITCH_TIME; }
  private stow(f: Fighter) { const p = f.packs[f.slot]; p.ammo = f.ammo; p.spare = f.spare; }
  /** Takes out another weapon. An empty one stays where it is. */
  swap(f: Fighter, slot: number) {
    const p = f.packs[slot]; if (!p || slot === f.slot || p.ammo + p.spare <= 0) return false;
    this.stow(f); f.forced = false; this.hold(f, slot); return true;
  }
  /** Rounds of everything carried, up to date. */
  carried(f: Fighter) { this.stow(f); return f.packs; }
  magOf(f: { weapon: number; gold: boolean } | Pack) { return Math.round(WEAPONS['w' in f ? f.w : f.weapon].mag * (f.gold ? 1.5 : 1)); }

  private finish(squad: number, reason: string) {
    this.phase = 'done'; this.phaseT = 0; this.winner = squad; this.reason = reason; this.emit('done', { squad, reason });
  }

  // --- Step ---------------------------------------------------------------

  envOf(f: Fighter): MoveEnv {
    const c = CLASSES[f.cls];
    return {
      speed: this.dugIn(f) ? 0 : WEAPONS[f.weapon].speed * c.speed * (f.rushT > 0 ? 1.35 : 1) * (f.slowT > 0 && !this.guarded(f) ? 0.6 : 1), gravity: GRAVITY, jumps: c.jumps,
      frozen: this.phase !== 'live' || !f.alive, ...gearOf(f.cls),
    };
  }

  step() {
    const dt = TICK;
    this.t += dt;
    this.phaseT -= dt;
    if (this.phase === 'ready') {
      // Nobody has to wait for the clock once everybody is ready.
      const people = this.fighters.filter((f) => f.human); if (people.length && people.every((f) => f.ready)) this.phaseT = Math.min(this.phaseT, 2);
      if (this.phaseT <= 0) this.goLive();
    }

    for (const f of this.fighters) {
      if (f.human) {
        // One command per tick on average, with a burst after a stall in the connection.
        f.credit = Math.min(BACKLOG, f.credit + 1);
        while (f.queue.length && f.credit >= 1) { f.credit--; const c = f.queue.shift()!; this.apply(f, c, dt); f.ack = c.seq; }
      } else this.apply(f, f.brain.think(this, f, dt), dt);
      f.trail.push({ t: this.t, x: f.x, y: f.y, z: f.z, low: lowOf(f) });
      if (f.trail.length > 20) f.trail.shift();
      f.rushT = Math.max(0, f.rushT - dt); f.slowT = Math.max(0, f.slowT - dt); f.markT = Math.max(0, f.markT - dt); f.hurtT += dt; f.actT = Math.max(0, f.actT - dt); f.blindT = Math.max(0, f.blindT - dt); f.chainT = Math.max(0, f.chainT - dt); f.safeT = Math.max(0, f.safeT - dt);
      if (!f.alive && this.phase === 'live') { f.downT += dt; if (f.downT >= RESPAWN_TIME && (f.ready || f.downT >= AUTO_DEPLOY)) this.spawn(f); }
      if (f.alive && this.phase === 'live' && f.hurtT > REST.after && f.hp < this.full(f) * REST.upTo / 100) f.hp = Math.min(this.full(f) * REST.upTo / 100, f.hp + REST.rate * dt);
      if (f.cls === MEDIC && f.alive && this.phase === 'live') for (const o of this.fighters) if (o !== f && o.alive && o.squad === f.squad && o.hp < this.full(o) && Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) < AURA.range) o.hp = Math.min(this.full(o), o.hp + AURA.rate * dt);
    }
    this.stepJars(dt);
    if (this.phase === 'live') { this.stepFlags(dt); this.stepCrates(dt); this.stepZones(dt); this.stepSentries(dt); this.stepProps(dt); this.checkEnd(); }
    this.reveal = this.reveal.map((r) => Math.max(0, r - dt));
  }

  private goLive() {
    this.phase = 'live'; this.phaseT = MATCH_TIME; this.crateT = 10;
    for (const f of this.fighters) f.ready = false;
    for (let n = 0; n < Math.ceil(this.map.crateSpots.length * 0.6); n++) this.dropCrate();
    this.emit('live');
  }

  /** A match ends when one side has enough, or when time is up and one side is ahead. */
  private checkEnd() {
    const [a, b] = this.score, lead = a > b ? RAIDER : WARDEN;
    if (Math.max(a, b) >= SCORE_GOAL && a !== b) this.finish(lead, 'Score reached'); else if (this.phaseT <= 0 && a !== b) this.finish(lead, 'Time ran out');
  }

  /** Broken cover comes back after a while, but never on top of somebody. */
  private stepProps(dt: number) {
    this.mends = this.mends.filter((q) => {
      if ((q[1] -= dt) > 0) return true; const p = this.map.props[q[0]], [x, z] = this.map.cellCenter(p.y * this.map.w + p.x);
      if (this.fighters.some((f) => f.alive && Math.hypot(f.x - x, f.z - z) < 4) || this.sentries.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) return true;
      this.map.breakProp(q[0], false); this.tough[q[0]] = TOUGH[p.prop]?.hp ?? 0; return false;
    });
  }

  // --- Capture points -------------------------------------------------------

  private stepFlags(dt: number) {
    for (const q of this.flags) q.n = [0, 0];
    const here = this.flags.map((): Fighter[] => []), pull = this.flags.map(() => [0, 0]);
    // Nobody takes a point while flying over it.
    for (const f of this.fighters) if (f.alive && f.y - this.map.floorAt(f.x, f.z) < 2.4) { const k = this.map.pointAt(f.x, f.z); if (k >= 0) { here[k].push(f); this.flags[k].n[f.squad]++; pull[k][f.squad] += CLASSES[f.cls].take; } }
    this.flags.forEach((q, k) => {
      const more = q.n[1] - q.n[0], was = q.lean, owner = q.owner;
      if (more) {
        const side = more > 0 ? 1 : 0, rate = (1 + (Math.min(POINT.crowd, Math.max(1, pull[k][side] - pull[k][1 - side])) - 1) / 2) / POINT.time;
        q.lean = Math.max(-1, Math.min(1, q.lean + (side ? rate : -rate) * dt));
        // Whoever takes a point first makes it neutral, then theirs.
        if (owner === 1 - side && (side ? q.lean >= 0 : q.lean <= 0)) { q.owner = -1; q.lean = 0; this.taken(k, here[k].filter((f) => f.squad === side), side, false); }
        else if (owner !== side && Math.abs(q.lean) === 1) { q.owner = side; this.taken(k, here[k].filter((f) => f.squad === side), side, true); }
      } else if (!q.n[0]) { const to = q.owner < 0 ? 0 : q.owner * 2 - 1; q.lean = was < to ? Math.min(to, was + dt / POINT.time / 2) : Math.max(to, was - dt / POINT.time / 2); }
      if (q.owner >= 0 && (this.held[q.owner] += dt) >= HOLD_EVERY) { this.held[q.owner] -= HOLD_EVERY; this.score[q.owner]++; }
    });
  }
  private taken(k: number, who: Fighter[], squad: number, full: boolean) {
    this.emit(full ? 'take' : 'free', { k, squad, who: who.map((f) => f.id) });
    for (const f of who) this.earn(f, full ? POINTS.take : POINTS.free);
    for (const f of this.fighters) f.brain.replan();
  }

  apply(f: Fighter, c: Cmd, dt: number) {
    if (!f.alive) return;
    // Both hands are busy on a fence.
    if (f.vault > 0) c = { ...c, b: c.b & ~(BTN.fire | BTN.jar | BTN.skill) };
    f.yaw = c.yaw; f.pitch = Math.max(-1.45, Math.min(1.45, c.pitch));
    f.jarT = Math.max(0, f.jarT - dt); f.fireT = Math.max(0, f.fireT - dt);
    const dash = f.dash; moveBody(this.map, f, c, this.envOf(f), dt); if (f.dash > dash) { f.actT = SKILLS[CLASSES[f.cls].skill].time; this.emit('skill', { i: f.id, k: CLASSES[f.cls].skill }); }
    if (this.phase !== 'live') return;

    if (c.b & (BTN.fire | BTN.jar | BTN.skill)) f.safeT = 0;
    if ((c.b & BTN.skill) && f.cool <= 0) this.useSkill(f);
    const slot = (c.b >> SLOT_BITS) & 3; if (slot) this.swap(f, Math.min(slot, f.packs.length) - 1);
    // With nothing left the next best weapon comes out by itself.
    if (f.ammo + f.spare <= 0 && f.fireT <= 0) { const n = this.carried(f).findIndex((p) => p.ammo + p.spare > 0); if (this.swap(f, n)) f.forced = true; }
    const w = WEAPONS[f.weapon], fire = (c.b & BTN.fire) !== 0;
    if (f.reloadT > 0) {
      f.reloadT -= dt;
      if (f.reloadT <= 0) { const n = Math.min(this.magOf(f) - f.ammo, f.spare); f.reloadT = 0; f.ammo += n; f.spare -= n; }
    } else if (f.spare > 0 && (f.ammo <= 0 || ((c.b & BTN.reload) && f.ammo < this.magOf(f)))) {
      f.reloadT = loadTime(f.weapon, f.cls); this.emit('reload', { i: f.id });
    } else if (w.kind === 'melee') {
      if (fire && f.fireT <= 0) { f.fireT = 1 / w.rate; this.swing(f, c, w.dmg, w.range); }
    } else if (fire && f.fireT <= 0 && f.ammo > 0) {
      // Every weapon keeps firing at its own pace while the trigger is held.
      f.fireT = 1 / (w.rate * rampOf(w, f.heat)); f.ammo--;
      this.shoot(f, c);
    }
    f.heat = Math.max(0, Math.min(1, f.heat + (fire && f.ammo > 0 && f.reloadT <= 0 ? dt / 1.6 : -dt * 1.5)));
    const kind = (c.b >> NADE_BITS) & 3;
    if ((c.b & BTN.jar) && f.nades[kind] > 0 && f.jarT <= 0) {
      f.nades[kind]--; f.jarT = 0.8; const n = NADES[kind];
      this.jars.push({ id: this.nextId++, by: f.id, kind, ...tossFrom(f, c.ay, c.ap, n.speed), fuse: n.fuse, dmg: 60, contact: false, blast: 4.2, w: BY_NADE + kind });
      this.emit('throw', { i: f.id, k: kind });
    }
  }

  // --- Weapons ------------------------------------------------------------

  /** Shells of the weapons that fire in an arc. */
  private launch(f: Fighter, c: Cmd, speed: number, dmg: number, fuse: number, contact: boolean, blast = 4.2, burn = false) {
    const [dx, dy, dz] = dirOf(c.ay, Math.min(1.4, c.ap + (speed > 30 ? 0.02 : 0.12)));
    this.jars.push({ id: this.nextId++, by: f.id, kind: 0, x: f.x + dx * 0.5, y: f.y + EYE - lowOf(f) + dy * 0.3, z: f.z + dz * 0.5, vx: dx * speed + f.vx * 0.4, vy: dy * speed + (speed > 30 ? 0 : 1.5), vz: dz * speed + f.vz * 0.4, fuse, dmg, contact, blast, burn, w: f.weapon });
    this.emit('throw', { i: f.id });
  }

  private swing(f: Fighter, c: Cmd, dmg: number, range: number) {
    this.uncloak(f);
    this.emit('bonk', { i: f.id }); const y = f.y + EYE - lowOf(f);
    // A swing is wide: the middle counts first, then both sides of it.
    for (const side of [0, -0.18, 0.18, -0.36, 0.36]) {
      const [dx, dy, dz] = dirOf(c.ay + side, c.ap), hit = this.hitFighter(f, f.x, y, f.z, dx, dy, dz, range, c.rt);
      if (!hit || this.map.raycast(f.x, y, f.z, dx, dy, dz, hit.t)) continue;
      const back = Math.abs(angDiff(hit.f.yaw, c.ay)) < 0.9; hit.f.vx += dx * 5; hit.f.vz += dz * 5;
      this.hurt(hit.f, f, dmg * (back ? 2 : 1), back, hit.f.x, hit.f.y + 1.2, hit.f.z); return;
    }
    const [dx, dy, dz] = dirOf(c.ay, c.ap), h = this.map.raycast(f.x, y, f.z, dx, dy, dz, range), gun = this.sentryHit(f, f.x, y, f.z, dx, dy, dz, h ? h.t : range); if (gun) { this.wear(gun.s, dmg * 1.5, f); return; } if (h) this.chip(this.propHit(f.x, y, f.z, dx, dy, dz, h.t), dmg, f);
  }

  private shoot(f: Fighter, c: Cmd) {
    const w = WEAPONS[f.weapon], power = f.gold ? 1.25 : 1;
    // The flash of a hunter's shot shows everybody where it came from.
    if (SKILLS[CLASSES[f.cls].skill].id === 'cloak') { this.uncloak(f); if (f.slot === 0) f.markT = Math.max(f.markT, 2.5); }
    const spread = spreadOf(w, Math.hypot(f.vx, f.vz), f.ground, (c.b & BTN.zoom) !== 0, f.heat, f.crouch);
    if (w.kind === 'lob') { this.emit('shot', { i: f.id, w: f.weapon, p: [] }); this.launch(f, { ...c, ay: c.ay + (this.rand() - 0.5) * 2 * spread, ap: c.ap + (this.rand() - 0.5) * 2 * spread }, w.shell ?? 21, w.dmg * power, 2.2, true, w.blast, w.burn); return; }
    if (w.kind === 'honk') { this.honk(f, c, w.dmg * power, w.range); return; }
    const p: number[] = [];
    const dealt = new Map<number, { d: number; head: boolean; x: number; y: number; z: number }>();
    for (let n = 0; n < w.pellets; n++) {
      const a = this.rand() * PI2, r = Math.sqrt(this.rand()) * spread;
      const [dx, dy, dz] = dirOf(c.ay + Math.cos(a) * r, c.ap + Math.sin(a) * r);
      let ox = f.x, oy = f.y + EYE - lowOf(f), oz = f.z, left = w.range, force = 1, holes = 0;
      // Goes round again only for wood that lets the bullet through.
      for (;;) {
        const wall = this.map.raycast(ox, oy, oz, dx, dy, dz, left);
        const post = this.sentryHit(f, ox, oy, oz, dx, dy, dz, wall ? wall.t : left), far = post ? post.t : wall ? wall.t : left;
        if (w.pierce) {
          // The note keeps going: hurt everyone on the line, then draw it to the wall.
          const seen = new Set<number>();
          for (let q; (q = this.hitFighter(f, ox, oy, oz, dx, dy, dz, far, c.rt, seen));) {
            seen.add(q.f.id); const o = dealt.get(q.f.id) ?? { d: 0, head: false, x: ox + dx * q.t, y: oy + dy * q.t, z: oz + dz * q.t };
            o.d += w.dmg * power * force * (q.head ? 1.8 : 1); o.head ||= q.head; dealt.set(q.f.id, o);
          }
        }
        const hit = w.pierce ? null : this.hitFighter(f, ox, oy, oz, dx, dy, dz, far, c.rt);
        const t = hit ? hit.t : far, ex = ox + dx * t, ey = oy + dy * t, ez = oz + dz * t;
        p.push(+ox.toFixed(2), +oy.toFixed(2), +oz.toFixed(2), +ex.toFixed(2), +ey.toFixed(2), +ez.toFixed(2));
        if (hit) {
          const fall = Math.max(0.55, 1 - Math.max(0, w.range - left + t - w.range * 0.35) / w.range);
          const o = dealt.get(hit.f.id) ?? { d: 0, head: false, x: ex, y: ey, z: ez };
          o.d += w.dmg * power * force * fall * (hit.head ? 1.8 : 1); o.head ||= hit.head;
          dealt.set(hit.f.id, o);
          break;
        }
        if (post) { this.wear(post.s, w.dmg * power * force * (w.wreck ?? 1), f); break; }
        if (!wall) break;
        // Wood takes some of the force and lets the rest through. Everything else stops the bullet.
        const prop = this.propHit(ox, oy, oz, dx, dy, dz, t);
        if (prop >= 0) {
          const soft = TOUGH[this.map.props[prop].prop]!, end = this.map.through(prop, ox, oy, oz, dx, dy, dz, t); this.chip(prop, w.dmg * power * force * (w.wreck ?? 1), f);
          if (soft.left && holes++ < 3 && end + 0.02 < left) { if (!w.punch) force *= soft.left; left -= end + 0.02; ox += dx * (end + 0.02); oy += dy * (end + 0.02); oz += dz * (end + 0.02); continue; }
        }
        break;
      }
    }
    this.emit('shot', { i: f.id, w: f.weapon, p });
    for (const [id, o] of dealt) {
      const q = this.fighters[id]; this.hurt(q, f, o.d, o.head, o.x, o.y, o.z);
      if (w.slow && !this.guarded(q)) q.slowT = w.slow; if (w.mark) q.markT = w.mark; else if (f.cls === SNIPER) q.markT = Math.max(q.markT, 2.5);
      if (w.rush) f.rushT = Math.max(f.rushT, w.rush); if (w.heal && f.alive) f.hp = Math.min(this.full(f), f.hp + o.d * w.heal);
    }
  }

  /** The breakable prop a ray runs into at distance `t`, or -1. */
  private propHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number) { const q = t + 0.01, n = this.map.propAt(this.map.cellAt(ox + dx * q, oz + dz * q)); return n >= 0 && this.tough[n] > 0 && oy + dy * q > this.map.props[n].base ? n : -1; }
  /** Damages a prop. Wood falls apart, a barrel goes off and can set off its neighbours. */
  private chip(n: number, dmg: number, by: Fighter) {
    if (n < 0 || !(this.tough[n] > 0) || (this.tough[n] -= dmg) > 0) return;
    const p = this.map.props[n], [x, z] = this.map.cellCenter(p.y * this.map.w + p.x); this.tough[n] = 0; this.map.breakProp(n); this.mends.push([n, MEND_TIME]); this.emit('break', { n });
    if (TOUGH[p.prop]!.boom) this.explode(x, p.base + 0.6, z, BARREL.r, BARREL.dmg, by, BY_NADE);
  }

  private hitFighter(by: Fighter, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, rt: number, skip?: Set<number>) {
    let best: { f: Fighter; t: number; head: boolean } | null = null;
    for (const f of this.fighters) {
      if (!f.alive || f.squad === by.squad || skip?.has(f.id)) continue;
      const p = by.human ? this.past(f, rt) : { x: f.x, y: f.y, z: f.z, low: lowOf(f) };
      const lx = p.x - ox, ly = p.y + HEAD_Y - p.low - oy, lz = p.z - oz;
      const m = lx * dx + ly * dy + lz * dz, d2 = lx * lx + ly * ly + lz * lz - m * m;
      if (m > 0 && d2 < HEAD_R * HEAD_R) {
        const t = m - Math.sqrt(HEAD_R * HEAD_R - d2);
        if (t < max && (!best || t < best.t)) best = { f, t: Math.max(0, t), head: true };
      }
      // Body: vertical cylinder.
      const a = dx * dx + dz * dz, b = lx * dx + lz * dz, q = b * b - a * (lx * lx + lz * lz - BODY_R * BODY_R);
      if (a > 1e-6 && q > 0) {
        const t = (b - Math.sqrt(q)) / a, y = oy + dy * t;
        if (t > 0 && t < max && y > p.y && y < p.y + BODY_TOP - p.low && (!best || t < best.t)) best = { f, t, head: false };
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
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, low: b.low };
      }
    }
    return { x: f.x, y: f.y, z: f.z, low: lowOf(f) };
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
      if (!this.guarded(o)) { o.vx += (lx / d) * 19 * k; o.vz += (lz / d) * 19 * k; o.vy = 5; o.ground = false; o.vault = 0; }
      this.hurt(o, f, dmg * k, false, o.x, o.y + 1, o.z);
    }
  }

  /** `w` is what did it, when it was not the weapon in the hands, and `from` where it came from, when that was not where `by` stands. */
  hurt(to: Fighter, by: Fighter | null, dmg: number, head: boolean, x: number, y: number, z: number, w = by?.weapon ?? -1, from: { x: number; z: number } | null = by) {
    if (!to.alive || this.phase !== 'live' || to.safeT > 0 || this.uses(to, 'blitz')) return;
    const lucky = !!by && by !== to && this.rand() < LUCK;
    const back = this.behind(to, from), guard = !back && this.guarded(to); if (back) head = true; let d = Math.max(1, Math.round(dmg * (lucky ? 2 : 1) * (guard ? GUARD : 1) * (back ? BACK.k : 1)));
    const soak = back ? 0 : Math.min(to.armor, Math.round(d * CLASSES[to.cls].soak)); this.uncloak(to);
    to.armor -= soak; d -= soak; to.hp -= d; to.hurtT = 0;
    this.emit('hit', { by: by?.id ?? -1, to: to.id, w, d: d + soak, a: soak, g: guard, l: lucky, h: head, x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1) });
    if (by && by !== to) { to.brain.onHurt(by); if (by.squad !== to.squad) to.hitBy.set(by.id, this.t); }
    if (to.hp > 0) return;
    to.hp = 0; to.alive = false; to.deaths++; to.downT = 0; to.ready = false; to.at = -1;
    if (by && by !== to) { by.kills++; this.score[by.squad]++; }
    this.emit('ko', { by: by?.id ?? -1, to: to.id, w, l: lucky, h: head });
    if (by && by !== to) this.credit(by, to);
  }

  /** Points for a knockout, for a quick row of them and for whoever helped. */
  private credit(by: Fighter, to: Fighter) {
    by.chain = by.chainT > 0 ? by.chain + 1 : 1; by.chainT = CHAIN_TIME;
    // A knockout at a point pays more: it is what the match is about.
    const at = this.map.pointAt(to.x, to.z) >= 0 || this.map.pointAt(by.x, by.z) >= 0;
    this.earn(by, POINTS.ko + (at ? POINTS.guard : 0) + Math.min(3, by.chain - 1) * POINTS.chain);
    if (by.chain > 1) this.emit('chain', { i: by.id, n: by.chain });
    for (const [id, t] of to.hitBy) if (id !== by.id && this.t - t < ASSIST_TIME && this.fighters[id].squad === by.squad) { this.fighters[id].assists++; this.earn(this.fighters[id], POINTS.assist); this.emit('assist', { i: id, to: to.id }); }
  }

  private explode(x: number, y: number, z: number, r: number, dmg: number, by: Fighter, w = by.weapon) {
    this.emit('boom', { x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1), r });
    for (const f of this.fighters) {
      if (!f.alive || (f.squad === by.squad && f !== by)) continue;
      const dx = f.x - x, dy = f.y + 0.8 - y, dz = f.z - z, d = Math.hypot(dx, dy, dz) || 0.1;
      if (d > r) continue;
      if (d > 0.6 && this.map.raycast(x, y + 0.2, z, dx / d, dy / d, dz / d, d - 0.3)) continue;
      const k = 1 - (d / r) * 0.75;
      f.vx += (dx / d) * 8 * k; f.vz += (dz / d) * 8 * k; f.vy = Math.max(f.vy, 4 * k); f.ground = false;
      this.hurt(f, by, dmg * k * (f === by ? 0.5 : 1), false, f.x, f.y + 1, f.z, w, { x, z });
    }
    for (const s of [...this.sentries]) { const d = Math.hypot(s.x - x, s.y + 0.5 - y, s.z - z); if (d < r && this.fighters[s.by].squad !== by.squad) this.wear(s, dmg * (1 - (d / r) * 0.5), by); }
    // Cover in the open takes twice as much, but a wall in between protects it.
    this.map.props.forEach((p, n) => {
      if (!(this.tough[n] > 0)) return;
      const dx = (p.x + 0.5) * CELL - x, dy = p.base + 0.6 - y, dz = (p.y + 0.5) * CELL - z, d = Math.hypot(dx, dy, dz) || 0.1; if (d - 0.9 >= r) return;
      const h = this.map.raycast(x, y + 0.1, z, dx / d, dy / d, dz / d, d);
      if (!h || this.propHit(x, y + 0.1, z, dx / d, dy / d, dz / d, h.t) === n) this.chip(n, dmg * 2 * (1 - Math.max(0, d - 0.9) / r), by);
    });
  }

  private stepJars(dt: number) {
    for (const j of [...this.jars]) {
      j.fuse -= dt;
      const h = fly(this.map, j, NADE_GRAVITY, dt);
      let pop = j.fuse <= 0;
      if (h && j.contact) pop = true;
      if (h?.ny && NADES[j.kind].splat) pop = true;
      const by = this.fighters[j.by];
      if (j.contact && this.foes(by).some((o) => Math.hypot(o.x - j.x, o.y + 0.9 - j.y, o.z - j.z) < 0.95)) pop = true;
      if (pop) { this.jars.splice(this.jars.indexOf(j), 1); this.pop(j, by); }
    }
  }

  private pop(j: Jar, by: Fighter) {
    const kind = NADES[j.kind].id, floor = this.map.floorAt(j.x, j.z), at = { x: +j.x.toFixed(1), y: +j.y.toFixed(1), z: +j.z.toFixed(1) };
    if (kind === 'jar') { this.explode(j.x, Math.max(0.1, j.y), j.z, j.blast, j.dmg, by, j.w); if (j.burn) this.zones.push({ id: this.nextId++, kind: 'sauce', by: j.by, x: at.x, y: floor, z: at.z, r: 1.7, t: 3.5 }); return; }
    this.emit('pop', { ...at, k: j.kind });
    if (kind === 'glitter') { this.dazzle(j); return; }
    const z = ZONES[kind as 'flour' | 'sauce'];
    // Flour smothers burning sauce, and sauce does not catch where flour hangs.
    if (kind === 'flour') this.zones = this.zones.filter((o) => o.kind !== 'sauce' || Math.hypot(o.x - j.x, o.z - j.z) > z.r + o.r * 0.6);
    else if (this.zones.some((o) => o.kind === 'flour' && Math.hypot(o.x - j.x, o.z - j.z) < o.r)) return;
    this.zones.push({ id: this.nextId++, kind: kind as 'flour' | 'sauce', by: j.by, x: at.x, y: kind === 'flour' ? floor + 1.1 : floor, z: at.z, r: z.r, t: z.time });
  }

  private dazzle(j: Jar) {
    for (const f of this.fighters) {
      if (!f.alive || (f.squad === this.fighters[j.by].squad && f.id !== j.by)) continue;
      const dx = j.x - f.x, dy = j.y - f.y - EYE, dz = j.z - f.z, d = Math.hypot(dx, dy, dz) || 0.1;
      if (d > DAZZLE.range || !this.map.canSee(f.x, f.y + EYE - lowOf(f), f.z, j.x, j.y + 0.1, j.z) || veiled(this.clouds(), f.x, f.y + EYE, f.z, j.x, j.y, j.z)) continue;
      const [ax, ay, az] = dirOf(f.yaw, f.pitch), facing = (ax * dx + ay * dy + az * dz) / d;
      const t = DAZZLE.time * (facing > 0.45 ? 1 : facing > -0.1 ? 0.5 : 0.15) * (1 - (d / DAZZLE.range) * 0.5);
      f.blindT = Math.max(f.blindT, t);
      if (f.id !== j.by && t > 0.8) { this.emit('dazzled', { by: j.by, to: f.id }); f.hitBy.set(j.by, this.t); }
    }
  }

  clouds() { return this.zones.filter((z) => z.kind === 'flour' && z.t > 0.8).map((z) => [z.x, z.y, z.z, z.r]); }

  private zoneT = 0;
  private stepZones(dt: number) {
    for (const z of this.zones) z.t -= dt;
    this.zones = this.zones.filter((z) => z.t > 0);
    if ((this.zoneT -= dt) > 0) return;
    this.zoneT = 0.25;
    for (const z of this.zones) if (z.kind === 'care') for (const f of this.fighters) if (f.alive && f.hp < this.full(f) && f.squad === this.fighters[z.by].squad && Math.abs(f.y - z.y) < 1.5 && Math.hypot(f.x - z.x, f.z - z.z) < z.r) f.hp = Math.min(this.full(f), f.hp + HEAL_RATE * this.zoneT);
    for (const z of this.zones) if (z.kind === 'sauce') for (const f of this.fighters) {
      const own = f.id === z.by;
      if (!f.alive || (!own && f.squad === this.fighters[z.by].squad) || f.y > z.y + 0.9 || f.y < z.y - 0.9 || Math.hypot(f.x - z.x, f.z - z.z) > z.r) continue;
      this.hurt(f, this.fighters[z.by], ZONES.sauce.dps * this.zoneT, false, f.x, f.y + 0.6, f.z, BY_NADE + 3);
    }
  }

  // --- Skills -------------------------------------------------------------

  private uses(f: Fighter, id: string) { return f.actT > 0 && f.alive && SKILLS[CLASSES[f.cls].skill].id === id; }
  guarded(f: Fighter) { return this.uses(f, 'guard') || this.uses(f, 'siege'); }
  /** Stands still behind the armor. */
  dugIn(f: Fighter) { return this.uses(f, 'siege'); }
  cloaked(f: Fighter) { return this.uses(f, 'cloak'); }
  private uncloak(f: Fighter) { if (this.cloaked(f)) f.actT = 0; }
  /** Whether somebody at `x`, `z` cannot make out a cloaked fighter. */
  unseen(f: Fighter, x: number, z: number) { return this.cloaked(f) && f.markT <= 0 && Math.hypot(f.x - x, f.z - z) > CLOAK_NEAR; }
  /** Whether a hit comes from the open back of a heavy class. */
  private behind(f: Fighter, from: { x: number; z: number } | null) { return !!from && CLASSES[f.cls].heavy && Math.hypot(from.x - f.x, from.z - f.z) > 0.2 && Math.abs(angDiff(Math.atan2(-(from.x - f.x), -(from.z - f.z)), f.yaw)) > BACK.from; }

  /** Everything but dashes and the jetpack, which are part of the movement. */
  private useSkill(f: Fighter) {
    if (gearOf(f.cls).dash || gearOf(f.cls).jet) return;
    const s = SKILLS[CLASSES[f.cls].skill], more: Record<string, unknown> = {}; f.cool = s.cool; f.actT = s.time;
    if (s.id === 'heal') this.zones.push({ id: this.nextId++, kind: 'care', by: f.id, x: +f.x.toFixed(1), y: this.map.floorAt(f.x, f.z), z: +f.z.toFixed(1), r: ZONES.care.r, t: s.time });
    if (s.id === 'sentry') {
      // In front of the feet, or right there when something is in the way.
      const [dx, , dz] = dirOf(f.yaw, 0), wall = this.map.raycast(f.x, f.y + 0.4, f.z, dx, 0, dz, 2.4), d = wall ? Math.max(0, wall.t - 0.5) : 1.8, x = f.x + dx * d, z = f.z + dz * d, ok = Math.abs(this.map.heightAt(x, z) - f.y) < 0.6;
      this.sentries = this.sentries.filter((q) => q.by !== f.id); const at = ok ? { x, z } : { x: f.x, z: f.z };
      this.sentries.push({ id: this.nextId++, by: f.id, ...at, y: Math.max(0, this.map.heightAt(at.x, at.z)), yaw: f.yaw, hp: SENTRY.hp, t: s.time, fireT: 0.7 });
    }
    if (s.id === 'scan') {
      const hit = this.foes(f).filter((o) => Math.hypot(o.x - f.x, o.z - f.z) < SCAN_RANGE); for (const o of hit) o.markT = Math.max(o.markT, s.time);
      more.hit = hit.map((o) => o.id);
    }
    this.emit('skill', { i: f.id, k: CLASSES[f.cls].skill, ...more });
  }

  private stepSentries(dt: number) {
    for (const s of [...this.sentries]) {
      const by = this.fighters[s.by]; s.fireT -= dt;
      if ((s.t -= dt) <= 0) { this.sentries.splice(this.sentries.indexOf(s), 1); continue; }
      let foe: Fighter | null = null, best = SENTRY.range; const y = s.y + SENTRY.eye, clouds = this.clouds();
      for (const o of this.foes(by)) { const d = Math.hypot(o.x - s.x, o.z - s.z); if (d < best && !this.unseen(o, s.x, s.z) && this.map.canSee(s.x, y, s.z, o.x, o.y + 1 - lowOf(o), o.z) && !veiled(clouds, s.x, y, s.z, o.x, o.y + 1, o.z)) { best = d; foe = o; } }
      if (!foe) continue;
      const off = angDiff(Math.atan2(-(foe.x - s.x), -(foe.z - s.z)), s.yaw), turn = SENTRY.turn * dt; s.yaw += Math.max(-turn, Math.min(turn, off));
      if (Math.abs(off) > 0.2 || s.fireT > 0) continue;
      s.fireT = SENTRY.gap;
      // Close targets are hit most of the time, far and fast ones less often.
      const hit = this.rand() < 0.85 - (best / SENTRY.range) * 0.3 - Math.min(0.25, Math.hypot(foe.vx, foe.vz) * 0.03), miss = () => (hit ? 0 : (this.rand() - 0.5) * 1.6), ty = foe.y + 1 - lowOf(foe);
      const p = [s.x, y, s.z, foe.x + miss(), ty + miss(), foe.z + miss()].map((v) => +v.toFixed(2)); this.emit('sentry', { i: s.id, p });
      if (hit) this.hurt(foe, by, SENTRY.dmg, false, foe.x, ty, foe.z, BY_SENTRY);
    }
  }
  /** The first sentry gun of the other side on a line. */
  private sentryHit(by: Fighter, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best: { s: Sentry; t: number } | null = null;
    for (const s of this.sentries) {
      if (this.fighters[s.by].squad === by.squad) continue;
      const lx = s.x - ox, lz = s.z - oz, a = dx * dx + dz * dz, b = lx * dx + lz * dz, q = b * b - a * (lx * lx + lz * lz - SENTRY.r ** 2); if (a < 1e-6 || q < 0) continue;
      const t = (b - Math.sqrt(q)) / a, y = oy + dy * t; if (t > 0 && t < (best?.t ?? max) && y > s.y && y < s.y + SENTRY.tall) best = { s, t };
    }
    return best;
  }
  /** Damages a sentry gun. */
  private wear(s: Sentry, dmg: number, by: Fighter) {
    if (!(s.hp > 0)) return; const d = Math.round(dmg); s.hp -= d; const at = { x: +s.x.toFixed(1), y: +(s.y + 0.6).toFixed(1), z: +s.z.toFixed(1) };
    this.emit('clank', { by: by.id, i: s.id, d, ...at }); if (s.hp > 0) return;
    this.sentries.splice(this.sentries.indexOf(s), 1); this.emit('scrap', { by: by.id, of: s.by, ...at }); this.earn(by, POINTS.assist);
  }

  // --- Crates -------------------------------------------------------------

  private dropCrate() {
    const free = this.map.crateSpots.filter(([x, z]) => this.map.open(this.map.cellAt(x, z)) && !this.crates.some((c) => c.x === x && c.z === z));
    if (!free.length) return;
    const [x, z] = this.pick(free);
    this.crates.push({ id: this.nextId++, x, z, y: 14 });
  }

  private stepCrates(dt: number) {
    if ((this.crateT -= dt) <= 0) { this.crateT = 12; if (this.crates.length < this.map.crateSpots.length * 0.7) this.dropCrate(); }
    this.boxes.forEach((left, i) => {
      if (left > 0) { this.boxes[i] = Math.max(0, left - dt); return; }
      const [x, z] = this.map.ammoSpots[i], f = this.fighters.find((o) => o.alive && Math.hypot(o.x - x, o.z - z) < 1.2 && Math.abs(o.y - this.map.floorAt(x, z)) < 1.2 && this.refill(o, 1));
      if (f) { this.boxes[i] = AMMO_RESPAWN; this.emit('ammo', { i: f.id, x, z }); }
    });
    for (const c of [...this.crates]) {
      c.y = Math.max(0, c.y - 7 * dt);
      const f = c.y < 0.5 && this.fighters.find((o) => o.alive && Math.hypot(o.x - c.x, o.z - c.z) < 1.25 && Math.abs(o.y - this.map.floorAt(c.x, c.z)) < 1.2);
      if (f) { this.crates.splice(this.crates.indexOf(c), 1); this.open(f, c); }
    }
  }

  /** Adds spare magazines to the main weapon and the pistol, up to one and a half times the starting amount. False when there is no room. */
  refill(f: Fighter, mags: number) {
    let any = false;
    for (const p of this.carried(f)) {
      const mag = this.magOf(p), max = mag * Math.max(2, WEAPONS[p.w].spare) * 1.5;
      if (WEAPONS[p.w].kind === 'melee' || p.spare >= Math.floor(max)) continue;
      p.spare = Math.floor(Math.min(max, p.spare + Math.max(mag, Math.ceil(max / 6)) * mags)); any = true;
    }
    f.spare = f.packs[f.slot].spare;
    // Whoever only had the spare weapon out because the main one was empty gets the main one back.
    if (any && f.forced) this.swap(f, 0);
    return any;
  }

  private open(f: Fighter, c: Crate) {
    // The side that is behind rerolls the two bad results once.
    let loot = this.pick(CRATE_LOOT);
    if ((loot === 'dud' || loot === 'spring') && this.score[f.squad] < this.score[1 - f.squad]) loot = this.pick(CRATE_LOOT);
    if (loot === 'heal') f.hp = Math.min(this.full(f), f.hp + 50);
    if (loot === 'armor') f.armor = Math.min(Math.max(100, CLASSES[f.cls].armor), f.armor + 50);
    // The weapon stays. It only gets better, for as long as this life lasts.
    if (loot === 'golden') this.arm(f, f.packs[0].w, true); else this.refill(f, 1);
    if (loot === 'reveal') this.reveal[f.squad] = 7;
    if (loot === 'rush') f.rushT = 9;
    if (loot === 'jars' && !CLASSES[f.cls].price) f.nades = f.nades.map((n) => n + 1);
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
    f.human = false; f.name = name; f.queue = [];
    f.brain.wake(this, f);
  }
  pathLength(f: Fighter, x: number, z: number) { return this.map.distanceField(this.map.cellAt(x, z))[this.map.cellAt(f.x, f.z)]; }
}
