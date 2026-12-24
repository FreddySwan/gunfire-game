import { expect, it } from 'vitest';
import { crude } from '../src/client/crude.ts';
import { startRoom } from '../src/client/soloroom.ts';
import { GameMap, MAPS, type MapDef } from '../src/sim/map.ts';
import { nobody } from '../src/sim/people.ts';
import { NO_GEAR } from '../src/sim/items.ts';
import type { ServerMsg } from '../src/sim/protocol.ts';

/** A flat square of n by n little squares. */
function sheet(n: number) {
  const position: number[] = [], index: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) position.push(i / n, 0, j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const c = (n + 1) ** 2, normal = new Int8Array(c * 4); for (let i = 0; i < c; i++) normal[i * 4 + 1] = 127;
  return { position: new Float32Array(position), normal, uv: new Float32Array(c * 2), mat: new Uint8Array(c * 4), tint: new Uint8Array(c * 4), index: new Uint16Array(index) };
}
it('makes rough copies that stay about as large as the model', () => {
  const s = sheet(40), q = crude(s, 200), xs = [...q.position].filter((_, i) => i % 3 === 0), n = q.position.length / 3;
  expect(q.index.length / 3).toBeLessThanOrEqual(200); expect(q.index.length).toBeGreaterThan(0); expect(Math.max(...q.index)).toBeLessThan(n);
  for (const a of [q.normal, q.mat, q.tint]) expect(a.length).toBe(n * 4); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.85); expect(crude(s, 1e6)).toBe(s);
});
it('starts a game against bots whose messages can go to another thread', () => {
  const got: ServerMsg[] = [], [room] = startRoom({ name: 'Ann', squad: 1, level: 1, map: 0, look: [0, 0, 0, 0], gear: NO_GEAR, person: nobody() }, (m) => got.push(structuredClone(m)), () => {});
  for (let i = 0; i < 5; i++) room.tick(); expect(got.some((m) => m.t === 'go')).toBe(true); expect(got.filter((m) => m.t === 'snap').length).toBe(5);
});
it('remembers ways without growing forever', () => {
  const m = new GameMap((MAPS[0] as unknown as { def: MapDef }).def), all = m.openCells(0, 0, 1e4, 1e4), size = () => (m as unknown as { fields: Map<number, unknown> }).fields.size; const p = m.points[0].cell; m.distanceField(p);
  for (const c of all.slice(0, 400)) m.distanceField(c); expect(size()).toBeLessThanOrEqual(251); const f = m.distanceField(p); expect(f[p]).toBe(0);
});
