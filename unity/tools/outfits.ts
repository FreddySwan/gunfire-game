// What each class wears on top of the clothes of its side, and the hat and face under it, so that everybody can tell from afar who is coming.
import * as THREE from 'three';
import { outfit } from '../../src/client/outfit.ts';
import { J } from '../../src/client/motion.ts';

/** A plain shape that hangs on one joint. Metres from that joint, +Y up, facing -Z. `on` is the surface it is made of. */
export interface Piece { g: THREE.BufferGeometry; joint: number; color: THREE.Color; on: 'plain' | 'cloth' | 'steel' }
type Shape = Omit<Piece, 'joint'>;

const STEEL = '#5b6260', DARK = '#2b2f31', AMBER = '#c08a2a', WHITE = '#e4e2d8', GREEN = '#2f7d4a', OLIVE = '#59633f', RED = '#a63a28', FELT = '#24262c';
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
  // A gentleman in a hat, with a radio in the ear and a thin case for the blade
  commando: () => ({
    Head: [tube(0.088, 0.112, 0.1, 0, 0.158, 0.012, FELT, 'cloth'), of(new THREE.CylinderGeometry(0.178, 0.172, 0.012, 22).scale(0.92, 1, 1.06).rotateX(-0.06).translate(0, 0.108, 0.006), FELT, 'cloth'), tube(0.1105, 0.1135, 0.028, 0, 0.125, 0.012, '#15161a', 'cloth'),
      ...both((s) => [box(0.055, 0.034, 0.012, s * 0.034, 0.062, -0.128, '#08090b', 'plain'), box(0.008, 0.008, 0.11, s * 0.079, 0.07, -0.07, '#08090b', 'plain')]), box(0.02, 0.008, 0.01, 0, 0.069, -0.13, '#08090b', 'plain'), tube(0.012, 0.012, 0.02, 0.092, 0.05, -0.005, '#c9c2b2', 'plain', Math.PI / 2)],
    Spine2: [box(0.06, 0.52, 0.03, 0, 0, 0.17, '#1b1c20', 'cloth', 0, 0.62), box(0.03, 0.13, 0.035, -0.185, 0.255, 0.17, '#3a2a20', 'cloth', 0, 0.62)],
  }),
  // Two tanks in a steel frame, a turbine on each side with its nozzle, warning stripes, a harness and guards for the shins
  rocketeer: () => ({
    Spine2: [
      box(0.32, 0.46, 0.045, 0, -0.02, 0.215, DARK, 'steel'), box(0.12, 0.38, 0.1, 0, 0, 0.275, STEEL, 'steel'), box(0.085, 0.05, 0.012, 0, 0.12, 0.331, AMBER, 'plain'), ...[0, 1, 2].map((k) => box(0.085, 0.012, 0.012, 0, 0.03 - k * 0.03, 0.331, DARK, 'plain')),
      ...both((s) => [
        tube(0.066, 0.066, 0.34, s * 0.125, 0.02, 0.315, WHITE), of(new THREE.SphereGeometry(0.066, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(s * 0.125, 0.19, 0.315), WHITE, 'steel'), tube(0.068, 0.068, 0.045, s * 0.125, 0.1, 0.315, RED), tube(0.066, 0.045, 0.05, s * 0.125, -0.175, 0.315, STEEL),
        tube(0.085, 0.085, 0.2, s * 0.285, 0.06, 0.27, STEEL), tube(0.07, 0.092, 0.05, s * 0.285, 0.185, 0.27, DARK), tube(0.087, 0.087, 0.022, s * 0.285, 0.115, 0.27, AMBER, 'plain'), tube(0.087, 0.087, 0.022, s * 0.285, 0.07, 0.27, DARK, 'plain'), tube(0.087, 0.087, 0.022, s * 0.285, 0.025, 0.27, AMBER, 'plain'),
        tube(0.075, 0.05, 0.07, s * 0.285, -0.075, 0.27, DARK), tube(0.05, 0.082, 0.11, s * 0.285, -0.165, 0.27, STEEL), tube(0.07, 0.07, 0.01, s * 0.285, -0.221, 0.27, '#ff9a3c', 'plain'),
        box(0.13, 0.03, 0.04, s * 0.2, 0.13, 0.26, DARK, 'steel'), box(0.13, 0.03, 0.04, s * 0.2, -0.05, 0.26, DARK, 'steel'),
        box(0.02, 0.2, 0.13, s * 0.375, 0.02, 0.29, RED, 'steel', 0, s * 0.12),
      ]),
    ],
    LeftArm: pad(-1, 0.1, DARK, AMBER, 'steel'), RightArm: pad(1, 0.1, DARK, AMBER, 'steel'),
  }),
  // Two red bottles with a small one between them, and a hose that goes to the hip
  burner: () => ({
    Spine2: [
      box(0.34, 0.42, 0.03, 0, -0.03, 0.235, DARK, 'steel'),
      ...both((s) => [tube(0.085, 0.085, 0.38, s * 0.095, -0.02, 0.325, RED), of(new THREE.SphereGeometry(0.085, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(s * 0.095, 0.17, 0.325), RED, 'steel'), tube(0.018, 0.03, 0.05, s * 0.095, 0.27, 0.325, STEEL), tube(0.088, 0.088, 0.03, s * 0.095, 0.08, 0.325, DARK), tube(0.088, 0.088, 0.03, s * 0.095, -0.13, 0.325, DARK)]),
      tube(0.035, 0.035, 0.26, 0, -0.05, 0.415, STEEL), box(0.2, 0.02, 0.02, 0, 0.285, 0.325, STEEL, 'steel'), box(0.1, 0.075, 0.008, 0.095, -0.03, 0.412, AMBER, 'plain'),
      of(new THREE.TorusGeometry(0.15, 0.016, 6, 14, Math.PI * 0.8).rotateY(Math.PI / 2).rotateZ(0.2).translate(0.22, -0.12, 0.24), '#17181a', 'plain'),
    ],
  }),
  // Goggles with a screen pushed onto the eyes, two antennas, and the folded quadcopter on the pack
  pilot: () => ({
    Head: [box(0.17, 0.085, 0.075, 0, 0.068, -0.148, '#1c1e21', 'plain'), box(0.15, 0.06, 0.008, 0, 0.068, -0.188, '#2f7f95', 'plain'), box(0.03, 0.012, 0.01, 0.05, 0.118, -0.16, AMBER, 'plain'), of(new THREE.TorusGeometry(0.118, 0.014, 5, 22).rotateX(Math.PI / 2).scale(0.88, 1.6, 1.02).translate(0, 0.075, -0.008), '#26292c', 'cloth')],
    Spine2: [box(0.32, 0.36, 0.14, 0, -0.04, 0.285, OLIVE), box(0.18, 0.05, 0.16, 0, 0.0, 0.43, STEEL, 'steel'), ...both((s) => [tube(0.006, 0.008, 0.42, s * 0.13, 0.32, 0.3, DARK, 'plain', s * -0.12), tube(0.016, 0.016, 0.05, s * 0.155, 0.535, 0.3, AMBER, 'plain', s * -0.12), box(0.035, 0.02, 0.24, s * 0.12, 0.0, 0.41, DARK, 'plain', 0, s * 0.4), tube(0.022, 0.022, 0.035, s * 0.15, 0.02, 0.42, '#8a8f86', 'steel')])],
  }),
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
  const old = ['juggernaut', 'commando', 'rocketeer'].includes(id) ? undefined : outfit(k);
  // The browser game has all of it in one mesh with a colour for every corner
  if (old) list.push({ g: old.geometry, joint: J.Spine2, color: new THREE.Color(1, 1, 1), on: 'plain' });
  return list;
}

/** Two crates with a lid, a handle and a sign on the front. */
const chest = (color: string, mark: Shape[]) => [box(0.6, 0.3, 0.38, 0, 0.16, 0, color, 'steel'), box(0.62, 0.05, 0.4, 0, 0.33, 0, DARK, 'steel'), box(0.62, 0.03, 0.4, 0, 0.02, 0, DARK, 'steel'), ...both((s) => [box(0.03, 0.3, 0.4, s * 0.22, 0.17, 0, DARK, 'steel'), box(0.02, 0.05, 0.16, s * 0.315, 0.22, 0, STEEL, 'steel')]), ...mark];
/** Things that classes put down or fly. Metres, standing on the ground, facing -Z. */
export const THINGS: Record<string, () => Shape[]> = {
  ammobox: () => chest(OLIVE, [-1, 0, 1].flatMap((k) => [tube(0.026, 0.026, 0.13, k * 0.075, 0.41, 0, AMBER), tube(0.004, 0.026, 0.05, k * 0.075, 0.5, 0, '#8a4b25'), box(0.03, 0.11, 0.01, k * 0.06, 0.16, -0.193, AMBER, 'plain')])),
  platebox: () => chest('#3f5668', [box(0.24, 0.26, 0.04, -0.07, 0.46, 0.04, STEEL, 'steel', -0.2), box(0.24, 0.26, 0.04, 0.07, 0.45, -0.05, '#7f8a92', 'steel', -0.2), box(0.13, 0.12, 0.01, 0, 0.17, -0.193, '#9fd4f2', 'plain')]),
  // Four arms, legs, a camera in front and a battery on top
  drone: () => [box(0.16, 0.07, 0.24, 0, 0, 0, '#2e3336', 'steel'), box(0.1, 0.035, 0.17, 0, 0.05, 0.01, AMBER, 'plain'), of(new THREE.SphereGeometry(0.042, 12, 8).translate(0, -0.03, -0.135), '#0c0d0f', 'plain'), tube(0.02, 0.02, 0.02, 0, -0.03, -0.178, '#4aa3c0', 'plain'),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => [of(new THREE.BoxGeometry(0.03, 0.022, 0.3).rotateY(Math.atan2(a, b)).translate(a * 0.14, 0.012, b * 0.14), '#3b4144', 'steel'), tube(0.028, 0.032, 0.055, a * 0.24, 0.03, b * 0.24, STEEL), box(0.012, 0.11, 0.012, a * 0.09, -0.085, b * 0.09, DARK, 'plain')]), ...both((s) => [box(0.014, 0.014, 0.28, s * 0.09, -0.14, 0, DARK, 'plain')])],
  // One propeller, drawn four times
  rotor: () => [box(0.27, 0.006, 0.024, 0, 0, 0, '#151719', 'plain'), tube(0.012, 0.012, 0.014, 0, 0, 0, STEEL)],
  bomb: () => [tube(0.05, 0.05, 0.14, 0, 0, 0, OLIVE), of(new THREE.SphereGeometry(0.05, 12, 6).translate(0, -0.07, 0), AMBER, 'steel'), box(0.13, 0.05, 0.008, 0, 0.1, 0, DARK, 'plain'), box(0.008, 0.05, 0.13, 0, 0.1, 0, DARK, 'plain')],
};
/** What turns the cold jet into a flamethrower: a shroud with holes, a pilot light, and a bottle below. In the axes of the weapon. */
export const TORCH_PARTS: () => Shape[] = () => {
  const along = (r0: number, r1: number, long: number, x: number, y: number, z: number, c: string, on: Shape['on'] = 'steel') => of(new THREE.CylinderGeometry(r0, r1, long, 14).rotateX(Math.PI / 2).translate(x, y, z), c, on);
  return [along(0.034, 0.034, 0.2, 0, 0.058, -0.44, DARK), along(0.036, 0.036, 0.018, 0, 0.058, -0.38, RED, 'plain'), along(0.036, 0.036, 0.018, 0, 0.058, -0.48, RED, 'plain'), along(0.034, 0.046, 0.05, 0, 0.058, -0.555, STEEL), along(0.009, 0.009, 0.22, 0, 0.012, -0.45, AMBER), along(0.014, 0.01, 0.03, 0, 0.02, -0.565, '#ffb14a', 'plain'), along(0.04, 0.04, 0.2, 0, -0.02, -0.22, RED), along(0.041, 0.041, 0.02, 0, -0.02, -0.17, DARK)];
};
