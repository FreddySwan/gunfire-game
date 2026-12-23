import { expect, it } from 'vitest';
import { CASES, CASE_PRICE, ITEMS, RANKS, act, caseItems, drawFrom, gearOf, itemAt, levelOf, newProfile, readProfile, reward, sellPrice, shopOf, slotOf, xpFor } from '../src/sim/items.ts';
import { MASTERY_MAX, masteryOf, missionsOf, noClasses } from '../src/sim/progress.ts';

const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

it('has unique items and every rank in every case', () => {
  expect(new Set(ITEMS.map((q) => q.id)).size).toBe(ITEMS.length);
  for (const q of ITEMS) if (q.kind === 'gun') expect(q.gun, q.id).toBeGreaterThanOrEqual(0);
  CASES.forEach((_, c) => RANKS.forEach((_, r) => expect(caseItems(c).some((q) => q.rank === r), `case ${c} rank ${r}`).toBe(true)));
});
it('opens cases at the odds shown to players', () => {
  const n = RANKS.map(() => 0), rand = seeded(5); for (let i = 0; i < 40000; i++) n[drawFrom(i % 3, rand).rank]++;
  RANKS.forEach((r, i) => expect((n[i] / 40000) * 100).toBeCloseTo(r.odds, -0.3));
});
it('buys, opens, wears and sells without creating coins', () => {
  const p = newProfile(), rand = seeded(1), coins = p.coins;
  expect(act(p, { a: 'case', c: 1 }, rand, 1)).toEqual({}); expect(p.coins).toBe(coins - CASE_PRICE); expect(act(p, { a: 'case', c: 1 }, rand, 1).error).toBeTruthy();
  const got = act(p, { a: 'open', c: 1 }, rand, 1).got!; expect(p.cases[1]).toBe(0); expect(act(p, { a: 'open', c: 1 }, rand, 1).error).toBeTruthy();
  act(p, { a: 'wear', id: got }, rand, 1); expect(ITEMS[gearOf(p)[slotOf(itemAt(got)!)] - 1].id).toBe(got);
  act(p, { a: 'sell', id: got }, rand, 1); expect(p.coins).toBe(sellPrice(itemAt(got)!)); expect(gearOf(p).every((g) => !g)).toBe(true);
  expect(act(p, { a: 'sell', id: got }, rand, 1).error).toBeTruthy(); expect(act(p, { a: 'wear', id: got }, rand, 1).error).toBeTruthy();
  for (const m of [{ a: 'open', c: 0.5 }, { a: 'open', c: '__proto__' }, { a: 'wear', id: '__proto__' }, { a: 'nope', id: got }, { a: 'buy', id: 'x' }]) expect(act(p, m as never, rand, 1).error, JSON.stringify(m)).toBeTruthy();
});
it('sells only what is in the shop today', () => {
  const p = newProfile(); p.coins = 9999; const shop = shopOf(100), other = ITEMS.find((q) => !shop.includes(q))!;
  expect(new Set(shop).size).toBe(6); expect(shopOf(100)).toEqual(shop); expect(shopOf(101)).not.toEqual(shop);
  expect(act(p, { a: 'buy', id: shop[0].id }, Math.random, 100).got).toBe(shop[0].id); expect(act(p, { a: 'buy', id: other.id }, Math.random, 100).error).toBeTruthy();
});
it('rewards matches and gives a case per level', () => {
  const p = newProfile(), rand = seeded(3); let cases = 1, items = 0;
  for (let i = 0; i < 60; i++) { const r = reward(p, { ko: 6, goals: 1, rounds: 8, won: i % 2 === 0 }, rand); cases += r.bonus.length + (r.case === undefined ? 0 : 1); items += (r.item ? 1 : 0) + r.earned.length; }
  expect(p.cases.reduce((a, b) => a + b)).toBe(cases); expect(Object.values(p.items).reduce((a, b) => a + b, 0)).toBe(items);
  expect(items).toBeGreaterThan(8); expect(levelOf(p.xp)).toBeGreaterThan(8); expect(levelOf(xpFor(7))).toBe(7); expect(levelOf(xpFor(7) - 1)).toBe(6);
});
it('survives damaged or old stored profiles', () => {
  expect(readProfile({})).toEqual(newProfile());
  const p = readProfile({ xp: 5, coins: -3, cases: [1], items: { gone: 2, 'hat-crown': 1 }, gear: ['hat-crown', 'hat-crown', 'gone'] });
  expect(p).toMatchObject({ xp: 5, coins: 0, cases: [1, 0, 0], items: { 'hat-crown': 1 } }); expect(p.gear.slice(0, 3)).toEqual(['hat-crown', null, null]);
});
it('pays out missions once, and class skins with mastery only', () => {
  const p = newProfile(), rand = seeded(8), cls = (n: number) => noClasses().map((q, i) => (i === n ? [8, 6, 1] : q)); let done = 0;
  for (let i = 0; i < 40; i++) { const r = reward(p, { ko: 6, goals: 1, rounds: 8, won: true, cls: cls(2) }, rand); done += r.missions.filter((s) => s.done).length; }
  expect(done).toBeLessThanOrEqual(3); expect(masteryOf(p.mastery[2])).toBe(MASTERY_MAX); expect(p.mastery[0]).toBe(0);
  for (const q of ITEMS) if (q.earn) expect(!!p.items[q.id], q.id).toBe(q.earn.cls === 2);
  const own = ITEMS.find((q) => q.earn?.cls === 2)!; expect(act(p, { a: 'sell', id: own.id }, rand, 1).error).toBeTruthy(); expect(p.items[own.id]).toBe(1);
  for (let d = 0; d < 300; d++) { expect(shopOf(d).some((q) => q.earn)).toBe(false); expect(missionsOf(d)).toHaveLength(3); }
  expect(new Set(Array.from({ length: 60 }, (_, d) => JSON.stringify(missionsOf(d)))).size).toBeGreaterThan(20);
  expect(readProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
});
