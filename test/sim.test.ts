import { describe, expect, it } from 'vitest';
import { AUTO_DEPLOY, BASIC, BTN, CLASSES, NADE_BITS, HOLD_EVERY, MATCH_TIME, MEND_TIME, POINT, POINTS, RESPAWN_TIME, SCORE_GOAL, SKILLS, SLOT_BITS, SQUAD_SIZE, TICK, WEAPONS, loadTime } from '../src/sim/config.ts';
import { MAPS, WALL } from '../src/sim/map.ts';
import { moveBody, type Body } from '../src/sim/move.ts';
import { World, lowOf, veiled } from '../src/sim/world.ts';

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const names = [...'abcdefghijklmnop'];
/** Enemies of fighter 0, and a long open lane on the first map: whoever stands at its south end has a clear view north. */
const FOE = SQUAD_SIZE, FOE2 = SQUAD_SIZE + 1, LANE = { x: 41, z: 43 };

describe.each(MAPS.map((m) => [m.name, m] as const))('%s', (_, map) => {
  const W = map.w, H = map.h, cellAt = (x: number, z: number) => map.cellAt(x, z);
  it('is closed at the border and connects spawns, points, crates and pads', () => {
    for (let i = 0; i < W; i++) for (const j of [0, H - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    for (let j = 0; j < H; j++) for (const i of [0, W - 1]) expect(map.heights[j * W + i]).toBe(WALL);
    const f = map.distanceField(cellAt(...map.spawns[0][0]));
    for (const p of [...map.spawns.flat(), ...map.crateSpots, ...map.ammoSpots, ...map.points.map((p): [number, number] => [p.x, p.z])]) expect(f[cellAt(...p)], `cell ${p.map((v) => v / 2 - 0.5)}`).toBeLessThan(65535);
    for (const [x, y] of map.pads) expect(f[y * W + x]).toBeLessThan(65535);
    // No open floor may be walled in.
    map.heights.forEach((_, c) => { if (map.open(c)) expect(f[c], `cell ${c % W},${Math.floor(c / W)}`).toBeLessThan(65535); });
  });
  it('has points with room to stand, as far from one side as from the other', () => {
    expect(map.points.length).toBeGreaterThanOrEqual(3); expect(new Set(map.points.map((p) => p.name)).size).toBe(map.points.length);
    const far = map.spawns.map((s) => map.distanceField(cellAt(...s[0]))), sum = (k: number) => map.points.reduce((a, p) => a + far[k][p.cell], 0);
    for (const [k, p] of map.points.entries()) { expect(p.cells.length, p.name).toBeGreaterThan(20); expect(map.pointAt(p.x, p.z)).toBe(k); for (const s of map.spawns.flat()) expect(Math.hypot(s[0] - p.x, s[1] - p.z)).toBeGreaterThan(12); }
    expect(sum(0) / sum(1)).toBeGreaterThan(0.75); expect(sum(0) / sum(1)).toBeLessThan(1.34);
  });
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
    const hit = (yaw: number, gap: number) => { const w = live(), { a, b } = duel(w, 'popper', gap); w.rand = () => 0.99; w.swap(a, 2); a.fireT = 0; b.yaw = yaw; w.apply(a, cmd({ b: BTN.fire }), TICK); return b.hp; };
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
  it('pierces, slows and marks', () => {
    let w = live(), d = duel(w, 'woofer'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.hp).toBeLessThan(100); expect(d.c.hp).toBeLessThan(100);
    w = live(); d = duel(w, 'hose'); const v = w.envOf(d.b).speed; for (let i = 0; i < 6; i++) w.apply(d.a, cmd({ b: 1 }), TICK); expect(w.envOf(d.b).speed).toBeCloseTo(v * 0.6);
    w = live(); d = duel(w, 'labeler'); w.apply(d.a, cmd({ b: 1 }), TICK); expect(d.b.markT).toBeGreaterThan(3);
  });
});

describe('grenades', () => {
  const cmd = (kind: number, o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: BTN.jar | (kind << NADE_BITS), rt: 1e9, ...o });
  const live = () => { const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.fighters.forEach((f, i) => { f.human = true; f.queue = []; f.armor = 0; Object.assign(f, { x: 51 + i * 2, z: 7, y: 0 }); }); w.crates = []; Object.assign(w.fighters[0], { ...LANE }); return w; };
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
  const live = (cls: number) => { const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.fighters.forEach((f, i) => { f.human = true; f.queue = []; f.armor = 0; f.cls = 0; Object.assign(f, { x: 51 + i * 2, z: 7, y: 0, yaw: 0 }); }); w.crates = []; const a = w.fighters[0]; Object.assign(a, { ...LANE, cls }); w.arm(a, 2, false); w.events = []; return { w, a, foe: w.fighters[FOE] }; };
  it('gives every class its own second weapon and skill', () => {
    for (const c of CLASSES) { if (c.price) expect(c.p).toBe(-1); else expect(WEAPONS[c.p].carried).toBe(true); expect(SKILLS[c.skill]).toBeDefined(); expect(CLASSES[c.kin].price).toBe(0); } expect(new Set(CLASSES.map((c) => c.skill)).size).toBe(CLASSES.length); expect(SKILLS.length).toBe(CLASSES.length);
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
    const { m, x, z } = fence(true), w = new World(names, 1, rng(5), m); while (w.phase !== 'live') w.step(); w.crates = [];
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

it('counts down evenly before the match, and starts early once every person is ready', () => {
  const w = new World(names, 1), seen: number[] = []; w.seatHuman(0, 'Me');
  for (let i = 0; w.phase === 'ready' && i < 600; i++) { const s = Math.ceil(w.phaseT); if (seen.at(-1) !== s) seen.push(s); w.step(); }
  expect(seen).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  const v = new World(names, 1); v.seatHuman(0, 'Me'); v.deploy(v.fighters[0], -1); let n = 0; while (v.phase === 'ready') { v.step(); n++; } expect(n).toBeLessThan(65);
});

it('never swaps the main weapon during a life', () => {
  let golden = 0;
  for (let n = 0; n < 3; n++) {
    const w = new World(names, 1, rng(n + 20), MAPS[n]), held = w.fighters.map((f) => f.packs[0].w);
    for (let i = 0; w.phase !== 'done' && i < 30 * 200; i++) {
      w.step(); for (const e of w.events) { const k = e.i as number; if (e.e === 'live') w.fighters.forEach((f, q) => { held[q] = f.packs[0].w; }); if (e.e === 'spawn') held[k] = w.fighters[k].packs[0].w; if (e.e === 'crate' && e.loot === 'golden') golden++; } w.events = [];
      if (w.phase === 'live') expect(w.fighters.map((f) => f.packs[0].w)).toEqual(held);
    }
  }
  expect(golden).toBeGreaterThan(0);
}, 60_000);

describe('conquest', () => {
  /** A running match in which nobody moves by themselves. Everybody stands far away from every point. */
  const live = (map = MAPS[0]) => { const w = new World(names, 1, rng(5), map); while (w.phase !== 'live') w.step(); for (const f of w.fighters) { f.human = true; f.queue = []; f.cls = 0; f.x = f.z = -50; f.safeT = 0; } w.crates = []; w.events = []; return w; };
  const run = (w: World, secs: number) => { for (let i = 0; i < Math.round(secs * 30); i++) w.step(); }, stand = (w: World, k: number, ...ids: number[]) => { for (const i of ids) Object.assign(w.fighters[i], { x: w.map.points[k].x, z: w.map.points[k].z, hp: 100 }); }, away = (w: World, ...ids: number[]) => { for (const i of ids) w.fighters[i].x = w.fighters[i].z = -50; };
  const knock = (w: World, i: number) => { const f = w.fighters[i]; f.armor = f.safeT = 0; w.hurt(f, w.fighters[i < SQUAD_SIZE ? FOE : 0], 999, false, 0, 0, 0); return f; };
  it('takes a neutral point, then turns it over to the other side in two steps', () => {
    const w = live(); stand(w, 0, 0); run(w, POINT.time - 0.5); expect(w.flags[0].owner).toBe(-1); run(w, 1); expect(w.flags[0].owner).toBe(0); expect(w.fighters[0].points).toBe(POINTS.take);
    away(w, 0); stand(w, 0, FOE); run(w, POINT.time + 0.5); expect(w.flags[0].owner).toBe(-1); expect(w.fighters[FOE].points).toBe(POINTS.free); run(w, POINT.time); expect(w.flags[0].owner).toBe(1);
    expect(w.events.filter((e) => e.e === 'take' || e.e === 'free').map((e) => [e.e, e.squad])).toEqual([['take', 0], ['free', 1], ['take', 1]]);
  });
  it('goes faster with more people or an engineer, and not at all while both sides are equal', () => {
    const lean = (set: (w: World) => void) => { const w = live(); set(w); run(w, 2); return Math.abs(w.flags[0].lean); }, one = lean((w) => stand(w, 0, 0));
    expect(lean((w) => stand(w, 0, 0, 1, 2))).toBeGreaterThan(one * 1.5); expect(lean((w) => { stand(w, 0, 0); w.fighters[0].cls = 2; })).toBeGreaterThan(one * 1.1); expect(lean((w) => stand(w, 0, 0, FOE))).toBe(0);
  });
  it('gives the side a point of score for each knockout and for holding', () => {
    const w = live(); knock(w, FOE); expect(w.score).toEqual([1, 0]); w.flags[0].owner = w.flags[1].owner = 1; w.flags[0].lean = w.flags[1].lean = 1; run(w, HOLD_EVERY + 0.1); expect(w.score).toEqual([1, 2]);
  });
  it('brings people back after a few seconds, when they ask for it or by themselves', () => {
    const w = live(), a = knock(w, 0), b = knock(w, 1); expect(a.alive).toBe(false); w.deploy(a, -1); run(w, RESPAWN_TIME - 0.2); expect(a.alive).toBe(false); run(w, 0.4); expect([a.alive, a.hp, b.alive]).toEqual([true, 100, false]);
    expect(w.map.spawns[0].some(([x, z]) => Math.hypot(a.x - x, a.z - z) < 1)).toBe(true); expect(a.safeT).toBeGreaterThan(0); w.hurt(a, w.fighters[FOE], 50, false, 0, 0, 0); expect(a.hp).toBe(100);
    run(w, AUTO_DEPLOY - RESPAWN_TIME); expect(b.alive).toBe(true);
  });
  it('lands at a point of the own side, and at the base when somebody attacks it', () => {
    for (const map of MAPS) for (const attacked of [false, true]) {
      const w = live(map), a = knock(w, 0), p = map.points[1]; w.flags[1].owner = 0; w.flags[1].lean = -1; if (attacked) stand(w, 1, FOE); w.deploy(a, 1); run(w, RESPAWN_TIME + 0.1);
      expect(a.alive).toBe(true); expect(w.map.open(w.map.cellAt(a.x, a.z))).toBe(true); expect(Math.hypot(a.x - p.x, a.z - p.z) < 26).toBe(!attacked);
    }
  });
  it('takes points for a better class, for one life', () => {
    const w = live(), a = w.fighters[0], elite = CLASSES.findIndex((c) => c.price > 0), price = CLASSES[elite].price; expect(CLASSES.filter((c) => !c.price)).toHaveLength(BASIC); w.chooseClass(a, 1, 2);
    a.points = price - 1; w.chooseClass(a, elite); expect(a.nextCls).toBe(1); a.points = price + 40; w.chooseClass(a, elite); expect([a.cls, a.points]).toEqual([0, price + 40]);
    knock(w, 0); w.deploy(a, -1); run(w, RESPAWN_TIME + 0.1); expect([a.cls, a.points, a.weapon, a.armor]).toEqual([elite, 40, CLASSES[elite].w, CLASSES[elite].armor]);
    knock(w, 0); w.deploy(a, -1); run(w, RESPAWN_TIME + 0.1); expect([a.cls, a.points, a.weapon]).toEqual([1, 40, CLASSES[1].arms[2]]);
  });
  it('ends at the goal or when time runs out, and goes on while both sides are even', () => {
    let w = live(); w.score = [SCORE_GOAL - 1, 3]; knock(w, FOE); w.step(); expect([w.phase, w.winner, w.reason]).toEqual(['done', 0, 'Score reached']);
    w = live(); w.score = [7, 7]; run(w, 1); w.phaseT = 0.5; run(w, 2); expect(w.phase).toBe('live'); knock(w, 0); w.step(); expect([w.phase, w.winner, w.reason]).toEqual(['done', 1, 'Time ran out']); expect(MATCH_TIME).toBe(600);
  });
});

it('keeps firing every weapon while the trigger is held', () => {
  WEAPONS.forEach((q, i) => {
    if (q.kind === 'melee') return;
    const w = new World(Array.from({ length: SQUAD_SIZE * 2 }, (_, k) => `B${k}`), 1), f = w.fighters[0]; w.seatHuman(0, 'Me'); while (w.phase === 'ready') w.step();
    w.arm(f, i, false); f.hp = 1e6; const full = f.ammo, ticks = Math.ceil((0.3 + 2.4 / q.rate) * 30);
    for (let k = 0; k < ticks; k++) w.apply(f, { seq: k, mx: 0, mz: 0, yaw: 0, pitch: 0.6, ay: 0, ap: 0.6, b: BTN.fire, rt: 0 }, TICK);
    expect(full - f.ammo, q.id).toBeGreaterThanOrEqual(Math.min(2, q.mag));
  });
});

describe('classes', () => {
  const at = (id: string) => CLASSES.findIndex((q) => q.id === id), weapon = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  it('gives every class its own weapons', () => {
    const all = CLASSES.flatMap((q) => q.arms); expect(new Set(all).size).toBe(all.length); for (const q of CLASSES) { if (q.price) expect(q.arms).toHaveLength(1); else expect(q.arms.length).toBeGreaterThanOrEqual(3); expect(q.w).toBe(q.arms[0]); for (const w of q.price ? q.arms : [...q.arms, q.p]) expect(WEAPONS[w]).toBeDefined(); }
    expect(WEAPONS.filter((w, i) => !w.carried && !all.includes(i))).toEqual([]);
  });
  it('counts at once before the match and with the next life after that', () => {
    const w = new World(names, 1, rng(3)), f = w.fighters[0]; f.human = true; w.chooseClass(f, at('medic')); expect(f.weapon).toBe(weapon('lifeline'));
    w.chooseClass(f, at('heavy'), 1); expect(f.weapon).toBe(weapon('popcorn')); expect(f.armor).toBe(40);
    while (w.phase !== 'live') w.step(); w.chooseClass(f, at('sniper')); expect(f.cls).toBe(at('heavy')); expect(f.nextCls).toBe(at('sniper'));
    w.chooseClass(f, 99); w.chooseClass(f, -1); expect(f.nextCls).toBe(at('sniper')); f.safeT = f.armor = 0; w.hurt(f, w.fighters[FOE], 999, false, 0, 0, 0); w.deploy(f, -1);
    for (let i = 0; i < 30 * (RESPAWN_TIME + 1); i++) w.step(); expect(f.cls).toBe(at('sniper')); expect(f.packs[0].w).toBe(weapon('ghost'));
  });
  it('gives each class its advantage', () => {
    expect(loadTime(2, at('assault'))).toBeLessThan(loadTime(2, at('medic'))); expect(CLASSES[at('engineer')].take).toBeGreaterThan(CLASSES[at('heavy')].take);
    const w = new World(names, 1, rng(5)); while (w.phase !== 'live') w.step(); w.crates = []; for (const f of w.fighters) { f.human = true; f.queue = []; f.cls = at('heavy'); }
    const [a, b] = w.fighters; a.cls = at('medic'); b.hp = 70; Object.assign(b, { x: a.x + 1, z: a.z }); const far = w.fighters[FOE2]; far.hp = 70; for (let n = 0; n < 60; n++) w.step(); expect(b.hp).toBeGreaterThan(77); expect(far.hp).toBe(70);
  });
});

describe('cover that breaks', () => {
  const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 1e9, ...o }), weapon = (s: string) => WEAPONS.findIndex((g) => g.id === s);
  /** Somebody two metres south of a prop with open floor on both sides, and an enemy two metres north of it. */
  const across = (kind: string) => {
    for (const map of MAPS) for (let n = 0; n < map.props.length; n++) {
      const p = map.props[n], c = p.y * map.w + p.x; if (p.prop !== kind || p.base || ![1, 2].every((k) => map.open(c + map.w * k) && map.open(c - map.w * k) && !map.floor[c + map.w * k] && !map.floor[c - map.w * k])) continue;
      const w = new World(names, 1, rng(5), map); while (w.phase !== 'live') w.step(); w.crates = []; for (const f of w.fighters) { f.human = true; f.queue = []; f.trail = []; f.armor = 0; f.x = f.z = -50; f.cls = 0; }
      const [x, z] = map.cellCenter(c), a = w.fighters[0], b = w.fighters[FOE]; Object.assign(a, { x, z: z + 3, y: 0 }); Object.assign(b, { x, z: z - 3, y: 0, hp: 100 }); return { w, a, b, n, c, map };
    }
    throw new Error(`no ${kind} in the open`);
  };
  const fire = (w: World, f: (typeof w.fighters)[0], id: string, times: number, ap = -0.12) => { for (let n = 0; n < times; n++) { w.arm(f, weapon(id), false); f.fireT = 0; f.queue = [cmd({ b: BTN.fire, ap })] as never; w.step(); f.queue = [cmd({ ap })] as never; w.step(); } };
  it('lets bullets through wood with less force, and with all of it for the marksman rifle', () => {
    const one = across('crate'); fire(one.w, one.a, 'chugger', 1); const weak = 100 - one.b.hp; const two = across('crate'); fire(two.w, two.a, 'ghost', 1); const full = 100 - two.b.hp;
    expect(weak).toBeGreaterThan(5); expect(weak).toBeLessThan(WEAPONS[weapon('chugger')].dmg * 0.7); expect(full).toBeGreaterThanOrEqual(WEAPONS[weapon('ghost')].dmg * 0.95);
  });
  it('breaks a crate after enough hits opens the way, and puts it back once nobody is close', () => {
    const { w, a, b, n, c, map } = across('crate'); b.x = -50; fire(w, a, 'chugger', 3); expect(w.map.standing(n)).toBe(true); fire(w, a, 'chugger', 9);
    expect(w.map.standing(n)).toBe(false); expect(w.map.open(c)).toBe(true); expect(map.open(c)).toBe(false); expect(map.broken).toBe('');
    const client = map.fork(); client.setBroken(w.map.broken); expect([...client.heights]).toEqual([...w.map.heights]);
    b.x = a.x; b.z = a.z; for (let i = 0; i < 30 * (MEND_TIME + 1); i++) w.step(); expect(w.map.standing(n)).toBe(false); b.x = a.x = -50; w.step(); expect(w.map.standing(n)).toBe(true); expect(w.map.open(c)).toBe(false); expect(w.map.broken.replace(/0/g, '')).toBe('');
  });
  it('sets off a barrel that hurts whoever stands next to it', () => {
    const { w, a, b, n } = across('barrel'); b.z += 1; a.z += 3; fire(w, a, 'chugger', 3, -0.17); expect(w.map.standing(n)).toBe(false); expect(b.hp).toBeLessThan(90);
  });
  it('is stopped by sandbags and walls', () => { const { w, a, b, n } = across('counter'); fire(w, a, 'ghost', 6, -0.2); expect(b.hp).toBe(100); expect(w.map.standing(n)).toBe(true); });
});

describe('classes for points', () => {
  const at = (id: string) => CLASSES.findIndex((q) => q.id === id), cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, ay: 0, ap: 0, b: 0, rt: 1e9, ...o });
  /** Fighter 0 as the class, 3 metres south of an assault trooper who looks the same way unless told otherwise. */
  const duel = (id: string, gap = 3) => {
    const w = new World(names, 1, rng(9)); while (w.phase !== 'live') w.step(); w.crates = []; for (const f of w.fighters) { f.human = true; f.queue = []; f.safeT = 0; }
    const [a] = w.fighters, b = w.fighters[FOE]; a.points = 1e4; b.cls = 0; a.nextCls = at(id); a.nextArm = 0; (w as unknown as { kit(f: typeof a): void }).kit(a); a.fireT = 0; Object.assign(a, { x: LANE.x, z: LANE.z, y: 0, trail: [], yaw: 0 }); Object.assign(b, { x: LANE.x, z: LANE.z - gap, y: 0, trail: [], hp: 100, armor: 0, yaw: 0 }); w.rand = () => 0.5; return { w, a, b };
  };
  const act = (w: World, f: World['fighters'][0], o: object, s: number) => { for (let i = 0; i < s * 30; i++) { w.apply(f, cmd(o), TICK); w.step(); } };
  it('gives them one weapon, no grenades and a stated weakness', () => {
    for (const c of CLASSES.filter((q) => q.price)) { expect(c.flaw).not.toBe(''); const { a } = duel(c.id); expect(a.nades).toEqual([0, 0, 0, 0]); expect(a.packs.filter((p) => WEAPONS[p.w].kind !== 'melee').length).toBeLessThan(2); expect([a.hp, a.armor]).toEqual([c.hp, c.armor]); }
  });
  it('lets the infiltrator cut somebody down at once from behind, in two blows from the front, and dodge in a dash', () => {
    let { w, a, b } = duel('commando', 1.5); w.apply(a, cmd({ b: BTN.fire }), TICK); expect(b.alive).toBe(false);
    ({ w, a, b } = duel('commando', 1.5)); b.yaw = Math.PI; w.apply(a, cmd({ b: BTN.fire }), TICK); expect(b.hp).toBe(25); a.fireT = 0; w.apply(a, cmd({ b: BTN.fire }), TICK); expect(b.alive).toBe(false);
    w.apply(a, cmd({ b: BTN.skill }), TICK); w.hurt(a, b, 50, false, 0, 0, 0); expect(a.hp).toBe(100); act(w, a, {}, 0.5); w.hurt(a, b, 50, false, 0, 0, 0); expect(a.hp).toBe(50);
    act(w, a, {}, 2.2); expect(a.cool).toBe(0);
  });
  it('hides the hunter until the shot, which shows them to everybody', () => {
    const { w, a, b } = duel('hunter', 12); w.apply(a, cmd({ b: BTN.skill }), TICK); expect(w.cloaked(a)).toBe(true); expect(w.unseen(a, b.x, b.z)).toBe(true); expect(w.unseen(a, a.x, a.z - 3)).toBe(false);
    w.apply(a, cmd({ b: BTN.fire }), TICK); expect(b.alive).toBe(false); expect(w.cloaked(a)).toBe(false); expect(a.markT).toBeGreaterThan(2); expect(a.ammo).toBe(0);
    const h = duel('hunter'); h.w.apply(h.a, cmd({ b: BTN.skill }), TICK); h.w.hurt(h.a, h.b, 5, false, 0, 0, 0); expect(h.w.cloaked(h.a)).toBe(false);
  });
  it('lifts the rocketeer off the ground until the tank is empty, and takes no point from the air', () => {
    const { w, a } = duel('rocketeer'), p = w.map.points[0]; Object.assign(a, { x: p.x, z: p.z }); for (let i = 0; i < 60; i++) w.apply(a, cmd({ b: BTN.skill }), TICK); expect(a.y).toBeGreaterThan(2.6); expect(a.y).toBeLessThan(3.6); w.step(); expect(w.flags[0].n[0]).toBe(0);
    for (let i = 0; i < 90; i++) w.apply(a, cmd({ b: BTN.skill }), TICK); expect(a.y).toBeLessThan(1); act(w, a, {}, 1); expect(a.ground).toBe(true); expect(w.flags[0].n[0]).toBe(1); act(w, a, {}, 5); expect(a.cool).toBe(0);
  });
  it('protects the juggernaut from the front only', () => {
    const { w, a, b } = duel('juggernaut'); w.hurt(a, b, 100, false, 0, 0, 0); expect([a.hp, a.armor]).toEqual([90, 110]); a.yaw = Math.PI; w.hurt(a, b, 50, false, 0, 0, 0); expect([a.hp, a.armor]).toEqual([10, 110]);
    a.hp = 100; a.yaw = 0; w.apply(a, cmd({ b: BTN.jump }), TICK); expect(a.ground).toBe(true); w.apply(a, cmd({ b: BTN.skill }), TICK); const z = a.z; act(w, a, { mz: 1 }, 1); expect(Math.abs(a.z - z)).toBeLessThan(0.2);
    act(w, a, {}, 5); const from = a.z; act(w, a, { mz: 1 }, 1); expect(from - a.z).toBeGreaterThan(1.5); expect(from - a.z).toBeLessThan(4);
  });
});
