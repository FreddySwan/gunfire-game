// Matches with vehicles, open maps and all classes of the game on Unity. They run in a program of their own, built from that game's
// rules (see unity/server). This side passes on what players do and what they see. Without the program every room is a classic one.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SQUAD_SIZE, type Look } from '../sim/config.ts';
import { NO_GEAR, type Gear } from '../sim/items.ts';
import type { ClientMsg } from '../sim/protocol.ts';
import { Room, num, type Player } from '../sim/room.ts';
import type { Fighter, World } from '../sim/world.ts';

/** What the room knows about a match that runs elsewhere. It has the parts of `World` that a room uses. */
class Mirror {
  phase = 'ready';
  readonly fighters: { id: number; squad: 0 | 1; name: string; human: boolean; look: Look; gear: Gear; kin: number }[];
  private readonly say: (m: object) => void;

  constructor(names: string[], say: (m: object) => void) {
    this.say = say;
    this.fighters = Array.from({ length: SQUAD_SIZE * 2 }, (_, id) => ({ id, squad: id < SQUAD_SIZE ? 0 : 1, name: names[id] ?? `Bot ${id}`, human: false, look: [0, 0, 0, 0], gear: NO_GEAR, kin: 0 }));
  }
  seatHuman(i: number, name: string, look: Look, gear: Gear) { Object.assign(this.fighters[i], { name, look, gear, human: true }); this.say({ t: 'seat', i, name, on: true }); }
  seatBot(i: number, name: string) { Object.assign(this.fighters[i], { name, human: false }); this.say({ t: 'seat', i, name, on: false }); }
}

/** The running program, started again when it stops by itself. */
export class Arena {
  /** Version of its messages, 0 while it is not running. A copy of the game only plays here when it knows the same one. */
  version = 0;
  maps = 0;
  names: string[] = [];
  private child: ChildProcess | null = null; private rest = ''; private over = false; private falls = 0;
  private readonly rooms: Map<string, Room>; private readonly file: string;

  constructor(file: string, rooms: Map<string, Room>) { this.file = file; this.rooms = rooms; this.run(); }

  speaks(v: unknown) { return this.version > 0 && v === this.version; }
  say(m: object) { if (this.child?.stdin?.writable) this.child.stdin.write(JSON.stringify(m) + '\n'); }
  stop() { this.over = true; this.child?.stdin?.end(); }

  private run() {
    const c = this.child = spawn(this.file, [], { stdio: ['pipe', 'pipe', 'inherit'] }), since = Date.now();
    let ended = false;
    const end = (why: unknown) => {
      if (ended) return;
      ended = true;
      this.version = 0; this.child = null; this.rest = '';
      if (this.over) return;
      console.error('The arena stopped:', why);
      for (const r of this.rooms.values()) if (r instanceof ArenaRoom) r.lost();
      this.falls = Date.now() - since > 60_000 ? 0 : this.falls + 1;
      // It is given up when it cannot run on this machine at all
      if (this.falls < 5) setTimeout(() => { if (!this.over) this.run(); }, 1000 * this.falls);
    };
    c.on('error', end);
    c.on('exit', (code, signal) => end(signal ?? code));
    c.stdin!.on('error', () => {});
    c.stdout!.setEncoding('utf8');
    c.stdout!.on('data', (d: string) => {
      const all = (this.rest + d).split('\n');
      this.rest = all.pop()!;
      for (const line of all) this.hear(line.split('\t'));
    });
  }

  private hear(q: string[]) {
    if (q[0] === 'H') { this.version = Number(q[1]); this.names = q[2].split(','); this.maps = this.names.length; return; }
    const r = this.rooms.get(q[1]);
    if (!(r instanceof ArenaRoom)) return;
    if (q[0] === 'S') r.step(q); else r.lost();
  }
}

/** Starts the program next to the server when it is there. */
export function openArena(rooms: Map<string, Room>): Arena | null {
  const file = resolve(process.env.ARENA || 'arena/arena');
  return existsSync(file) ? new Arena(file, rooms) : null;
}

export class ArenaRoom extends Room {
  private readonly arena: Arena;
  constructor(code: string, arena: Arena) { super(code); this.arena = arena; }

  protected override get maps() { return this.arena.maps || super.maps; }
  protected override get more() { return { arena: 1 }; }
  protected override kin(f: Fighter) { return (f as unknown as { kin: number }).kin; }
  private say = (m: object) => this.arena.say({ r: this.code, ...m });

  protected override make(names: string[]) {
    this.say({ t: 'start', map: this.arena.names[this.playing], level: this.level, names: names.slice(0, SQUAD_SIZE * 2) });
    return new Mirror(names, this.say) as unknown as World;
  }

  override start() { if (this.arena.version) super.start(); }

  override handle(p: Player, m: ClientMsg) {
    const i = this.world ? p.seat : -1;
    switch (m.t) {
      case 'cmd': {
        if (i < 0 || !Array.isArray(m.c)) return;
        const c = m.c.slice(0, 4).filter((q) => q && typeof q === 'object');
        for (const q of c) if (q.mx || q.mz) p.moves++;
        if (c.length) this.say({ t: 'cmd', i, c: c.map((q) => [num(q.seq, 0, 1e9), num(q.mx, -1, 1), num(q.mz, -1, 1), num(q.yaw, -1e4, 1e4), num(q.pitch, -1.5, 1.5), num(q.ay, -1e4, 1e4), num(q.ap, -1.5, 1.5), num(q.b, 0, 16383) | 0, num(q.rt, 0, 1e9)]) });
        return;
      }
      case 'class': if (i >= 0) this.say({ t: 'class', i, n: Math.round(num(m.i, 0, 99)), arm: Math.round(num(m.arm, 0, 9)), o: m.o === true }); return;
      case 'deploy': if (i >= 0) this.say({ t: 'deploy', i, at: Math.round(num(m.at, -1, 9)) }); return;
      case 'strike': if (i >= 0) this.say({ t: 'strike', i, x: num(m.x, 0, 1e4), z: num(m.z, 0, 1e4), bird: Math.round(num(m.bird, 0, 1e9)) }); return;
      case 'again': { const had = this.world; super.handle(p, m); if (had && !this.world) this.close(); return; }
      default: super.handle(p, m);
    }
  }

  override close() { this.say({ t: 'end' }); }

  /** The match is gone. Everybody goes back to the lobby. */
  lost() {
    if (!this.world) return;
    this.world = null;
    this.players = this.players.filter((o) => o.send);
    for (const o of this.players) { o.seat = -1; o.send?.({ t: 'error', m: 'The match has stopped. Start a new one.' }); }
    this.lobby();
  }

  /** The program keeps the time. */
  override tick() {}

  /** One step of the match, see `Arena.Step` in unity/server. */
  step(q: string[]) {
    const w = this.world as unknown as Mirror | null;
    if (!w) return;
    const [, , live, score, shared, events, ...mine] = q;
    w.phase = live === '1' ? 'live' : w.phase === 'done' ? 'done' : 'ready';
    const own = new Map<number, string>();
    for (const m of mine) {
      const [seat, kin] = m.split(' ', 2);
      w.fighters[+seat].kin = +kin;
      own.set(+seat, m.slice(seat.length + kin.length + 2));
    }
    const ev = score.split(';').filter(Boolean).map((s) => {
      const [e, ...n] = s.split(','), v = n.map(Number);
      if (e === 'done') w.phase = 'done';
      return e === 'ko' ? { e, by: v[0], to: v[1] } : e === 'take' ? { e, who: v } : { e, squad: v[0] };
    });
    this.tell(ev as World['events'], this.world!);
    const text = shared.slice(0, -1);
    for (const p of this.players) {
      const me = own.get(p.seat);
      if (p.send && me) p.raw?.(`{"t":"snap","s":${text},"me":${me},"ev":${events}}}`);
    }
  }
}
