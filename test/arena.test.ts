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
