import { expect, it } from 'vitest';
import { Turn, type Start } from '../src/client/turn.ts';

const from: Start = { yaw: 1, pitch: 0.2, zoom: 1, low: -0.5, high: 1, near: 5 };
const made = () => { const t = new Turn(); t.reset(from); return t; };

it('swings until somebody touches it, and stays where it was caught', () => {
  const t = made(); t.update(1); const seen = t.angle; expect(seen).not.toBe(1); t.grab(); expect(t.angle).toBeCloseTo(seen); t.letGo(); t.update(1); expect(t.angle).toBeCloseTo(seen);
});
it('keeps spinning for a moment after a flick', () => {
  const t = made(); t.grab(); for (let i = 0; i < 5; i++) t.drag(0.1, 0, 1 / 60); t.letGo(); const at = t.angle; t.update(0.1); expect(t.angle).toBeGreaterThan(at);
  for (let i = 0; i < 600; i++) t.update(1 / 60); const rest = t.angle; t.update(0.1); expect(t.angle).toBeCloseTo(rest, 5);
});
it('stays within its limits, and centres again from afar', () => {
  const t = made(); t.grab(); t.drag(0, 9); expect(t.pitch).toBe(1); t.drag(0, -9); expect(t.pitch).toBe(-0.5);
  t.pan(1, 1); expect(t.panX).toBe(0); t.closer(99); expect(t.zoom).toBe(5); t.pan(9, -9); expect(t.panX).toBeCloseTo(0.8); expect(t.panY).toBeCloseTo(-0.8); t.closer(0.001); expect([t.zoom, t.panX]).toEqual([1, 0]); expect(t.panY).toBeCloseTo(0);
  t.reset(); expect([t.yaw, t.pitch]).toEqual([1, 0.2]);
});
