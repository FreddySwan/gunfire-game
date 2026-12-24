import { describe, expect, it } from 'vitest';
import { MATCH_TIME, SCORE_GOAL } from '../src/sim/config.ts';
import { MAPS, WALL } from '../src/sim/map.ts';
import { World } from '../src/sim/world.ts';

function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

describe.each(MAPS.map((m) => [m.name, m] as const))('%s', (_, map) => {
  it('plays a full match between bots that is close enough to be fun', () => {
    const w = new World([...'abcdefghijklmnop'], 1, rng(11), map), taken = map.points.map(() => 0); let n = 0, deployed = 0, elite = 0;
    while (w.phase !== 'done' && n++ < 30 * (MATCH_TIME + 120)) {
      w.step(); for (const e of w.events) { if (e.e === 'take') taken[e.k as number]++; if (e.e === 'spawn') { if ((e.at as number) >= 0) deployed++; if (w.fighters[e.i as number].cls > 4) elite++; } } w.events = [];
      for (const f of w.fighters) if (f.alive) { const h = w.map.heights[map.cellAt(f.x, f.z)]; if (!Number.isFinite(f.y) || h === WALL || f.y < h - 0.4) throw new Error(`inside a block at ${f.x},${f.z}`); }
    }
    console.log(map.name, { score: w.score, minutes: +(n / 1800).toFixed(1), taken, deployed, elite, why: w.reason });
    expect(w.phase).toBe('done'); expect(Math.max(...w.score)).toBeLessThanOrEqual(SCORE_GOAL); expect(Math.min(...w.score) / Math.max(...w.score)).toBeGreaterThan(0.4); expect(n / 1800).toBeGreaterThan(4);
    expect(Math.min(...taken)).toBeGreaterThan(0); expect(deployed).toBeGreaterThan(20); expect(elite).toBeGreaterThan(5);
  }, 60_000);
});
