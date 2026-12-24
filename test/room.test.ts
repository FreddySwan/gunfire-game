import { describe, expect, it } from 'vitest';
import { CLASSES, SQUAD_SIZE } from '../src/sim/config.ts';
import type { ServerMsg, Snap } from '../src/sim/protocol.ts';
import { Room, cleanName, type Player } from '../src/sim/room.ts';

function client(room: Room, name: string) {
  const got: ServerMsg[] = [];
  const p = room.join(name, `token-${name}`, (m) => got.push(m)) as Player;
  return { p, got, snap: () => got.filter((m) => m.t === 'snap').at(-1) as { t: 'snap'; s: Snap } };
}
const cmd = (seq: number, o = {}) => ({ seq, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 0, ...o });
function toLive(room: Room) { let n = 0; while (room.world!.phase === 'ready' && n++ < 1000) room.tick(); }

describe('room', () => {
  it('splits squads, fills with bots and only lets the host start', () => {
    const r = new Room('AAAAA'), a = client(r, 'A'), b = client(r, 'B');
    expect([a.p.squad, b.p.squad]).toEqual([0, 1]);
    r.handle(b.p, { t: 'start' }); expect(r.world).toBeNull();
    r.handle(a.p, { t: 'start' }); expect(r.world!.fighters.filter((f) => f.human).length).toBe(2);
  });
  it('hands a seat to a bot on disconnect and returns it on rejoin', () => {
    const r = new Room('AAAAA'), a = client(r, 'A'), b = client(r, 'B');
    r.handle(a.p, { t: 'start' });
    const seat = b.p.seat; r.drop(b.p);
    expect(r.world!.fighters[seat].human).toBe(false);
    for (let i = 0; i < 100; i++) r.tick();
    const again = client(r, 'B');
    expect(again.p.seat).toBe(seat); expect(r.world!.fighters[seat].human).toBe(true);
  });
  it('passes the host role on and refuses one player too many', () => {
    const r = new Room('AAAAA'), all = Array.from({ length: SQUAD_SIZE * 2 }, (_, i) => client(r, `P${i}`));
    expect(r.join('X', 'token-X', () => {})).toBe('This game is full.');
    r.drop(all[0].p, true); expect(r.host).toBe(all[1].p.id);
  });
  it('limits movement to real time when commands are flooded', () => {
    const r = new Room('AAAAA'), a = client(r, 'A');
    r.handle(a.p, { t: 'start' }); toLive(r);
    const f = r.world!.fighters[a.p.seat], z = f.z; let s = 0;
    for (let i = 0; i < 30; i++) { for (let k = 0; k < 10; k++) r.handle(a.p, { t: 'cmd', c: [cmd(++s, { mz: 1 })] }); r.tick(); }
    expect(z - f.z).toBeLessThan(11);
  });
  it('plays the chosen map and lets only the host choose', () => {
    const r = new Room('AAAAA'), a = client(r, 'A'), b = client(r, 'B');
    r.handle(a.p, { t: 'map', map: 2 }); r.handle(b.p, { t: 'map', map: 1 }); r.handle(a.p, { t: 'start' });
    expect(r.world!.map.id).toBe('peak'); expect(b.got.find((m) => m.t === 'go')).toMatchObject({ map: 2 });
  });
  it('shares valid looks and repairs bad ones', () => {
    const r = new Room('AAAAA'), got: ServerMsg[] = [], a = r.join('A', 'token-A', (m) => got.push(m), [2, 3, 99, 'x']) as Player;
    r.handle(a, { t: 'start' }); const go = got.find((m) => m.t === 'go') as Extract<ServerMsg, { t: 'go' }>;
    expect(go.looks[a.seat]).toEqual([2, 3, 0, 0]); expect(go.looks.length).toBe(SQUAD_SIZE * 2);
  });
  it('passes on the class, the weapon and the place of the next life', () => {
    const r = new Room('AAAAA'), a = client(r, 'A'); r.handle(a.p, { t: 'start' }); r.handle(a.p, { t: 'class', i: 3, arm: 1 }); r.handle(a.p, { t: 'deploy', at: -1 });
    for (let i = 0; i < 90 && r.world!.phase === 'ready'; i++) r.tick(); expect(r.world!.phase).toBe('live');
    r.tick(); r.tick(); r.tick(); const { s } = a.snap(); expect([s.me.cls, s.me.arm, s.me.slots[0][0], s.f[a.p.seat][14]]).toEqual([3, 1, CLASSES[3].arms[1], 3]);
  });
  it('survives malformed input', () => {
    const r = new Room('AAAAA'), a = client(r, 'A');
    r.handle(a.p, { t: 'start' }); toLive(r);
    for (const c of [null, {}, { seq: 'x' }, cmd(1, { yaw: NaN, mx: 1e9, b: -5 }), cmd(2, { yaw: Infinity })]) r.handle(a.p, { t: 'cmd', c: [c as never] });
    r.handle(a.p, { t: 'class', i: 99, arm: -4 }); r.handle(a.p, { t: 'deploy', at: 1e9 }); r.handle(a.p, { t: 'nope' } as never);
    for (let i = 0; i < 60; i++) r.tick();
    const f = r.world!.fighters[a.p.seat]; expect(Number.isFinite(f.x + f.z + f.yaw)).toBe(true);
    expect(cleanName('<b>Аня</b> ')).toBe('bАняb');
  });
  it('keeps snapshots small enough for mobile data', () => {
    const r = new Room('AAAAA'), a = client(r, 'A');
    r.handle(a.p, { t: 'start' }); toLive(r); a.got.length = 0;
    for (let i = 0; i < 300; i++) r.tick();
    const bytes = JSON.stringify(a.got).length / 10;
    console.log(`${(bytes / 1024).toFixed(1)} KB per second`);
    expect(bytes).toBeLessThan(48_000);
  });
});

it('pays out a finished match once per account, and nothing for standing still', () => {
  const room = new Room('PAYDY'), got: [string, number, boolean][] = [], paid: string[] = [];
  room.onReward = (p, m) => { got.push([p.name, m.mins, m.won]); return { r: null, p: null }; };
  const send = (name: string) => (m: ServerMsg) => { if (m.t === 'reward') paid.push(name); };
  const a = room.join('Ann', 'token-ann-1', send('Ann'), null, { account: 1 }) as Player, twin = room.join('Twin', 'token-ann-2', send('Twin'), null, { account: 1 }) as Player, idle = room.join('Idle', 'token-idle', send('Idle'), null, { account: 2 }) as Player;
  room.handle(a, { t: 'start' });
  for (let i = 1; room.world!.phase !== 'done' && i < 120_000; i++) {
    for (const p of [a, twin]) room.handle(p, { t: 'cmd', c: [{ seq: i, mx: 1, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 0 }] });
    room.handle(idle, { t: 'cmd', c: [{ seq: i, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 0 }] });
    room.tick();
  }
  expect(paid).toEqual(['Ann']); expect(got[0][1]).toBeGreaterThanOrEqual(5);
}, 30_000);

it('a finished message carries the same snapshot as an object', () => {
  const room = new Room('RAWWW'), texts: string[] = [];
  const p = room.join('Ann', 'token-ann-1', () => {}, null, { raw: (s) => texts.push(s) }) as Player;
  room.handle(p, { t: 'start' }); room.tick(); room.tick();
  const m = JSON.parse(texts[0]); expect(m.t).toBe('snap'); expect(m.s.f).toHaveLength(SQUAD_SIZE * 2); expect(m.s.p.length).toBeGreaterThan(2); expect(m.s.ev).toBeInstanceOf(Array);
});
