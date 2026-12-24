import { describe, expect, it } from 'vitest';
import { HIPS, LEG, dutyOf, footAt, hipsAt, strideOf } from '../src/client/gait.ts';

const STYLES: [string, number, number, boolean][] = [['backwards', 0, 5.4, true], ['run', 1, 5.4, false], ['between', 1.5, 6, false], ['sprint', 2, 6.75, false]];
describe.each(STYLES)('gait: %s', (_, drive, speed, back) => {
  const stride = strideOf(speed, back), duty = dutyOf(drive, stride), at = (t: number) => footAt(t, drive, duty);
  // The ball of the foot, which carries the runner
  const ball = (t: number) => { const f = at(t), up = LEG.ankle - LEG.tread; return { x: f.x + LEG.ball * Math.cos(f.pitch) + up * Math.sin(f.pitch), y: f.y + LEG.ball * Math.sin(f.pitch) - up * Math.cos(f.pitch) }; };
  it('keeps a foot on the ground where it landed', () => {
    const from = ball(0).x; for (let k = 0; k <= 0.99; k += 0.05) expect(Math.abs(ball(k * duty).x + k * duty * stride - from)).toBeLessThan(0.02);
  });
  it('has both feet in the air between two steps', () => { expect(duty).toBeLessThan(0.45); for (const t of [duty + 0.02, 0.48]) for (const q of [t, t + 0.5]) expect(ball(q).y).toBeGreaterThan(LEG.tread); });
  it('moves without jumps and never through the floor', () => {
    const n = 400; for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.03); expect(Math.abs(b.pitch - a.pitch)).toBeLessThan(0.12); expect(ball(i / n).y).toBeGreaterThan(LEG.tread - 0.002); }
  });
  it('stays within reach of the leg while on the ground', () => { for (let k = 0; k <= 1; k += 0.05) { const f = at(k * duty * 0.999); expect(Math.hypot(f.x, hipsAt(k * duty, duty) - f.y)).toBeLessThan((LEG.thigh + LEG.shin) * 1.03); } });
});
it('takes longer steps when faster', () => { expect(strideOf(6.75)).toBeGreaterThan(strideOf(5.4)); expect(hipsAt(0.4, 0.23)).toBeGreaterThan(HIPS); });
