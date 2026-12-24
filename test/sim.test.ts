import { describe, expect, it } from 'vitest';
import { BTN, CLASSES, NADE_BITS, SKILLS, SLOT_BITS, SQUAD_SIZE, OFFERS, TICK, WEAPONS, WIN_ROUNDS, loadTime, workTime } from '../src/sim/config.ts';
import { MAPS, WALL } from '../src/sim/map.ts';
import { moveBody, type Body } from '../src/sim/move.ts';
import { World, lowOf, veiled } from '../src/sim/world.ts';

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const names = [...'abcdefghijkl'];
/** Enemies of fighter 0, and a long open lane on the first map: whoever stands at its south end has a clear view north. */
const FOE = SQUAD_SIZE, FOE2 = SQUAD_SIZE + 1, LANE = { x: 41, z: 43 };

describe.each(MAPS.map((m) => [m.name, m] as const))('%s', (_, map) => {
  const W = map.w, H = map.h, cellAt = (x: number, z: number) => map.cellAt(x, z);
  it('is closed at the border and connects spawns, sites, crates and pads', () => {
    for (let i = 0; i < W; i++) for (const j of [0, H - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    for (let j = 0; j < H; j++) for (const i of [0, W - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    const f = map.distanceField(cellAt(...map.spawns[0][0]));
    for (const p of [...map.spawns.flat(), ...map.crateSpots, ...map.ammoSpots]) expect(f[cellAt(...p)], `cell ${p.map((v) => v / 2 - 0.5)}`).toBeLessThan(65535);
    for (const [x, y] of map.pads) expect(f[y * W + x]).toBeLessThan(65535);
    // No open floor may be walled in.
    map.heights.forEach((_, c) => { if (map.open(c)) expect(f[c], `cell ${c % W},${Math.floor(c / W)}`).toBeLessThan(65535); });
  });
  it('gives Wardens time to reach each site first', () => {
    for (const cells of map.siteCells) {
      const steps = (r: number) => Math.min(...map.spawns[r].map((p) => { const far = map.distanceField(cellAt(...p)); return Math.min(...cells.map((c) => far[c])); }));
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
          const h = w.map.heights[cellAt(f.x, f.z)];
          if (!Number.isFinite(f.y) || h === WALL || f.y < h - 0.4) throw new Error(`inside a block at ${f.x},${f.z}`);
        }
      }
      expect(Math.max(...w.score)).toBe(WIN_ROUNDS);
    }
    console.log(map.name, { wins, reasons });
    expect(Math.min(...wins)).toBeGreaterThan(rounds * 0.15);
  }, 60_000);
});

describe('ammo and side weapons', () => {
  const live = (seed = 5) => { const w = new World(names, 1, rng(seed)); while (w.phase !== 'live') w.step(); for (const f of w.fighters) { f.human = true; f.queue = []; } w.crates = []; return w; };
  const id = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 1e9, ...o });
  const duel = (w: World, gun: string, gap = 4) => { const a = w.fighters[0], b = w.fighters[FOE], c = w.fighters[FOE2]; w.arm(a, id(gun), false); a.fireT = 0; Object.assign(a, { ...LANE }); Object.assign(b, { x: LANE.x, z: LANE.z - gap, armor: 0, hp: 100 }); Object.assign(c, { x: LANE.x, z: LANE.z - gap - 1.5, armor: 0, hp: 100 }); for (const f of w.fighters) f.trail = []; return { a, b, c }; };
  it('takes bullets from the reserve, then takes out the pistol and at last the wrench', () => {
    const w = live(), { a, b } = duel(w, 'popper', 1.6); a.cls = 0; w.arm(a, id('popper'), false); a.fireT = 0; a.ammo = 0; a.spare = 5;
    for (let i = 0; i < 60; i++) w.apply(a, cmd({ ay: Math.PI }), TICK);
    expect([a.ammo, a.spare]).toEqual([5, 0]);
    a.ammo = 0; w.apply(a, cmd(), TICK); expect([WEAPONS[a.weapon].id, a.slot, a.ammo, a.spare]).toEqual(['corker', 1, 18, 54]);
    a.ammo = a.spare = 0; for (let i = 0; i < 14; i++) w.apply(a, cmd(), TICK); expect([WEAPONS[a.weapon].id, a.slot]).toEqual(['wrench', 2]);
    b.yaw = Math.PI; b.hp = 100; for (let i = 0; i < 12; i++) w.apply(a, cmd({ b: BTN.fire }), TICK);
    expect(b.hp).toBeGreaterThan(0); expect(b.hp).toBeLessThan(100);
  });
  it('hits twice as hard with the wrench from behind, and only up close', () => {
    const hit = (yaw: number, gap: number) => { const w = live(), { a, b } = duel(w, 'popper', gap); w.rand = () => 0.99; w.swap(a, 2); a.fireT = 0; b.yaw = yaw; b.perk = 0; w.apply(a, cmd({ b: BTN.fire }), TICK); return b.hp; };
    expect([hit(Math.PI, 1.6), hit(0, 1.6), hit(0, 3.5)]).toEqual([50, 0, 100]);
  });
  it('switches by hand, keeps every magazine, and gives the main weapon back at an ammo box', () => {
    const w = live(), { a } = duel(w, 'chugger'); a.cls = 0; w.arm(a, id('chugger'), false); a.fireT = 0; a.ammo = 7;
    w.apply(a, cmd({ b: 2 << SLOT_BITS }), TICK); expect([a.slot, a.ammo]).toEqual([1, 18]);
    w.apply(a, cmd({ b: BTN.fire }), TICK); expect(a.ammo).toBe(18);
    w.apply(a, cmd({ b: 1 << SLOT_BITS }), TICK); expect([a.slot, a.ammo, a.spare]).toEqual([0, 7, 48]);
    a.ammo = a.spare = 0; a.fireT = 0; w.apply(a, cmd(), TICK); expect(a.slot).toBe(1);
    w.apply(a, cmd({ b: 1 << SLOT_BITS }), TICK); expect(a.slot).toBe(1);
    w.refill(a, 1); expect([a.slot, a.spare]).toEqual([0, 24]);
    w.swap(a, 2); w.refill(a, 1); expect(a.slot).toBe(2);
  });
  it('refills at an ammo box, which then takes a break', () => {
    const w = live(), a = w.fighters[0], [x, z] = w.map.ammoSpots[0]; w.arm(a, id('chugger'), false); a.spare = 0; Object.assign(a, { x, z }); w.step();
    expect(a.spare).toBe(24); expect(w.boxes[0]).toBeGreaterThan(10);
  });
  it('gives each side only its own special weapons', () => {
    const w = new World(names, 1, rng(9)), seen = [new Set<string>(), new Set<string>()];
    for (let i = 0; i < 300; i++) for (const f of [w.fighters[0], w.fighters[FOE]]) for (const c of (w as unknown as { drawCards(f: unknown): { w: number }[] }).drawCards(f)) seen[w.roleOf(f.squad)].add(WEAPONS[c.w].id);
    expect(seen[0].has('woofer') && seen[0].has('popcorn') && seen[1].has('hose') && seen[1].has('labeler')).toBe(true);
    expect(seen[0].has('hose') || seen[0].has('labeler') || seen[1].has('woofer') || seen[1].has('popcorn')).toBe(false);
  });
  it('pierces, slows and marks', () => {
    let w = live(), d = duel(w, 'woofer'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.hp).toBeLessThan(100); expect(d.c.hp).toBeLessThan(100);
    w = live(); d = duel(w, 'hose'); const v = w.envOf(d.b).speed; for (let i = 0; i < 6; i++) w.apply(d.a, cmd({ b: 1 }), TICK); expect(w.envOf(d.b).speed).toBeCloseTo(v * 0.6);
    w = live(); d = duel(w, 'labeler'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.markT).toBeGreaterThan(3);
  });
});

describe('grenades', () => {
  const cmd = (kind: number, o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: BTN.jar | (kind << NADE_BITS), rt: 1e9, ...o });
  const live = () => { const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.fighters.forEach((f, i) => { f.human = true; f.queue = []; f.perk = 0; f.armor = 0; Object.assign(f, { x: 51 + i * 2, z: 7, y: 0 }); }); w.crates = []; Object.assign(w.fighters[0], { ...LANE }); return w; };
  const run = (w: World, secs: number) => { for (let i = 0; i < secs * 30; i++) w.step(); };
  it('gives one of each kind, and flour hides people for a while', () => {
    const w = live(), f = w.fighters[0]; w.apply(f, cmd(1), TICK); w.apply(f, cmd(1), TICK); expect(f.nades).toEqual([1, 0, 1, 1]);
    run(w, 3); const [c] = w.clouds(); expect(c).toBeDefined();
    expect(veiled(w.clouds(), c[0], 1.5, c[2] + 8, c[0], 1, c[2] - 8)).toBe(true); expect(veiled(w.clouds(), c[0] + 9, 1.5, c[2] + 8, c[0] + 9, 1, c[2] - 8)).toBe(false);
    run(w, 10); expect(w.clouds()).toEqual([]);
  });
  it('burns enemies but not team-mates, and flour puts it out', () => {
    const w = live(), f = w.fighters[0]; w.apply(f, cmd(3), TICK); run(w, 1.5); const z = w.zones[0]; expect(z.kind).toBe('sauce');
    const mate = w.fighters[1], foe = w.fighters[FOE]; Object.assign(mate, { x: z.x, z: z.z }); Object.assign(foe, { x: z.x, z: z.z }); run(w, 1);
    expect(mate.hp).toBe(100); expect(foe.hp).toBeLessThan(90);
    f.jarT = 0; w.apply(f, cmd(1), TICK); run(w, 2); expect(w.zones.map((q) => q.kind)).toEqual(['flour']);
  });
  it('dazzles whoever looks at the glitter most', () => {
    const w = live(), f = w.fighters[0], a = w.fighters[FOE], b = w.fighters[FOE2]; Object.assign(a, { x: LANE.x - 2, z: LANE.z - 17, yaw: Math.PI }); Object.assign(b, { x: LANE.x + 1, z: LANE.z - 17, yaw: 0 }); (w.map as unknown as { edges: Uint8Array }).edges.fill(0); // A barrier stands in this lane
    w.apply(f, cmd(2, { ap: -0.35 }), TICK); let top = [0, 0]; for (let i = 0; i < 60; i++) { w.step(); top = [Math.max(top[0], a.blindT), Math.max(top[1], b.blindT)]; }
    expect(top[0]).toBeGreaterThan(1.2); expect(top[1]).toBeLessThan(top[0]);
  });
  it('pays for help and for knockouts in a row', () => {
    const w = live(), [a, b] = w.fighters, [c, d] = w.fighters.slice(FOE); for (const q of [a, b]) q.points = 0;
    w.hurt(c, b, 30, false, 0, 0, 0); c.hp = 1; w.hurt(c, a, 50, false, 0, 0, 0); d.hp = 1; w.hurt(d, a, 50, false, 0, 0, 0);
    expect([a.points, b.points, b.assists]).toEqual([250, 50, 1]);
  });
});

describe('skills', () => {
  const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: BTN.skill, rt: 1e9, ...o }), run = (w: World, secs: number) => { for (let i = 0; i < secs * 30; i++) w.step(); };
  const live = (cls: number) => { const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.fighters.forEach((f, i) => { f.human = true; f.queue = []; f.perk = 0; f.armor = 0; f.cls = 0; Object.assign(f, { x: 51 + i * 2, z: 7, y: 0, yaw: 0 }); }); w.crates = []; const a = w.fighters[0]; Object.assign(a, { ...LANE, cls }); w.arm(a, 2, false); w.events = []; return { w, a, foe: w.fighters[FOE] }; };
  it('gives every class its own second weapon and skill', () => {
    expect(new Set(CLASSES.map((c) => c.p)).size).toBe(5); for (const c of CLASSES) expect(WEAPONS[c.p].carried).toBe(true); expect(SKILLS.length).toBe(CLASSES.length);
    for (let c = 0; c < 5; c++) { const { a } = live(c); expect(a.packs[1].w).toBe(CLASSES[c].p); }
  });
  it('dashes a few metres, stops at walls and needs time in between', () => {
    const { w, a } = live(0), z = a.z; for (let i = 0; i < 12; i++) w.apply(a, cmd(), TICK);
    expect(z - a.z).toBeGreaterThan(2.8); expect(z - a.z).toBeLessThan(6); expect(a.cool).toBeGreaterThan(6); expect(w.events.filter((e) => e.e === 'skill')).toHaveLength(1);
    const at = a.z; for (let i = 0; i < 20; i++) w.apply(a, cmd(), TICK); expect(Math.abs(at - a.z)).toBeLessThan(0.3);
    for (let i = 0; i < 40; i++) { a.cool = 0; w.apply(a, cmd(), TICK); } expect(w.map.open(w.map.cellAt(a.x, a.z))).toBe(true);
  });
  it('heals the own team in the zone and nobody else', () => {
    const { w, a, foe } = live(1), mate = w.fighters[1]; for (const f of [a, mate, foe]) { Object.assign(f, { ...LANE }); f.hp = 30; f.hurtT = 0; }
    w.apply(a, cmd(), TICK); run(w, 3); expect(a.hp).toBeGreaterThan(65); expect(mate.hp).toBeGreaterThan(65); expect(foe.hp).toBe(30); run(w, 7); expect(w.zones).toEqual([]);
  });
  it('places one sentry gun that fires at enemies, and can be shot to pieces', () => {
    const { w, a, foe } = live(2); Object.assign(foe, { x: LANE.x, z: LANE.z - 6 }); w.apply(a, cmd(), TICK); expect(w.sentries).toHaveLength(1); run(w, 3); expect(foe.hp).toBeLessThan(80); expect(w.fighters[1].hp).toBe(100);
    foe.hp = 100; foe.cls = 2; w.arm(foe, 2, false); foe.fireT = 0; const s = w.sentries[0]; foe.points = 0; a.x -= 3;
    for (let i = 0; i < 90 && w.sentries.length; i++) w.apply(foe, cmd({ b: BTN.fire, yaw: Math.PI, ay: Math.PI, ap: -0.2 }), TICK); expect(w.sentries).toEqual([]); expect(foe.points).toBe(50); expect(s.hp).toBeLessThanOrEqual(0);
  });
  it('marks enemies nearby, and shields the heavy class', () => {
    const q = live(3); Object.assign(q.foe, { x: LANE.x, z: LANE.z - 13 }); Object.assign(q.w.fighters[FOE2], { x: 4, z: 4 }); q.w.apply(q.a, cmd(), TICK); expect(q.foe.markT).toBeGreaterThan(3); expect(q.w.fighters[FOE2].markT).toBe(0);
    const { w, a, foe } = live(4); w.rand = () => 0.99; w.hurt(a, foe, 50, false, 0, 0, 0); expect(a.hp).toBe(50); w.apply(a, cmd(), TICK); w.hurt(a, foe, 50, false, 0, 0, 0); expect(a.hp).toBe(30); run(w, 5.2); expect(w.guarded(a)).toBe(false);
  });
  it('sets fire with the flare gun', () => {
    const { w, a, foe } = live(4); Object.assign(foe, { x: LANE.x, z: LANE.z - 8 }); w.swap(a, 1); a.fireT = 0; w.apply(a, cmd({ b: BTN.fire }), TICK); run(w, 1); expect(foe.hp).toBeLessThan(80); expect(w.zones.some((z) => z.kind === 'sauce')).toBe(true);
  });
});

describe('moving', () => {
  const env = { speed: 1, gravity: 18, jumps: 1, frozen: false }, go = (b = 0, o = {}) => ({ seq: 0, mx: 0, mz: 1, yaw: 0, pitch: 0, ay: 0, ap: 0, b, rt: 0, ...o });
  const body = (x: number, z: number, y = 0): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, held: false, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0 });
  const map = MAPS[5], v = (b: Body) => Math.hypot(b.vx, b.vz);
  it('builds up a sprint that a shot ends, and slides faster than it runs', () => {
    const b = body(13, 47); for (let i = 0; i < 40; i++) moveBody(map, b, go(), env, TICK);
    expect(v(b)).toBeGreaterThan(6.5); for (let i = 0; i < 10; i++) moveBody(map, b, go(BTN.fire), env, TICK); expect(v(b)).toBeLessThan(5.6);
    moveBody(map, b, go(BTN.slide), env, TICK); expect(v(b)).toBeGreaterThan(8.5); expect(b.slide).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) moveBody(map, b, go(BTN.slide), env, TICK); expect(b.slide).toBeLessThan(0);
  });
  it('climbs a tall crate by jumping at it, but never a building', () => {
    const top = (x: number, z: number, m = map) => { const b = body(x, z); let y = 0; for (let i = 0; i < 60; i++) { moveBody(m, b, go(i < 3 ? BTN.jump : 0), env, TICK); if (b.ground) y = Math.max(y, b.y); } return y; };
    const t = map.props.find((p) => p.prop === 'tall' && [1, 2].every((n) => map.open((p.y + n) * map.w + p.x)))!;
    expect(top((t.x + 0.5) * 2, (t.y + 1.8) * 2)).toBeCloseTo(2.2);
    expect(top(53, 7, MAPS[0])).toBe(0);
  });
  it('walks up and down stairs without leaving the ground', () => {
    // South stairs of the platform in the middle of Glacier Station.
    const b = body(73, 111); let hops = 0; for (let i = 0; i < 90; i++) { moveBody(map, b, go(), env, TICK); hops += +!b.ground; } expect(b.y).toBeCloseTo(1.2);
    for (let i = 0; i < 90; i++) { moveBody(map, b, go(0, { mz: -1 }), env, TICK); hops += +!b.ground; } expect(b.y).toBe(0); expect(hops).toBe(0);
  });
});

describe('crouching and fences', () => {
  const env = { speed: 1, gravity: 18, jumps: 1, frozen: false }, go = (b = 0, o = {}) => ({ seq: 0, mx: 0, mz: 1, yaw: 0, pitch: 0, ay: 0, ap: 0, b, rt: 0, ...o });
  const body = (x: number, z: number, y = 0): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, held: false, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0 });
  /** A fence that runs from west to east on the ground, with floor to run up from the south. */
  const fence = (solid: boolean) => { for (const m of MAPS) for (const f of m.fences) if (f.side === 'n' && f.solid === solid && !m.floor[f.y * m.w + f.x]) return { m, x: (f.x + 0.5) * 2, z: f.y * 2 }; throw new Error('no fence'); };
  it('gets down, slows down and stands up again', () => {
    const { m, x, z } = fence(true), b = body(x, z + 3); for (let i = 0; i < 12; i++) moveBody(m, b, go(BTN.crouch, { mz: -0.3 }), env, TICK); expect(b.crouch).toBe(1); expect(lowOf(b)).toBeCloseTo(0.55);
    for (let i = 0; i < 12; i++) moveBody(m, b, go(BTN.crouch, { mz: 0, mx: i % 6 < 3 ? 1 : -1 }), env, TICK); expect(Math.hypot(b.vx, b.vz)).toBeLessThan(2.7);
    for (let i = 0; i < 12; i++) moveBody(m, b, go(0, { mz: 0 }), env, TICK); expect(b.crouch).toBe(0);
  });
  it('stops at a fence when walking, and vaults it from both sides', () => {
    for (const solid of [true, false]) for (const way of [1, -1]) {
      const { m, x, z } = fence(solid), b = body(x, z + way * 1.8), o = { mz: way };
      for (let i = 0; i < 40; i++) moveBody(m, b, go(0, o), env, TICK); expect((b.z - z) * way).toBeGreaterThan(0.3); expect((b.z - z) * way).toBeLessThan(0.7);
      let top = 0, n = 0; do { moveBody(m, b, go(n ? 0 : BTN.jump, { mz: n ? 0 : way }), env, TICK); top = Math.max(top, b.y); } while (++n < 40 && (b.vault > 0 || !b.ground));
      expect(top).toBeGreaterThan(0.5); expect((b.z - z) * way).toBeLessThan(-0.7); expect(b.y).toBe(0); expect(n).toBeLessThan(24);
    }
  });
  it('jumps on the spot when it looks away from the fence', () => { const { m, x, z } = fence(true), b = body(x, z + 0.8); moveBody(m, b, go(BTN.jump, { mz: 0, yaw: Math.PI }), env, TICK); expect(b.vault).toBe(0); expect(b.vy).toBeGreaterThan(5); });
  it('stops shots with a barrier, but not with rails or above it', () => {
    const a = fence(true), r = fence(false), hit = a.m.raycast(a.x, 0.8, a.z + 1, 0, 0, -1, 1.9)!; expect(hit.t).toBeCloseTo(1); expect(hit.nz).toBe(1); expect(a.m.raycast(a.x, 0.8, a.z - 1, 0, 0, 1, 1.9)!.nz).toBe(-1);
    expect(a.m.raycast(a.x, 1.3, a.z + 1, 0, 0, -1, 1.9)).toBeNull(); expect(r.m.raycast(r.x, 0.8, r.z + 1, 0, 0, -1, 1.9)).toBeNull();
  });
  it('hides whoever crouches behind a barrier', () => {
    const { m, x, z } = fence(true), w = new World(names, 1, rng(5), m); while (w.phase !== 'live') w.step(); w.twist = 0; w.crates = [];
    for (const f of w.fighters) { f.human = true; f.queue = []; f.trail = []; f.x = f.z = -50; } const a = w.fighters[0], b = w.fighters[FOE], cmd = { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: -0.05, b: BTN.fire, rt: 1e9 };
    for (const crouch of [1, 0]) { Object.assign(a, { x, z: z + 1.9, y: 0 }); Object.assign(b, { x, z: z - 0.7, y: 0, hp: 100, armor: 0, crouch, trail: [] }); w.arm(a, WEAPONS.findIndex((g) => g.id === 'ghost'), false); a.fireT = 0; w.apply(a, cmd, TICK); if (crouch) expect(b.hp).toBe(100); else expect(b.hp).toBeLessThan(100); }
  });
  it('puts fences on every map, and bots get over them', () => {
    for (const m of MAPS) expect(new Set(m.fences.map((f) => f.solid)).size, m.name).toBe(2);
    let n = 0; const w = new World(names, 1, rng(9), MAPS[0]), was = w.fighters.map(() => 0); for (let i = 0; i < 30 * 240; i++) { w.step(); w.events = []; w.fighters.forEach((f, k) => { if (f.vault > 0 && !was[k]) n++; was[k] = f.vault; }); } expect(n).toBeGreaterThan(3);
  });
});

describe('ground', () => {
  const env = { speed: 1, gravity: 18, jumps: 1, frozen: false }, still = { seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 0 };
  const at = (x: number, z: number): Body => ({ x, y: 0, z, vx: 5, vy: 0, vz: 0, ground: true, jumps: 0, held: false, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0 });
  it('slides on ice and launches from pads', () => {
    const peak = MAPS[2], [ix, iy, iw, ih] = peak.ice[0], wet = at((ix + iw / 2) * 2, (iy + ih / 2) * 2), dry = at((ix + iw / 2) * 2, (iy + ih / 2) * 2);
    const c = peak.heights.findIndex((_, n) => [0, 1, 2, 3].every((k) => peak.open(n + k) && !peak.ground[n + k] && !peak.floor[n + k])); [dry.x, dry.z] = peak.cellCenter(c);
    for (let i = 0; i < 6; i++) { moveBody(peak, dry, still, env, TICK); moveBody(peak, wet, still, env, TICK); }
    expect(wet.vx).toBeGreaterThan(dry.vx * 2);
    const [px, py] = MAPS[1].pads[0], b = at((px + 0.5) * 2, (py + 0.5) * 2); b.vx = 0; let top = 0;
    for (let i = 0; i < 30; i++) { moveBody(MAPS[1], b, still, env, TICK); top = Math.max(top, b.y); }
    expect(top).toBeGreaterThan(2);
  });
  it('stops rays at walls and floor', () => {
    expect(MAPS[0].raycast(53, 1.5, 7, 0, 0, -1, 90)!.t).toBeCloseTo(3);
    expect(MAPS[0].raycast(53, 1.5, 7, 0, -1, 0, 90)!.ny).toBe(1);
  });
});

if (process.env.SHOW) it('prints the maps', () => {
  for (const m of MAPS) {
    let s = `${m.name}\n`;
    const W = m.w; for (let j = 0; j < m.h; j++) { for (let i = 0; i < W; i++) { const c = j * W + i, h = m.heights[c] - m.floor[c]; s += m.heights[c] === WALL ? '#' : h > 3 ? 'V' : h > 2 ? 'T' : h > 0 ? 'c' : m.floor[c] ? (m.floor[c] < 1.1 ? '/' : '=') : m.ground[j * W + i] ? '~' : '.'; } s += '\n'; }
    console.log(s);
  }
});

it('counts the card draw down evenly, even when everyone has picked', () => {
  const w = new World(Array.from({ length: SQUAD_SIZE * 2 }, (_, i) => `B${i}`), 1), seen: number[] = [];
  w.seatHuman(0, 'Me'); w.chooseCard(w.fighters[0], 1);
  for (let i = 0; w.phase === 'draw' && i < 600; i++) { const s = Math.ceil(w.phaseT); if (seen.at(-1) !== s) seen.push(s); w.step(); }
  expect(seen).toEqual([5, 4, 3, 2, 1]);
});

it('never swaps the main weapon while a round is running', () => {
  let golden = 0;
  for (let n = 0; n < 3 || (!golden && n < 40); n++) {
    const w = new World(Array.from({ length: SQUAD_SIZE * 2 }, (_, i) => `B${i}`), 1, Math.random, MAPS[n % 3]); let held: number[] = [];
    for (let i = 0; w.phase !== 'done' && i < 60_000; i++) {
      w.step(); for (const e of w.events) { if (e.e === 'live') held = w.fighters.map((f) => f.packs[0].w); if (e.e === 'crate' && e.loot === 'golden') { golden++; expect(w.fighters[e.i as number].gold).toBe(true); } } w.events = [];
      if (w.phase === 'live') expect(w.fighters.map((f) => f.packs[0].w)).toEqual(held);
    }
  }
  expect(golden).toBeGreaterThan(0);
}, 60_000);
it('sells stronger weapons for match points, for one round', () => {
  const w = new World(Array.from({ length: SQUAD_SIZE * 2 }, (_, i) => `B${i}`), 1), f = w.fighters[0], organ = OFFERS.findIndex((o) => WEAPONS[o.w]?.id === 'organ'), live = () => { while (w.phase === 'draw') w.step(); };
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
    if (q.kind === 'melee') return;
    const w = new World(Array.from({ length: SQUAD_SIZE * 2 }, (_, k) => `B${k}`), 1), f = w.fighters[0]; w.seatHuman(0, 'Me'); while (w.phase === 'draw') w.step();
    w.arm(f, i, false); f.hp = 1e6; const full = f.ammo, ticks = Math.ceil((0.3 + 2.4 / q.rate) * 30);
    for (let k = 0; k < ticks; k++) w.apply(f, { seq: k, mx: 0, mz: 0, yaw: 0, pitch: 0.6, ay: 0, ap: 0.6, b: BTN.fire, rt: 0 }, TICK);
    expect(full - f.ammo, q.id).toBeGreaterThanOrEqual(Math.min(2, q.mag));
  });
});

it('puts the beacon on open floor within the site, right next to whoever planted it', () => {
  let seen = 0;
  for (let n = 0; n < 12; n++) {
    const w = new World(names, 1, rng(n + 40), MAPS[n % MAPS.length]); let was = '';
    for (let k = 0; k < 30 * 200 && w.phase !== 'done'; k++) {
      w.step(); const b = w.bomb;
      if (b.state === 'planted' && was !== 'planted') { seen++; const f = w.fighters[b.by]; expect(w.map.open(w.map.cellAt(b.x, b.z))).toBe(true); expect(w.map.siteAt(b.x, b.z)).toBe(b.site); expect(Math.hypot(b.x - f.x, b.z - f.z)).toBeLessThan(0.8); }
      was = b.state;
    }
  }
  expect(seen).toBeGreaterThan(0);
}, 60_000);

describe('classes', () => {
  const at = (id: string) => CLASSES.findIndex((q) => q.id === id), weapon = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  it('has one weapon for each class that nobody else is ever dealt', () => {
    expect(new Set(CLASSES.map((q) => q.w)).size).toBe(CLASSES.length); for (const q of CLASSES) expect(WEAPONS[q.w]).toBeDefined();
    const own = new Set(CLASSES.map((q) => q.w));
    for (let n = 0; n < 40; n++) for (const f of new World(names, 1, rng(n + 1)).fighters) { expect(f.cards[0].w).toBe(CLASSES[f.cls].w); for (const q of f.cards.slice(1)) expect(own.has(q.w)).toBe(false); }
  });
  it('counts at once before the round and from the next round after that', () => {
    const w = new World(names, 1, rng(3)), f = w.fighters[0]; f.human = true; w.chooseClass(f, at('medic')); w.chooseCard(f, 0); expect(f.weapon).toBe(weapon('lifeline'));
    w.chooseClass(f, at('heavy')); expect(f.weapon).toBe(weapon('bastion')); expect(f.armor).toBeGreaterThanOrEqual(40);
    while (w.phase !== 'live') w.step(); w.chooseClass(f, at('sniper')); expect(f.cls).toBe(at('heavy')); expect(f.nextCls).toBe(at('sniper'));
    w.chooseClass(f, 99); w.chooseClass(f, -1); expect(f.nextCls).toBe(at('sniper'));
    do w.step(); while (!['draw', 'done'].includes(w.phase)); expect(f.cls).toBe(at('sniper')); expect(f.cards[0].w).toBe(weapon('ghost'));
  });
  it('gives each class its advantage', () => {
    expect(loadTime(2, at('assault'))).toBeLessThan(loadTime(2, at('medic'))); expect(workTime(0, 0, at('engineer'))).toBeLessThan(workTime(0, 0, at('heavy')));
    const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.crates = []; for (const f of w.fighters) { f.human = true; f.queue = []; f.cls = at('heavy'); }
    const [a, b] = w.fighters; a.cls = at('medic'); b.hp = 70; b.perk = 0; Object.assign(b, { x: a.x + 1, z: a.z }); const far = w.fighters[FOE2]; far.hp = 70; for (let n = 0; n < 60; n++) w.step(); expect(b.hp).toBeGreaterThan(77); expect(far.hp).toBe(70);
  });
});

describe('cover that breaks', () => {
  const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 1e9, ...o }), weapon = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  /** Somebody two metres south of a prop with open floor on both sides, and an enemy two metres north of it. */
  const across = (kind: string) => {
    for (const map of MAPS) for (let n = 0; n < map.props.length; n++) {
      const p = map.props[n], c = p.y * map.w + p.x; if (p.prop !== kind || p.base || ![1, 2].every((k) => map.open(c + map.w * k) && map.open(c - map.w * k) && !map.floor[c + map.w * k] && !map.floor[c - map.w * k])) continue;
      const w = new World(names, 1, rng(5), map); while (w.phase !== 'live') w.step(); w.twist = 0; w.crates = []; for (const f of w.fighters) { f.human = true; f.queue = []; f.trail = []; f.armor = 0; f.perk = 0; f.x = f.z = -50; f.cls = 0; }
      const [x, z] = map.cellCenter(c), a = w.fighters[0], b = w.fighters[FOE]; Object.assign(a, { x, z: z + 3, y: 0 }); Object.assign(b, { x, z: z - 3, y: 0, hp: 100 }); return { w, a, b, n, c, map };
    }
    throw new Error(`no ${kind} in the open`);
  };
  const fire = (w: World, f: (typeof w.fighters)[0], id: string, times: number, ap = -0.12) => { for (let n = 0; n < times; n++) { w.arm(f, weapon(id), false); f.fireT = 0; f.queue = [cmd({ b: BTN.fire, ap })] as never; w.step(); f.queue = [cmd({ ap })] as never; w.step(); } };
  it('lets bullets through wood with less force, and with all of it for the marksman rifle', () => {
    const one = across('crate'); fire(one.w, one.a, 'chugger', 1); const weak = 100 - one.b.hp; const two = across('crate'); fire(two.w, two.a, 'ghost', 1); const full = 100 - two.b.hp;
    expect(weak).toBeGreaterThan(5); expect(weak).toBeLessThan(WEAPONS[weapon('chugger')].dmg * 0.7); expect(full).toBeGreaterThanOrEqual(WEAPONS[weapon('ghost')].dmg * 0.95);
  });
  it('breaks a crate after enough hits, opens the way, and puts it back next round', () => {
    const { w, a, b, n, c, map } = across('crate'); b.x = -50; fire(w, a, 'chugger', 3); expect(w.map.standing(n)).toBe(true); fire(w, a, 'chugger', 9);
    expect(w.map.standing(n)).toBe(false); expect(w.map.open(c)).toBe(true); expect(map.open(c)).toBe(false); expect(map.broken).toBe('');
    const client = map.fork(); client.setBroken(w.map.broken); expect([...client.heights]).toEqual([...w.map.heights]);
    while (w.phase !== 'draw') w.step(); expect(w.map.standing(n)).toBe(true); expect(w.map.open(c)).toBe(false);
  });
  it('sets off a barrel that hurts whoever stands next to it', () => {
    const { w, a, b, n } = across('barrel'); b.z += 1; a.z += 3; fire(w, a, 'chugger', 3, -0.17); expect(w.map.standing(n)).toBe(false); expect(b.hp).toBeLessThan(90);
  });
  it('is stopped by sandbags and walls', () => { const { w, a, b, n } = across('counter'); fire(w, a, 'ghost', 6, -0.2); expect(b.hp).toBe(100); expect(w.map.standing(n)).toBe(true); });
});
