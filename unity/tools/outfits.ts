// What each class wears on top of the clothes of its side, and the hat and face under it, so that everybody can tell from afar who is coming.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Fit, type Laid, type Skin, type Surface } from './fit.ts';

/** A plain shape in metres, +Y up, facing -Z. `on` is the surface it is made of. */
export interface Shape { g: THREE.BufferGeometry; color: THREE.Color; on: Surface }

const STEEL = '#5b6260', DARK = '#2b2f31', AMBER = '#c08a2a', WHITE = '#e4e2d8', GREEN = '#2f7d4a', OLIVE = '#59633f', RED = '#a63a28';
export const of = (g: THREE.BufferGeometry, color: string, on: Shape['on']): Shape => ({ g, color: new THREE.Color(color), on });
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, on: Shape['on'] = 'cloth', tip = 0, roll = 0) => of(new THREE.BoxGeometry(w, h, d).rotateX(tip).rotateZ(roll).translate(x, y, z), color, on);
const tube = (top: number, low: number, h: number, x: number, y: number, z: number, color: string, on: Shape['on'] = 'steel', roll = 0) => of(new THREE.CylinderGeometry(top, low, h, 12).rotateZ(roll).translate(x, y, z), color, on);
const both = (make: (side: number) => Shape[]) => [1, -1].flatMap(make);
/** A green cross on whatever faces along Z. */
const cross = (x: number, y: number, z: number, s: number) => [box(s, s * 0.34, 0.012, x, y, z, GREEN, 'plain'), box(s * 0.34, s, 0.012, x, y, z, GREEN, 'plain')];

// --- What the classes wear -----------------------------------------------------------------------------
// Colours that begin with @ depend on the side: its cloth, its webbing, a darker webbing, and the bright mark that tells the sides apart.
type Part = { g: THREE.BufferGeometry; color: string; on: Surface };
const HIDE = '#2c2d31', SHELL = '#3b3f46', BLACK = '#17181b', COAL = '#25282c', IRON = '#3a3f43';
const rb = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, on: Surface = 'cordura', round = 0.2, tip = 0, roll = 0): Part => ({ g: new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * round).rotateX(tip).rotateZ(roll).translate(x, y, z), color, on });
const cy = (top: number, low: number, h: number, x: number, y: number, z: number, color: string, on: Surface = 'steel', tip = 0, roll = 0, n = 12): Part => ({ g: new THREE.CylinderGeometry(top, low, h, n).rotateX(tip).rotateZ(roll).translate(x, y, z), color, on });
const ball = (r: number, x: number, y: number, z: number, color: string, on: Surface = 'steel', sx = 1, sy = 1, sz = 1): Part => ({ g: new THREE.SphereGeometry(r, 14, 9).scale(sx, sy, sz).translate(x, y, z), color, on });
const rope = (r: number, color: string, on: Surface, ...p: [number, number, number][]): Part => ({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), Math.max(6, p.length * 4), r, 6), color, on });
/** A pouch with a flap and a strap over it. It stands out along -Z. */
const pouch = (w: number, h: number, d: number, color: string, y = 0, x = 0): Part[] => [rb(w, h, d, x, y, -d / 2, color), rb(w * 1.06, h * 0.32, d * 1.1, x, y + h * 0.36, -d / 2, color), rb(w * 0.2, h * 0.3, 0.006, x, y + h * 0.2, -d * 1.05 - 0.002, BLACK, 'polymer')];
/** Magazines that look out of an open pouch. */
const mags = (color: string, x = 0): Part[] => [rb(0.066, 0.115, 0.036, x, 0, -0.018, color), rb(0.05, 0.06, 0.02, x, 0.07, -0.018, BLACK, 'polymer'), rb(0.07, 0.012, 0.04, x, 0.02, -0.018, BLACK, 'cloth')];
const aerial = (x: number, y: number, z: number, h: number, lean = 0): Part[] => [cy(0.003, 0.005, h, x, y + h / 2, z, BLACK, 'polymer', 0, lean, 6), cy(0.008, 0.008, 0.03, x, y, z, BLACK, 'polymer', 0, 0, 8)];
const sides = (make: (s: number) => void) => { make(-1); make(1); };
/** A height on the trunk in metres as a share of the line that plates are measured by. */
const Y = (y: number) => (y - 0.9) / 0.65;

/** Guards for the knees, and for the shins if `shin` is given. */
function legs(f: Fit, color: string, on: Surface, shin?: string, mark?: string) {
  sides((s) => {
    const z = f.limb('Leg', s);
    f.plate(z, { v: [-0.1, 0.13], arc: [-62, 62], cut: (v) => { const e = 0.16 * (2 * v - 1) ** 2; return [e, 1 - e]; }, color, on, thick: 0.014, keel: 0.006 });
    f.plate(z, { v: [0.02, 0.055], arc: [70, 290], color: BLACK, on: 'cloth', thick: 0.004, gap: 0.003, nv: 3 });
    if (shin) f.plate(z, { v: [0.18, 0.8], arc: [-72, 72], cut: (v) => [0.18 * (1 - v), 1 - 0.18 * (1 - v)], color: shin, on, thick: 0.01, keel: 0.01, nv: 7 });
    if (mark) f.plate(z, { v: [0.3, 0.72], arc: [-8, 8], color: mark, on: 'plain', gap: 0.02, thick: 0.004, keel: 0.008, nu: 3 });
  });
}
/** A vest with a plate in front and behind, straps over the shoulders and bands around the sides. */
function vest(f: Fit, color: string, trim: string, on: Surface = 'cordura', thick = 0.026) {
  const t = f.trunk, top = (v: number): [number, number] => { const e = v > 0.72 ? (v - 0.72) * 0.75 : 0; return [e, 1 - e]; };
  f.plate(t, { v: [Y(1.11), Y(1.41)], arc: [-52, 52], cut: top, color, on, thick, nv: 8 }); f.plate(t, { v: [Y(1.11), Y(1.43)], arc: [128, 232], cut: top, color, on, thick, nv: 8 });
  sides((s) => { f.plate(t, { v: [Y(1.12), Y(1.25)], arc: [s * 48, s * 132], color: trim, on, thick: 0.014 }); f.plate(f.strap(s, 0.075, 0.125), { v: [0, 1], arc: [-68, 76], color, on, thick: 0.012, nv: 3, nu: 12 }); });
}
/** A backpack: the bag, its lid, pockets and straps. */
const rucksack = (color: string, trim: string, k = 1): Part[] => [rb(0.3 * k, 0.4 * k, 0.15, 0, 0, -0.075, color), rb(0.31 * k, 0.1, 0.17, 0, 0.19 * k, -0.08, trim), rb(0.21 * k, 0.17 * k, 0.05, 0, -0.08 * k, -0.165, color), rb(0.215 * k, 0.05, 0.058, 0, -0.01, -0.165, trim),
  ...[1, -1].flatMap((s) => [rb(0.06, 0.22 * k, 0.1, s * 0.17 * k, -0.06, -0.08, trim), rb(0.022, 0.4 * k, 0.012, s * 0.075 * k, 0.03, -0.158, BLACK, 'cloth'), rb(0.03, 0.02, 0.012, s * 0.075 * k, 0.1 * k, -0.165, BLACK, 'polymer')])];
/** A belt with a buckle. */
function belt(f: Fit, color: string, on: Surface = 'cordura') { const t = f.trunk; f.plate(t, { v: [Y(0.985), Y(1.03)], arc: [-180, 180], color, on, thick: 0.007, nu: 24, nv: 3, joint: 'Hips' }); f.stick(t, Y(1.007), 0, [rb(0.055, 0.036, 0.014, 0, 0, -0.012, IRON, 'steel')], 0, 'Hips'); }
/** The mark of the side around an arm. */
const armband = (f: Fit, s: number, color = '@mark') => f.plate(f.limb('Arm', s), { v: [0.42, 0.62], arc: [-180, 180], color, on: 'cloth', thick: 0.004, gap: 0.004, far: 0.09, nu: 16, nv: 3 });
const headset = (f: Fit) => sides((s) => f.stick(f.head, 0.46, s * 97, [cy(0.034, 0.037, 0.03, 0, 0, -0.012, COAL, 'polymer', Math.PI / 2), cy(0.022, 0.022, 0.006, 0, 0, -0.03, IRON, 'polymer', Math.PI / 2), ...(s < 0 ? [rope(0.0035, BLACK, 'polymer', [0, -0.02, -0.02], [0.03, -0.05, -0.02], [0.075, -0.062, 0.0])] : [])]));

/** A mask of a big cat: a closed helmet with pointed ears, slit eyes and a guard over the mouth. */
function mask(f: Fit, paint: (c: string) => THREE.Color) {
  const g = new THREE.SphereGeometry(1, 26, 20), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const low = Math.max(0, -y), front = Math.max(0, -z);
    x *= 1 - low * low * 0.42; z *= 1 - low * low * (z > 0 ? 0.42 : 0.08); y *= y < 0 ? 1.08 : 0.94;
    // Cheeks go in, brow and mouth come out
    x *= 1 - 0.08 * front * low; z -= front * front * front * 0.16 * Math.exp(-(((y + 0.42) / 0.28) ** 2)) + front * 0.05 * Math.exp(-(((y - 0.3) / 0.16) ** 2));
    p.setXYZ(i, x * 0.093, y * 0.13 + 1.683, z * 0.117 - 0.045);
  }
  g.computeVertexNormals(); f.put('Head', [{ g, color: COAL, on: 'polymer' }]);
  const on = new Fit({ pos: [...(p.array as Float32Array)], ix: g.index!.array as Uint16Array, bones: [] }, [], paint), z = { ...on.head, a: new THREE.Vector3(0, 1.55, -0.045), b: new THREE.Vector3(0, 1.812, -0.045) };
  sides((s) => {
    on.plate(z, { v: [0.53, 0.65], arc: [s * 10, s * 62], cut: (v) => [0.3 * v, 0.42 + v * 0.58], color: '#f4f8ff', on: 'plain', thick: 0.003, gap: 0.0015, nu: 6, nv: 5, joint: 'Head' });
    // The brow lies over the eye, the cheek below it
    on.plate(z, { v: [0.63, 0.86], arc: [s * 5, s * 74], cut: (v) => [v * 0.12, 1 - v * 0.42], color: BLACK, on: 'polymer', thick: 0.009, gap: 0.002, nu: 7, nv: 5, joint: 'Head' });
    on.plate(z, { v: [0.18, 0.52], arc: [s * 24, s * 100], cut: (v) => [0.1 + (1 - v) * 0.2 + v * 0.02, 0.62 + v * 0.38], color: BLACK, on: 'polymer', thick: 0.008, gap: 0.002, nu: 7, nv: 6, joint: 'Head' });
    on.plate(z, { v: [0.42, 0.95], arc: [s * 96, s * 172], cut: (v) => [v * 0.2, 1 - v * 0.1], color: IRON, on: 'polymer', thick: 0.007, gap: 0.002, joint: 'Head' });
    const ear = (r: number, h: number, c: string, fwd: number): Part => ({ g: new THREE.ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.5).rotateX(-0.12).rotateZ(-s * 0.3).translate(s * 0.066, 1.819, -0.03 - fwd), color: c, on: 'polymer' });
    on.put('Head', [ear(0.046, 0.105, BLACK, 0), ear(0.026, 0.066, IRON, 0.0135)]);
    for (let k = 0; k < 3; k++) on.plate(z, { v: [0.17 + k * 0.055, 0.2 + k * 0.055], arc: [s * 5, s * (22 - k * 3)], color: IRON, on: 'steel', thick: 0.004, gap: 0.004, nu: 3, nv: 3, joint: 'Head' });
  });
  // The nose, and a crest over the crown
  on.plate(z, { v: [0.32, 0.6], arc: [-9, 9], cut: (v) => [v * 0.2, 1 - v * 0.2], color: BLACK, on: 'polymer', thick: 0.012, keel: 0.006, nu: 4, joint: 'Head' });
  on.plate(z, { v: [0.7, 0.93], arc: [-4, 4], color: '@mark', on: 'plain', thick: 0.012, gap: 0, nu: 3, joint: 'Head' });
  f.list.push(...on.list);
}
/** Four arms of carbon in an X, a stack of boards, a battery on top, a camera that looks up a little, motors, and aerials at the back. `k` folds it smaller, `props` draws propellers that stand still. */
const quad = (props: boolean): Part[] => [
  ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => { const turn = Math.atan2(a, b); return [
    { g: new RoundedBoxGeometry(0.034, 0.012, 0.3, 1, 0.004).rotateY(turn).translate(a * 0.12, 0, b * 0.12), color: BLACK, on: 'polymer' as Surface }, { g: new RoundedBoxGeometry(0.018, 0.005, 0.16, 1, 0.002).rotateY(turn).translate(a * 0.13, 0.0085, b * 0.13), color: '@mark', on: 'plain' as Surface },
    cy(0.03, 0.03, 0.008, a * 0.222, 0.008, b * 0.222, COAL, 'steel', 0, 0, 14), cy(0.027, 0.027, 0.026, a * 0.222, 0.026, b * 0.222, '#8c2f26', 'steel', 0, 0, 14), cy(0.02, 0.027, 0.006, a * 0.222, 0.042, b * 0.222, STEEL, 'steel', 0, 0, 14), cy(0.006, 0.006, 0.02, a * 0.222, 0.053, b * 0.222, '#c9ccd0', 'steel', 0, 0, 6),
    ...(props ? [0, 1, 2].map((k) => ({ g: new THREE.BoxGeometry(0.125, 0.003, 0.02).rotateX(0.25).translate(0.066, 0, 0).rotateY(k * 2.094 + a + b * 2).translate(a * 0.222, 0.055, b * 0.222), color: '#2b2e33', on: 'plain' as Surface })) : []), cy(0.008, 0.012, 0.045, a * 0.2, -0.026, b * 0.2, BLACK, 'polymer', 0, 0, 6)]; }),
  rb(0.082, 0.007, 0.2, 0, 0.008, 0, BLACK, 'polymer'), rb(0.07, 0.006, 0.19, 0, 0.046, 0, BLACK, 'polymer'), rb(0.046, 0.022, 0.05, 0, 0.026, 0.01, '#2c5a3a', 'polymer'), ...[1, -1].flatMap((s) => [-0.08, 0, 0.08].map((z) => cy(0.004, 0.004, 0.038, s * 0.03, 0.027, z, '@mark', 'steel', 0, 0, 6))),
  // The battery with its strap and cable
  rb(0.062, 0.05, 0.132, 0, 0.076, 0.014, '#2a2d31', 'polymer', 0.16), rb(0.064, 0.02, 0.09, 0, 0.076, 0.014, '#c9a227', 'plain', 0.1), rb(0.07, 0.056, 0.02, 0, 0.076, 0.02, BLACK, 'cloth', 0.1), rope(0.005, '#a3271d', 'polymer', [0.01, 0.08, 0.08], [0.02, 0.09, 0.115], [0.01, 0.04, 0.1]), rope(0.005, BLACK, 'polymer', [-0.01, 0.08, 0.08], [-0.02, 0.085, 0.112], [-0.01, 0.04, 0.1]),
  // The camera between two side plates
  ...[1, -1].map((s) => rb(0.005, 0.048, 0.045, s * 0.026, 0.03, -0.105, COAL, 'polymer', 0.1)), rb(0.036, 0.036, 0.03, 0, 0.034, -0.112, '#1c1e21', 'polymer', 0.2, 0.35), cy(0.014, 0.016, 0.022, 0, 0.042, -0.135, '#0a0b0d', 'polymer', Math.PI / 2 + 0.35), cy(0.0105, 0.0105, 0.003, 0, 0.0465, -0.147, '#3f86c9', 'plain', Math.PI / 2 + 0.35),
  // A mushroom for the picture, two whiskers for the sticks
  cy(0.003, 0.003, 0.055, 0, 0.085, 0.1, BLACK, 'polymer', 0.5, 0, 6), cy(0.014, 0.017, 0.014, 0, 0.113, 0.115, '#b4552a', 'polymer', 0.5), ...[1, -1].map((s) => cy(0.0022, 0.0022, 0.11, s * 0.045, 0.04, 0.125, BLACK, 'polymer', 0.9, s * -0.6, 5)),
];
/** The box with two sticks that flies it. It lies flat, with its far side towards -Z. */
const sticks = (): Part[] => [rb(0.19, 0.036, 0.1, 0, 0, 0, '#24272b', 'polymer', 0.4), ...[1, -1].flatMap((s) => [cy(0.021, 0.023, 0.008, s * 0.052, 0.02, -0.012, BLACK, 'polymer'), cy(0.004, 0.004, 0.03, s * 0.052, 0.036, -0.012, '#c9ccd0', 'steel', 0, 0, 6), cy(0.008, 0.007, 0.006, s * 0.052, 0.052, -0.012, COAL, 'polymer', 0, 0, 8), cy(0.006, 0.006, 0.12, s * 0.055, 0.03, -0.09, BLACK, 'polymer', -0.95, s * -0.25, 8), rb(0.03, 0.04, 0.05, s * 0.09, -0.016, 0.03, '#24272b', 'polymer', 0.4)]), rb(0.06, 0.006, 0.034, 0, 0.018, 0.026, '#3d7f94', 'plain')];

const WORN: Record<string, (f: Fit, paint: (c: string) => THREE.Color) => void> = {
  // The first through the door: a vest full of magazines, a backpack with a mat, a radio, and guards for the knees
  assault: (f) => {
    const t = f.trunk; vest(f, '@web', '@dark'); legs(f, '@dark', 'polymer'); belt(f, '@dark');
    for (const a of [-27, 0, 27]) f.stick(t, Y(1.17), a, mags('@web'), 0.034);
    f.stick(t, Y(1.31), 16, pouch(0.12, 0.07, 0.035, '@dark'), 0.034); f.stick(t, Y(1.335), -30, [rb(0.058, 0.115, 0.034, 0, 0, -0.018, BLACK, 'polymer'), cy(0.009, 0.009, 0.02, 0.014, 0.065, -0.018, IRON, 'polymer'), ...aerial(-0.015, 0.06, -0.018, 0.2, -0.12)], 0.034);
    f.stick(t, Y(1.26), 180, [...rucksack('@web', '@dark', 0.92), cy(0.05, 0.05, 0.33, 0, -0.235, -0.1, '@cloth', 'cloth', 0, Math.PI / 2), ...[1, -1].map((s) => cy(0.052, 0.052, 0.02, s * 0.1, -0.235, -0.1, BLACK, 'cloth', 0, Math.PI / 2))], 0.03);
    sides((s) => { armband(f, s); f.stick(t, Y(1.0), s * 78, pouch(0.085, 0.11, 0.045, '@web'), 0.008, 'Hips'); });
  },
  // Reflecting bands on the jacket, a white helmet with the cross, a bag for the back and rolls of bandage
  medic: (f, paint) => {
    const t = f.trunk, g = new THREE.SphereGeometry(1, 24, 9, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.116, 0.125, 0.142).rotateX(0.1).translate(0, 1.655, 0.0); f.put('Head', [{ g, color: WHITE, on: 'polymer' }]);
    const on = new Fit({ pos: [...(g.getAttribute('position').array as Float32Array)], ix: g.index!.array as Uint16Array, bones: [] }, [], paint), z = { ...on.head, a: new THREE.Vector3(0, 1.615, 0), b: new THREE.Vector3(0, 1.785, 0) };
    on.plate(z, { v: [0.2, 0.32], arc: [-180, 180], color: IRON, on: 'polymer', thick: 0.006, gap: 0, nu: 24, nv: 3, joint: 'Head' });
    for (const a of [0, 90, -90, 180]) on.stick(z, 0.56, a, [rb(0.052, 0.018, 0.006, 0, 0, -0.003, GREEN, 'plain'), rb(0.018, 0.052, 0.006, 0, 0, -0.003, GREEN, 'plain')], 0, 'Head');
    f.list.push(...on.list);
    belt(f, '@dark'); legs(f, '@dark', 'polymer');
    const cross = (k: number, y = 0, zed = 0): Part[] => [rb(0.05 * k, 0.017 * k, 0.006, 0, y, zed, GREEN, 'plain'), rb(0.017 * k, 0.05 * k, 0.006, 0, y, zed, GREEN, 'plain')];
    f.stick(t, Y(1.24), 180, [rb(0.33, 0.4, 0.15, 0, 0, -0.075, WHITE), rb(0.34, 0.03, 0.156, 0, 0.09, -0.075, GREEN, 'cloth'), rb(0.27, 0.13, 0.055, 0, -0.11, -0.17, WHITE), ...cross(3, 0.055, -0.153), ...cross(1.4, -0.11, -0.2), rb(0.13, 0.03, 0.03, 0, 0.215, -0.07, BLACK, 'cloth'), ...[1, -1].flatMap((s) => [cy(0.04, 0.04, 0.17, s * 0.19, -0.1, -0.08, WHITE, 'cloth'), cy(0.041, 0.041, 0.03, s * 0.19, -0.1, -0.08, GREEN, 'cloth')])], 0.008);
    sides((s) => { f.plate(f.strap(s, 0.085, 0.125), { v: [0, 1], arc: [-68, 98], color: '@dark', on: 'cordura', thick: 0.01, nv: 3, nu: 12 }); f.plate(f.limb('Arm', s), { v: [0.38, 0.68], arc: [-180, 180], color: WHITE, on: 'cloth', thick: 0.004, gap: 0.004, far: 0.09, nu: 16, nv: 3 }); f.stick(f.limb('Arm', s), 0.53, 80, cross(1.2), 0.012);
      f.stick(t, Y(1.0), s * 45, [...pouch(0.1, 0.12, 0.055, WHITE), ...cross(0.9, -0.01, -0.058)], 0.008, 'Hips'); f.stick(t, Y(1.0), s * 100, pouch(0.09, 0.13, 0.05, '@dark'), 0.008, 'Hips'); });
    f.stick(t, Y(1.31), 26, [rb(0.09, 0.075, 0.014, 0, 0, -0.007, WHITE, 'cloth'), ...cross(1.1, 0, -0.016)], 0.006);
  },
  // Tools all around the hips, a drill on the vest, welding goggles on the helmet and a chest with a cable drum on the back
  engineer: (f) => {
    const t = f.trunk, tool = '#c08a2a'; vest(f, '@dark', '@web'); legs(f, tool, 'polymer', '@dark'); belt(f, '#5b3f26', 'leather');
    f.stick(t, Y(1.24), 180, [rb(0.36, 0.3, 0.17, 0, 0, -0.085, tool, 'polymer', 0.12), rb(0.365, 0.02, 0.175, 0, 0.06, -0.085, BLACK, 'polymer', 0.2), rb(0.14, 0.028, 0.028, 0, 0.17, -0.085, BLACK, 'polymer'), ...[1, -1].map((s) => rb(0.035, 0.05, 0.012, s * 0.1, 0.055, -0.175, STEEL, 'steel')), cy(0.095, 0.095, 0.06, 0, -0.04, -0.2, BLACK, 'polymer', Math.PI / 2, 0, 18), cy(0.07, 0.07, 0.064, 0, -0.04, -0.2, '#b2401f', 'cloth', Math.PI / 2, 0, 18), cy(0.025, 0.025, 0.07, 0, -0.04, -0.2, STEEL, 'steel', Math.PI / 2), rope(0.007, '#b2401f', 'polymer', [0.07, -0.05, -0.2], [0.13, -0.12, -0.17], [0.17, -0.2, -0.1]),
      { g: new THREE.TorusGeometry(0.026, 0.009, 6, 12, 4.4).rotateZ(-0.6).translate(-0.215, 0.215, -0.08), color: STEEL, on: 'steel' }, rb(0.02, 0.3, 0.012, -0.215, 0.04, -0.08, STEEL, 'steel')], 0.03);
    for (const [a, w] of [[-20, 0.1], [22, 0.1]]) f.stick(t, Y(1.18), a, pouch(w, 0.12, 0.045, '@web'), 0.034); f.stick(t, Y(1.33), -24, [rb(0.035, 0.09, 0.03, 0, 0, -0.016, tool, 'polymer'), cy(0.013, 0.013, 0.05, 0, 0.065, -0.016, BLACK, 'steel')], 0.034); f.stick(t, Y(1.33), 24, [rb(0.09, 0.05, 0.016, 0, 0, -0.008, '@mark', 'plain')], 0.034);
    sides((s) => { armband(f, s); f.stick(t, Y(0.96), s * 82, [...pouch(0.11, 0.14, 0.06, '#5b3f26').map((q) => (q.on === 'cordura' ? { ...q, on: 'leather' as Surface } : q)), cy(0.008, 0.008, 0.12, -0.02, 0.1, -0.03, '#a3271d', 'polymer'), cy(0.009, 0.009, 0.1, 0.018, 0.095, -0.03, tool, 'polymer'), rb(0.014, 0.1, 0.006, 0, 0.1, -0.045, STEEL, 'steel')], 0.008, 'Hips'); });
  },
  // Leaves, nets and strips from the head to the hips, so that the outline is gone
  sniper: (f) => {
    const t = f.trunk, c = ['@cloth', '@dark', '#4a4a2c', '#6a6238', '#34391f', '@web']; belt(f, '@dark'); legs(f, '@dark', 'cloth');
    f.leaves(t, 210, [Y(1.0), Y(1.47)], [62, 298], c, [0.032, 0.17], 3); f.leaves(t, 46, [Y(1.3), Y(1.46)], [-62, 62], c, [0.03, 0.13], 5);
    f.leaves({ ...f.head, a: new THREE.Vector3(0, 1.6, -0.02), b: new THREE.Vector3(0, 1.82, -0.02) }, 90, [0.42, 0.98], [58, 302], c, [0.026, 0.13], 7); f.leaves({ ...f.head, b: new THREE.Vector3(0, 1.84, -0.03) }, 26, [0.86, 1], [-58, 58], c, [0.022, 0.05], 11);
    sides((s) => { f.leaves(f.strap(s, 0.06, 0.2), 60, [0, 1], [-70, 70], c, [0.03, 0.15], 23 + s); f.leaves(f.limb('Arm', s), 60, [-0.1, 0.95], [0, 230], c, [0.026, 0.12], 13 + s); f.leaves(f.limb('ForeArm', s), 14, [0.1, 0.6], [30, 200], c, [0.02, 0.08], 17 + s); f.leaves(f.limb('UpLeg', s), 22, [0.05, 0.5], [30, 200], c, [0.028, 0.14], 19 + s); f.stick(t, Y(1.0), s * 40, pouch(0.09, 0.11, 0.045, '@web'), 0.008, 'Hips'); });
    // A folded stand and a glass for the spotter
    f.stick(t, Y(1.2), -14, [rb(0.05, 0.13, 0.045, 0, 0, -0.022, COAL, 'polymer'), cy(0.024, 0.02, 0.03, 0, 0.075, -0.022, BLACK, 'polymer')], 0.006); f.stick(t, Y(1.18), 16, [...mags('@dark'), ...mags('@dark', 0.075)], 0.006);
  },
  // Plates over everything, a collar for the neck, and a box of rounds on the back whose belt comes around the side
  heavy: (f) => {
    const t = f.trunk; vest(f, '@web', '@dark', 'cordura', 0.034); legs(f, '@dark', 'polymer', '@web', '@mark'); belt(f, '@dark');
    f.plate(t, { v: [Y(1.2), Y(1.38)], arc: [-36, 36], cut: (v) => [0.1 * (1 - v), 1 - 0.1 * (1 - v)], color: '@dark', on: 'polymer', gap: 0.044, thick: 0.014, keel: 0.008 }); f.plate(t, { v: [Y(1.31), Y(1.335)], arc: [-26, 26], color: '@mark', on: 'plain', gap: 0.08, thick: 0.004, nv: 3 });
    [1.04, 1.1, 1.16].forEach((y, k) => f.plate(t, { v: [Y(y), Y(y + 0.052)], arc: [-40 + k * 2, 40 - k * 2], color: '@web', on: 'polymer', gap: 0.012 + k * 0.012, thick: 0.014, nv: 3, joint: k ? 'Spine2' : 'Spine' }));
    f.plate(t, { v: [Y(1.445), Y(1.53)], arc: [24, 336], color: '@dark', on: 'cordura', gap: 0.022, thick: 0.02, flare: 0.016, far: 0.12, nu: 22 });
    sides((s) => { const a = f.limb('Arm', s), u = f.limb('UpLeg', s); [0, 1, 2].forEach((k) => f.plate(a, { v: [-0.12 + k * 0.19, 0.13 + k * 0.19], arc: [-70, 158], cut: (v) => [0.06 * (1 - v), 1 - 0.06 * (1 - v)], color: k % 2 ? '@dark' : '@web', on: 'polymer', gap: 0.037 - k * 0.0165, thick: 0.013, flare: 0.012, nv: 4 }));
      f.plate(u, { v: [0.1, 0.56], arc: [-48, 118], cut: (v) => [0.2 * (1 - v), 1 - 0.14 * (1 - v)], color: '@web', on: 'polymer', thick: 0.014, keel: 0.006 }); f.plate(u, { v: [0.2, 0.235], arc: [120, 310], color: BLACK, on: 'cloth', thick: 0.004, nv: 3 }); f.plate(f.limb('ForeArm', s), { v: [0.12, 0.72], arc: [-70, 150], color: '@dark', on: 'polymer', thick: 0.012 }); });
    f.stick(t, Y(1.24), 180, [rb(0.38, 0.36, 0.17, 0, 0, -0.085, '#3b4238', 'steel', 0.1), ...[-0.1, 0.02, 0.14].map((y) => rb(0.385, 0.018, 0.176, 0, y, -0.085, '#2c322a', 'steel', 0.1)), rb(0.12, 0.08, 0.01, 0, -0.04, -0.174, AMBER, 'plain'), cy(0.05, 0.05, 0.03, 0.12, 0.19, -0.085, IRON, 'steel')], 0.036);
    // The belt of rounds, bent around the right side
    for (let k = 0; k < 17; k++) f.stick(t, Y(1.36 - k * 0.0125 - Math.sin(k / 5) * 0.03), 150 - k * 6.2, [cy(0.0065, 0.0065, 0.06, 0, 0, -0.01, AMBER, 'steel', 0, 0.3, 7), cy(0.001, 0.0065, 0.018, -0.0115, 0.0375, -0.01, '#8a4b25', 'steel', 0, 0.3, 7)], 0.062 + Math.sin((k / 16) * Math.PI) * 0.03);
  },
  // A close black suit of soft leather with hard shells on the shoulders and forearms, a high collar, and a blade on the back
  commando: (f) => {
    const t = f.trunk, S: Surface = 'leather';
    f.plate(t, { v: [Y(1.44), Y(1.512)], arc: [9, 351], cut: (v) => [0.02 * v, 1 - 0.02 * v], color: HIDE, on: S, gap: 0.016, thick: 0.008, flare: 0.02, far: 0.088, nu: 24, nv: 6 }); f.plate(t, { v: [Y(1.503), Y(1.515)], arc: [16, 344], color: '@mark', on: 'plain', gap: 0.018, thick: 0.008, far: 0.088, nu: 24, nv: 3 });
    sides((s) => {
      const a = f.limb('Arm', s), r = f.limb('ForeArm', s), u = f.limb('UpLeg', s), l = f.limb('Leg', s);
      // Yoke and ribs
      f.plate(t, { v: [Y(1.29), Y(1.425)], arc: [s * 5, s * 66], cut: (v) => [0.02 + (1 - v) * 0.12, 1 - (1 - v) * 0.28], color: HIDE, on: S, thick: 0.008, nv: 7 }); f.plate(t, { v: [Y(1.075), Y(1.24)], arc: [s * 40, s * 108], cut: (v) => [0.3 * (1 - v), 1 - 0.1 * v], color: HIDE, on: S, thick: 0.008 });
      [0, 1, 2].forEach((k) => { f.plate(a, { v: [-0.13 + k * 0.17, 0.14 + k * 0.17], arc: [-86, 168], cut: (v) => [0.08 * (1 - v), 1 - 0.08 * (1 - v)], color: k === 1 ? COAL : BLACK, on: 'polymer', gap: 0.037 - k * 0.016, thick: 0.011, flare: 0.014, nv: 5 }); });
      f.plate(a, { v: [0.4, 0.425], arc: [-74, 156], color: '@mark', on: 'plain', gap: 0.0195, thick: 0.004, nv: 3, nu: 14 });
      f.plate(r, { v: [0.06, 0.84], arc: [-105, 140], cut: (v) => [0.1 * Math.abs(2 * v - 1), 1 - 0.1 * Math.abs(2 * v - 1)], color: SHELL, on: 'polymer', gap: 0.008, thick: 0.014, nv: 8 }); f.plate(r, { v: [0.02, 0.6], arc: [20, 82], cut: (v) => [0.3 * v, 1 - 0.3 * v], color: HIDE, on: 'polymer', gap: 0.022, thick: 0.01, keel: 0.006 });
      for (const v of [0.14, 0.7]) f.plate(r, { v: [v, v + 0.035], arc: [-98, 134], color: '@mark', on: 'plain', gap: 0.021, thick: 0.004, nv: 3, nu: 14 });
      f.plate(u, { v: [0.2, 0.62], arc: [28, 138], cut: (v) => [0.3 * (1 - v), 1 - 0.2 * (1 - v)], color: HIDE, on: S, thick: 0.01 }); f.plate(l, { v: [0.86, 0.93], arc: [-180, 180], color: HIDE, on: S, thick: 0.006, nu: 14, nv: 3 });
      f.plate(l, { v: [-0.11, 0.12], arc: [-60, 60], cut: (v) => { const e = 0.2 * (2 * v - 1) ** 2; return [e, 1 - e]; }, color: SHELL, on: 'polymer', thick: 0.012, keel: 0.006 }); f.plate(l, { v: [0.16, 0.86], arc: [-76, 76], cut: (v) => [0.1 * v, 1 - 0.1 * v], color: HIDE, on: 'polymer', thick: 0.01, keel: 0.008, nv: 8 }); f.plate(l, { v: [0.24, 0.78], arc: [-5, 5], color: '@mark', on: 'plain', gap: 0.02, thick: 0.003, keel: 0.006, nu: 3 });
      f.stick(t, Y(0.985), s * 74, pouch(0.075, 0.075, 0.032, HIDE).map((q) => (q.on === 'cordura' ? { ...q, on: S } : q)), 0.006, 'Hips');
    });
    for (let k = 0; k < 5; k++) f.plate(t, { v: [Y(1.1 + k * 0.062), Y(1.156 + k * 0.062)], arc: [168 - k * 2, 192 + k * 2], color: SHELL, on: 'polymer', thick: 0.012, keel: 0.006, nu: 4, nv: 3 });
    belt(f, HIDE, S); f.plate(t, { v: [Y(1.032), Y(1.075)], arc: [-180, 180], color: SHELL, on: S, thick: 0.006, nu: 24, nv: 3, joint: 'Spine' });
    f.stick(t, Y(1.3), 180, [rb(0.052, 0.56, 0.022, 0, 0, -0.012, BLACK, 'polymer', 0.3, 0, 0.62), rb(0.056, 0.03, 0.026, -0.145, 0.2, -0.012, '@mark', 'plain', 0.2, 0, 0.62), rb(0.056, 0.03, 0.026, 0.12, -0.165, -0.012, IRON, 'steel', 0.2, 0, 0.62), rb(0.026, 0.13, 0.024, -0.2, 0.28, -0.012, COAL, 'cloth', 0.4, 0, 0.62), rb(0.08, 0.014, 0.034, -0.163, 0.226, -0.012, IRON, 'steel', 0.3, 0, 0.62)], 0.02);
    f.stick(f.head, 0.4, -90, [rb(0.018, 0.034, 0.014, 0, 0, -0.006, BLACK, 'polymer', 0.4), rope(0.0025, BLACK, 'polymer', [0, -0.012, -0.01], [0.03, -0.04, -0.012], [0.06, -0.055, -0.006])]);
  },
  // Hard shells over a mesh suit, and the mask of a cat
  hunter: (f, paint) => {
    const t = f.trunk; mask(f, paint);
    f.put('Neck', [cy(0.058, 0.07, 0.17, 0, 1.53, -0.012, '#1b1c1f', 'knit', -0.12, 0, 18)]); f.plate(t, { v: [Y(1.43), Y(1.55)], arc: [-180, 180], color: BLACK, on: 'polymer', gap: 0.014, thick: 0.012, flare: 0.03, far: 0.1, nu: 24, nv: 5 });
    sides((s) => {
      const a = f.limb('Arm', s), r = f.limb('ForeArm', s), u = f.limb('UpLeg', s), l = f.limb('Leg', s);
      f.plate(t, { v: [Y(1.255), Y(1.42)], arc: [s * 4, s * 70], cut: (v) => [0.02 + 0.1 * (1 - v), 1 - 0.34 * (1 - v)], color: '#4d545b', on: 'polymer', thick: 0.014, nv: 7 }); f.plate(t, { v: [Y(1.34), Y(1.415)], arc: [s * 14, s * 60], cut: (v) => [0.3 * (1 - v), 1 - 0.1 * (1 - v)], color: SHELL, on: 'polymer', gap: 0.02, thick: 0.008 });
      [0, 1, 2].forEach((k) => f.plate(t, { v: [Y(1.075 + k * 0.058), Y(1.128 + k * 0.058)], arc: [s * 3, s * (24 + k * 3)], cut: (v) => [0, 0.86 + 0.14 * v], color: k % 2 ? SHELL : '#4d545b', on: 'polymer', thick: 0.01, nv: 3, joint: 'Spine1' }));
      f.plate(t, { v: [Y(1.09), Y(1.25)], arc: [s * 54, s * 116], cut: (v) => [0.35 * (1 - v), 1 - 0.25 * (1 - v)], color: SHELL, on: 'polymer', thick: 0.01 });
      f.plate(t, { v: [Y(1.2), Y(1.43)], arc: [s * 116, s * 172], cut: (v) => [0.3 * (1 - v), 1], color: '#4d545b', on: 'polymer', thick: 0.013, nv: 7 });
      [0, 1, 2].forEach((k) => f.plate(a, { v: [-0.14 + k * 0.18, 0.13 + k * 0.18], arc: [-74, 160], cut: (v) => [0.12 * (1 - v), 1 - 0.12 * (1 - v)], color: k === 1 ? SHELL : '#4d545b', on: 'polymer', gap: 0.038 - k * 0.0165, thick: 0.012, flare: 0.012, nv: 5 }));
      f.plate(a, { v: [-0.06, 0.02], arc: [30, 60], color: '@mark', on: 'plain', gap: 0.052, thick: 0.003, nu: 3, nv: 3 });
      f.plate(r, { v: [0.05, 0.86], arc: [-90, 140], cut: (v) => [0.12 * v, 1 - 0.12 * v], color: '#4d545b', on: 'polymer', gap: 0.008, thick: 0.013, nv: 8 });
      // Three claws along the forearm
      [0, 1, 2].forEach((k) => f.stick(r, 0.26 + k * 0.2, 105, [{ g: new THREE.ConeGeometry(0.02, 0.07, 4).scale(0.35, 1, 1).rotateX(-2.0).translate(0, -0.02, -0.02), color: BLACK, on: 'steel' }], 0.018));
      f.plate(u, { v: [0.12, 0.66], arc: [-42, 96], cut: (v) => [0.26 * (1 - v), 1 - 0.1 * v], color: '#4d545b', on: 'polymer', thick: 0.013, keel: 0.006, nv: 7 }); f.plate(u, { v: [0.3, 0.58], arc: [-6, 62], cut: (v) => [0.3 * (1 - v), 1 - 0.3 * (1 - v)], color: SHELL, on: 'polymer', gap: 0.022, thick: 0.007 });
      f.plate(l, { v: [-0.12, 0.13], arc: [-64, 64], cut: (v) => { const e = 0.22 * (2 * v - 1) ** 2; return [e, 1 - e]; }, color: SHELL, on: 'polymer', thick: 0.016, keel: 0.01 }); f.plate(l, { v: [0.16, 0.74], arc: [-84, 84], cut: (v) => [0.14 * (1 - v), 1 - 0.14 * (1 - v)], color: '#4d545b', on: 'polymer', thick: 0.012, keel: 0.01, nv: 8 }); f.plate(l, { v: [0.2, 0.62], arc: [118, 242], cut: (v) => [0.2 * (1 - v), 1 - 0.2 * (1 - v)], color: SHELL, on: 'polymer', thick: 0.01 });
      f.stick(t, Y(0.99), s * 66, pouch(0.09, 0.09, 0.04, BLACK), 0.006, 'Hips');
    });
    for (let k = 0; k < 6; k++) f.plate(t, { v: [Y(1.06 + k * 0.06), Y(1.114 + k * 0.06)], arc: [170 - k, 190 + k], color: k % 2 ? '#4d545b' : HIDE, on: 'polymer', gap: 0.012, thick: 0.014, keel: 0.008, nu: 4, nv: 3 });
    belt(f, BLACK);
    // Small bombs in loops across the chest
    for (let k = 0; k < 4; k++) f.stick(t, Y(1.2 + k * 0.05), 30 - k * 15, [ball(0.021, 0, 0, -0.018, '#15171a', 'steel'), cy(0.0215, 0.0215, 0.008, 0, 0, -0.018, '@mark', 'plain', 0, 0, 14), cy(0.007, 0.007, 0.012, 0, 0.023, -0.018, STEEL, 'steel', 0, 0, 8), rb(0.034, 0.016, 0.03, 0, -0.012, -0.009, BLACK, 'cloth', 0.2)], 0.022);
  },
  // Tanks in a steel frame with a turbine on each side, a harness, a panel on the arm, goggles, and guards for the legs
  rocketeer: (f) => {
    const t = f.trunk; legs(f, '@dark', 'polymer', '@web', AMBER); belt(f, '@dark');
    f.stick(t, Y(1.24), 180, [
      rb(0.32, 0.46, 0.045, 0, 0, -0.02, COAL, 'steel', 0.3), rb(0.12, 0.38, 0.1, 0, 0.02, -0.08, STEEL, 'steel', 0.2), rb(0.085, 0.05, 0.012, 0, 0.14, -0.134, AMBER, 'plain'), ...[0, 1, 2, 3].map((k) => rb(0.085, 0.012, 0.012, 0, 0.06 - k * 0.03, -0.134, BLACK, 'polymer')), cy(0.02, 0.02, 0.012, 0, -0.11, -0.134, '#c9ccd0', 'steel', Math.PI / 2), rb(0.05, 0.16, 0.05, 0, 0.27, -0.06, COAL, 'polymer', 0.3),
      ...[1, -1].flatMap((s) => [cy(0.066, 0.066, 0.34, s * 0.125, 0.04, -0.12, WHITE), ball(0.066, s * 0.125, 0.21, -0.12, WHITE), cy(0.068, 0.068, 0.045, s * 0.125, 0.12, -0.12, '@mark'), cy(0.066, 0.045, 0.05, s * 0.125, -0.155, -0.12, STEEL), cy(0.085, 0.085, 0.2, s * 0.285, 0.08, -0.075, STEEL, 'steel', 0, 0, 18), cy(0.066, 0.092, 0.05, s * 0.285, 0.205, -0.075, COAL, 'steel', 0, 0, 18), cy(0.06, 0.06, 0.012, s * 0.285, 0.232, -0.075, BLACK, 'steel', 0, 0, 18), ...[0, 1, 2].map((k) => rb(0.012, 0.012, 0.13, s * 0.285, 0.24, -0.075, IRON, 'steel', 0.3)).map((q, k) => ({ ...q, g: q.g.translate(-s * 0.285, 0, 0.075).rotateY((k * Math.PI) / 3).translate(s * 0.285, 0, -0.075) })),
        cy(0.087, 0.087, 0.022, s * 0.285, 0.135, -0.075, AMBER, 'plain', 0, 0, 18), cy(0.087, 0.087, 0.022, s * 0.285, 0.09, -0.075, BLACK, 'plain', 0, 0, 18), cy(0.087, 0.087, 0.022, s * 0.285, 0.045, -0.075, AMBER, 'plain', 0, 0, 18), cy(0.075, 0.05, 0.07, s * 0.285, -0.055, -0.075, COAL, 'steel', 0, 0, 18), cy(0.05, 0.082, 0.11, s * 0.285, -0.145, -0.075, STEEL, 'steel', 0, 0, 18), cy(0.07, 0.07, 0.01, s * 0.285, -0.201, -0.075, '#ff9a3c', 'plain', 0, 0, 18),
        rb(0.13, 0.03, 0.04, s * 0.2, 0.15, -0.065, COAL, 'steel'), rb(0.13, 0.03, 0.04, s * 0.2, -0.03, -0.065, COAL, 'steel'), rb(0.02, 0.2, 0.13, s * 0.375, 0.04, -0.095, '@mark', 'steel', 0.3, 0, s * 0.12), rope(0.012, BLACK, 'polymer', [s * 0.08, 0.2, -0.1], [s * 0.18, 0.3, -0.1], [s * 0.27, 0.24, -0.09])]),
    ], 0.014);
    sides((s) => { armband(f, s); f.plate(f.strap(s, 0.08, 0.125), { v: [0, 1], arc: [-68, 104], color: COAL, on: 'cordura', thick: 0.014, nv: 3, nu: 12 }); f.plate(f.limb('Arm', s), { v: [-0.1, 0.32], arc: [-66, 150], cut: (v) => [0.1 * (1 - v), 1 - 0.1 * (1 - v)], color: '@dark', on: 'polymer', gap: 0.014, thick: 0.014, flare: 0.01 }); f.plate(f.limb('ForeArm', s), { v: [0.1, 0.78], arc: [-80, 150], color: '@dark', on: 'polymer', thick: 0.012 });
      f.stick(f.head, 0.52, s * 25, [cy(0.034, 0.036, 0.03, 0, 0, -0.01, BLACK, 'polymer', Math.PI / 2), cy(0.027, 0.027, 0.004, 0, 0, -0.027, '#d08a2c', 'plain', Math.PI / 2)]); });
    f.stick(f.limb('ForeArm', -1), 0.45, 62, [rb(0.07, 0.09, 0.02, 0, 0, -0.01, BLACK, 'polymer'), rb(0.052, 0.045, 0.006, 0, 0.012, -0.021, '#4aa3c0', 'plain'), ...[1, 0, -1].map((k) => cy(0.006, 0.006, 0.006, k * 0.018, -0.027, -0.021, k ? AMBER : '#b2401f', 'plain', Math.PI / 2, 0, 8))], 0.014);
    f.plate(t, { v: [Y(1.27), Y(1.31)], arc: [-60, 60], color: COAL, on: 'cordura', gap: 0.008, thick: 0.012, nv: 3 }); f.stick(t, Y(1.29), 0, [cy(0.036, 0.036, 0.016, 0, 0, -0.012, STEEL, 'steel', Math.PI / 2, 0, 16), cy(0.024, 0.024, 0.02, 0, 0, -0.014, '@mark', 'plain', Math.PI / 2, 0, 16)], 0.014);
  },
  // Two bottles with a small one between them, a hose to the hip, and steel over the fire suit
  burner: (f) => {
    const t = f.trunk; legs(f, IRON, 'steel', COAL); belt(f, BLACK, 'leather');
    f.stick(t, Y(1.24), 180, [rb(0.34, 0.42, 0.03, 0, 0, -0.012, COAL, 'steel'), ...[1, -1].flatMap((s) => [cy(0.085, 0.085, 0.38, s * 0.095, 0.0, -0.11, RED, 'steel', 0, 0, 18), ball(0.085, s * 0.095, 0.19, -0.11, RED), ball(0.085, s * 0.095, -0.19, -0.11, RED, 'steel', 1, 0.5, 1), cy(0.018, 0.03, 0.05, s * 0.095, 0.29, -0.11, STEEL), cy(0.088, 0.088, 0.03, s * 0.095, 0.1, -0.11, COAL, 'steel', 0, 0, 18), cy(0.088, 0.088, 0.03, s * 0.095, -0.1, -0.11, COAL, 'steel', 0, 0, 18), rb(0.014, 0.44, 0.014, s * 0.185, 0.02, -0.16, IRON, 'steel')]),
      cy(0.035, 0.035, 0.26, 0, -0.03, -0.205, STEEL), rb(0.2, 0.02, 0.02, 0, 0.305, -0.11, STEEL, 'steel'), cy(0.028, 0.028, 0.02, 0, 0.13, -0.2, '#d8d6cc', 'plain', Math.PI / 2), rb(0.1, 0.09, 0.008, 0.095, 0.0, -0.198, AMBER, 'plain', 0.1), { g: new THREE.ConeGeometry(0.03, 0.05, 3).scale(1, 1, 0.15).translate(0.095, 0, -0.204), color: BLACK, on: 'plain' },
      ...[1, -1].map((s) => rb(0.012, 0.012, 0.18, s * 0.185, 0.24, -0.1, IRON, 'steel'))], 0.012);
    f.put('Spine2', [rope(0.017, BLACK, 'polymer', [0.13, 1.0, 0.3], [0.27, 0.99, 0.2], [0.27, 1.04, 0.02], [0.2, 1.07, -0.12])]);
    f.plate(t, { v: [Y(1.2), Y(1.41)], arc: [-50, 50], cut: (v) => [0.14 * Math.abs(2 * v - 1), 1 - 0.14 * Math.abs(2 * v - 1)], color: IRON, on: 'steel', gap: 0.014, thick: 0.014, keel: 0.01, nv: 7 }); f.stick(t, Y(1.33), -22, [cy(0.03, 0.03, 0.012, 0, 0, -0.006, '#d8d6cc', 'plain', Math.PI / 2, 0, 16), cy(0.034, 0.034, 0.01, 0, 0, -0.004, BLACK, 'steel', Math.PI / 2, 0, 16)], 0.034); f.stick(t, Y(1.33), 22, [rb(0.07, 0.03, 0.006, 0, 0, -0.003, '@mark', 'plain')], 0.034);
    sides((s) => { [0, 1].forEach((k) => f.plate(f.limb('Arm', s), { v: [-0.12 + k * 0.22, 0.17 + k * 0.22], arc: [-72, 158], cut: (v) => [0.1 * (1 - v), 1 - 0.1 * (1 - v)], color: k ? COAL : IRON, on: 'steel', gap: 0.024 - k * 0.01, thick: 0.014, flare: 0.014, nv: 5 })); f.plate(f.limb('ForeArm', s), { v: [0.1, 0.8], arc: [-90, 150], color: COAL, on: 'leather', thick: 0.014 }); f.plate(f.limb('ForeArm', s), { v: [0.62, 0.7], arc: [-86, 146], color: '@mark', on: 'plain', gap: 0.02, thick: 0.004, nv: 3 }); f.stick(t, Y(1.0), s * 72, [cy(0.028, 0.028, 0.12, 0, 0, -0.03, RED, 'steel'), cy(0.012, 0.02, 0.03, 0, 0.075, -0.03, STEEL, 'steel'), rb(0.075, 0.05, 0.02, 0, 0, -0.01, BLACK, 'cloth')], 0.008, 'Hips'); });
  },
  // Goggles with stubby aerials instead of a helmet, the box with the sticks on a strap, a vest, and a second quadcopter on the pack
  pilot: (f) => {
    const t = f.trunk, h = f.head; vest(f, '@web', '@dark'); legs(f, '@dark', 'polymer'); belt(f, '@dark');
    f.stick(h, 0.52, 0, [rb(0.176, 0.092, 0.07, 0, 0.004, -0.032, '#1d1f22', 'polymer', 0.36), rb(0.15, 0.07, 0.014, 0, 0.004, -0.068, '#2b2e33', 'polymer', 0.45), rb(0.12, 0.03, 0.006, 0, 0.016, -0.075, '#3f86c9', 'plain', 0.4), rb(0.17, 0.09, 0.03, 0, 0.0, 0.012, BLACK, 'knit', 0.4), cy(0.007, 0.007, 0.006, 0.05, -0.02, -0.077, '#c9ccd0', 'steel', Math.PI / 2, 0, 10), rb(0.03, 0.01, 0.006, -0.045, -0.022, -0.076, '@mark', 'plain'),
      ...[1, -1].flatMap((s) => [cy(0.003, 0.003, 0.045, s * 0.07, 0.066, -0.035, BLACK, 'polymer', 0, s * -0.25, 6), cy(0.016, 0.018, 0.016, s * 0.0775, 0.094, -0.035, '#26292d', 'polymer', 0, s * -0.25, 12), rb(0.03, 0.05, 0.03, s * 0.09, 0.0, -0.01, '#26292d', 'polymer', 0.3)])], -0.012);
    f.plate(h, { v: [0.46, 0.6], arc: [52, 308], color: BLACK, on: 'cloth', thick: 0.005, gap: 0.004, nu: 20, nv: 3 }); f.plate(h, { v: [0.49, 0.57], arc: [172, 188], color: '@mark', on: 'plain', thick: 0.004, gap: 0.009, nu: 3, nv: 3 });
    for (const a of [-29, 29]) f.stick(t, Y(1.17), a, mags('@web'), 0.034); f.stick(t, Y(1.325), 20, pouch(0.11, 0.075, 0.035, '@dark'), 0.034); f.stick(t, Y(1.33), -24, [rb(0.075, 0.045, 0.012, 0, 0.01, -0.006, '@mark', 'cloth')], 0.034); f.stick(t, Y(1.33), -45, [rb(0.055, 0.115, 0.034, 0, 0, -0.018, BLACK, 'polymer'), ...aerial(-0.012, 0.06, -0.018, 0.16)], 0.03);
    // The sticks hang in front of the belly, tilted to the eyes
    const box = new THREE.Matrix4().makeRotationX(0.75).setPosition(0, 1.115, -0.235); f.put('Spine2', sticks().map((q) => ({ ...q, g: q.g.applyMatrix4(box) }))); sides((s) => f.put('Spine2', [rope(0.0055, BLACK, 'cloth', [s * 0.088, 1.135, -0.215], [s * 0.1, 1.25, -0.215], [s * 0.095, 1.38, -0.17], [s * 0.085, 1.475, -0.05], [s * 0.05, 1.5, 0.06])]));
    f.stick(t, Y(1.25), 180, [...rucksack('@web', '@dark', 0.95), ...quad(true).map((q) => ({ ...q, g: q.g.scale(0.86, 0.86, 0.86).rotateX(-Math.PI / 2).translate(0, 0.045, -0.215) })), ...[1, -1].flatMap((s) => [...aerial(s * 0.13, 0.2, -0.05, 0.3, s * -0.1), rb(0.03, 0.03, 0.03, s * 0.13, 0.19, -0.05, IRON, 'polymer')])], 0.03);
    sides((s) => { armband(f, s); f.stick(t, Y(1.0), s * 76, pouch(0.1, 0.12, 0.05, '@web'), 0.008, 'Hips'); f.stick(f.limb('UpLeg', s), 0.34, 88, pouch(0.1, 0.13, 0.03, '@cloth'), 0.004); });
  },
  // A beret with a star, a headset, gold on the shoulders, binoculars, a radio with a long aerial, a map case and the tablet on the arm
  // The uniform, the cap and the bare arms are part of the figure, see commander.py
  commander: (f) => {
    const t = f.trunk, NIGHT = '#272829', SEAM = '#3a3a3b', CAMO = '#4d5534'; vest(f, NIGHT, NIGHT, 'cordura', 0.024); belt(f, NIGHT);
    // Webbing across the plates, pouches below, binoculars on their strap in front of the chest
    for (const y of [1.15, 1.195, 1.24, 1.375]) for (const [a, b] of [[-46, 46], [134, 226]]) f.plate(t, { v: [Y(y), Y(y + 0.02)], arc: [a, b], color: SEAM, on: 'cordura', thick: 0.004, gap: 0.025, nv: 2, nu: 8 });
    f.stick(t, Y(1.155), 0, [-0.088, 0.088].flatMap((x) => pouch(0.07, 0.105, 0.04, NIGHT, 0, x)), 0.026); sides((s) => f.stick(t, Y(1.17), s * 74, pouch(0.085, 0.12, 0.045, NIGHT), 0.02));
    f.stick(t, Y(1.255), 0, [...[1, -1].flatMap((s) => [cy(0.021, 0.025, 0.05, s * 0.034, 0.03, -0.036, BLACK, 'polymer'), cy(0.026, 0.03, 0.055, s * 0.036, -0.022, -0.036, COAL, 'polymer'), cy(0.0325, 0.0325, 0.012, s * 0.036, -0.052, -0.036, BLACK, 'polymer'), cy(0.026, 0.026, 0.003, s * 0.036, -0.0585, -0.036, '#4a7f98', 'plain'), cy(0.018, 0.022, 0.012, s * 0.034, 0.06, -0.036, COAL, 'polymer'), rope(0.0045, NIGHT, 'cloth', [s * 0.056, 0.03, -0.03], [s * 0.085, 0.1, -0.012], [s * 0.1, 0.19, 0.03])]), rb(0.036, 0.055, 0.022, 0, 0.006, -0.036, COAL, 'polymer'), cy(0.009, 0.009, 0.03, 0, 0.03, -0.04, IRON, 'steel')], 0.03);
    // A radio on the left strap, a name strip, and a slim set with an aerial between the shoulders
    f.stick(t, Y(1.355), -30, [rb(0.05, 0.085, 0.026, 0, 0, -0.014, BLACK, 'polymer'), rb(0.034, 0.024, 0.004, 0, 0.014, -0.028, '#56705c', 'plain'), ...aerial(-0.015, 0.045, -0.014, 0.13, -0.1)], 0.03); f.stick(t, Y(1.345), 22, [rb(0.07, 0.022, 0.004, 0, 0, -0.003, CAMO, 'cloth'), ...[0, 1, 2].map((k) => ball(0.0042, -0.018 + k * 0.018, 0, -0.006, '#d2a63c', 'steel', 1, 1, 0.5))], 0.034);
    f.stick(t, Y(1.25), 180, [rb(0.2, 0.26, 0.06, 0, 0, -0.032, NIGHT), rb(0.205, 0.05, 0.066, 0, 0.1, -0.034, SEAM), rb(0.15, 0.1, 0.03, 0, -0.05, -0.07, NIGHT), ...aerial(0.075, 0.13, -0.03, 0.5, -0.08)], 0.03);
    // Patches on the shoulders, the mark of the side below them, gloves that leave the fingers free
    sides((s) => { armband(f, s); f.stick(f.limb('Arm', s), 0.3, 80, [rb(0.062, 0.05, 0.004, 0, 0.0, -0.003, NIGHT, 'cloth'), rb(0.05, 0.013, 0.003, 0, 0.012, -0.006, '#d2a63c', 'plain'), rb(0.05, 0.013, 0.003, 0, -0.006, -0.006, '#9a9c94', 'plain')], 0.006); f.plate(f.limb('ForeArm', s), { v: [0.9, 1.0], arc: [-180, 180], color: BLACK, on: 'leather', thick: 0.006, gap: 0.004, far: 0.09, nu: 16, nv: 3 }); });
    // Pocket on the left thigh, and a holster that two straps hold on the right one
    f.stick(f.limb('UpLeg', -1), 0.42, 84, [rb(0.125, 0.15, 0.03, 0, 0, -0.014, CAMO, 'cloth'), rb(0.13, 0.045, 0.036, 0, 0.056, -0.015, '#3f472b', 'cloth'), ...[-0.035, 0.035].map((x) => cy(0.006, 0.006, 0.004, x, 0.045, -0.035, BLACK, 'polymer', Math.PI / 2))], 0.004);
    const leg = f.limb('UpLeg', 1); for (const v of [[0.27, 0.32], [0.46, 0.51]] as [number, number][]) f.plate(leg, { v, arc: [-180, 180], color: NIGHT, on: 'cordura', thick: 0.005, gap: 0.004, nu: 20, nv: 2 });
    f.stick(leg, 0.38, 82, [rb(0.1, 0.17, 0.014, 0, 0, -0.008, NIGHT, 'polymer'), rb(0.052, 0.17, 0.04, 0.005, -0.015, -0.034, BLACK, 'polymer'), rb(0.03, 0.075, 0.032, -0.016, 0.1, -0.034, COAL, 'polymer', 0.25, 0, 0.32), rb(0.034, 0.03, 0.034, 0.008, 0.078, -0.034, IRON, 'steel'), rb(0.02, 0.1, 0.045, 0.012, 0.03, -0.034, SEAM, 'cordura')], 0.006); f.stick(t, Y(0.985), 82, [rb(0.045, 0.1, 0.01, 0, -0.06, -0.008, NIGHT)], 0.01, 'Hips');
    f.stick(t, Y(1.0), 150, pouch(0.09, 0.1, 0.045, NIGHT), 0.008, 'Hips'); f.stick(t, Y(1.0), -60, pouch(0.065, 0.09, 0.04, NIGHT), 0.008, 'Hips');
    f.stick(f.limb('ForeArm', -1), 0.5, 62, [rb(0.09, 0.135, 0.014, 0, 0, -0.01, BLACK, 'polymer'), rb(0.076, 0.115, 0.004, 0, 0, -0.018, '#2c6b62', 'plain'), ...[0.03, 0.005, -0.025].map((y, k) => rb(0.045 - k * 0.01, 0.006, 0.003, k * 0.01 - 0.008, y, -0.0205, '#9fe0c8', 'plain')), rb(0.012, 0.012, 0.003, 0.02, -0.01, -0.0205, '#ff5a3a', 'plain'), ...[0.045, -0.045].map((y) => rb(0.094, 0.018, 0.017, 0, y, -0.006, NIGHT, 'cloth'))], 0.012);
  },
  // Steel in front, behind, and on the shoulders and thighs, over a body that is wider than others, see `bulk` in bake.ts
  juggernaut: (f) => { vest(f, STEEL, COAL, 'steel', 0.03); legs(f, STEEL, 'steel', STEEL); sides((s) => f.plate(f.limb('Arm', s), { v: [-0.1, 0.4], arc: [-70, 150], color: STEEL, on: 'steel', gap: 0.02, thick: 0.016 })); },
};

/** Everything that a class wears, laid on its body. `side` is the colour of cloth and webbing, and whether it is the first side. */
export function laid(id: string, skin: Skin, rest: readonly (readonly number[])[], side: { cloth: THREE.Color; web: THREE.Color; mark: string }, rough: boolean): Laid[] {
  const paint = (c: string) => (c === '@cloth' ? side.cloth.clone() : c === '@web' ? side.web.clone().multiplyScalar(1.35) : c === '@dark' ? side.web.clone().multiplyScalar(0.7) : new THREE.Color(c === '@mark' ? side.mark : c)), f = new Fit(skin, rest, paint, rough);
  WORN[id]?.(f, paint); return f.list;
}

/** Two crates with a lid, a handle and a sign on the front. */
const chest = (color: string, mark: Shape[]) => [box(0.6, 0.3, 0.38, 0, 0.16, 0, color, 'steel'), box(0.62, 0.05, 0.4, 0, 0.33, 0, DARK, 'steel'), box(0.62, 0.03, 0.4, 0, 0.02, 0, DARK, 'steel'), ...both((s) => [box(0.03, 0.3, 0.4, s * 0.22, 0.17, 0, DARK, 'steel'), box(0.02, 0.05, 0.16, s * 0.315, 0.22, 0, STEEL, 'steel')]), ...mark];
const solid = (all: Part[]): Shape[] => all.map((q) => ({ g: q.g, on: q.on, color: new THREE.Color(q.color === '@mark' ? AMBER : q.color) }));
/** Things that classes put down or fly. Metres, standing on the ground, facing -Z. */
export const THINGS: Record<string, () => Shape[]> = {
  ammobox: () => chest(OLIVE, [-1, 0, 1].flatMap((k) => [tube(0.026, 0.026, 0.13, k * 0.075, 0.41, 0, AMBER), tube(0.004, 0.026, 0.05, k * 0.075, 0.5, 0, '#8a4b25'), box(0.03, 0.11, 0.01, k * 0.06, 0.16, -0.193, AMBER, 'plain')])),
  platebox: () => chest('#3f5668', [box(0.24, 0.26, 0.04, -0.07, 0.46, 0.04, STEEL, 'steel', -0.2), box(0.24, 0.26, 0.04, 0.07, 0.45, -0.05, '#7f8a92', 'steel', -0.2), box(0.13, 0.12, 0.01, 0, 0.17, -0.193, '#9fd4f2', 'plain')]),
  // The colour in the middle of the arms is the same for both sides, because one model serves both
  drone: () => solid(quad(false)),
  // One propeller with three blades, drawn four times
  rotor: () => [...[0, 1, 2].map((k) => of(new THREE.BoxGeometry(0.125, 0.004, 0.022).rotateX(0.28).translate(0.066, 0, 0).rotateY(k * 2.094), '#1d1f23', 'plain')), tube(0.011, 0.011, 0.014, 0, 0, 0, STEEL)],
  bomb: () => [tube(0.05, 0.05, 0.14, 0, 0, 0, OLIVE), of(new THREE.SphereGeometry(0.05, 12, 6).translate(0, -0.07, 0), AMBER, 'steel'), box(0.13, 0.05, 0.008, 0, 0.1, 0, DARK, 'plain'), box(0.008, 0.05, 0.13, 0, 0.1, 0, DARK, 'plain')],
};
