import { describe, expect, it } from 'vitest';
import { Sight } from '../src/client/sight.ts';
import { CELL, MAPS, WALL } from '../src/sim/map.ts';

describe('sight over the houses', () => {
  it('never hides a place seen through a gap of more than half a metre', () => {
    for (const m of MAPS) {
      const s = new Sight(m, 12), open: number[] = []; for (let k = 0; k < m.w * m.h; k++) if (m.heights[k] < WALL) open.push(k);
      const at = (n: number) => { const k = open[(n * 7919) % open.length]; return [((k % m.w) + 0.5) * CELL, m.heights[k] + 1.6, (Math.floor(k / m.w) + 0.5) * CELL]; };
      let hidden = 0; for (let a = 0; a < 12; a++) { const [x, y, z] = at(a + 1); s.from(x, y, z); for (let b = 0; b < 150; b++) { const [u, v, w] = at(b * 3 + 50), sees = s.sees(u - 0.1, w - 0.1, u + 0.1, w + 0.1, v); if (!sees) hidden++; const d = Math.hypot(u - x, w - z) || 1, px = (-(w - z) / d) * 0.3, pz = ((u - x) / d) * 0.3; if ([0, 1, -1].every((k) => m.canSee(x + px * k, y, z + pz * k, u + px * k, v, w + pz * k))) expect(sees, `${m.id} ${x},${z} to ${u},${w}`).toBe(true); } }
      expect(hidden).toBeGreaterThan(200);
    }
  });
  it('shows a tower behind a house, but not a crate', () => {
    const m = MAPS[0], s = new Sight(m, 60); let found = false;
    for (let k = 0; k < m.w * m.h && !found; k++) { if (m.heights[k]) continue; const x = ((k % m.w) + 0.5) * CELL, z = (Math.floor(k / m.w) + 0.5) * CELL; s.from(x, 1.6, z); for (let q = 0; q < m.w * m.h; q += 7) { const u = ((q % m.w) + 0.5) * CELL, w = (Math.floor(q / m.w) + 0.5) * CELL; if (!s.sees(u, w, u, w, 1) && s.sees(u, w, u, w, 60)) { found = true; break; } } }
    expect(found).toBe(true);
  });
});
