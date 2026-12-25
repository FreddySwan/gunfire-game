import { describe, expect, it } from 'vitest';
import { ArenaRoom, type Arena } from '../src/server/arena.ts';
import type { ServerMsg } from '../src/sim/protocol.ts';
import type { Player } from '../src/sim/room.ts';

/** A room whose matches run in a program that only writes down what it is told. */
function open() {
  const told: Record<string, any>[] = [], got: any[] = [], raw: string[] = [];
  const arena = { version: 1, maps: 10, names: Array.from({ length: 10 }, (_, i) => `map${i}`), say: (m: object) => told.push(m) } as unknown as Arena;
  const room = new ArenaRoom('ABCDE', arena);
  const p = room.join('Ann', 'token-ann', (m: ServerMsg) => got.push(m), null, { raw: (s) => raw.push(s) }) as Player;
  return { room, p, told, got, raw };
}
const line = (score: string, me = '{"ack":3}') => ['S', 'ABCDE', '1', score, '{"n":1}', '[[4,0,1]]', `0 2 ${me}`];

describe('arena room', () => {
  it('offers the open maps and starts the match there', () => {
    const { room, p, told, got } = open();
    room.handle(p, { t: 'map', map: 9 });
    room.handle(p, { t: 'start' });
    expect(told[0]).toMatchObject({ r: 'ABCDE', t: 'start', map: 'map9' });
    expect(told[0].names).toHaveLength(16);
    expect(told[1]).toMatchObject({ t: 'seat', i: 0, name: 'Ann', on: true });
    expect(got.at(-1)).toMatchObject({ t: 'go', arena: 1, map: 9, you: 0 });
  });

  it('passes on orders with numbers in their limits', () => {
    const { room, p, told } = open();
    room.handle(p, { t: 'cmd', c: [] });
    room.handle(p, { t: 'start' });
    told.length = 0;
    room.handle(p, { t: 'cmd', c: [{ seq: 1, mx: 5, mz: -5, yaw: 1, pitch: 9, ay: NaN, ap: 0, b: 8192, rt: 2 }] });
    room.handle(p, { t: 'strike', x: -4, z: 20 });
    expect(told).toEqual([{ r: 'ABCDE', t: 'cmd', i: 0, c: [[1, 1, -1, 1, 1.5, 0, 0, 8192, 2]] }, { r: 'ABCDE', t: 'strike', i: 0, x: 0, z: 20, bird: 0 }]);
  });

  it('shows everybody their own part and keeps their record', () => {
    const { room, p, raw } = open();
    room.handle(p, { t: 'start' });
    room.step(line('ko,0,9;ko,9,0;take,0,1;'));
    expect(JSON.parse(raw[0])).toEqual({ t: 'snap', s: { n: 1, me: { ack: 3 }, ev: [[4, 0, 1]] } });
    expect(p.tally).toMatchObject({ ko: 1, out: 1, goals: 1 });
    expect(p.tally.cls![2]).toEqual([0, 1, 1]);
  });

  it('goes back to the lobby after a match, and when the program stops', () => {
    const { room, p, told, got } = open();
    room.handle(p, { t: 'start' });
    room.handle(p, { t: 'again' });
    expect(room.world).not.toBeNull();
    room.step(line('done,0;'));
    room.handle(p, { t: 'again' });
    expect(room.world).toBeNull();
    expect(told.at(-1)).toMatchObject({ t: 'end' });
    room.handle(p, { t: 'start' });
    room.lost();
    expect(room.world).toBeNull();
    expect(got.at(-2)).toMatchObject({ t: 'error' });
  });
});

describe('number of bots', () => {
  /** People and bots on each side, as the program was told. */
  const sides = (told: Record<string, any>[]) => { const all = Array.from({ length: 16 }, () => 'bot'); for (const m of told) { if (m.t === 'start') all.fill('bot'); if (m.t === 'seat') all[m.i] = m.on ? 'man' : 'bot'; if (m.t === 'gone') all[m.i] = m.on ? '' : 'bot'; } return [0, 1].map((s) => ['man', 'bot'].map((k) => all.slice(s * 8, s * 8 + 8).filter((q) => q === k).length)); };
  const play = (n?: number) => { const o = open(); if (n !== undefined) o.room.handle(o.p, { t: 'bots', level: 2, n }); o.room.handle(o.p, { t: 'start' }); return o; };

  it('fills every place unless the host wants fewer', () => {
    expect(sides(play().told)).toEqual([[1, 7], [0, 8]]);
    expect(sides(play(16).told)).toEqual([[1, 7], [0, 8]]);
  });

  it('shares the bots out so that the teams are even', () => {
    expect(sides(play(0).told)).toEqual([[1, 0], [0, 0]]);
    expect(sides(play(1).told)).toEqual([[1, 0], [0, 1]]);
    expect(sides(play(5).told)).toEqual([[1, 2], [0, 3]]);
    expect(play(5).told[0]).toMatchObject({ t: 'start', level: 2 });
  });

  it('keeps the number when friends come and go', () => {
    const { room, told } = play(4);
    expect(sides(told)).toEqual([[1, 1], [0, 3]]);
    const b = room.join('Bo', 'token-bob', () => {}) as Player;
    expect(sides(told)).toEqual([[1, 2], [1, 2]]);
    room.drop(b);
    expect(sides(told)).toEqual([[1, 1], [0, 3]]);
    expect(room.join('Bo', 'token-bob', () => {})).toBe(b);
    expect(sides(told)).toEqual([[1, 2], [1, 2]]);
  });

  it('lets only the host choose, and an older copy keeps the number', () => {
    const { room, p, got } = open(), b = room.join('Bo', 'token-bob', () => {}) as Player;
    room.handle(b, { t: 'bots', level: 0, n: 0 });
    room.handle(p, { t: 'bots', level: 1, n: 6 });
    room.handle(p, { t: 'bots', level: 0 });
    expect(got.at(-1)).toMatchObject({ t: 'lobby', bots: 6, level: 0 });
  });

  it('pays nothing for a match against nobody', () => {
    for (const [n, times] of [[0, 0], [1, 1]]) {
      const { room, p } = play(n); let paid = 0;
      room.onReward = () => { paid++; return null; };
      Object.assign(p, { moves: 1e6 }); p.tally.mins = 3;
      room.step(line('done,0;'));
      expect(paid).toBe(times);
    }
  });
});
