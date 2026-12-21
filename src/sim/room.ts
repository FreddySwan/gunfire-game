// One game room: lobby, seats and the running match. The server uses it with
// WebSockets and solo play uses it directly inside the page.
import { BOT_NAMES, PLANT_TIME, PERKS, SQUAD_SIZE, TICK, UNPLUG_TIME, RAIDER, cleanLook, type Look } from './config.ts';
import { MAPS, RANDOM_MAP } from './map.ts';
import type { Cmd } from './move.ts';
import { FLAG, type ClientMsg, type ServerMsg, type Snap } from './protocol.ts';
import { World, type Fighter } from './world.ts';

export interface Player { id: number; token: string; name: string; look: Look; squad: 0 | 1; seat: number; send: ((m: ServerMsg) => void) | null; events: World['events']; goneAt: number }

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
export const cleanName = (s: unknown) => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || 'Player';

export class Room {
  players: Player[] = [];
  world: World | null = null;
  level = 1; map = RANDOM_MAP; host = 0; emptySince = 0;
  readonly code: string;
  readonly every: number;
  private nextId = 1; private tickN = 0; private playing = -1; private bots: string[] = [];

  constructor(code: string, every = 2) { this.code = code; this.every = every; }

  get online() { return this.players.filter((p) => p.send).length; }

  join(name: string, token: string, send: (m: ServerMsg) => void, look: unknown = null): Player | string {
    let p = this.players.find((o) => o.token === token);
    if (p) { p.look = cleanLook(look); p.send = send; p.events = []; } else {
      if (this.players.length >= SQUAD_SIZE * 2) return 'This game is full.';
      const n = [0, 1].map((s) => this.players.filter((o) => o.squad === s).length);
      p = { id: this.nextId++, token, name, look: cleanLook(look), squad: n[0] <= n[1] ? 0 : 1, seat: -1, send, events: [], goneAt: 0 };
      this.players.push(p);
    }
    if (!this.players.some((o) => o.id === this.host && o.send)) this.host = p.id;
    this.lobby();
    if (this.world) this.sit(p);
    return p;
  }

  drop(p: Player, forGood = false) {
    p.send = null; p.goneAt = Date.now();
    if (this.world && p.seat >= 0) { this.world.seatBot(p.seat, forGood ? this.botName() : p.name); }
    if (forGood || !this.world) this.players = this.players.filter((o) => o !== p);
    if (p.id === this.host) this.host = this.players.find((o) => o.send)?.id ?? 0;
    this.names();
    this.lobby();
  }

  handle(p: Player, m: ClientMsg) {
    const f = this.world && p.seat >= 0 ? this.world.fighters[p.seat] : null;
    switch (m.t) {
      case 'squad':
        if (!this.world && (m.squad === 0 || m.squad === 1) && this.players.filter((o) => o.squad === m.squad && o !== p).length < SQUAD_SIZE) { p.squad = m.squad; this.lobby(); }
        break;
      case 'bots': if (p.id === this.host && !this.world) { this.level = Math.round(num(m.level, 0, 2)); this.lobby(); } break;
      case 'map': if (p.id === this.host && !this.world) { this.map = Math.round(num(m.map, RANDOM_MAP, MAPS.length - 1)); this.lobby(); } break;
      case 'start': if (p.id === this.host && !this.world) this.start(); break;
      case 'again':
        if (p.id === this.host && this.world?.phase === 'done') { this.world = null; this.players = this.players.filter((o) => o.send); for (const o of this.players) o.seat = -1; this.lobby(); }
        break;
      case 'card': if (f) this.world!.chooseCard(f, Math.round(num(m.i, 0, 2))); break;
      case 'cmd':
        if (f && Array.isArray(m.c)) for (const c of m.c.slice(0, 4)) if (c && typeof c === 'object') this.queue(f, c);
        break;
      case 'ping': p.send?.({ t: 'pong', n: num(m.n, 0, 1e15) }); break;
    }
  }

  private queue(f: Fighter, c: Cmd) {
    const seq = num(c.seq, 0, 1e9);
    const last = f.queue.length ? f.queue[f.queue.length - 1].seq : f.ack;
    if (seq <= last) return;
    f.queue.push({ seq, mx: num(c.mx, -1, 1), mz: num(c.mz, -1, 1), yaw: num(c.yaw, -1e4, 1e4), pitch: num(c.pitch, -1.5, 1.5), ay: num(c.ay, -1e4, 1e4), ap: num(c.ap, -1.5, 1.5), b: num(c.b, 0, 63) | 0, rt: num(c.rt, 0, 1e9) });
    if (f.queue.length > 10) f.queue.splice(0, f.queue.length - 10);
  }

  private botName() {
    const used = new Set([...(this.world?.fighters.map((f) => f.name) ?? []), ...this.bots]);
    return BOT_NAMES.find((n) => !used.has(n)) ?? 'Spare';
  }

  start() {
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5).slice(0, SQUAD_SIZE * 2);
    // Random never repeats the map that was just played.
    const pool = MAPS.map((_, i) => i).filter((i) => i !== this.playing);
    this.playing = this.map === RANDOM_MAP ? pool[Math.floor(Math.random() * pool.length)] : this.map;
    this.world = new World(names, this.level, Math.random, MAPS[this.playing]);
    this.tickN = 0;
    this.lobby();
    for (const p of this.players) this.sit(p);
  }

  /** Puts a player in a bot's seat, on their squad when there is room. */
  private sit(p: Player) {
    const w = this.world!;
    const free = (s: number) => w.fighters.find((f) => f.squad === s && !f.human && !this.players.some((o) => o !== p && o.seat === f.id));
    if (p.seat < 0) {
      const f = free(p.squad) ?? free(1 - p.squad);
      if (!f) return;
      p.seat = f.id; p.squad = f.squad;
    }
    w.seatHuman(p.seat, p.name, p.look);
    this.names();
  }

  private names() {
    const w = this.world;
    if (w) for (const p of this.players) if (p.seat >= 0) p.send?.({ t: 'go', you: p.seat, every: this.every, map: this.playing, names: w.fighters.map((f) => f.name), humans: w.fighters.map((f) => f.human), looks: w.fighters.map((f) => f.look) });
  }

  private lobby() {
    for (const p of this.players) p.send?.({
      t: 'lobby', code: this.code, you: p.id, host: this.host, level: this.level, map: this.map, playing: !!this.world,
      players: this.players.map((o) => ({ id: o.id, name: o.name, squad: o.squad, on: !!o.send })),
    });
  }

  tick() {
    const w = this.world;
    if (!w) return;
    w.step();
    const ev = w.events; w.events = [];
    for (const p of this.players) p.events.push(...ev);
    if (++this.tickN % this.every) return;
    const shared = this.shared(w);
    for (const p of this.players) {
      if (!p.send || p.seat < 0) { p.events = []; continue; }
      p.send({ t: 'snap', s: { ...shared, me: this.self(w, w.fighters[p.seat]), ev: p.events } });
      p.events = [];
    }
  }

  private shared(w: World): Omit<Snap, 'me' | 'ev'> {
    const b = w.bomb;
    return {
      n: this.tickN, t: +w.t.toFixed(3), ph: w.phase, pt: r2(w.phaseT), r: w.round, sc: w.score, tw: w.twist, win: w.winner, why: w.reason,
      f: w.fighters.map((f) => [
        f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), r2(f.pitch), f.hp, f.armor,
        (f.alive ? FLAG.alive : 0) | (f.ground ? FLAG.ground : 0) | (f.using > 0 ? FLAG.using : 0) | (f.reloadT > 0 ? FLAG.reloading : 0) | (f.gold ? FLAG.gold : 0) | (b.state === 'held' && b.by === f.id ? FLAG.carrier : 0) | (f.rushT > 0 ? FLAG.rush : 0) | (f.slowT > 0 ? FLAG.slow : 0) | (f.markT > 0 ? FLAG.marked : 0),
        f.weapon, f.kills, f.deaths,
      ]),
      j: w.jars.map((j) => [j.id, r2(j.x), r2(j.y), r2(j.z)]),
      c: w.crates.map((c) => [c.id, c.x, c.z, r2(c.y)]),
      bx: w.boxes.map((v) => (v > 0 ? 0 : 1)),
      b: { s: b.state, x: r2(b.x), y: r2(b.y), z: r2(b.z), t: r2(b.t), site: b.site, by: b.by },
      rv: w.reveal.map(r2), roles: [w.roleOf(0), w.roleOf(1)],
    };
  }

  private self(w: World, f: Fighter): Snap['me'] {
    const e = w.envOf(f), can = w.canUse(f);
    const need = (w.roleOf(f.squad) === RAIDER ? PLANT_TIME : UNPLUG_TIME) / (PERKS[f.perk].id === 'hands' ? 2 : 1);
    return {
      ack: f.ack, x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.vz, ground: f.ground, jumps: f.jumps, held: f.held,
      speed: e.speed, gravity: e.gravity, mj: e.jumps, frozen: e.frozen,
      ammo: f.ammo, spare: f.spare, mag: w.magOf(f), reload: r2(f.reloadT), jars: f.jars, perk: f.perk, luck: r2(w.luckOf(f)),
      use: r2(f.using / need), can: can ?? '', cards: f.cards, picked: f.picked,
    };
  }
}

/** Calls `fn` at a steady 30 Hz whatever the timer resolution is. */
export function runLoop(fn: () => void) {
  let last = performance.now(), acc = 0;
  const h = setInterval(() => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1000, 0.25); last = now;
    while (acc >= TICK) { acc -= TICK; fn(); }
  }, 10);
  return () => clearInterval(h);
}
