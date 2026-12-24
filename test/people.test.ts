import { expect, it } from 'vitest';
import { fightTune, menuTune, stingTune } from '../src/client/score.ts';
import { RATE, mixdown } from '../src/client/synth.ts';
import { act, newProfile, readProfile, reward, xpFor } from '../src/sim/items.ts';
import { BOT_NAMES, ICONS, TITLES, botPerson, cleanBadge, titleOf } from '../src/sim/people.ts';
import { SQUAD_SIZE } from '../src/sim/config.ts';
import type { ServerMsg } from '../src/sim/protocol.ts';
import { Room, cleanName, type Player } from '../src/sim/room.ts';

it('gives every bot a fixed, believable person', () => {
  expect(new Set(BOT_NAMES).size).toBe(BOT_NAMES.length); expect(BOT_NAMES.filter((n) => cleanName(n) !== n)).toEqual([]);
  for (const n of BOT_NAMES) {
    const p = botPerson(n); expect(botPerson(n)).toEqual(p); expect(p.level).toBeGreaterThan(0); expect(ICONS[p.badge[0]].level).toBeLessThanOrEqual(p.level);
    expect(p.won).toBeLessThanOrEqual(p.played); expect(p.best).toBeLessThanOrEqual(p.ko);
  }
});
it('opens badges with levels and refuses bad ones', () => {
  const p = newProfile(), locked = ICONS.findIndex((q) => q.level === 10); expect(act(p, { a: 'badge', badge: [1, 2] }, Math.random, 1)).toEqual({}); expect(p.badge).toEqual([1, 2]);
  expect(act(p, { a: 'badge', badge: [locked, 0] }, Math.random, 1).error).toBeTruthy(); p.xp = xpFor(10); expect(act(p, { a: 'badge', badge: [locked, 0] }, Math.random, 1)).toEqual({});
  for (const v of [null, 'x', [99, -1], [NaN, 1.5], {}]) expect(cleanBadge(v)).toEqual([0, 0]);
  TITLES.forEach((q, i) => { expect(titleOf(q.level)).toBe(i); });
});
it('keeps a record of matches and survives a round trip', () => {
  const p = newProfile(); for (const won of [true, true, false]) reward(p, { ko: won ? 9 : 2, out: 3, goals: 1, rounds: 6, won }, Math.random);
  expect(p).toMatchObject({ played: 3, won: 2, ko: 20, out: 9, goals: 3, best: 9, row: 0, bestRow: 2 }); expect(p.recent[0].slice(0, 4)).toEqual([0, 2, 3, 1]); expect(readProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
  expect(readProfile({ xp: 500, played: 4, won: 2 })).toMatchObject({ played: 4, won: 2, ko: 0, recent: [], badge: [0, 0] });
});
it('shows everybody in a match the same people, and never a badge a guest has not earned', () => {
  const r = new Room('AAAAA'), got: ServerMsg[] = [], a = r.join('Kira', 'token-A', (m) => got.push(m), null, { badge: [12, 3] }) as Player;
  r.handle(a, { t: 'start' }); const go = got.findLast((m) => m.t === 'go') as Extract<ServerMsg, { t: 'go' }>;
  expect(go.people.length).toBe(SQUAD_SIZE * 2); expect(go.people[a.seat]).toMatchObject({ badge: [0, 3], level: 0 }); expect(go.people.filter((p) => p.level > 0).length).toBe(SQUAD_SIZE * 2 - 1); expect(go.names.filter((n) => n === 'Kira').length).toBe(1);
});
it('makes music without clicks, clipping or gaps', () => {
  const layers = (['base', 'drums', 'hook'] as const).map(fightTune); expect(new Set(layers.map((q) => q.len)).size).toBe(1);
  for (const q of [menuTune(), ...layers, stingTune('levelup')]) {
    const [l, r] = mixdown(q); let peak = 0, sum = 0; for (const c of [l, r]) for (const v of c) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    expect(peak).toBeGreaterThan(0.3); expect(peak).toBeLessThanOrEqual(0.901); expect(Number.isFinite(sum)).toBe(true); if (q.loop) { expect(l.length).toBe(Math.round(q.len * RATE)); expect(Math.abs(l[0] - l[l.length - 1])).toBeLessThan(0.1); }
  }
}, 30000);
