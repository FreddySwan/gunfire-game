import { expect, it } from 'vitest';
import { Steady, nextSeat } from '../src/client/spectate.ts';

/** Position of a runner at 6 m/s as updates bring it: rounded, 30 times a second, a straight line in between. */
const T = 1 / 30, r2 = (v: number) => Math.round(v * 100) / 100, way = (t: number) => 6.037 * t;
const shown = (t: number) => { const n = Math.floor(t / T), k = t / T - n, a = r2(way(n * T)), b = r2(way((n + 1) * T)); return a + (b - a) * k; };
const shake = (p: number[]) => Math.sqrt(p.slice(2).reduce((s, v, i) => s + (v - 2 * p[i + 1] + p[i]) ** 2, 0) / (p.length - 2));

it('takes the shaking out of rounded updates without falling behind much', () => {
  const s = new Steady(), raw: number[] = [], out: number[] = []; let t = 0;
  for (let i = 0; i < 600; i++) { t += 1 / 60; const row = [3, shown(t), 0, 0, 0, 0]; raw.push(row[1]); s.follow(row, 1 / 60); if (i > 60) out.push(row[1]); }
  expect(shake(out)).toBeLessThan(shake(raw) / 6);
  expect(way(t) - out[out.length - 1]).toBeLessThan(0.6);
});
it('turns the short way past a full circle', () => {
  const s = new Steady(); s.follow([1, 0, 0, 0, 3.1, 0], 1 / 60); let last = 3.1;
  for (let i = 0; i < 90; i++) { const row = [1, 0, 0, 0, -3.1, 0]; s.follow(row, 1 / 60); expect(Math.abs(row[4] - last)).toBeLessThan(0.05); last = row[4]; }
  expect(last).toBeCloseTo(2 * Math.PI - 3.1, 2);
});
it('cuts to another player and after a leap', () => {
  const s = new Steady(), at = (id: number, x: number) => { const row = [id, x, 0, 0, 0, 0]; return [s.follow(row, 1 / 60), row[1]]; };
  expect(at(1, 5)).toEqual([true, 5]); expect(at(1, 5.1)[0]).toBe(false); expect(at(2, 6)).toEqual([true, 6]); expect(at(2, 30)).toEqual([true, 30]);
});
it('goes around the squad both ways and skips whoever is out', () => {
  const out = new Set([7, 9]), ok = (i: number) => !out.has(i);
  expect(nextSeat(6, 1, 6, 6, ok)).toBe(8); expect(nextSeat(8, 1, 6, 6, ok)).toBe(10); expect(nextSeat(11, 1, 6, 6, ok)).toBe(6);
  expect(nextSeat(6, -1, 6, 6, ok)).toBe(11); expect(nextSeat(10, -1, 6, 6, ok)).toBe(8);
  expect(nextSeat(-1, 1, 0, 6, ok)).toBe(0); expect(nextSeat(-1, -1, 0, 6, ok)).toBe(5);
  expect(nextSeat(8, 1, 6, 6, (i) => i === 8)).toBe(8); expect(nextSeat(8, 1, 6, 6, () => false)).toBe(-1);
});
