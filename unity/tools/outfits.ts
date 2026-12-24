// What each class wears on top of the clothes of its side, and the hat and face under it, so that everybody can tell from afar who is coming.
import * as THREE from 'three';
import { outfit } from '../../src/client/outfit.ts';
import { J } from '../../src/client/motion.ts';

/** A plain shape that hangs on one joint. Metres from that joint, +Y up, facing -Z. `on` is the surface it is made of. */
export interface Piece { g: THREE.BufferGeometry; joint: number; color: THREE.Color; on: 'plain' | 'cloth' | 'steel' }
type Shape = Omit<Piece, 'joint'>;

const STEEL = '#5b6260', DARK = '#2b2f31', AMBER = '#d99a2b', WHITE = '#e4e2d8', GREEN = '#2f7d4a', OLIVE = '#59633f', RED = '#a63a28';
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
  assault: () => ({ Spine2: [box(0.3, 0.09, 0.1, 0, 0.2, 0.25, OLIVE), box(0.07, 0.16, 0.05, -0.13, 0.06, -0.2, DARK, 'plain'), tube(0.004, 0.006, 0.34, -0.15, 0.3, -0.18, DARK, 'plain')] }),
  // A white pack and white bands with a green cross
  medic: () => ({
    Spine2: [box(0.34, 0.4, 0.15, 0, -0.03, 0.29, WHITE), box(0.3, 0.12, 0.05, 0, -0.14, 0.385, WHITE), ...cross(0, 0.05, 0.371, 0.17), plate(0.2, 0.16, 1.7, -0.1, WHITE, 'cloth', false, 0.025), ...cross(0, -0.1, -0.24, 0.11)],
    LeftArm: [tube(0.074, 0.074, 0.09, 0.13, 0, 0, WHITE, 'cloth', Math.PI / 2)], RightArm: [tube(0.074, 0.074, 0.09, -0.13, 0, 0, WHITE, 'cloth', Math.PI / 2)],
  }),
  // Bright straps, and a chest of tools with a wrench on top
  engineer: () => ({
    Spine2: [...both((s) => [box(0.05, 0.3, 0.025, s * 0.12, 0.04, -0.175, AMBER, 'cloth', 0.22)]), plate(0.2, 0.04, 2.1, -0.12, AMBER, 'cloth', false, 0.022), ...[-0.1, 0, 0.1].map((x) => box(0.07, 0.11, 0.05, x, -0.2, -0.22, DARK, 'cloth')), box(0.4, 0.22, 0.17, 0, -0.06, 0.29, AMBER, 'steel'), box(0.41, 0.03, 0.18, 0, 0.02, 0.29, DARK, 'plain'), box(0.16, 0.03, 0.03, 0, 0.085, 0.29, DARK, 'plain'),
      box(0.03, 0.4, 0.02, 0.1, 0.1, 0.385, STEEL, 'steel', 0, 0.5), box(0.08, 0.06, 0.022, 0.0, 0.28, 0.385, STEEL, 'steel', 0, 0.5)],
  }),
  // Leaves and strips over the shoulders and down the back
  sniper: () => ({
    Spine2: Array.from({ length: 46 }, (_, k) => { const a = (some(k) - 0.5) * 3.9, y = 0.2 - some(k + 50) * 0.5, r = 0.2 + (0.2 - y) * 0.16 + some(k + 90) * 0.03; return of(new THREE.BoxGeometry(0.05 + some(k + 9) * 0.05, 0.17 + some(k + 20) * 0.12, 0.012).rotateZ((some(k + 70) - 0.5) * 0.9).rotateX(0.18).translate(0, 0, r).rotateY(a).translate(0, y, 0.05), ['#6d6a3c', '#4c5530', '#7d6a45', '#3c4529'][k % 4], 'cloth'); }),
  }),
  // A drum of rounds on the back with its belt, and pads on the shoulders
  heavy: () => ({
    Spine2: [box(0.36, 0.34, 0.18, 0, -0.04, 0.29, DARK, 'steel'), tube(0.13, 0.13, 0.05, 0, -0.04, 0.4, STEEL), ...Array.from({ length: 9 }, (_, k) => box(0.075, 0.018, 0.02, -0.2 - Math.sin(k / 2.6) * 0.05, 0.1 - k * 0.032, 0.24 - k * 0.045, AMBER, 'steel')),
      ...both((s) => [box(0.17, 0.07, 0.24, s * 0.25, 0.17, 0, OLIVE, 'cloth', 0, -s * 0.35), box(0.15, 0.09, 0.2, s * 0.31, 0.1, 0, OLIVE, 'cloth', 0, -s * 0.9)]), plate(0.205, 0.2, 2.0, -0.08, OLIVE, 'cloth', false, 0.035)],
  }),
  // A cloak that goes with being hard to see
  hunter: () => ({ Spine2: [...cape(0.19, 0.36, 0.72, -0.14, 0.05, '#39413a'), of(new THREE.TorusGeometry(0.15, 0.05, 6, 12).rotateX(Math.PI / 2).scale(1, 0.8, 0.9).translate(0, 0.21, 0.01), '#39413a', 'cloth')] }),
  commando: () => ({ Spine2: [plate(0.195, 0.05, 2.4, -0.17, RED, 'cloth', false, 0.022), box(0.06, 0.2, 0.02, 0.09, -0.27, -0.205, RED, 'cloth', 0, 0.12)], LeftArm: [tube(0.072, 0.072, 0.05, 0.13, 0, 0, RED, 'cloth', Math.PI / 2)] }),
  // Steel all over: chest, belly, back, collar, shoulders and thighs
  juggernaut: () => ({
    Spine2: [plate(0.232, 0.25, 2.2, 0.03, STEEL, 'steel', false, 0.035), plate(0.225, 0.13, 2.4, -0.18, DARK, 'steel', false, 0.03), box(0.2, 0.03, 0.02, 0, 0.08, -0.277, AMBER, 'plain'), plate(0.2, 0.42, 2.2, -0.04, STEEL, 'steel', true, 0.045), plate(0.15, 0.09, 2.6, 0.24, DARK, 'steel', false, 0.025),
      ...both((s) => [box(0.19, 0.06, 0.27, s * 0.25, 0.18, 0, STEEL, 'steel', 0, -s * 0.35), box(0.17, 0.05, 0.25, s * 0.33, 0.1, 0, STEEL, 'steel', 0, -s * 1.05), box(0.02, 0.062, 0.272, s * 0.2, 0.2, 0, AMBER, 'plain', 0, -s * 0.35)])],
    LeftUpLeg: [plate(0.105, 0.27, 2.2, -0.2, STEEL, 'steel', false, 0.025)], RightUpLeg: [plate(0.105, 0.27, 2.2, -0.2, STEEL, 'steel', false, 0.025)],
  }),
};
/** Hat and face of each class as numbers of LOOK. Every side has its own cloth and skin under them. */
export const LOOKS: Record<string, [hat: number, face: number]> = { assault: [2, 1], medic: [1, 6], engineer: [5, 1], sniper: [3, 3], heavy: [2, 5], commando: [6, 5], hunter: [4, 2], rocketeer: [2, 1], juggernaut: [2, 5] };

/** Everything that class number `k` wears. */
export function pieces(k: number, id: string): Piece[] {
  const list = Object.entries(WORN[id]?.() ?? {}).flatMap(([joint, all]) => all!.map((s) => ({ ...s, joint: J[joint as keyof typeof J] })));
  const old = id === 'juggernaut' ? undefined : outfit(k);
  // The browser game has all of it in one mesh with a colour for every corner
  if (old) list.push({ g: old.geometry, joint: J.Spine2, color: new THREE.Color(1, 1, 1), on: 'plain' });
  return list;
}
