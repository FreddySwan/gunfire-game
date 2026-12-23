import { describe, expect, it } from 'vitest';
import { FETCHED, LET_GO, SEATED, bend, plantAt, reach, reloadAt, squat, stride, type Handling, type P3 } from '../src/client/anim.ts';

const rifle: Handling = { hold: [0, 0, -0.37], grab: [0, -0.16, -0.17], exit: [0, -1, 0], handle: [0.05, 0.1, 0], pull: 0.12 };
const far = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('reload', () => {
  it('starts and ends with the hand on the weapon', () => {
    for (const k of [0, 1]) expect(reloadAt(k, rifle)).toMatchObject({ hand: rifle.hold, clip: [0, 0, 0], shown: true, tilt: 0, bolt: 0 });
  });
  it('takes the old magazine away before the new one goes in', () => {
    expect(reloadAt(LET_GO - 0.01, rifle).shown).toBe(true);
    expect(reloadAt((LET_GO + FETCHED) / 2, rifle).shown).toBe(false);
    expect(reloadAt(SEATED + 0.01, rifle)).toMatchObject({ shown: true, clip: [0, 0, 0] });
  });
  it('never makes the hand jump', () => {
    let last = reloadAt(0, rifle).hand;
    for (let k = 0.005; k <= 1; k += 0.005) { const h = reloadAt(k, rifle).hand; expect(far(h, last)).toBeLessThan(0.09); last = h; }
  });
});

describe('joints', () => {
  it('keeps both halves of an arm at their length', () => {
    const s: P3 = [0, 0, 0], t: P3 = [0.2, -0.1, -0.4], e = bend(s, t, [1, -1, 0], 0.3, 0.3);
    expect(far(s, e)).toBeCloseTo(0.3); expect(far(e, t)).toBeCloseTo(0.3);
  });
  it('stretches evenly when something is out of reach', () => expect(bend([0, 0, 0], [0, 0, -1], [0, -1, 0], 0.3, 0.3)[2]).toBeCloseTo(-0.5));
  it('lowers the hip by what was asked for', () => expect(reach(squat(0)) - reach(squat(0.12))).toBeCloseTo(0.12, 1));
  it('bends the knee while the leg swings forward, and only backwards', () => {
    expect(stride(0, 1).knee).toBeGreaterThan(stride(Math.PI, 1).knee + 0.8);
    for (let p = 0; p < 6.3; p += 0.1) expect(stride(p, 1).knee).toBeGreaterThan(0);
  });
});

it('sets the Boombox down on the floor before the buttons are pressed', () => {
  expect(plantAt(0, 0, -0.35).box[2]).toBeGreaterThan(0);
  expect(plantAt(0.45, 1.3, -0.35).box).toMatchObject({ 1: -0.35, 2: -0.55 });
});
