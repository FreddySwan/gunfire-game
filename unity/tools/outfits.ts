// What each class wears on top of the clothes of its side, and the hat and face under it, so that everybody can tell from afar who is coming.
import * as THREE from 'three';
import { outfit } from '../../src/client/outfit.ts';
import { J } from '../../src/client/motion.ts';

/** A plain shape that hangs on one joint. Metres from that joint, +Y up, facing -Z. `on` is the surface it is made of. */
export interface Piece { g: THREE.BufferGeometry; joint: number; color: THREE.Color; on: 'plain' | 'cloth' | 'steel' }
type Shape = Omit<Piece, 'joint'>;

const STEEL = '#5b6260', DARK = '#2b2f31', AMBER = '#c08a2a', WHITE = '#e4e2d8', GREEN = '#2f7d4a', OLIVE = '#59633f', RED = '#a63a28';
const of = (g: THREE.BufferGeometry, color: string, on: Shape['on']): Shape => ({ g, color: new THREE.Color(color), on });
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, on: Shape['on'] = 'cloth', tip = 0, roll = 0) => of(new THREE.BoxGeometry(w, h, d).rotateX(tip).rotateZ(roll).translate(x, y, z), color, on);
const tube = (top: number, low: number, h: number, x: number, y: number, z: number, color: string, on: Shape['on'] = 'steel', roll = 0) => of(new THREE.CylinderGeometry(top, low, h, 12).rotateZ(roll).translate(x, y, z), color, on);
const both = (make: (side: number) => Shape[]) => [1, -1].flatMap(make);
/** A thick plate bent around the body: `r` metres from the spine, `h` high, over `arc` of the circle, in front or behind. */
const plate = (r: number, h: number, arc: number, y: number, color: string, on: Shape['on'] = 'steel', behind = false, thick = 0.03, z = 0) => {
  const at = (behind ? -Math.PI : Math.PI) / 2, s = new THREE.Shape();
  s.absarc(0, 0, r + thick, at - arc / 2, at + arc / 2, false); s.absarc(0, 0, r, at + arc / 2, at - arc / 2, true);
  // Bevelled edges catch the light
  return of(new THREE.ExtrudeGeometry(s, { depth: h, curveSegments: 9, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }).rotateX(-Math.PI / 2).scale(1.08, 1, 1).translate(0, y - h / 2, z), color, on);
};
/** Something around the upper arm, which hangs down at an angle when nobody moves. */
const band = (s: number, r: number, h: number, color: string) => tube(r, r * 0.96, h, s * 0.079, -0.09, 0, color, 'cloth', s * 0.72);
/** Half a ball over the shoulder, with a rim. `s` is the side. */
const pad = (s: number, size: number, color: string, rim: string, on: Shape['on']): Shape[] => [
  of(new THREE.SphereGeometry(size, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1.05, 0.85, 1.1).rotateZ(-s * 0.75).translate(s * 0.012, 0.01, 0), color, on),
  of(new THREE.TorusGeometry(size, 0.008, 5, 18).rotateX(Math.PI / 2).scale(1.05, 1, 1.1).rotateZ(-s * 0.75).translate(s * 0.012, 0.01, 0), rim, on),
];
/** A green cross on whatever faces along Z. */
const cross = (x: number, y: number, z: number, s: number) => [box(s, s * 0.34, 0.012, x, y, z, GREEN, 'plain'), box(s * 0.34, s, 0.012, x, y, z, GREEN, 'plain')];
/** The same strips every time, without a pattern that the eye finds. */
const some = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** Part of a cone behind the shoulders, seen from both sides. */
const cape = (top: number, low: number, h: number, y: number, z: number, color: string) => {
  const g = new THREE.CylinderGeometry(top, low, h, 9, 2, true, -Math.PI * 0.42, Math.PI * 0.84).translate(0, y, z), back = g.clone(), ix = back.index!.array, n = back.getAttribute('normal');
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return [of(g, color, 'cloth'), of(back, color, 'cloth')];
};

type Worn = Partial<Record<keyof typeof J, Shape[]>>;
const WORN: Record<string, () => Worn> = {
  // A rolled mat on top of the pack, and a radio
  assault: () => ({ Spine2: [tube(0.058, 0.058, 0.34, 0, 0.215, 0.215, OLIVE, 'cloth', Math.PI / 2), ...both((s) => [tube(0.061, 0.061, 0.024, s * 0.1, 0.215, 0.215, DARK, 'plain', Math.PI / 2)]), box(0.07, 0.16, 0.05, -0.13, 0.06, -0.2, DARK, 'plain'), tube(0.004, 0.006, 0.34, -0.15, 0.3, -0.18, DARK, 'plain')] }),
  // A white pack with a green cross and white bands
  medic: () => ({
    Spine2: [box(0.34, 0.4, 0.15, 0, -0.03, 0.29, WHITE), box(0.3, 0.12, 0.05, 0, -0.14, 0.385, WHITE), ...cross(0, 0.05, 0.371, 0.17)],
    LeftArm: [band(-1, 0.082, 0.08, WHITE)], RightArm: [band(1, 0.082, 0.08, WHITE)],
  }),
  // A bright chest of tools with a wrench on top
  engineer: () => ({
    Spine2: [box(0.4, 0.22, 0.17, 0, -0.06, 0.29, AMBER, 'steel'), box(0.41, 0.03, 0.18, 0, 0.02, 0.29, DARK, 'plain'), box(0.16, 0.03, 0.03, 0, 0.085, 0.29, DARK, 'plain'),
      box(0.03, 0.4, 0.02, 0.1, 0.1, 0.385, STEEL, 'steel', 0, 0.5), box(0.08, 0.06, 0.022, 0.0, 0.28, 0.385, STEEL, 'steel', 0, 0.5)],
  }),
  // Leaves and strips over the shoulders and down the back
  sniper: () => ({
    Spine2: Array.from({ length: 46 }, (_, k) => { const a = (some(k) - 0.5) * 3.9, y = 0.2 - some(k + 50) * 0.5, r = 0.2 + (0.2 - y) * 0.16 + some(k + 90) * 0.03; return of(new THREE.BoxGeometry(0.05 + some(k + 9) * 0.05, 0.17 + some(k + 20) * 0.12, 0.012).rotateZ((some(k + 70) - 0.5) * 0.9).rotateX(0.18).translate(0, 0, r).rotateY(a).translate(0, y, 0.05), ['#6d6a3c', '#4c5530', '#7d6a45', '#3c4529'][k % 4], 'cloth'); }),
  }),
  // A drum of rounds on the back with its belt, and pads on the shoulders
  heavy: () => ({
    Spine2: [box(0.36, 0.34, 0.18, 0, -0.04, 0.29, DARK, 'steel'), tube(0.13, 0.13, 0.05, 0, -0.04, 0.4, STEEL), ...Array.from({ length: 9 }, (_, k) => box(0.075, 0.018, 0.02, -0.2 - Math.sin(k / 2.6) * 0.05, 0.1 - k * 0.032, 0.24 - k * 0.045, AMBER, 'steel')),
    ],
    RightArm: pad(1, 0.1, DARK, OLIVE, 'cloth'), LeftArm: pad(-1, 0.1, DARK, OLIVE, 'cloth'),
  }),
  // A cloak that goes with being hard to see
  hunter: () => ({ Spine2: [...cape(0.19, 0.36, 0.72, -0.14, 0.05, '#39413a'), of(new THREE.TorusGeometry(0.15, 0.05, 6, 12).rotateX(Math.PI / 2).scale(1, 0.8, 0.9).translate(0, 0.21, 0.01), '#39413a', 'cloth')] }),
  commando: () => ({ LeftArm: [band(-1, 0.08, 0.05, RED)] }),
  // Steel in front, behind, and on the shoulders and thighs, over a body that is wider than others, see `bulk` in bake.ts
  juggernaut: () => ({
    Spine2: [plate(0.2, 0.24, 1.75, 0.06, STEEL, 'steel', false, 0.03, 0.005), plate(0.198, 0.12, 1.9, -0.145, DARK, 'steel', false, 0.03, 0.005), plate(0.195, 0.09, 1.7, -0.27, STEEL, 'steel', false, 0.028, 0.01), box(0.16, 0.022, 0.012, 0, 0.12, -0.235, AMBER, 'plain'), plate(0.2, 0.4, 1.9, -0.03, STEEL, 'steel', true, 0.04, 0.01), plate(0.125, 0.08, 3.4, 0.245, DARK, 'steel', false, 0.022, 0.015)],
    RightArm: pad(1, 0.128, STEEL, DARK, 'steel'), LeftArm: pad(-1, 0.128, STEEL, DARK, 'steel'),
    LeftUpLeg: [plate(0.098, 0.25, 1.9, -0.2, STEEL, 'steel', false, 0.02)], RightUpLeg: [plate(0.098, 0.25, 1.9, -0.2, STEEL, 'steel', false, 0.02)],
  }),
};

/** Everything that class number `k` wears. */
export function pieces(k: number, id: string): Piece[] {
  const list = Object.entries(WORN[id]?.() ?? {}).flatMap(([joint, all]) => all!.map((s) => ({ ...s, joint: J[joint as keyof typeof J] })));
  const old = id === 'juggernaut' ? undefined : outfit(k);
  // The browser game has all of it in one mesh with a colour for every corner
  if (old) list.push({ g: old.geometry, joint: J.Spine2, color: new THREE.Color(1, 1, 1), on: 'plain' });
  return list;
}
