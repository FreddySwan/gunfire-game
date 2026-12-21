import { describe, expect, it } from 'vitest';
import { TICK, WIN_ROUNDS } from '../src/sim/config.ts';
import { CRATE_SPOTS, H, SITES, SPAWNS, W, cellAt, distanceField, heights, openCells, raycast } from '../src/sim/map.ts';
import { World } from '../src/sim/world.ts';

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

describe('map', () => {
  it('connects spawns, sites and crates', () => {
    const f = distanceField(cellAt(...SPAWNS[0][0]));
    for (const p of [...SPAWNS.flat(), ...CRATE_SPOTS]) expect(f[cellAt(...p)]).toBeLessThan(65535);
    for (const s of SITES) for (const c of openCells(s.x0, s.z0, s.x1, s.z1)) expect(f[c]).toBeLessThan(65535);
  });
  it('stops rays at walls and floor', () => {
    expect(raycast(30, 1.5, 4, 0, 0, -1, 90)!.t).toBeCloseTo(2);
    expect(raycast(30, 1.5, 4, 0, -1, 0, 90)!.ny).toBe(1);
  });
});

describe('match', () => {
  it('plays full bot matches with varied endings', () => {
    const reasons: Record<string, number> = {}, roleWins = [0, 0];
    let lucky = 0, hits = 0, rounds = 0, time = 0;
    for (let m = 0; m < 12; m++) {
      const w = new World(names, 1, rng(m + 1));
      let n = 0;
      while (w.phase !== 'done' && n++ < 60 * 30 * 30) {
        w.step();
        for (const e of w.events) {
          if (e.e === 'hit') { hits++; if (e.l) lucky++; }
          if (e.e === 'over') { rounds++; reasons[e.reason as string] = (reasons[e.reason as string] ?? 0) + 1; roleWins[w.roleOf(e.squad as number)]++; }
        }
        w.events = [];
        for (const f of w.fighters) if (f.alive) {
          expect(Number.isFinite(f.x + f.y + f.z)).toBe(true);
          const h = heights[cellAt(f.x, f.z)];
          if (f.y < h - 0.4) throw new Error(`inside a block at ${f.x},${f.z}`);
        }
      }
      time += n * TICK;
      expect(w.phase).toBe('done');
      expect(Math.max(...w.score)).toBe(WIN_ROUNDS);
    }
    console.log({ reasons, roleWins, luckyShare: lucky / hits, rounds, secPerRound: time / rounds });
    expect(Object.keys(reasons).length).toBeGreaterThan(2);
  });
});

it('prints the map', () => {
  let s = '';
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const h = heights[j * W + i]; s += h === 4 ? '#' : h > 3 ? 'V' : h > 2 ? 'T' : h > 0 ? 'c' : '.'; } s += '\n'; }
  console.log(s);
});
