// One game room: lobby, seats and the running match. The server uses it with
// WebSockets and solo play uses it directly inside the page.
import { AUTO_DEPLOY, CLASSES, RESPAWN_TIME, SQUAD_SIZE, TICK, WEAPONS, cleanLook, type Look } from './config.ts';
import { noClasses } from './progress.ts';
import { NO_GEAR, dress, type Gear, type Profile, type Reward, type Tally } from './items.ts';
import { BOT_NAMES, botPerson, cleanBadge, nobody, type Person } from './people.ts';
import { LARGEST, MAPS, RANDOM_MAP } from './map.ts';
import { sprintOf, type Cmd } from './move.ts';
import { FLAG, type ClientMsg, type ServerMsg, type Snap } from './protocol.ts';
import { BACKLOG, World, type Fighter } from './world.ts';

export interface Player { id: number; token: string; name: string; look: Look; squad: 0 | 1; seat: number; send: ((m: ServerMsg) => void) | null; events: World['events']; goneAt: number;
  gear: Gear; person: Person; account: number;
  /** Takes a finished message instead of an object, so the shared part is only written once. */
  raw: ((s: string) => void) | null;
  tally: Tally; moves: number; ticks: number }
/** What a logged-in player brings along. */
export interface Extra { gear?: Gear; person?: Person; badge?: unknown; account?: number; raw?: (s: string) => void }
const noTally = (): Tally => ({ ko: 0, out: 0, goals: 0, mins: 0, won: false, cls: noClasses() });

export const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1e3) / 1e3;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** Steps in a minute. */
const MINUTE = Math.round(60 / TICK);
export const cleanName = (s: unknown) => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || 'Player';

export class Room {
  players: Player[] = [];
  world: World | null = null;
  level = 1; map = LARGEST; host = 0; emptySince = 0;
  /** Called for every player who finished a match. Returns null when the answer comes another way. */
  onReward: ((p: Player, m: Tally) => { r: Reward | null; p: Profile | null } | null) | null = null;
  readonly code: string;
  readonly every: number;
  private nextId = 1; private tickN = 0; protected playing = -1; private spares: string[] = [];
  /** Maps to choose from. */
  protected get maps() { return MAPS.length; }

  constructor(code: string, every = 1) { this.code = code; this.every = every; }

  get online() { return this.players.filter((p) => p.send).length; }

  join(name: string, token: string, send: (m: ServerMsg) => void, look: unknown = null, x: Extra = {}): Player | string {
    let p = this.players.find((o) => o.token === token);
    const extra = { gear: x.gear ?? NO_GEAR, person: x.person ?? { ...nobody(), badge: cleanBadge(x.badge) }, account: x.account ?? 0, raw: x.raw ?? null };
    if (p) { Object.assign(p, extra); p.look = cleanLook(look); p.send = send; p.events = []; } else {
      if (this.players.length >= SQUAD_SIZE * 2) return 'This game is full.';
      const n = [0, 1].map((s) => this.players.filter((o) => o.squad === s).length);
      p = { id: this.nextId++, token, name, look: cleanLook(look), squad: n[0] <= n[1] ? 0 : 1, seat: -1, send, events: [], goneAt: 0, ...extra, tally: noTally(), moves: 0, ticks: 0 };
      this.players.push(p);
    }
    if (!this.players.some((o) => o.id === this.host && o.send)) this.host = p.id;
    this.lobby();
    if (this.world) this.sit(p);
    return p;
  }

  drop(p: Player, forGood = false) {
    p.send = p.raw = null; p.goneAt = Date.now();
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
      case 'map': if (p.id === this.host && !this.world) { this.map = Math.round(num(m.map, RANDOM_MAP, this.maps - 1)); this.lobby(); } break;
      case 'start': if (p.id === this.host && !this.world) this.start(); break;
      case 'again':
        if (p.id === this.host && this.world?.phase === 'done') { this.world = null; this.players = this.players.filter((o) => o.send); for (const o of this.players) o.seat = -1; this.lobby(); }
        break;
      case 'class': if (f) this.world!.chooseClass(f, Math.round(num(m.i, 0, CLASSES.length - 1)), Math.round(num(m.arm, 0, 9))); break;
      case 'deploy': if (f) this.world!.deploy(f, Math.round(num(m.at, -1, 9))); break;
      case 'cmd':
        if (f && Array.isArray(m.c)) for (const c of m.c.slice(0, 4)) if (c && typeof c === 'object') { this.queue(f, c); if (c.mx || c.mz) p.moves++; }
        break;
      case 'ping': p.send?.({ t: 'pong', n: num(m.n, 0, 1e15) }); break;
    }
  }

  private queue(f: Fighter, c: Cmd) {
    const seq = num(c.seq, 0, 1e9);
    const last = f.queue.length ? f.queue[f.queue.length - 1].seq : f.ack;
    if (seq <= last) return;
    f.queue.push({ seq, mx: num(c.mx, -1, 1), mz: num(c.mz, -1, 1), yaw: num(c.yaw, -1e4, 1e4), pitch: num(c.pitch, -1.5, 1.5), ay: num(c.ay, -1e4, 1e4), ap: num(c.ap, -1.5, 1.5), b: num(c.b, 0, 8191) | 0, rt: num(c.rt, 0, 1e9) });
    if (f.queue.length > BACKLOG) f.queue.splice(0, f.queue.length - BACKLOG);
  }

  private botName() {
    const used = new Set([...(this.world?.fighters.map((f) => f.name) ?? []), ...this.spares]);
    return BOT_NAMES.find((n) => !used.has(n)) ?? 'Spare';
  }

  start() {
    const taken = new Set(this.players.map((p) => p.name)), names = BOT_NAMES.filter((n) => !taken.has(n)).sort(() => Math.random() - 0.5).slice(0, SQUAD_SIZE * 2);
    // Random never repeats the map that was just played.
    const pool = Array.from({ length: this.maps }, (_, i) => i).filter((i) => i !== this.playing);
    this.playing = this.map === RANDOM_MAP ? pool[Math.floor(Math.random() * pool.length)] : this.map;
    this.world = this.make(names);
    for (const f of this.world.fighters) { const { look, gear } = botPerson(f.name); f.look = look; f.gear = gear; }
    this.tickN = 0;
    for (const p of this.players) { p.tally = noTally(); p.moves = 0; p.ticks = 0; }
    this.lobby();
    for (const p of this.players) this.sit(p);
  }

  protected make(names: string[]) { return new World(names, this.level, Math.random, MAPS[this.playing]); }

  /** Whether nobody plays in this place, not even a bot. */
  protected vacant(_: Fighter) { return false; }
  /** Whether a match is worth something for them. */
  protected pays(_: Player, _w: World) { return true; }

  /** Called when nobody will play here any more. */
  close() {}

  /** On which side somebody gets a seat. */
  protected side(p: Player): 0 | 1 { return p.squad; }

  /** Puts a player in a bot's seat, on their squad when there is room. */
  private sit(p: Player) {
    const w = this.world!;
    const open = (f: Fighter, s: number) => f.squad === s && !f.human && !this.players.some((o) => o !== p && o.seat === f.id);
    const free = (s: number) => w.fighters.find((f) => open(f, s) && this.vacant(f)) ?? w.fighters.find((f) => open(f, s));
    if (p.seat < 0) {
      p.squad = this.side(p);
      const f = free(p.squad) ?? free(1 - p.squad);
      if (!f) return;
      p.seat = f.id; p.squad = f.squad;
    }
    w.seatHuman(p.seat, p.name, p.look, p.gear);
    this.names();
  }

  private names() {
    const w = this.world;
    // A bot that fills in for somebody who may come back keeps their place and their badge.
    const people = w?.fighters.map((f) => this.players.find((o) => o.seat === f.id)?.person ?? botPerson(f.name)).map(({ badge, level, played, won, ko, out, best }) => ({ badge, level, played, won, ko, out, best }));
    if (w && people) for (const p of this.players) if (p.seat >= 0) p.send?.({ ...this.more, t: 'go', you: p.seat, every: this.every, map: this.playing, names: w.fighters.map((f) => f.name), humans: w.fighters.map((f) => f.human), looks: w.fighters.map((f) => f.look), gear: w.fighters.map((f) => f.gear), people,
      // Copies of the game from before profiles still read this.
      levels: people.map((q) => q.level) });
  }

  /** What else the lobby tells. */
  protected get more(): { arena?: number; bots?: number; hunt?: boolean; mode?: number; round?: number } { return {}; }
  protected lobby() {
    for (const p of this.players) p.send?.({
      ...this.more, t: 'lobby', code: this.code, you: p.id, host: this.host, level: this.level, map: this.map, playing: !!this.world,
      players: this.players.map((o) => ({ id: o.id, name: o.name, squad: o.squad, on: !!o.send, look: dress(o.look, o.gear), person: o.person })),
    });
  }

  tick() {
    const w = this.world;
    if (!w) return;
    w.step();
    const ev = w.events; w.events = [];
    this.tell(ev, w);
    for (const p of this.players) p.events.push(...ev);
    if (++this.tickN % this.every) return;
    const shared = this.shared(w); let text = '';
    for (const p of this.players) {
      if (!p.send || p.seat < 0) { p.events = []; continue; }
      const me = this.self(w, w.fighters[p.seat]);
      if (p.raw) { text ||= JSON.stringify(shared).slice(0, -1); p.raw(`{"t":"snap","s":${text},"me":${JSON.stringify(me)},"ev":${JSON.stringify(p.events)}}}`); } else p.send({ t: 'snap', s: { ...shared, me, ev: p.events } });
      p.events = [];
    }
  }

  /** Keeps every player's record of the match. */
  protected tell(ev: World['events'], w: World) {
    if (w.phase === 'live') for (const p of this.players) if (p.seat >= 0 && w.fighters[p.seat].human && ++p.ticks % MINUTE === 0) { p.tally.mins++; this.asClass(p, w)[0]++; }
    for (const e of ev) this.count(e, w);
  }

  /** What somebody did as the class they are now. A class with a price counts for the free one it is related to. */
  private asClass(p: Player, w: World) { return p.tally.cls![this.kin(w.fighters[p.seat])]; }
  protected kin(f: Fighter) { return CLASSES[f.cls].kin; }
  /** Keeps score for the reward at the end. Only counts what happened while seated. */
  private count(e: World['events'][0], w: World) {
    if (e.e === 'done') { this.finish(e.squad as number, w); return; }
    for (const p of this.players) {
      if (p.seat < 0 || !w.fighters[p.seat].human) continue;
      const as = this.asClass(p, w);
      if (e.e === 'ko' && e.by === p.seat && e.to !== p.seat) { p.tally.ko++; as[1]++; }
      if (e.e === 'ko' && e.to === p.seat) p.tally.out = (p.tally.out ?? 0) + 1;
      if (e.e === 'take' && (e.who as number[]).includes(p.seat)) { p.tally.goals++; as[2]++; }
    }
  }
  private finish(squad: number, w: World) {
    const paid = new Set<number>();
    for (const p of this.players) {
      if (!p.send || p.seat < 0 || !this.onReward || !this.pays(p, w)) continue;
      p.tally.won = w.fighters[p.seat].squad === squad;
      // Standing still all match, or a second window on the same account, earns nothing.
      const idle = p.moves < 150 * p.tally.mins || !p.tally.mins, twice = p.account > 0 && paid.has(p.account); paid.add(p.account);
      if (idle || twice) continue;
      const got = this.onReward(p, p.tally); if (got) p.send({ t: 'reward', ...got });
    }
  }

  private shared(w: World): Omit<Snap, 'me' | 'ev'> {
    return {
      n: this.tickN, t: +w.t.toFixed(3), ph: w.phase, pt: r2(Math.max(0, w.phaseT)), sc: w.score,
      f: w.fighters.map((f) => [
        f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), r2(f.pitch), Math.ceil(f.hp), f.armor,
        (f.alive ? FLAG.alive : 0) | (f.ground ? FLAG.ground : 0) | (f.safeT > 0 ? FLAG.safe : 0) | (f.reloadT > 0 ? FLAG.reloading : 0) | (f.gold ? FLAG.gold : 0) | (f.rushT > 0 ? FLAG.rush : 0) | (f.slowT > 0 ? FLAG.slow : 0) | (f.markT > 0 ? FLAG.marked : 0) | (f.slide > 0 ? FLAG.slide : 0) | (sprintOf(f) > 0.5 ? FLAG.sprint : 0) | (f.blindT > 0.5 ? FLAG.blind : 0) | (w.guarded(f) ? FLAG.guard : 0) | (f.dash > 0 ? FLAG.dash : 0) | (f.crouch > 0.5 ? FLAG.crouch : 0) | (f.vault > 0 ? FLAG.vault : 0) | (f.lift && f.alive ? FLAG.lift : 0) | (w.cloaked(f) ? FLAG.cloak : 0),
        f.weapon, f.kills, f.deaths, f.assists, Math.ceil((f.ammo / w.magOf(f)) * 10), f.cls,
      ]),
      j: w.jars.map((j) => [j.id, r2(j.x), r2(j.y), r2(j.z), j.kind]),
      z: w.zones.map((z) => [z.id, z.kind === 'flour' ? 0 : z.kind === 'sauce' ? 1 : 2, z.x, r2(z.y), z.z, z.r, r2(z.t), z.by]),
      c: w.crates.map((c) => [c.id, c.x, c.z, r2(c.y)]),
      bx: w.boxes.map((v) => (v > 0 ? 0 : 1)),
      p: w.flags.map((q) => [q.owner, r2(q.lean), ...q.n]),
      rv: w.reveal.map(r2), bk: w.map.broken, tu: w.sentries.map((q) => [q.id, q.by, r2(q.x), r2(q.y), r2(q.z), r2(q.yaw), Math.ceil(q.hp)]),
    };
  }

  private self(w: World, f: Fighter): Snap['me'] {
    const e = w.envOf(f);
    return {
      ack: f.ack, x: r4(f.x), y: r4(f.y), z: r4(f.z), vx: r3(f.vx), vy: r3(f.vy), vz: r3(f.vz), ground: f.ground, jumps: f.jumps, held: f.held, slide: r3(f.slide), run: r3(f.run), crouch: r3(f.crouch), vault: r3(f.vault),
      speed: e.speed, mj: e.jumps, frozen: e.frozen,
      ammo: f.ammo, spare: f.spare, mag: w.magOf(f), reload: r2(f.reloadT), nades: f.nades, blind: r2(f.blindT),
      pts: f.points, cls: f.cls, arm: f.arm, next: f.nextCls, narm: f.nextArm, wait: f.alive ? 0 : r2(Math.max(0, RESPAWN_TIME - f.downT)), auto: f.alive ? 0 : r2(Math.max(0, AUTO_DEPLOY - f.downT)), ready: f.ready, at: f.at, cool: +f.cool.toFixed(3), act: r2(f.actT), dash: +f.dash.toFixed(4), slot: f.slot, slots: w.carried(f).map((p) => [p.w, WEAPONS[p.w].kind === 'melee' ? -1 : p.ammo, p.spare]),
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
