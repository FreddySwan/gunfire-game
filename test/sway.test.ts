import { expect, it } from 'vitest';
import { trail } from '../src/client/rig.ts';
import { Kick, Sway } from '../src/client/sway.ts';

const still = { yaw: 0, pitch: 0, pace: 0, ground: true, up: 0 };
/** Largest change of speed between two frames, which the eye sees as a jerk. */
const jerk = (v: number[]) => Math.max(...v.slice(2).map((q, i) => Math.abs(q - 2 * v[i + 1] + v[i])));

it('trails a turn smoothly although touch events arrive unevenly', () => {
  const s = new Sway(), seen: number[] = []; let yaw = 0;
  for (let i = 0; i < 120; i++) { yaw += [1, 0, 2, 1, 1, 0, 2][i % 7] * 0.02; s.update({ ...still, yaw }, 1 / 60); seen.push(s.turn); }
  expect(seen.at(-1)).toBeGreaterThan(0.2);
  expect(jerk(seen)).toBeLessThan(0.06);
});
it('does not swing when the view passes half a turn', () => {
  const s = new Sway(); s.update({ ...still, yaw: 3.14 }, 1 / 60); s.update({ ...still, yaw: -3.14 }, 1 / 60);
  expect(Math.abs(s.turn)).toBeLessThan(0.02);
});
it('steps, stops and jumps without a sudden change', () => {
  const s = new Sway(), y: number[] = [];
  for (let i = 0; i < 180; i++) { const air = i > 60 && i < 100; s.update({ ...still, pace: i < 140 ? 1 : 0, ground: !air, up: air ? 6.9 - (i - 60) * 0.3 : 0 }, 1 / 60); y.push(s.stepY * 14 - s.lift * 4.5); }
  expect(jerk(y)).toBeLessThan(2.5);
});
it('kicks to about the same height at any frame rate and stays bounded in long bursts', () => {
  const top = (fps: number) => { const k = new Kick(); k.shot(); let m = 0; for (let i = 0; i < fps; i++) m = Math.max(m, k.update(1 / fps)); return [m, k.v]; };
  for (const fps of [30, 60, 120]) { const [m, end] = top(fps); expect(m).toBeGreaterThan(0.6); expect(m).toBeLessThan(0.85); expect(end).toBeLessThan(0.01); }
  const k = new Kick(); let m = 0; for (let i = 0; i < 240; i++) { if (i % 5 === 0) k.shot(); m = Math.max(m, k.update(1 / 60)); }
  expect(m).toBeLessThan(1.5);
});
it('follows at an even distance when frames are uneven', () => {
  let x = 0, c = 0; const lag: number[] = [];
  for (let i = 0; i < 90; i++) { const dt = [0.014, 0.019, 0.0167, 0.024, 0.012][i % 5], was = x; x += 5.4 * dt; c = trail(c, was, x, 20, dt); lag.push(x - c); }
  expect(Math.max(...lag.slice(60)) - Math.min(...lag.slice(60))).toBeLessThan(0.002);
});
