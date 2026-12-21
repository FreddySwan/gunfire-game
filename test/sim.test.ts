import { describe, expect, it } from 'vitest';
import { BTN, OFFERS, TICK, WEAPONS, WIN_ROUNDS } from '../src/sim/config.ts';
import { H, MAPS, W, WALL, cellAt } from '../src/sim/map.ts';
import { moveBody, type Body } from '../src/sim/move.ts';
import { World } from '../src/sim/world.ts';

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

describe.each(MAPS.map((m) => [m.name, m] as const))('%s', (_, map) => {
  it('is closed at the border and connects spawns, sites, crates and pads', () => {
    for (let i = 0; i < W; i++) for (const j of [0, H - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    for (let j = 0; j < H; j++) for (const i of [0, W - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    const f = map.distanceField(cellAt(...map.spawns[0][0]));
    for (const p of [...map.spawns.flat(), ...map.crateSpots, ...map.ammoSpots]) expect(f[cellAt(...p)], `cell ${p.map((v) => v / 2 - 0.5)}`).toBeLessThan(65535);
    for (const [x, y] of map.pads) expect(f[y * W + x]).toBeLessThan(65535);
    // No open floor may be walled in.
    map.heights.forEach((h, c) => { if (h === 0) expect(f[c], `cell ${c % W},${Math.floor(c / W)}`).toBeLessThan(65535); });
  });
  it('gives Wardens time to reach each site first', () => {
    for (const cells of map.siteCells) {
      const steps = (r: number) => Math.min(...cells.map((c) => map.distanceField(cellAt(...map.spawns[r][1]))[c]));
      expect(steps(1)).toBeLessThanOrEqual(steps(0));
    }
  });
  it('plays full bot matches', () => {
    const wins = [0, 0], reasons: Record<string, number> = {}; let rounds = 0;
    for (let m = 0; m < 5; m++) {
      const w = new World(names, 1, rng(m + 1), map); let n = 0;
      while (w.phase !== 'done' && n++ < 60 * 30 * 30) {
        w.step();
        for (const e of w.events) if (e.e === 'over') { rounds++; wins[w.roleOf(e.squad as number)]++; reasons[e.reason as string] = (reasons[e.reason as string] ?? 0) + 1; }
        w.events = [];
        for (const f of w.fighters) if (f.alive) {
          const h = map.heights[cellAt(f.x, f.z)];
          if (!Number.isFinite(f.y) || h === WALL || f.y < h - 0.4) throw new Error(`inside a block at ${f.x},${f.z}`);
        }
      }
      expect(Math.max(...w.score)).toBe(WIN_ROUNDS);
    }
    console.log(map.name, { wins, reasons });
    expect(Math.min(...wins)).toBeGreaterThan(rounds * 0.15);
  });
});

describe('ammo and side weapons', () => {
  const live = (seed = 5) => { const w = new World(names, 1, rng(seed)); while (w.phase !== 'live') w.step(); for (const f of w.fighters) { f.human = true; f.queue = []; } w.crates = []; return w; };
  const id = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 1e9, ...o });
  const duel = (w: World, gun: string, gap = 4) => { const a = w.fighters[0], b = w.fighters[4], c = w.fighters[5]; w.arm(a, id(gun), false); a.fireT = 0; Object.assign(a, { x: 32, z: 63 }); Object.assign(b, { x: 32, z: 63 - gap, armor: 0, hp: 100 }); Object.assign(c, { x: 32, z: 63 - gap - 1.5, armor: 0, hp: 100 }); for (const f of w.fighters) f.trail = []; return { a, b, c }; };
  it('takes bullets from the reserve, then only shoves', () => {
    const w = live(), { a, b } = duel(w, 'popper', 1.6); a.ammo = 0; a.spare = 5;
    for (let i = 0; i < 60; i++) w.apply(a, cmd({ ay: Math.PI }), TICK);
    expect([a.ammo, a.spare]).toEqual([5, 0]);
    a.ammo = 0; const hp = b.hp; w.apply(a, cmd({ b: 1 }), TICK);
    expect(b.hp).toBeLessThan(hp); expect(a.reloadT).toBe(0);
  });
  it('refills at an ammo box, which then takes a break', () => {
    const w = live(), a = w.fighters[0], [x, z] = w.map.ammoSpots[0]; w.arm(a, id('chugger'), false); a.spare = 0; Object.assign(a, { x, z }); w.step();
    expect(a.spare).toBe(24); expect(w.boxes[0]).toBeGreaterThan(10);
  });
  it('gives each side only its own special weapons', () => {
    const w = new World(names, 1, rng(9)), seen = [new Set<string>(), new Set<string>()];
    for (let i = 0; i < 300; i++) for (const f of [w.fighters[0], w.fighters[4]]) for (const c of (w as unknown as { drawCards(f: unknown): { w: number }[] }).drawCards(f)) seen[w.roleOf(f.squad)].add(WEAPONS[c.w].id);
    expect(seen[0].has('woofer') && seen[0].has('popcorn') && seen[1].has('hose') && seen[1].has('labeler')).toBe(true);
    expect(seen[0].has('hose') || seen[0].has('labeler') || seen[1].has('woofer') || seen[1].has('popcorn')).toBe(false);
  });
  it('pierces, slows and marks', () => {
    let w = live(), d = duel(w, 'woofer'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.hp).toBeLessThan(100); expect(d.c.hp).toBeLessThan(100);
    w = live(); d = duel(w, 'hose'); const v = w.envOf(d.b).speed; for (let i = 0; i < 6; i++) w.apply(d.a, cmd({ b: 1 }), TICK); expect(w.envOf(d.b).speed).toBeCloseTo(v * 0.6);
    w = live(); d = duel(w, 'labeler'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.markT).toBeGreaterThan(3);
  });
});

describe('ground', () => {
  const env = { speed: 1, gravity: 18, jumps: 1, frozen: false }, still = { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 0 };
  const at = (x: number, z: number): Body => ({ x, y: 0, z, vx: 5, vy: 0, vz: 0, ground: true, jumps: 0, held: false });
  it('slides on ice and launches from pads', () => {
    const dry = at(17, 35), wet = at(27, 35), peak = MAPS[2];
    for (let i = 0; i < 6; i++) { moveBody(peak, dry, still, env, TICK); moveBody(peak, wet, still, env, TICK); }
    expect(wet.vx).toBeGreaterThan(dry.vx * 2);
    const [px, py] = MAPS[1].pads[0], b = at((px + 0.5) * 2, (py + 0.5) * 2); b.vx = 0; let top = 0;
    for (let i = 0; i < 30; i++) { moveBody(MAPS[1], b, still, env, TICK); top = Math.max(top, b.y); }
    expect(top).toBeGreaterThan(2);
  });
  it('stops rays at walls and floor', () => {
    expect(MAPS[0].raycast(30, 1.5, 4, 0, 0, -1, 90)!.t).toBeCloseTo(2);
    expect(MAPS[0].raycast(30, 1.5, 4, 0, -1, 0, 90)!.ny).toBe(1);
  });
});

if (process.env.SHOW) it('prints the maps', () => {
  for (const m of MAPS) {
    let s = `${m.name}\n`;
    for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const h = m.heights[j * W + i]; s += h === 4 ? '#' : h > 3 ? 'V' : h > 2 ? 'T' : h > 0 ? 'c' : m.ground[j * W + i] ? '~' : '.'; } s += '\n'; }
    console.log(s);
  }
});

it('counts the card draw down evenly, even when everyone has picked', () => {
  const w = new World(Array.from({ length: 8 }, (_, i) => `B${i}`), 1), seen: number[] = [];
  w.seatHuman(0, 'Me'); w.chooseCard(w.fighters[0], 1);
  for (let i = 0; w.phase === 'draw' && i < 600; i++) { const s = Math.ceil(w.phaseT); if (seen.at(-1) !== s) seen.push(s); w.step(); }
  expect(seen).toEqual([5, 4, 3, 2, 1]);
});

it('never swaps a weapon while a round is running', () => {
  let golden = 0;
  for (let n = 0; n < 3 || (!golden && n < 40); n++) {
    const w = new World(Array.from({ length: 8 }, (_, i) => `B${i}`), 1, Math.random, MAPS[n % 3]); let held: number[] = [];
    for (let i = 0; w.phase !== 'done' && i < 60_000; i++) {
      w.step(); for (const e of w.events) { if (e.e === 'live') held = w.fighters.map((f) => f.weapon); if (e.e === 'crate' && e.loot === 'golden') { golden++; expect(w.fighters[e.i as number].gold).toBe(true); } } w.events = [];
      if (w.phase === 'live') expect(w.fighters.map((f) => f.weapon)).toEqual(held);
    }
  }
  expect(golden).toBeGreaterThan(0);
});
it('sells stronger weapons for match points, for one round', () => {
  const w = new World(Array.from({ length: 8 }, (_, i) => `B${i}`), 1), f = w.fighters[0], organ = OFFERS.findIndex((o) => WEAPONS[o.w]?.id === 'organ'), live = () => { while (w.phase === 'draw') w.step(); };
  w.seatHuman(0, 'Me'); f.cards.forEach((c) => (c.gold = false));
  w.chooseCard(f, 1); w.chooseOffer(f, organ); expect(f.buy).toBe(-1); expect(f.weapon).toBe(f.cards[1].w);
  f.points = 650; w.chooseOffer(f, organ); expect(WEAPONS[f.weapon].id).toBe('organ'); expect(f.points).toBe(650);
  w.chooseCard(f, 2); expect(WEAPONS[f.weapon].id).toBe('organ'); expect(f.perk).toBe(f.cards[2].k);
  w.chooseOffer(f, 0); expect([f.weapon, f.gold]).toEqual([f.cards[2].w, true]); w.chooseOffer(f, -1); expect(f.gold).toBe(false);
  w.chooseOffer(f, organ); live(); expect(f.points).toBe(150); w.chooseOffer(f, 0); expect(WEAPONS[f.weapon].id).toBe('organ');
  while (w.phase !== 'draw') w.step(); expect(f.buy).toBe(-1); live(); expect(WEAPONS[f.weapon].price).toBeUndefined();
});

it('keeps firing every weapon while the trigger is held', () => {
  WEAPONS.forEach((q, i) => {
    const w = new World(Array.from({ length: 8 }, (_, k) => `B${k}`), 1), f = w.fighters[0]; w.seatHuman(0, 'Me'); while (w.phase === 'draw') w.step();
    w.arm(f, i, false); f.hp = 1e6; const full = f.ammo, ticks = Math.ceil((0.3 + 2.4 / q.rate) * 30);
    for (let k = 0; k < ticks; k++) w.apply(f, { seq: k, mx: 0, mz: 0, yaw: 0, pitch: 0.6, ay: 0, ap: 0.6, b: BTN.fire, rt: 0 }, TICK);
    expect(full - f.ammo, q.id).toBeGreaterThanOrEqual(2);
  });
});
