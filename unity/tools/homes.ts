// What makes the houses of each map look like the place they stand in: roofs of tiles, snow or mud, chimneys, battlements, beams, ladders, bare bricks and
// machines on flat roofs. Only the Unity game has it. Nothing here stops anybody: all of it hangs on a wall or lies on a roof.
import * as THREE from 'three';
import { CELL } from '../../src/sim/map.ts';
import { rnd, type Ask, type Bay, type Face, type Fit, type House, type Style, type Thing } from '../../src/client/town.ts';
import type { Grid, Look, P3, Soup } from '../../src/client/soup.ts';
import { LEAVES, lump, put } from './fields.ts';
import { named, type Tone } from './parts.ts';

/** A desert village, tiled houses on the steppe, houses under snow, or a factory town. */
type Manner = 'mud' | 'tiles' | 'snow' | 'works';
const MANNERS: Record<string, Manner> = { dunes: 'mud', fair: 'mud', bazaar: 'mud', steppe: 'tiles', frost: 'snow', peak: 'snow', glacier: 'snow', yule: 'snow', harbour: 'works', brine: 'works', valley: 'works' };
const T = (s: string, size: number, c: P3, metal = 0): Look => ({ s, size, c, metal });
const TILES = [T('worn_corrugated_iron', 1.1, [2, 0.86, 0.46]), T('worn_corrugated_iron', 1.1, [1.75, 0.72, 0.42]), T('worn_corrugated_iron', 1.1, [2.15, 1.02, 0.56])], TIMBER = T('weathered_planks', 1.6, [0.62, 0.5, 0.4]), RAFTER = T('brown_planks_09', 1.4, [0.42, 0.34, 0.28]), BRICK = T('mixed_brick_wall', 1.8, [1.25, 1.1, 1]), CLAY = T('sandstone_blocks_05', 1.5, [0.95, 0.72, 0.5]);
const SNOW = T('snow_02', 2.4, [1.2, 1.22, 1.26]), SHEET = T('worn_corrugated_iron', 1.8, [0.9, 0.92, 0.95], 0.15), POLE = T('straw', 1.1, [0.55, 0.42, 0.3]), IRON = T('rust_coarse_01', 1.2, [0.55, 0.52, 0.5], 0.35), DARK: Look = { s: 'plain', c: [0.03, 0.028, 0.026] }, ICE: Look = { s: 'plain', c: [0.75, 0.86, 0.95], metal: 0.2 }, GREY: Look = { s: 'plain', c: [0.5, 0.52, 0.52], metal: 0.2 };
const RUGS: P3[] = [[1.5, 0.35, 0.25], [1.4, 0.7, 0.3], [0.4, 0.65, 0.8], [1.2, 0.95, 0.65], [0.95, 0.28, 0.34]];
/** How far a roof hangs over, and how steep it is. */
const OVER = 0.42, STEEP: Record<Manner, number> = { tiles: 0.5, snow: 0.62, mud: 0, works: 0 };

const pitched = (m: Manner, h: House) => h.top > 3.7 && (m === 'tiles' || m === 'snow') && (h.kind === 'house' || h.kind === 'hall') && Math.min(h.w, h.h) >= 2 && Math.min(h.w, h.h) <= 9;
const rise = (m: Manner, h: House) => { const half = Math.min(h.w, h.h) * CELL / 2 + OVER; return h.kind === 'hall' ? Math.min(2.4, half * 0.36) : Math.min(3.2, half * STEEP[m]); };
/** How much higher a house got, for whatever flies. */
export const crest = (id: string, h: House) => (pitched(MANNERS[id], h) ? +(rise(MANNERS[id], h) * 0.7).toFixed(2) : 0);

/** Cuts large houses into a main part, a lower wing and a terrace, so that not every house is one block. */
export function shaped(id: string, houses: House[], whole: (h: House) => boolean): House[] {
  return houses.flatMap((h) => {
    const long = Math.max(h.w, h.h), thin = Math.min(h.w, h.h); if (h.kind !== 'house' || whole(h) || thin < 4 || long < 5 || rnd(h.x * 3.1 + h.y * 7.7) < 0.15) return [h];
    const r = (k: number) => rnd(h.x * 5.3 + h.y * 11.9 + k * 3.7), wide = h.w >= h.h, a = Math.max(3, Math.round(long * (0.5 + r(1) * 0.15))), flip = r(2) < 0.5, low = r(3) < 0.75 ? Math.max(2, Math.round(thin * 0.55)) : thin, turned = r(4) < 0.5, high = h.top > 6.6 ? h.top : r(5) < 0.6 ? 7.15 + r(6) * 0.4 : h.top;
    // Along the long side, then across it
    const cut = (u: number, l: number, v: number, t: number, top: number, n: number): House => { const u0 = flip ? long - u - l : u, v0 = turned ? thin - v - t : v; return { ...h, x: h.x + (wide ? u0 : v0), y: h.y + (wide ? v0 : u0), w: wide ? l : t, h: wide ? t : l, top, n: h.n + n * 0.31 }; };
    return [cut(0, a, 0, thin, high, 0), cut(a, long - a, 0, low, high > 6.6 ? 4.2 + r(7) * 0.35 : 3.75 + r(7) * 0.1, 1), ...(low < thin ? [cut(a, long - a, low, thin - low, 3.42, 2)] : [])];
  }); void id;
}
/** Colours that doors and windows are painted in. */
const HUES: Record<Manner, P3[]> = { tiles: [[1.75, 1.7, 1.55], [0.5, 0.72, 0.46], [0.42, 0.62, 0.82], [0.85, 0.5, 0.3]], snow: [[1.7, 1.7, 1.65], [0.82, 0.3, 0.22], [0.42, 0.58, 0.55], [0.75, 0.5, 0.32]], mud: [[0.36, 0.68, 0.76], [0.78, 0.46, 0.27], [0.45, 0.68, 0.45], [1.15, 0.9, 0.62]], works: [[1, 1, 1], [0.8, 0.95, 0.85], [0.85, 0.92, 1]] };

export function homes(id: string, style: Style, big: Grid, small: Grid, things: Thing[]) {
  const manner = MANNERS[id];
  const at = (f: Face, u: number, y: number, o: number): P3 => [f.x + f.ux * u + f.nx * o, y, f.z + f.uz * u + f.nz * o];
  const dice = (h: House, k: number) => rnd(h.x * 13.7 + h.y * 5.3 + k * 17.9);

  /** Something flat and ragged that lies on a wall: bricks where the plaster fell off. */
  function scar(to: Soup, f: Face, u: number, y: number, w: number, h: number, look: Look, seed: number) {
    for (const [k, l, o] of [[1.13, { ...style.base, c: (style.base.c ?? [1, 1, 1]).map((v) => v * 0.8) as P3 }, 0.008], [1, look, 0.014]] as [number, Look, number][]) {
      const n = 11, rim = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, r = (0.72 + rnd(seed + i) * 0.45) * k; return [u + Math.cos(a) * w * r, y + Math.sin(a) * h * r]; }), s = f.x * f.ux + f.z * f.uz;
      for (let i = 0; i < n; i++) { const b = rim[i], c = rim[(i + 1) % n], q = [[u, y], b, c]; to.tris(q.flatMap(([a, v]) => at(f, a, v, o)), [0, 1, 2].flatMap(() => [f.nx, 0, f.nz]), q.flatMap(([a, v]) => [s + a, -v]), l, 0.9); }
    }
  }
  /** Bricks and dust at the foot of a wall. */
  function rubble(to: Soup, f: Face, u: number, look: Look, seed: number) {
    put(to, lump(0.62, 0.2, 0.3, ...at(f, u, f.floor, 0.2), seed, 7, 4, 0.14), { ...look, c: look.c!.map((c) => c * 0.75) as P3 });
    for (let k = 0; k < 9; k++) { const s = 0.1 + rnd(seed + k) * 0.13; to.box(at(f, u + (rnd(seed + k + 0.3) - 0.5) * 1.3, f.floor + (k < 5 ? 0 : 0.14), 0.1 + rnd(seed + k + 0.6) * 0.36), s * 1.7, s, s, rnd(seed + k * 3) * 3, look); }
  }
  function ladder(to: Soup, f: Face, u: number, top: number) {
    for (const e of [-0.2, 0.2]) to.bar(at(f, u + e, f.floor, 0.34), at(f, u + e, top + 0.5, 0.1), 0.032, POLE, 5);
    for (let y = 0.35, n = top + 0.4 - f.floor; y < n; y += 0.34) { const o = 0.34 - 0.24 * (y / (n + 0.1)); to.bar(at(f, u - 0.24, f.floor + y, o), at(f, u + 0.24, f.floor + y, o), 0.022, POLE, 4); }
  }
  function ivy(to: Soup, f: Face, u: number, high: number, seed: number) {
    const g: Look = { ...LEAVES, c: [0.95, 1.05, 0.7] };
    for (let k = 0; k < 110; k++) {
      const t = rnd(seed + k), wide = 0.75 * (1 - t * 0.55), a = u + (rnd(seed + k + 0.2) - 0.5) * 2 * wide * (0.6 + 0.4 * Math.sin(t * 9 + seed)), y = f.floor + t * high, s = 0.1 + rnd(seed + k + 0.4) * 0.13, w = rnd(seed + k + 0.6) * 6.283, o = 0.03 + rnd(seed + k + 0.8) * 0.09;
      const p = [0, 2.1, 4.2].map((q) => [a + Math.cos(w + q) * s, y + Math.sin(w + q) * s]); to.tris(p.flatMap(([c, v], i) => at(f, c, v, o + (i ? 0 : 0.05))), [0, 1, 2].flatMap(() => [f.nx, 0.35, f.nz]), p.flatMap(([c, v]) => [c, v]), g, 0.75 + 0.25 * rnd(k));
    }
  }

  // --- Windows and doors from scans ----------------------------------------------------------------
  const thing = (name: string, f: Face, u: number, y: number, o: number, size: P3, tone: Tone = {}, turn = 0) => { const p = at(f, u, y, o); things.push({ model: named(name, tone), x: p[0], y: p[1], z: p[2], turn: f.turn + turn, size, big: true } as Thing); };
  const hue = (q: House) => HUES[manner][Math.floor(dice(q, 71) * HUES[manner].length)];
  function fit(q: House, f: Face, ask: Ask): Fit | null {
    const c = hue(q), y0 = f.floor, up = ask.what === 'upper', tin = q.wall.s === 'worn_corrugated_iron' || q.wall.s === 'rusty_painted_metal', D = small.at(f.x, f.z), B = big.at(f.x, f.z), door = { ...style.paints[0] } as never; void door;
    if (ask.what === 'door') {
      if (manner === 'works' || tin) { thing('steel', f, 0, y0, 0, [1, 1, 1], { c: manner === 'works' ? c : [0.75, 0.8, 0.85], dirt: 0.25 }); return { half: 0.55, v0: y0 + 0.01, v1: y0 + 2.25, deep: 0.2 }; }
      if (manner === 'mud') { thing('leaf', f, 0, y0, 0, [1.05, 1, 1], { c: c.map((v) => v * 0.85) as P3, dirt: 0.3 }); return { half: 0.5, v0: y0 + 0.01, v1: y0 + 2.2, deep: 0.2 }; }
      thing('door', f, 0, y0, 0, [1.05, 1, 1], { c, dirt: 0.2 }); return { half: 0.58, v0: y0 + 0.01, v1: y0 + 2.5, deep: 0.2 };
    }
    if (ask.free) {
      // A balcony where the wall would stay bare
      if (!up || ask.n < 3 || ask.i === 0 || ask.i === ask.n - 1 || manner === 'works' || f.blocked || rnd(q.n * 6.1 + f.nx * 3 + f.nz * 7) > 0.6 || ask.i !== 1 + Math.floor(rnd(q.n * 2.7 + f.nx) * (ask.n - 2))) return null;
      balcony(D, B, f); thing('leaf', f, 0, 3.62, 0, [1.05, 1, 1], { c, dirt: 0.1 }); return { half: 0.5, v0: 3.63, v1: 5.82, deep: 0.2 };
    }
    const tone: Tone = { c, lit: ask.lit, dirt: 0.15 }, big_ = manner === 'works' || q.kind === 'hall';
    if (big_) { const arch = dice(q, 72) < 0.35 && !tin, y = up ? 4.3 : y0 + 0.98; thing(arch ? 'arch' : 'panes', f, 0, y, 0, [1.05, 1, 1], tone); return { half: arch ? 0.62 : 0.66, v0: y + 0.13, v1: y + (arch ? 1.32 : 1.62), deep: 0.2 }; }
    if (manner === 'mud') {
      const y = up ? 4.25 : y0 + 0.95; thing('plain', f, 0, y, 0, [1.25, 1, 1], tone);
      if (dice(q, 73) < 0.6) for (const e of [-1, 1]) { D.box(at(f, e * 0.76, y + 0.08, 0.035), 0.46, 1.54, 0.04, f.turn, { s: 'brown_planks_09', size: 0.7, c: c.map((v) => v * 1.1) as P3 }, { open: 'b', dirt: 0.3 }); for (const v of [0.25, 1.3]) D.box(at(f, e * 0.76, y + v, 0.06), 0.42, 0.05, 0.02, f.turn, IRON, { open: 'bd' }); }
      return { half: 0.48, v0: y + 0.08, v1: y + 1.6, deep: 0.22 };
    }
    // An enclosed bay that hangs from the upper floor
    if (up && ask.i > 0 && ask.i < ask.n - 1 && rnd(f.x * 1.9 + f.z * 4.3 + q.n) < 0.22) { oriel(B, f, q); thing('sash', f, 0, 4.12, 0.62, [1.2, 0.95, 1], tone); return { half: 0.6, v0: 4.3, v1: 5.9, deep: 0.05 }; }
    const y = up ? 4.12 : y0 + 0.78; thing('sash', f, 0, y, 0, [1.3, 1, 1], tone); return { half: 0.55, v0: y + 0.2, v1: y + 1.78, deep: 0.2 };
  }
  function balcony(D: Soup, B: Soup, f: Face) {
    const wood: Look = manner === 'mud' ? { ...POLE, c: [0.8, 0.6, 0.42] } : TIMBER, y = 3.5; B.box(at(f, 0, y, 0.52), 2.1, 0.13, 1.05, f.turn, { ...RAFTER, c: [0.75, 0.62, 0.5] }, { open: 'b' });
    for (const u of [-0.95, 0, 0.95]) { B.box(at(f, u, y - 0.16, 0.5), 0.12, 0.16, 1, f.turn, wood, { open: 'b' }); D.bar(at(f, u, y - 0.75, 0.04), at(f, u, y - 0.1, 0.8), 0.05, wood, 5); }
    for (const u of [-0.99, 0.99]) { B.box(at(f, u, y + 0.13, 0.97), 0.1, 1.02, 0.1, f.turn, wood); B.box(at(f, u, y + 1.02, 0.5), 0.09, 0.08, 1, f.turn, wood); for (let k = 0; k < 5; k++) D.box(at(f, u, y + 0.13, 0.15 + k * 0.17), 0.04, 0.9, 0.04, f.turn, wood, { open: 'ud' }); }
    B.box(at(f, 0, y + 1.02, 0.97), 2.04, 0.08, 0.11, f.turn, wood); B.box(at(f, 0, y + 0.2, 0.97), 1.9, 0.06, 0.05, f.turn, wood); for (let k = 0; k < 11; k++) D.box(at(f, -0.85 + k * 0.17, y + 0.2, 0.97), 0.045, 0.84, 0.045, f.turn, wood, { open: 'ud' });
  }
  function oriel(B: Soup, f: Face, q: House) {
    const wall: Look = manner === 'snow' ? { ...T('weathered_planks', 2.2, [1.7, 1.4, 1.1]) } : { ...q.wall, c: (q.wall.c ?? [1, 1, 1]).map((v) => v * 1.06) as P3 }, y = 3.55, d = 0.62;
    B.box(at(f, 0, y, d / 2), 1.86, 0.78, d, f.turn, wall, { open: 'b' }); B.box(at(f, 0, y + 2.28, d / 2), 1.86, 0.32, d, f.turn, wall, { open: 'b' }); for (const e of [-1, 1]) B.box(at(f, e * 0.73, y + 0.78, d / 2), 0.4, 1.5, d, f.turn, wall, { open: 'bud' }); B.box(at(f, 0, y + 0.78, 0.2), 1.1, 1.5, 0.04, f.turn, DARK, { open: 'budlr' });
    B.box(at(f, 0, y - 0.1, d / 2 + 0.02), 1.98, 0.12, d + 0.1, f.turn, TIMBER, { open: 'b' }); for (const e of [-0.7, 0.7]) B.bar(at(f, e, y - 0.7, 0.03), at(f, e, y - 0.08, d - 0.08), 0.06, TIMBER, 5);
    const P = (u: number, h: number, o: number) => at(f, u, h, o), t = y + 2.6, L = manner === 'snow' ? SNOW : TILES[Math.floor(dice(q, 1) * 3)]; B.quad([P(-1.05, t, d + 0.16), P(1.05, t, d + 0.16), P(0.95, t + 0.42, 0), P(-0.95, t + 0.42, 0)], [f.nx * 0.45, 0.88, f.nz * 0.45], [[-1, 0], [1, 0], [1, -0.9], [-1, -0.9]], L); B.quad([P(1.05, t, d + 0.16), P(-1.05, t, d + 0.16), P(-0.95, t, 0), P(0.95, t, 0)], [0, -1, 0], [[0, 0], [2, 0], [2, 0.7], [0, 0.7]], RAFTER, [0.6, 0.6, 0.6, 0.6]);
  }
  /** A small round tower on a corner, that begins above everybody's heads. */
  function turret(q: House) {
    const e = dice(q, 81) < 0.5 ? 0 : 1, g = dice(q, 82) < 0.5 ? 0 : 1, x = (q.x + e * q.w) * CELL, z = (q.y + g * q.h) * CELL, B = big.at((q.x + q.w / 2) * CELL, (q.y + q.h / 2) * CELL), R = 0.95, y = 2.75, top = q.top + 0.7, look = { ...q.wall };
    put(B, new THREE.CylinderGeometry(R, 0.25, 0.95, 18, 1, true).translate(x, y - 0.02, z), look, (h) => 0.6 + 0.4 * (h - y + 0.5)); put(B, new THREE.CylinderGeometry(R, R, top - y - 0.4, 18, 1, true).translate(x, (top + y + 0.4) / 2 + 0.03, z), look); for (const h of [y + 0.42, top - 0.25]) put(B, new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.14, 18).translate(x, h, z), style.trim);
    put(B, new THREE.SphereGeometry(R * 1.02, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(x, top, z), { ...look, c: (look.c ?? [1, 1, 1]).map((c) => Math.min(1.6, c * 1.1)) as P3 }); B.bar([x, top + 0.65, z], [x, top + 1.25, z], 0.035, IRON, 5);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + 0.3; B.box([x + Math.cos(a) * (R - 0.02), q.top - 1.25, z + Math.sin(a) * (R - 0.02)], 0.2, 0.75, 0.08, Math.atan2(Math.cos(a), Math.sin(a)), DARK, { open: 'b' }); }
  }

  // --- Sides ---------------------------------------------------------------------------------------
  /** Adds to one side of a house, whose cells hold `bays`. */
  function side(q: House, run: Face[], bays: Bay[]) {
    if (q.kind === 'fence' || q.kind === 'box') return;
    const tin = q.wall.s === 'worn_corrugated_iron' || q.wall.s === 'rusty_painted_metal' || q.wall.s === 'weathered_planks', brick = manner === 'mud' ? CLAY : BRICK, n = run.length, tall = q.top > 6.6;
    run.forEach((f, i) => {
      const B = big.at(f.x, f.z), D = small.at(f.x, f.z), r = rnd(f.x * 5.1 + f.z * 2.3), bare = bays[i] === 'bare' && !f.blocked, w = 1 + (f.left ? 0 : 0.02), low = f.floor;
      const plate = (to: Soup, u: number, y: number, o: number, wide: number, h: number, d: number, look: Look, open = 'b') => to.box(at(f, u, y, o), wide, h, d, f.turn, look, { open, dirt: 0.15 });
      if (manner === 'tiles' && !tin && q.kind === 'house') {
        // Dark timber: across at each floor, upright at the corners and beside the windows above
        plate(B, 0, q.top - 0.42, 0.03, 2 * w, 0.17, 0.09, TIMBER); if (tall) plate(B, 0, 3.44, 0.045, 2 * w, 0.2, 0.12, TIMBER);
        if (i === 0 && !f.left) plate(B, -0.93, low, 0.03, 0.2, q.top - low, 0.1, TIMBER, 'bd'); if (i === n - 1 && !f.right) plate(B, 0.93, low, 0.03, 0.2, q.top - low, 0.1, TIMBER, 'bd');
        if (tall && i > 0 && dice(q, 3) < 0.5) plate(D, -1, 3.6, 0.025, 0.14, q.top - 4, 0.07, TIMBER, 'bdu');
      }
      if (manner === 'tiles' && bare && r < 0.16) ivy(D, f, 0, 1.6 + r * 14, q.n * 7 + i);
      if (manner === 'mud' && !tin) {
        // The lower part is painted against the dust, and beams of the roof stick out
        if (dice(q, 5) < 0.55) { const hue: Look = { ...q.wall, c: ([[1.3, 0.72, 0.36], [1.15, 0.62, 0.42], [0.62, 0.82, 0.92]][Math.floor(dice(q, 6) * 3)]) as P3 }; for (const [a, b] of bays[i] === 'door' ? [[-1, -0.62], [0.62, 1]] : bays[i] === 'gate' ? [] : [[-1, 1]]) if (!f.blocked) { const h = 0.62 + 0.07 * Math.sin(f.x * 3 + f.z); plate(B, (a + b) / 2, low + 0.34, 0.006, b - a, h, 0.012, hue, 'bdlr'); } }
        if (dice(q, 7) < 0.8) for (let k = 0; k < 3; k++) { const u = -0.67 + k * 0.667, y = q.top - 0.42, p = at(f, u, y, 0), e = at(f, u, y + 0.02, 0.26 + rnd(f.x + f.z * 3 + k) * 0.16); D.bar(p, e, 0.055, POLE, 6, 0.85); D.box([e[0], e[1] - 0.045, e[2]], 0.08, 0.09, 0.012, f.turn, { ...POLE, c: [0.8, 0.62, 0.45] }, { open: 'blrud' }); }
        if (bare && r > 0.86) ladder(D, f, 0, q.top);
        else if (r > 0.7 && r < 0.78 && q.top > 4) { const c = RUGS[Math.floor(rnd(r * 991) * RUGS.length)]; for (const [h, k, o] of [[1.5, 1, 0.155], [1.2, 0.55, 0.16], [0.9, 1.25, 0.165]]) plate(D, 0, q.top + 0.18 - 0.75 - h / 2, o, 0.55 * h, h, 0.012, { s: 'hessian_230', size: 0.6, c: c.map((v) => v * k) as P3 }, ''); }
        if (bays[i] === 'door' && dice(q, 9) < 0.7) awning(D, f, RUGS[Math.floor(dice(q, 10) * RUGS.length)]);
      }
      if (manner === 'works') {
        // Pipes and cables under the edge of the roof, and pilasters between the bays
        if (!tin && i > 0 && dice(q, 3) < 0.6) plate(B, -1, low, 0.05, 0.36, q.top - low - 0.1, 0.13, { ...q.wall, c: (q.wall.c ?? [1, 1, 1]).map((c) => c * 0.88) as P3 }, 'bdu');
        if (dice(q, 4) < 0.5) { for (const [y, w2] of [[0.42, 0.05], [0.56, 0.03]]) D.bar(at(f, -1, q.top - y, 0.16), at(f, 1, q.top - y, 0.16), w2, y < 0.5 ? GREY : IRON, 6); plate(D, -0.5, q.top - 0.64, 0.09, 0.05, 0.32, 0.18, IRON); }
        if (bare && r > 0.88) { for (const e of [-0.24, 0.24]) D.bar(at(f, e, low + 1.9, 0.2), at(f, e, q.top + 0.9, 0.2), 0.025, IRON, 5); for (let y = low + 2; y < q.top + 0.2; y += 0.32) D.bar(at(f, -0.24, y, 0.2), at(f, 0.24, y, 0.2), 0.016, IRON, 4); for (let y = low + 3; y < q.top; y += 1.1) for (let k = 0; k < 5; k++) { const a = (k / 5) * 3.14, b = ((k + 1) / 5) * 3.14; D.bar(at(f, -Math.cos(a) * 0.36, y, 0.2 + Math.sin(a) * 0.55), at(f, -Math.cos(b) * 0.36, y, 0.2 + Math.sin(b) * 0.55), 0.014, IRON, 4); } }
      }
      if (manner === 'snow') {
        // Icicles, and snow that slid down to the foot of the wall
        if (pitched(manner, q)) for (let k = 0; k < 5; k++) if (rnd(f.x * 7 + f.z * 3 + k) < 0.7) { const u = -0.9 + k * 0.42 + rnd(k + f.x) * 0.15, l = 0.14 + rnd(f.z + k * 5) * 0.4, y = q.top + 0.1, o = OVER - 0.03; for (const [a, b] of [[-1, 1], [1, 1], [0, -1]].map((c, m, all) => [c, all[(m + 1) % 3]])) { const p = [at(f, u + a[0] * 0.03, y, o + a[1] * 0.025), at(f, u, y - l, o), at(f, u + b[0] * 0.03, y, o + b[1] * 0.025)]; D.tris([...p[0], ...p[1], ...p[2]], [f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz], [0, 0, 0, 1, 1, 0], ICE); D.tris([...p[2], ...p[1], ...p[0]], [f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz], [0, 0, 0, 1, 1, 0], ICE); } }
        if (bare && low < 0.1 && r < 0.55) put(D, lump(1.15, 0.24 + r * 0.3, 0.34, ...at(f, 0, 0, 0.02), i * 3 + q.n, 9, 5, 0.1).applyMatrix4(new THREE.Matrix4()), SNOW);
        if (!tin && q.kind === 'house' && tall) plate(B, 0, 3.42, 0.04, 2 * w, 0.2, 0.1, { ...TIMBER, c: [1, 0.85, 0.7] });
      }
      // Plaster comes off everywhere
      if (bare && !tin && r > 0.2 && r < 0.46) { scar(D, f, (rnd(r * 55) - 0.5) * 0.7, low + 0.9 + rnd(r * 77) * Math.max(0.4, Math.min(2.2, q.top - low - 2.2)), 0.42 + rnd(r * 99) * 0.4, 0.36 + rnd(r * 33) * 0.5, brick, r * 1000); if (r < 0.29 && low < 0.1) rubble(D, f, 0, brick, r * 700); }
    });
    // Mouldings along the edge of flat roofs, and stairs of steel on the front of tall ones
    if (manner === 'works' && !tin) run.forEach((f, i) => { const rich = tall && dice(q, 74) < 0.5; thing(rich ? 'crown' : 'edge', f, 0, q.top - (rich ? 0.62 : 0.2), 0.02, [0.667 + (i === n - 1 && !f.right ? 0.05 : 0), rich ? 1 : 1.2, 1], { c: rich ? (style.trim.c ?? [1, 1, 1]).map((c) => Math.min(2.5, c * 2.2)) as P3 : style.trim.c }); if (tall) thing('belt', f, 0, 3.42, 0.03, [0.667, 1.1, 1], { c: style.trim.c }); });
    if (manner === 'works' && tall && n >= 4 && !run[0].blocked && dice(q, 75) < 0.55) { const f = run[1 + Math.floor(dice(q, 76) * (n - 3))], c: P3 = [0.9, 0.9, 0.9]; thing('landing', f, 1, 2.98, 0, [0.95, 1, 0.9], { c }); thing('rails', f, 1, 3.72, 0, [0.95, 1, 0.9], { c }); thing('rungs', f, 3, 0.7, 1.05, [0.8, 0.62, 1], { c }); }
    if (manner === 'mud') run.forEach((f, i) => battlement(q, f, i, false)); else if (manner === 'works') run.forEach((f) => big.at(f.x, f.z).box(at(f, 0, q.top + 0.14, -0.1), 2, 0.42, 0.22, f.turn, q.wall, { open: 'dlr' }));
  }
  /** Cloth on two poles above a door. */
  function awning(to: Soup, f: Face, c: P3) {
    const y = f.floor + 2.62, n = 6, l = (k: number): Look => ({ s: 'hessian_230', size: 0.7, c: (k % 2 ? c : [1.35, 1.25, 1.05]) as P3 }), P = (u: number, t: number): P3 => at(f, u, y - 0.42 * t - 0.12 * Math.sin(t * 3.14), 0.04 + 1.05 * t);
    for (let k = 0; k < n; k++) for (let m = 0; m < 3; m++) { const a = -0.95 + (k / n) * 1.9, b = a + 1.9 / n, s = m / 3, t = (m + 1) / 3, q = [P(a, t), P(b, t), P(b, s), P(a, s)], st: [number, number][] = [[a, t], [b, t], [b, s], [a, s]]; to.quad(q, [f.nx * 0.4, 0.9, f.nz * 0.4], st, l(k)); to.quad([...q].reverse(), [0, -1, 0], [...st].reverse(), l(k), [0.55, 0.55, 0.55, 0.55]); }
    for (const e of [-0.93, 0.93]) to.bar(at(f, e, y - 0.42, 1.08), at(f, e, y - 0.95, 0.03), 0.02, POLE, 5);
  }
  /** Teeth along the edge of a flat roof, or an uneven edge of mud. */
  function battlement(q: House, f: Face, i: number, whole: boolean) {
    const to = big.at(f.x, f.z), look: Look = { ...q.wall }, y = q.top + (whole ? 0 : 0.14), teeth = dice(q, 11) < 0.55, s = f.x * 3.7 + f.z * 1.9;
    if (teeth) for (const u of [-0.5, 0.5]) { if (rnd(s + u * 9) < 0.14) continue; const h = 0.36 + rnd(s + u) * 0.1; to.box(at(f, u, y, -0.12), 0.56, h * 0.62, 0.25, f.turn, look, { open: 'd' }); to.box(at(f, u, y + h * 0.62, -0.12), 0.38, h * 0.38, 0.22, f.turn, look, { open: 'd' }); }
    else for (const u of [-0.667, 0, 0.667]) to.box(at(f, u, y, -0.12), 0.67, 0.12 + rnd(s + u * 5) * 0.2, 0.25, f.turn, look, { open: 'dlr' }); void i;
  }

  // --- Roofs ---------------------------------------------------------------------------------------
  function roof(q: House) {
    if (q.kind === 'fence' || q.kind === 'box') return;
    if (q.top < 3.6 && manner !== 'works') { terrace(q); return; } if (manner === 'mud' && q.top > 6.6 && q.top !== 6.75 && dice(q, 80) < 0.4) turret(q);
    const X = q.x * CELL, Z = q.y * CELL, W = q.w * CELL, D = q.h * CELL, cx = X + W / 2, cz = Z + D / 2, B = big.at(cx, cz), S = small.at(cx, cz), y0 = q.top + 0.15;
    if (manner === 'mud') { flat(); return; } if (manner === 'works') { machines(); return; } if (!pitched(manner, q)) return;
    const up = rise(manner, q), wide = W >= D, hx = W / 2 + OVER, hz = D / 2 + OVER, half = Math.min(hx, hz), hall = q.kind === 'hall', look = hall ? SHEET : TILES[Math.floor(dice(q, 1) * 3)];
    // Below, all around
    B.quad([[cx - hx, y0, cz - hz], [cx + hx, y0, cz - hz], [cx + hx, y0, cz + hz], [cx - hx, y0, cz + hz]], [0, -1, 0], [[0, 0], [2 * hx, 0], [2 * hx, 2 * hz], [0, 2 * hz]], RAFTER, [0.7, 0.7, 0.7, 0.7]);
    if (hall && manner === 'snow') arch(); else if (hall || manner === 'snow') gable(); else hip();
    if (!hall) for (let k = 0; k < (Math.max(q.w, q.h) > 5 ? 2 : 1); k++) {
      const u = (dice(q, 20 + k) - 0.5) * 0.5 + (k ? 0.25 : -0.2), v = 0.32, x = cx + (wide ? u * W : v * half), z = cz + (wide ? v * half : u * D), h = y0 + up + 0.45, c = manner === 'snow' ? BRICK : { ...BRICK, c: [1.05, 0.98, 0.9] as P3 };
      B.box([x, y0, z], 0.62, h - y0, 0.62, 0, c, { open: 'd' }); B.box([x, h, z], 0.78, 0.1, 0.78, 0, style.trim, { open: '' }); if (manner === 'snow') put(B, lump(0.42, 0.16, 0.42, x, h + 0.14, z, k, 8, 4, 0.06), SNOW); else for (const e of [-0.15, 0.15]) S.bar([x + e, h + 0.1, z], [x + e, h + 0.42, z], 0.09, TILES[0], 7);
    }

    /** One slope, seen along its outward side: `t` goes from the eaves to the ridge. */
    type Way = { n: P3; u: P3; d: number; l: number; cut: boolean };
    function hip() {
      const ways: Way[] = [{ n: [0, 0, 1], u: [1, 0, 0], d: hz, l: hx, cut: true }, { n: [0, 0, -1], u: [-1, 0, 0], d: hz, l: hx, cut: true }, { n: [1, 0, 0], u: [0, 0, -1], d: hx, l: hz, cut: true }, { n: [-1, 0, 0], u: [0, 0, 1], d: hx, l: hz, cut: true }];
      const broken = dice(q, 2) < 0.4 ? Math.floor(dice(q, 12) * 4) : -1, ridge: P3[] = wide ? [[cx - hx + half, y0 + up, cz], [cx + hx - half, y0 + up, cz]] : [[cx, y0 + up, cz - hz + half], [cx, y0 + up, cz + hz - half]];
      ways.forEach((w, k) => slope(w, k === broken, broken >= 0));
      const cap = { ...look, c: look.c!.map((c) => c * 0.85) as P3 }; B.bar(ridge[0], ridge[1], 0.1, cap, 6); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.bar([cx + sx * hx, y0 + 0.03, cz + sz * hz], ridge[(wide ? sx : sz) < 0 ? 0 : 1], 0.085, cap, 5);
    }
    function slope(w: Way, hole: boolean, inner: boolean) {
      const long = Math.hypot(half, up), rows = Math.max(3, Math.round(long / 0.5)), nor: P3 = [w.n[0] * (up / long), half / long, w.n[2] * (up / long)], hu = (dice(q, 13) - 0.5) * w.l * 0.8, ht = 0.3 + dice(q, 14) * 0.25, hr = Math.min(1.7, w.l * 0.42);
      const P = (u: number, t: number, lift: number): P3 => [cx + w.n[0] * (w.d - t * half) + w.u[0] * u + nor[0] * lift, y0 + t * up + nor[1] * lift, cz + w.n[2] * (w.d - t * half) + w.u[2] * u + nor[2] * lift];
      for (let r = 0; r < rows; r++) {
        // Every row of tiles lies a little over the one below
        const t0 = r / rows, t1 = (r + 1) / rows, a0 = w.l - t0 * half, a1 = w.l - t1 * half, cols = hole ? Math.max(1, Math.round(a0 / 0.3)) : Math.max(1, Math.round(a0 / 2.2));
        for (let c = 0; c < cols; c++) {
          const f0 = (c / cols) * 2 - 1, f1 = ((c + 1) / cols) * 2 - 1, um = ((f0 + f1) / 2) * a0; if (hole && Math.hypot((um - hu) / hr, ((t0 + t1) / 2 - ht) * long / hr) < 0.75 + rnd(c * 3.1 + r * 7.7 + q.n) * 0.4) continue;
          const p = [P(f0 * a0, t0, 0.075), P(f1 * a0, t0, 0.075), P(f1 * a1, t1, 0.02), P(f0 * a1, t1, 0.02)], g = 0.86 + rnd(r * 5 + c * 11 + q.n) * 0.14; B.quad(p, nor, [[f0 * a0, -t0 * long], [f1 * a0, -t0 * long], [f1 * a1, -t1 * long], [f0 * a1, -t1 * long]], look, [g * 0.93, g * 0.93, g, g]);
          B.quad([P(f0 * a0, t0, 0), P(f1 * a0, t0, 0), p[1], p[0]], w.n, [[f0 * a0, 0], [f1 * a0, 0], [f1 * a0, -0.06], [f0 * a0, -0.06]], look, [0.35, 0.35, 0.6, 0.6]);
        }
        if (inner) { const p = [P(-a1, t1, -0.05), P(a1, t1, -0.05), P(a0, t0, -0.05), P(-a0, t0, -0.05)]; if (!hole) B.quad(p, [-nor[0], -nor[1], -nor[2]], [[-a1, t1 * long], [a1, t1 * long], [a0, t0 * long], [-a0, t0 * long]], RAFTER, [0.45, 0.45, 0.45, 0.45]); }
      }
      if (hole) for (let u = -w.l + 0.35; u < w.l; u += 0.62) { const t = Math.min(1, (w.l - Math.abs(u)) / half); S.bar(P(u, 0, -0.07), P(u + (rnd(u + 3) - 0.5) * 0.1, rnd(u * 7) < 0.2 ? t * 0.5 : t, -0.07), 0.055, RAFTER, 4, 0.8); }
      B.box([cx + w.n[0] * (w.d - 0.03), y0 - 0.09, cz + w.n[2] * (w.d - 0.03)], 2 * w.l, 0.15, 0.06, Math.atan2(w.n[0], w.n[2]), TIMBER, { open: '' });
    }
    /** Two slopes and two triangles, under snow where there is any. */
    function gable() {
      const snowy = manner === 'snow', len = wide ? hx : hz, hw = half, long = Math.hypot(hw, up), P = (u: number, v: number, y: number): P3 => (wide ? [cx + u, y, cz + v] : [cx - v, y, cz + u]), N = (v: number, y: number): P3 => (wide ? [0, y, v] : [-v, y, 0]), thick = snowy ? 0.26 : 0.06, wall = snowy && !hall ? { ...T('weathered_planks', 2.2, [1.7, 1.4, 1.1]) } : q.wall;
      for (const s of [-1, 1]) {
        const parts = 10; for (let k = 0; k < parts; k++) {
          // Snow lies in waves and thins out towards the eaves
          const a = -len + (k / parts) * 2 * len, b = a + (2 * len) / parts, deep = (u: number, t: number) => (snowy ? thick * (0.72 + 0.28 * Math.sin(u * 1.7 + s + q.n) + (t > 0.9 ? 0 : t < 0.1 ? -0.12 : 0.1)) : thick), steps = snowy ? 3 : 1;
          for (let m = 0; m < steps; m++) { const t0 = m / steps, t1 = (m + 1) / steps, H = (u: number, t: number) => P(u, s * hw * (1 - t), y0 + t * up + deep(u, t)), p = s > 0 ? [H(a, t0), H(b, t0), H(b, t1), H(a, t1)] : [H(b, t0), H(a, t0), H(a, t1), H(b, t1)], uv: [number, number][] = s > 0 ? [[a, -t0 * long], [b, -t0 * long], [b, -t1 * long], [a, -t1 * long]] : [[b, -t0 * long], [a, -t0 * long], [a, -t1 * long], [b, -t1 * long]]; B.quad(p, N(s * up / long, hw / long), uv, snowy ? SNOW : look); }
          const e0 = P(a, s * hw, y0), e1 = P(b, s * hw, y0), h0 = P(a, s * hw, y0 + deep(a, 0)), h1 = P(b, s * hw, y0 + deep(b, 0)); B.quad(s > 0 ? [e0, e1, h1, h0] : [e1, e0, h0, h1], N(s, 0), [[a, 0], [b, 0], [b, -0.2], [a, -0.2]], snowy ? SNOW : IRON, [0.8, 0.8, 1, 1]);
        }
        B.box(P(0, s * (hw - 0.02), y0 - 0.12), 2 * len, 0.14, 0.07, wide ? 0 : Math.PI / 2, snowy ? { ...TIMBER, c: [0.9, 0.75, 0.6] } : IRON, { open: '' });
        // The end: a triangle of wall, boards along the slope, the edge of the snow, and a small window
        const n: P3 = wide ? [s, 0, 0] : [0, 0, s], e = s * (len - OVER), g = s * (len + 0.02);
        const L = P(e, -(hw - OVER), y0), R = P(e, hw - OVER, y0), A = P(e, 0, y0 + up * (hw - OVER) / hw), turned = new THREE.Vector3(...R).sub(new THREE.Vector3(...L)).cross(new THREE.Vector3(...A).sub(new THREE.Vector3(...L))).dot(new THREE.Vector3(...n)) > 0, order = turned ? [L, R, A] : [R, L, A]; B.tris(order.flatMap((p) => p), [n, n, n].flat(), order.flatMap((p) => [wide ? p[2] : p[0], -p[1]]), wall, 0.92);
        for (const v of [-1, 1]) { const a = P(g, v * hw, y0 - 0.02), b = P(g, 0, y0 + up - 0.02); B.bar(a, b, 0.09, { ...TIMBER, c: [0.85, 0.7, 0.56] }, 4); if (snowy) B.bar(P(g, v * hw, y0 + thick * 0.55), P(g, 0, y0 + up + thick * 0.55), thick * 0.46, SNOW, 6); }
        if (up > 1.5 && !hall) { const c = P(e + s * 0.03, 0, y0 + up * 0.22), t = Math.atan2(n[0], n[2]); B.box(c, 0.78, 0.72, 0.06, t, { s: 'plain', c: style.frame }, { open: 'b' }); B.box([c[0] + n[0] * 0.02, c[1] + 0.07, c[2] + n[2] * 0.02], 0.62, 0.58, 0.05, t, dice(q, 15 + s) < style.lit ? { s: 'plain', c: [1, 0.72, 0.38], glow: 0.13 } : DARK, { open: 'b' }); S.box([c[0] + n[0] * 0.05, c[1] + 0.07, c[2] + n[2] * 0.05], 0.05, 0.58, 0.04, t, { s: 'plain', c: style.frame }, { open: 'b' }); }
      }
      if (hall) for (let k = 0; k < 3; k++) { const c = P((k - 1) * len * 0.5, 0, y0 + up - 0.05); B.box(c, 0.8, 0.5, 0.8, 0, IRON); B.box([c[0], c[1] + 0.5, c[2]], 1.05, 0.08, 1.05, 0, SHEET, { open: '' }); }
    }
    /** A hangar with a round roof. */
    function arch() {
      const len = wide ? hx : hz, hw = half, parts = 14, P = (u: number, a: number, k = 1): P3 => { const v = -Math.cos(a) * hw * k, y = y0 + Math.sin(a) * up * k; return wide ? [cx + u, y, cz - v] : [cx + v, y, cz + u]; };
      for (let k = 0; k < parts; k++) {
        const a = (k / parts) * Math.PI, b = ((k + 1) / parts) * Math.PI, m = (a + b) / 2, white = m > 0.62 && m < 2.5, nv = -Math.cos(m) * up, ny = Math.sin(m) * hw, l = Math.hypot(nv, ny), n: P3 = wide ? [0, ny / l, -nv / l] : [nv / l, ny / l, 0], s = k * 0.8, d = white ? 1.05 : 1;
        const p = [P(-len, a, d), P(len, a, d), P(len, b, d), P(-len, b, d)]; B.quad(p, n, [[s, -len], [s, len], [s + 0.8, len], [s + 0.8, -len]].map(([x, y]) => (white ? [y, x] : [x, y])) as [number, number][], white ? SNOW : SHEET, [0.95, 0.95, 1, 1]);
        for (const e of [-1, 1]) { const c = P(e * (len - 0.25), 0.5 * Math.PI, 0), q3 = e > 0 ? [P(e * (len - 0.25), b), P(e * (len - 0.25), a), c] : [P(e * (len - 0.25), a), P(e * (len - 0.25), b), c], en: P3 = wide ? [e, 0, 0] : [0, 0, e]; const [o, v, w] = q3.map((c) => new THREE.Vector3(...c)), t3 = v.clone().sub(o).cross(w.clone().sub(o)).dot(new THREE.Vector3(...en)) > 0 ? q3 : [q3[1], q3[0], q3[2]]; B.tris(t3.flat(), [en, en, en].flat(), t3.flatMap((c) => [wide ? c[2] : c[0], -c[1]]), SHEET, 0.8); }
      }
      for (let u = -len; u <= len + 0.01; u += len / 3) for (let k = 0; k < parts; k++) S.bar(P(u, (k / parts) * Math.PI, 1.02), P(u, ((k + 1) / parts) * Math.PI, 1.02), 0.05, IRON, 4);
    }
    /** What stands on a flat roof in the desert. */
    function flat() {
      const x0 = X + 0.5, z0 = Z + 0.5, r = dice(q, 21), top = q.top, sheet = (x: number, z: number, w: number, d: number, c: P3) => { for (const [k, m, y] of [[1, 1, 0.012], [0.78, 0.55, 0.018], [0.5, 1.2, 0.024]]) B.quad([[x - w * k, top + y, z + d * k], [x + w * k, top + y, z + d * k], [x + w * k, top + y, z - d * k], [x - w * k, top + y, z - d * k]], [0, 1, 0], [[-w, d], [w, d], [w, -d], [-w, -d]], { s: 'hessian_230', size: 0.7, c: c.map((v) => v * m) as P3 }); };
      for (let k = 0; k < 2; k++) sheet(x0 + (W - 1) * (0.25 + 0.5 * dice(q, 22 + k)), z0 + (D - 1) * (0.25 + 0.5 * dice(q, 24 + k)), 0.95, 0.6, RUGS[Math.floor(dice(q, 26 + k) * RUGS.length)]);
      if (Math.min(q.w, q.h) < 4) return; const lime: Look = { ...q.wall, c: (q.wall.c ?? [1, 1, 1]).map((c) => Math.min(1.5, c * 1.12)) as P3 };
      if (r < 0.28) { const g = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), R = Math.min(W, D) * 0.27; B.box([cx, top, cz], R * 2.1, 0.5, R * 2.1, 0, lime, { open: 'd' }); put(B, g.scale(R, R * 0.9, R).translate(cx, top + 0.5, cz), lime, (y) => 0.8 + 0.2 * Math.min(1, (y - top) / 2)); B.bar([cx, top + 0.4 + R * 0.9, cz], [cx, top + 1.1 + R * 0.9, cz], 0.04, IRON, 5); }
      else if (r < 0.62) {
        // The room where the stairs come up
        const w = 2.3, d = 2.1, x = r < 0.45 ? X + 0.35 + w / 2 : X + W - 0.35 - w / 2, z = Z + 0.35 + d / 2; B.box([x, top, z], w, 1.95, d, 0, lime, { open: 'd' }); B.box([x, top + 1.95, z], w + 0.14, 0.16, d + 0.14, 0, style.trim, { open: '' }); B.box([x, top, z + d / 2], 0.8, 1.6, 0.04, 0, { s: 'brown_planks_09', size: 1, c: style.paints[0] }, { open: 'bd' });
      } else if (r < 0.85) {
        // Shade of reeds on poles
        const w = Math.min(3.4, W * 0.45), d = Math.min(2.8, D * 0.45), y = top + 2; for (const a of [-1, 1]) for (const b of [-1, 1]) S.bar([cx + a * w / 2, top, cz + b * d / 2], [cx + a * w / 2, y, cz + b * d / 2], 0.05, POLE, 5); B.box([cx, y, cz], w + 0.5, 0.07, d + 0.5, 0, T('straw', 1, [1.1, 0.95, 0.7]), { open: '' }); for (let k = -2; k <= 2; k++) S.bar([cx - w / 2 - 0.4, y - 0.04, cz + k * d / 4], [cx + w / 2 + 0.4, y - 0.04, cz + k * d / 4], 0.035, POLE, 4);
      }
      for (let k = 0; k < 3; k++) { const x = x0 + (W - 1) * dice(q, 30 + k), z = z0 + (D - 1) * (k % 2 ? 0.08 : 0.92), g = new THREE.LatheGeometry([[0.12, 0], [0.24, 0.16], [0.27, 0.34], [0.17, 0.52], [0.11, 0.58], [0.15, 0.64]].map(([a, b]) => new THREE.Vector2(a, b)), 9); put(S, g.translate(x, top, z), T('hessian_230', 1, [1.3, 0.75, 0.5])); }
    }
    /** What stands on the flat roof of a factory. */
    function machines() {
      const top = q.top, spot = (k: number): [number, number] => [X + 1.1 + (W - 2.2) * dice(q, 30 + k), Z + 1.1 + (D - 2.2) * dice(q, 40 + k)]; if (Math.min(q.w, q.h) < 3) return;
      const many = Math.min(4, Math.floor(q.w * q.h / 8)); for (let k = 0; k < many; k++) {
        const [x, z] = spot(k), r = dice(q, 50 + k);
        if (r < 0.4) { B.box([x, top + 0.12, z], 1.5, 0.85, 1.05, 0, GREY); B.box([x, top, z], 1.3, 0.14, 0.85, 0, IRON); S.bar([x, top + 0.96, z], [x, top + 1.05, z], 0.38, IRON, 12); for (let m = 0; m < 5; m++) S.box([x, top + 0.24 + m * 0.13, z + 0.53], 1.3, 0.05, 0.03, 0, DARK, { open: 'b' }); }
        else if (r < 0.7) { B.bar([x, top, z], [x, top + 0.95, z], 0.2, SHEET, 9); B.bar([x, top + 0.9, z], [x, top + 1, z], 0.33, IRON, 9); B.box([x, top + 1, z], 0.44, 0.03, 0.44, 0.4, SHEET, { open: '' }); }
        else { B.box([x, top, z], 1.6, 0.4, 1.6, 0, style.trim, { open: 'd' }); for (const e of [-1, 1]) { const s: Look = { s: 'plain', c: [0.2, 0.26, 0.3], metal: 0.4 }, w = 0.8; B.quad(e > 0 ? [[x - w, top + 0.4, z + w], [x + w, top + 0.4, z + w], [x + w, top + 0.85, z], [x - w, top + 0.85, z]] : [[x + w, top + 0.4, z - w], [x - w, top + 0.4, z - w], [x - w, top + 0.85, z], [x + w, top + 0.85, z]], [0, 0.87, e * 0.49], [[0, 0], [1, 0], [1, 1], [0, 1]], s); } }
      }
      const r = dice(q, 60), [x, z] = spot(9);
      if (r < 0.3 && q.w * q.h > 15) { const R = 1.1; for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) B.bar([x + a, top, z + b], [x + a * 0.9, top + 1.3, z + b * 0.9], 0.06, IRON, 4); put(B, new THREE.CylinderGeometry(R, R, 1.7, 14).translate(x, top + 2.15, z), T('rusty_painted_metal', 2.2, [0.6, 0.66, 0.62])); put(B, new THREE.ConeGeometry(R * 1.08, 0.5, 14).translate(x, top + 3.25, z), SHEET); }
      else if (r < 0.65) { B.bar([x, top, z], [x, top + 3.6, z], 0.035, IRON, 5); for (const [y, l] of [[2.4, 0.7], [2.9, 0.55], [3.3, 0.4]]) S.bar([x - l, top + y, z], [x + l, top + y, z], 0.014, GREY, 4); for (const a of [0, 2.1, 4.2]) S.bar([x, top + 2.6, z], [x + Math.cos(a) * 1.1, top, z + Math.sin(a) * 1.1], 0.008, DARK, 3); }
    }
  }
  /** The flat roof of the lowest part of a house, with a rail and something to sit on. */
  function terrace(q: House) {
    const X = q.x * CELL, Z = q.y * CELL, W = q.w * CELL, D = q.h * CELL, B = big.at(X + W / 2, Z + D / 2), S = small.at(X + W / 2, Z + D / 2), y = q.top + 0.02, wood: Look = manner === 'mud' ? { ...POLE, c: [0.8, 0.6, 0.42] } : TIMBER;
    for (const [x0, z0, x1, z1] of [[X, Z, X + W, Z], [X, Z + D, X + W, Z + D], [X, Z, X, Z + D], [X + W, Z, X + W, Z + D]]) { const l = Math.hypot(x1 - x0, z1 - z0), t = Math.atan2(z1 - z0, x1 - x0) ? Math.PI / 2 : 0; for (const h of [0.5, 0.95]) B.box([(x0 + x1) / 2, y + h, (z0 + z1) / 2], l, 0.07, 0.08, t, wood); for (let k = 0; k <= l; k += 1) B.box([x0 + ((x1 - x0) * k) / l, y, z0 + ((z1 - z0) * k) / l], 0.09, 1, 0.09, 0, wood, { open: 'd' }); }
    if (manner === 'snow') { put(B, lump(W * 0.4, 0.22, D * 0.4, X + W / 2, y, Z + D / 2, q.n, 12, 5, 0.08), SNOW); return; }
    things.push({ model: named('table', { c: [1, 1, 1] }), x: X + W / 2, y, z: Z + D / 2, turn: dice(q, 90) * 3, size: 0.75 }, { model: named('chair', {}), x: X + W / 2 + 0.9, y, z: Z + D / 2 + 0.6, turn: -2, size: 0.95 }); void S;
  }
  /** Houses with rooms inside get a roof and what hangs right below it, because their walls can break. */
  function open(q: House) {
    roof(q); if (manner !== 'mud') return;
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let k = 0; k < (nx ? q.h : q.w); k++) {
      const f: Face = { x: (nx ? (nx > 0 ? q.x + q.w : q.x) : q.x + k + 0.5) * CELL, z: (nz ? (nz > 0 ? q.y + q.h : q.y) : q.y + k + 0.5) * CELL, ux: nz, uz: -nx, nx, nz, turn: Math.atan2(nx, nz), floor: 0, left: false, right: false, blocked: false }; battlement(q, f, k, true);
      for (let m = 0; m < 3; m++) small.at(f.x, f.z).bar(at(f, -0.67 + m * 0.667, q.top - 0.28, -0.05), at(f, -0.67 + m * 0.667, q.top - 0.26, 0.3 + rnd(f.x + m) * 0.14), 0.055, POLE, 6, 0.85);
    }
  }
  return { side, roof, open, fit };
}
