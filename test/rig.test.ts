import { expect, it } from 'vitest';
import { Rig } from '../src/client/rig.ts';
import { MAPS } from '../src/sim/map.ts';

const dt = 1 / 60;
it('moves the camera evenly while walking past crates and corners', () => {
  for (const map of MAPS) {
    const rig = new Rig(), a = map.spawns[0][1]; let inside = 0, [x, z] = a, last: number[] | null = null, worst = 0, yaw = map.spawnYaw(x, z);
    const goal = map.points[0].cells[5];
    for (let i = 0; i < 60 * 14; i++) {
      let turned = 0; const [nx, nz] = map.nextStep(x, z, goal), d = Math.hypot(nx - x, nz - z);
      if (d > 0.1) { x += ((nx - x) / d) * 5.4 * dt; z += ((nz - z) / d) * 5.4 * dt; const w = Math.atan2(-(nx - x), -(nz - z)); let q = w - yaw; q -= Math.round(q / (2 * Math.PI)) * 2 * Math.PI; turned = Math.abs(q * 0.06); yaw += turned * Math.sign(q); }
      rig.third(map, x, 0, z, yaw, 0, 1, dt);
      inside = map.heightAt(rig.x, rig.z) > rig.camY + 0.01 ? inside + 1 : 0; expect(inside).toBeLessThan(12);
      // Looking around swings the camera along by itself. Only what comes on top counts.
      const p = [rig.x, rig.camY, rig.z]; if (last) worst = Math.max(worst, Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) - turned * 3.1); last = p;
    }
    console.log(map.name, 'largest camera move in one frame', worst.toFixed(2), 'm');
    expect(worst).toBeLessThan(0.35);
  }
});
it('smooths a step up but keeps up with a fall', () => {
  const rig = new Rig(); rig.reset(0);
  expect(rig.height(0.4, dt)).toBeLessThan(0.2);
  expect(Math.abs(rig.height(3, dt) - 3)).toBeLessThan(0.451);
});
