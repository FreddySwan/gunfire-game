// Weapons that have a model of their own in this game, and what flies out of them. Everything is made of plain shapes.
// Metres, +Y up, the muzzle towards -Z. The right hand holds a weapon at the middle, a little below it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Surface } from './fit.ts';

/** A shape in the space of the weapon. `glow` from 1 to 3 shines by itself. */
export interface Piece { g: THREE.BufferGeometry; color: THREE.Color; on: Surface; glow?: number; /** Which colour of a skin it takes: 1 the main one, 2 the other one. */ paint?: 1 | 2 }
export const BLACK = '#17181a', COAL = '#26282a', IRON = '#3b3f41', STEEL = '#6d7374', BRIGHT = '#a9aeb0', OLIVE = '#4b5535', MOSS = '#3b4429', YELLOW = '#e0b81c', BRASS = '#b58a3c', RED = '#a8321f', WHITE = '#dcdcd4';
export const of = (g: THREE.BufferGeometry, c: string, on: Surface = 'steel', glow = 0): Piece => ({ g, color: new THREE.Color(c), on, glow });
/** A tube along the weapon from `z0` to `z1`, with its own radius at each end. */
export const along = (r0: number, r1: number, z0: number, z1: number, x: number, y: number, c: string, on: Surface = 'steel', n = 20, glow = 0) => of(new THREE.CylinderGeometry(r1, r0, Math.abs(z1 - z0), n).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2), c, on, glow);
/** An open tube with a wall, so that one can look into it. */
export const pipe = (r: number, wall: number, z0: number, z1: number, x: number, y: number, c: string, on: Surface = 'steel', n = 20) => of(new THREE.LatheGeometry([[r - wall, 0], [r, 0], [r, 0.0001], [r, z1 - z0], [r - wall, z1 - z0], [r - wall, 0]].map(([a, b]) => new THREE.Vector2(a, b)), n).rotateX(Math.PI / 2).translate(x, y, z0), c, on);
export const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, on: Surface = 'polymer', round = 0.2, tip = 0, roll = 0, glow = 0) => of(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * round).rotateX(tip).rotateZ(roll).translate(x, y, z), c, on, glow);
export const across = (r: number, h: number, x: number, y: number, z: number, c: string, on: Surface = 'steel', n = 14, glow = 0) => of(new THREE.CylinderGeometry(r, r, h, n).rotateZ(Math.PI / 2).translate(x, y, z), c, on, glow);
export const wire = (r: number, c: string, on: Surface, ...p: [number, number, number][]) => of(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), p.length * 5, r, 7), c, on);
/** A flat band that hangs between places. */
export const strap = (w: number, c: string, ...p: [number, number, number][]) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), p.length * 5, 1, 4), at = g.getAttribute('position'), curve = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), n = p.length * 5; for (let i = 0; i < at.count; i++) { const m = curve.getPointAt(Math.min(1, Math.floor(i / 5) / n)); at.setXYZ(i, m.x + (at.getX(i) - m.x) * 0.003, m.y + (at.getY(i) - m.y) * w, m.z + (at.getZ(i) - m.z) * w); } g.computeVertexNormals(); return of(g, c, 'cloth'); };
export const both = (make: (s: number) => Piece[]) => [1, -1].flatMap(make);
/** The grip with its trigger, the same place for every hand. */
export const grip = (c = COAL, top = 0.03): Piece[] => [block(0.03, top + 0.03, 0.064, 0, top / 2 - 0.005, 0.012, c, 'polymer', 0.2), block(0.034, 0.12, 0.046, 0, -0.058, 0.03, c, 'polymer', 0.3, 0.28), block(0.036, 0.014, 0.05, 0, -0.114, 0.046, BLACK, 'polymer', 0.3, 0.28), of(new THREE.TorusGeometry(0.024, 0.004, 6, 14, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).translate(0, 0.0, -0.022), c, 'polymer'), block(0.008, 0.026, 0.008, 0, -0.012, -0.016, BRIGHT, 'steel', 0.3, -0.25)];

/** The launcher from the rack: a thick olive tube on the shoulder with eight-sided ends, a box with the sight, a battery below, and straps. */
const javelin = (): Piece[] => {
  const y = 0.115, r = 0.062, cap = (z0: number, z1: number, r0: number, r1: number, c = BLACK) => of(new THREE.CylinderGeometry(r1, r0, z1 - z0, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2), c, 'polymer');
  return [
    ...grip(COAL, 0.07), pipe(r, 0.007, -0.52, 0.5, 0, y, OLIVE), along(r + 0.004, r + 0.004, -0.3, 0.14, 0, y, MOSS, 'polymer', 24),
    // The round front end, and the big eight-sided one at the back
    pipe(0.074, 0.018, -0.585, -0.515, 0, y, BLACK, 'polymer', 28), along(0.066, 0.075, -0.515, -0.49, 0, y, BLACK, 'polymer', 28), along(0.0655, 0.0655, -0.488, -0.478, 0, y, BRASS, 'steel', 24),
    cap(0.44, 0.5, 0.068, 0.1), cap(0.5, 0.6, 0.1, 0.1), cap(0.6, 0.645, 0.1, 0.082), along(0.066, 0.066, 0.6452, 0.6462, 0, y, '#0a0a0a', 'plain', 20),
    along(0.0635, 0.0635, 0.3, 0.325, 0, y, BLACK, 'plain', 24), along(0.0637, 0.0637, 0.325, 0.345, 0, y, YELLOW, 'plain', 24), along(0.0635, 0.0635, 0.345, 0.37, 0, y, BLACK, 'plain', 24),
    // The nose of the missile inside
    of(new THREE.SphereGeometry(0.05, 18, 10).scale(1, 1, 0.6).translate(0, y, -0.52), '#8fa39a', 'steel'), along(0.052, 0.052, -0.52, -0.44, 0, y, BLACK),
    // The battery with its ribs
    ...[0, 1, 2, 3, 4, 5, 6].map((k) => along(0.036, 0.036, -0.44 + k * 0.021, -0.427 + k * 0.021, 0.035, y - 0.068, BLACK, 'polymer', 14)), along(0.029, 0.029, -0.445, -0.29, 0.035, y - 0.068, COAL, 'polymer', 14),
    // The box with the sight, on the side of the head
    block(0.1, 0.115, 0.15, -0.112, y - 0.005, -0.17, COAL, 'polymer', 0.14), block(0.106, 0.03, 0.12, -0.112, y + 0.05, -0.17, BLACK, 'polymer', 0.25), block(0.09, 0.1, 0.03, -0.112, y - 0.005, -0.255, BLACK, 'polymer', 0.2), across(0.012, 0.03, -0.172, y + 0.02, -0.16, IRON), across(0.009, 0.02, -0.168, y - 0.02, -0.19, IRON),
    along(0.032, 0.032, -0.285, -0.255, -0.098, y + 0.008, BLACK, 'polymer', 18), along(0.026, 0.026, -0.2865, -0.2845, -0.098, y + 0.008, '#4a8fa8', 'plain', 18), along(0.013, 0.013, -0.285, -0.255, -0.145, y - 0.028, BLACK, 'polymer', 12), along(0.0095, 0.0095, -0.2865, -0.2845, -0.145, y - 0.028, '#7b2c22', 'plain', 12), along(0.026, 0.022, -0.095, -0.05, -0.112, y + 0.01, BLACK, 'polymer', 16),
    // A carrying handle on the side, clamps and labels
    ...[-0.29, 0.13].map((z) => along(0.072, 0.072, z - 0.012, z + 0.012, 0, y, COAL, 'polymer', 24)), block(0.014, 0.018, 0.17, 0.1, y + 0.012, 0.02, BLACK, 'polymer', 0.4), ...[-0.055, 0.095].map((z) => block(0.04, 0.018, 0.018, 0.083, y + 0.012, z, BLACK, 'polymer', 0.3)),
    block(0.004, 0.036, 0.09, 0.064, y + 0.008, 0.22, YELLOW, 'plain', 0.1), block(0.0045, 0.02, 0.07, 0.0645, y + 0.008, 0.22, BLACK, 'plain', 0.1),
    // Support for the other hand
    block(0.05, 0.05, 0.1, 0, 0.03, -0.33, COAL, 'polymer', 0.3),
    strap(0.016, '#56613c', [0.05, y + 0.05, -0.46], [0.082, y - 0.03, -0.42], [0.09, y - 0.15, -0.25], [0.088, y - 0.19, -0.02], [0.088, y - 0.14, 0.2], [0.08, y - 0.03, 0.36], [0.045, y + 0.055, 0.39]), along(0.0655, 0.0655, 0.375, 0.4, 0, y, '#56613c', 'cloth', 24), along(0.0655, 0.0655, -0.475, -0.447, 0, y, '#56613c', 'cloth', 24),
  ];
};

/** The flamethrower: two pipes with a shroud full of holes, a wide nozzle with a pilot light, a bottle on top, valves, gauges and a hose to the tanks. */
const torch = (): Piece[] => {
  const y = 0.062, dial = (x: number, h: number, z: number, needle: number): Piece[] => [across(0.021, 0.016, x, h, z, BRIGHT, 'steel', 18), across(0.0175, 0.0165, x, h, z, WHITE, 'plain', 18), block(0.018, 0.003, 0.014, x, h + 0.003, z + 0.002, RED, 'plain', 0.1, needle)];
  return [
    ...grip('#1f2123'),
    // The body, with a cover and bolts
    block(0.058, 0.082, 0.2, 0, 0.045, 0.0, IRON, 'steel', 0.18), block(0.064, 0.03, 0.17, 0, 0.066, 0.0, COAL, 'steel', 0.25), block(0.05, 0.05, 0.06, 0, 0.045, 0.125, COAL, 'steel', 0.25),
    ...both((s) => [-0.07, 0.07].map((z) => across(0.006, 0.004, s * 0.031, 0.035, z, BRIGHT, 'steel', 6))), ...both((s) => [0, 1, 2].map((k) => block(0.003, 0.024, 0.012, s * 0.0325, 0.066, 0.045 - k * 0.026, k % 2 ? BLACK : YELLOW, 'plain', 0.1, 0.5))),
    // Stock and cheek rest
    block(0.03, 0.036, 0.14, 0, 0.036, 0.2, BLACK, 'steel', 0.3), block(0.042, 0.125, 0.03, 0, 0.012, 0.285, BLACK, 'polymer', 0.35, -0.08), block(0.038, 0.022, 0.11, 0, 0.064, 0.22, '#5a3d25', 'leather', 0.4),
    // The barrel: a hot pipe inside, the shroud around it, rings and holes
    along(0.02, 0.02, -0.66, -0.1, 0, y, STEEL, 'steel', 16), pipe(0.034, 0.003, -0.52, -0.23, 0, y, COAL, 'steel', 24), ...[-0.235, -0.33, -0.425, -0.518].map((z) => along(0.0375, 0.0375, z - 0.008, z + 0.008, 0, y, IRON, 'steel', 24)),
    ...[-0.28, -0.377, -0.472].flatMap((z) => [0, 1, 2, 3, 4, 5].map((k) => { const a = (k + 0.5) * Math.PI / 3; return of(new THREE.CylinderGeometry(0.0095, 0.0095, 0.003, 10).rotateZ(Math.PI / 2 - 0).rotateZ(a).translate(Math.cos(a) * 0.0335, y + Math.sin(a) * 0.0335, z), '#ff8a2a', 'plain', 1); })),
    // The nozzle, blue and brown from the heat, with a ring of teeth
    along(0.036, 0.024, -0.6, -0.545, 0, y, '#4d5566', 'steel', 24), pipe(0.045, 0.006, -0.7, -0.595, 0, y, '#7a5a42', 'steel', 24), along(0.047, 0.047, -0.706, -0.694, 0, y, '#46506a', 'steel', 24), along(0.03, 0.03, -0.66, -0.655, 0, y, '#ffb24a', 'plain', 16, 2), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = k * Math.PI / 4; return of(new THREE.BoxGeometry(0.01, 0.007, 0.024).translate(0, 0.048, 0).rotateZ(a).translate(0, y, -0.69), IRON, 'steel'); }),
    // The pilot light below
    along(0.0075, 0.0075, -0.7, -0.2, 0, y - 0.055, BRASS, 'steel', 10), along(0.012, 0.008, -0.725, -0.695, 0, y - 0.052, IRON, 'steel', 12), of(new THREE.ConeGeometry(0.009, 0.04, 10).rotateX(-Math.PI / 2).translate(0, y - 0.05, -0.745), '#5aa8ff', 'plain', 3), wire(0.0035, BRASS, 'steel', [0, y - 0.055, -0.5], [0.028, y - 0.04, -0.46], [0.03, y - 0.01, -0.4], [0.02, y, -0.24]), ...[-0.34, -0.55].map((z) => block(0.018, 0.034, 0.012, 0, y - 0.036, z, IRON, 'steel', 0.2)),
    // A wooden handle for the other hand
    block(0.046, 0.044, 0.13, 0, 0.0, -0.2, '#5a3d25', 'leather', 0.45), ...[-0.24, -0.2, -0.16].map((z) => block(0.048, 0.046, 0.006, 0, 0.0, z, '#3d2917', 'leather', 0.4)),
    // The red bottle on top, held by two bands
    along(0.032, 0.032, -0.13, 0.095, 0, 0.122, RED, 'steel', 22), of(new THREE.SphereGeometry(0.032, 18, 10).scale(1, 1, 0.7).translate(0, 0.122, 0.095), RED, 'steel'), of(new THREE.SphereGeometry(0.032, 18, 10).scale(1, 1, 0.7).translate(0, 0.122, -0.13), RED, 'steel'), ...[-0.085, 0.05].map((z) => along(0.0345, 0.0345, z - 0.009, z + 0.009, 0, 0.122, BLACK, 'steel', 22)), along(0.0325, 0.0325, -0.05, -0.02, 0, 0.122, YELLOW, 'plain', 22), along(0.012, 0.012, -0.185, -0.15, 0, 0.122, BRASS, 'steel', 12), wire(0.006, BRASS, 'steel', [0, 0.122, -0.18], [0, 0.118, -0.21], [0, 0.085, -0.225]),
    // Valve, gauges, and the hose that comes from the back
    of(new THREE.TorusGeometry(0.02, 0.0045, 6, 18).rotateY(Math.PI / 2).translate(0.052, 0.05, -0.055), RED, 'steel'), across(0.006, 0.03, 0.042, 0.05, -0.055, BRASS, 'steel', 8), block(0.004, 0.036, 0.005, 0.052, 0.05, -0.055, RED, 'steel'), ...dial(-0.04, 0.078, 0.052, 0.6), ...dial(-0.04, 0.052, 0.008, -0.5),
    wire(0.014, BLACK, 'polymer', [0, 0.02, 0.09], [0.012, -0.06, 0.13], [0.03, -0.15, 0.19], [0.04, -0.21, 0.3]), ...[0, 1, 2].map((k) => of(new THREE.TorusGeometry(0.0165, 0.003, 6, 12).rotateX(1.2 - k * 0.3).translate([0.004, 0.012, 0.024][k], [-0.02, -0.062, -0.118][k], [0.108, 0.132, 0.166][k]), BRASS, 'steel')),
  ];
};

/** Turns a weapon that is made lying down so that it points up from the hand, as a machete does. */
const raised = (all: Piece[]) => { const m = new THREE.Matrix4().makeRotationX(0.665).setPosition(0, -0.072, 0.03); return all.map((q) => ({ ...q, g: q.g.applyMatrix4(m) })); };
/** Where the edge of the glowing blade is, for the light around it: its foot and its tip. */
export const EDGE = (() => { const m = new THREE.Matrix4().makeRotationX(0.665).setPosition(0, -0.072, 0.03); return [new THREE.Vector3(0, 0, -0.2), new THREE.Vector3(0, 0.002, -0.96)].map((v) => v.applyMatrix4(m)); })();
/** A blade of light: a dark pane between two bright lines, lightning along the lower one, a slanted tip, and a ribbed hilt with an angular guard. */
const blade = (): Piece[] => {
  const foot = -0.185, tip = -0.98, some = (k: number) => { const q = Math.sin(k * 127.1) * 43758.5453; return q - Math.floor(q); }, HOT = '#dff6ff', BLUE = '#1487ff';
  // How far the two edges are from the middle, from the foot to the tip
  const up = (z: number) => 0.027 - 0.012 * ((z - foot) / (tip - foot)), low = (z: number) => -0.03 + 0.014 * ((z - foot) / (tip - foot));
  const slab = (p: [number, number][], thick: number, c: string, on: Surface, glow = 0) => { const s = new THREE.Shape(p.map(([z, y]) => new THREE.Vector2(-z, y))); return of(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2), c, on, glow); };
  const end = tip + 0.05, sharp: Piece[] = [];
  for (let k = 0; k < 46; k++) {
    // Small crooked teeth of light that reach into the pane
    const z = foot - 0.012 - (k + some(k) * 0.7) * ((foot - end) / 48), h = (0.006 + some(k + 50) * 0.017) * (1 - k / 90), lean = (some(k + 99) - 0.5) * 0.02, y = low(z) + 0.006, w = 0.0018 + some(k + 7) * 0.002;
    sharp.push(slab([[z + w, y], [z - w, y], [z + lean * 0.5 - w * 0.6, y + h * 0.55], [z + lean, y + h], [z + lean * 0.5 + w * 0.6, y + h * 0.5]], 0.0062, HOT, 'plain', 3));
  }
  return raised([
    slab([[foot, low(foot)], [foot, up(foot)], [end, up(end)], [tip, low(tip) + 0.006], [tip, low(tip)]], 0.0044, '#0c1622', 'steel'),
    // The lower line is the wide one. Each has a blue seam around its white core
    slab([[foot, low(foot) - 0.004], [foot, low(foot) + 0.009], [tip, low(tip) + 0.008], [tip - 0.004, low(tip) - 0.003]], 0.0075, HOT, 'plain', 3), slab([[foot, low(foot) - 0.0075], [foot, low(foot) - 0.003], [tip - 0.004, low(tip) - 0.002], [tip - 0.007, low(tip) - 0.006]], 0.0085, BLUE, 'plain', 3),
    slab([[foot, up(foot) - 0.003], [foot, up(foot) + 0.002], [end, up(end) + 0.002], [end, up(end) - 0.003]], 0.0068, HOT, 'plain', 3), slab([[foot, up(foot) + 0.0015], [foot, up(foot) + 0.0045], [end - 0.002, up(end) + 0.0045], [end, up(end) + 0.0015]], 0.0078, BLUE, 'plain', 3),
    slab([[end, up(end) + 0.0035], [end + 0.004, up(end) - 0.002], [tip + 0.004, low(tip) + 0.004], [tip - 0.005, low(tip) - 0.002]], 0.007, HOT, 'plain', 3), ...sharp,
    // The hilt: a dark body with ribs, long grooves above them, and a ring at the end
    along(0.0165, 0.0165, -0.09, 0.125, 0, 0, '#2a2b2d', 'steel', 18), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => along(0.0192, 0.0192, 0.018 + k * 0.0125, 0.0262 + k * 0.0125, 0, 0, '#4a4b4b', 'steel', 18)), ...[0, 1, 2, 3, 4, 5].map((k) => { const a = k * Math.PI / 3; return block(0.0065, 0.005, 0.1, Math.cos(a) * 0.0172, Math.sin(a) * 0.0172, -0.04, '#525353', 'steel', 0.3, 0, a - Math.PI / 2); }),
    along(0.0205, 0.018, 0.118, 0.138, 0, 0, BLACK, 'steel', 18), block(0.008, 0.012, 0.014, 0, -0.008, 0.142, IRON, 'steel'), of(new THREE.TorusGeometry(0.0125, 0.0018, 6, 18).rotateY(Math.PI / 2).translate(0, -0.012, 0.155), BRIGHT, 'steel'),
    // The guard with its four lights
    slab([[-0.075, -0.022], [-0.075, 0.02], [-0.15, 0.036], [-0.195, 0.034], [-0.195, -0.036], [-0.12, -0.034]], 0.03, BLACK, 'steel'), slab([[-0.088, -0.014], [-0.088, 0.014], [-0.15, 0.027], [-0.186, 0.026], [-0.186, -0.027], [-0.12, -0.025]], 0.034, '#232527', 'steel'),
    ...[0, 1, 2, 3].map((k) => slab([[-0.112 - k * 0.0165, 0.001], [-0.112 - k * 0.0165, 0.015], [-0.12 - k * 0.0165, 0.017], [-0.12 - k * 0.0165, 0.003]], 0.0362, '#ffffff', 'plain', 2)), ...both((s) => [across(0.0032, 0.003, s * 0.0175, -0.015, -0.13, BRIGHT, 'steel', 8), across(0.0032, 0.003, s * 0.0175, -0.018, -0.165, BRIGHT, 'steel', 8)]),
    slab([[-0.068, 0.02], [-0.08, 0.02], [-0.125, 0.062], [-0.16, 0.066], [-0.16, 0.058], [-0.128, 0.054]], 0.012, '#202224', 'steel'), slab([[-0.066, -0.018], [-0.08, -0.02], [-0.052, -0.066], [-0.044, -0.066]], 0.012, '#202224', 'steel'), block(0.036, 0.046, 0.012, 0, 0, -0.074, '#202224', 'steel', 0.25, -0.35),
    slab([[-0.19, -0.02], [-0.19, 0.03], [-0.202, 0.03], [-0.202, -0.02]], 0.014, '#e9f6ff', 'plain', 2),
  ]);
};

/** The Infiltrator's pistol: small, black, with a wide silencer. */
const whisper = (): Piece[] => {
  const y = 0.06;
  return [
    block(0.03, 0.115, 0.044, 0, -0.056, 0.03, BLACK, 'polymer', 0.3, 0.28), block(0.033, 0.013, 0.05, 0, -0.112, 0.047, COAL, 'polymer', 0.3, 0.28), of(new THREE.TorusGeometry(0.023, 0.004, 6, 14, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).translate(0, 0.003, -0.022), BLACK, 'polymer'), block(0.007, 0.024, 0.007, 0, -0.008, -0.017, '#1487ff', 'steel', 0.3, -0.25),
    block(0.028, 0.05, 0.05, 0, 0.0, 0.014, BLACK, 'polymer', 0.2),
    block(0.031, 0.03, 0.17, 0, 0.028, -0.03, COAL, 'polymer', 0.2), block(0.033, 0.034, 0.18, 0, y, -0.03, IRON, 'steel', 0.22), ...both((s) => [0, 1, 2, 3, 4].map((k) => block(0.002, 0.024, 0.004, s * 0.0168, y, 0.03 + k * 0.008, BLACK, 'steel', 0.2, 0.2))), block(0.02, 0.01, 0.045, 0.008, y + 0.013, -0.035, BRIGHT, 'steel'), block(0.034, 0.004, 0.12, 0, 0.0425, -0.03, BLACK, 'steel'),
    // The silencer: six-sided, with grooves and a blue ring
    along(0.013, 0.013, -0.135, -0.115, 0, y, STEEL), along(0.0215, 0.0215, -0.29, -0.13, 0, y, BLACK, 'steel', 8), along(0.0225, 0.0225, -0.15, -0.142, 0, y, IRON, 'steel', 8), ...[-0.27, -0.255, -0.24].map((z) => along(0.0222, 0.0222, z - 0.003, z + 0.003, 0, y, IRON, 'steel', 8)), along(0.0219, 0.0219, -0.167, -0.163, 0, y, '#1fa2ff', 'plain', 8, 2), along(0.009, 0.009, -0.2908, -0.2898, 0, y, '#050505', 'plain', 12),
    // Sights, and a light below the barrel
    block(0.02, 0.012, 0.01, 0, y + 0.022, 0.05, BLACK, 'steel'), block(0.004, 0.012, 0.008, 0, y + 0.022, -0.108, BLACK, 'steel'), of(new THREE.SphereGeometry(0.0026, 8, 6).translate(0, y + 0.026, -0.104), '#4fc3ff', 'plain', 3), block(0.024, 0.022, 0.055, 0, 0.004, -0.09, BLACK, 'polymer', 0.25), along(0.0085, 0.0085, -0.1195, -0.1165, 0, 0.004, '#4fc3ff', 'plain', 12, 1),
  ];
};

/** Blades that stand out like those of a fan, around the line of flight. */
const fins = (n: number, r: number, long: number, z: number, deep: number, back: number, c: string, thick = 0.006, turn = 0) => Array.from({ length: n }, (_, k) => { const s = new THREE.Shape([new THREE.Vector2(-deep / 2, 0), new THREE.Vector2(deep / 2, 0), new THREE.Vector2(deep / 2 + back, long), new THREE.Vector2(-deep / 2 + back + deep * 0.35, long)]); return of(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(-Math.PI / 2).translate(0, r, z).rotateZ(turn + (k * Math.PI * 2) / n), c, 'steel'); });
export const nose = (r: number, long: number, z: number, c: string, on: Surface = 'steel', sharp = 1) => of(new THREE.LatheGeometry(Array.from({ length: 11 }, (_, k) => new THREE.Vector2(k === 10 ? 0 : r * Math.cos((k / 10) * Math.PI / 2) ** (1 / sharp), long * Math.sin((k / 10) * Math.PI / 2))), 22).rotateX(-Math.PI / 2).translate(0, 0, z), c, on);
/** What flies, as large as it is and with its middle at the origin. The back glows where the fire comes out. */
export const FLYING: Record<string, () => Piece[]> = {
  // Black and white with a glass nose, eight blades around the middle, and four small fins that steer
  missile: () => [along(0.064, 0.064, -0.42, 0.1, 0, 0, BLACK, 'steel', 24), along(0.066, 0.066, -0.47, -0.42, 0, 0, '#a9a48f', 'steel', 24), nose(0.062, 0.055, -0.47, '#7f9793', 'steel', 1.6), along(0.0655, 0.0655, -0.2, -0.13, 0, 0, WHITE, 'plain', 24), along(0.0655, 0.0655, 0.1, 0.3, 0, 0, WHITE, 'steel', 24), along(0.067, 0.067, 0.09, 0.105, 0, 0, STEEL, 'steel', 24), along(0.064, 0.05, 0.3, 0.42, 0, 0, BLACK, 'steel', 24), along(0.0668, 0.0668, -0.32, -0.31, 0, 0, YELLOW, 'plain', 24), ...[0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2 + 0.4; return of(new THREE.BoxGeometry(0.03, 0.012, 0.3).translate(0, 0.066, -0.02).rotateZ(a), k % 2 ? WHITE : BRIGHT, 'steel'); }),
    ...fins(8, 0.06, 0.15, 0.03, 0.05, 0.075, '#1c1e20', 0.006), ...fins(4, 0.055, 0.1, 0.35, 0.06, 0.04, '#26292b', 0.007, 0.4), along(0.046, 0.046, 0.419, 0.424, 0, 0, '#ffb54a', 'plain', 18, 3)],
  // A round with a wide head and folded fins, for launchers on the shoulder and pods on helicopters
  rocket: () => [nose(0.052, 0.17, -0.2, OLIVE, 'steel', 1.3), along(0.052, 0.052, -0.2, -0.08, 0, 0, OLIVE, 'steel', 22), along(0.0525, 0.0525, -0.17, -0.15, 0, 0, YELLOW, 'plain', 22), along(0.052, 0.032, -0.08, 0, 0, 0, MOSS, 'steel', 22), along(0.032, 0.032, 0, 0.27, 0, 0, IRON, 'steel', 18), along(0.034, 0.034, 0.02, 0.04, 0, 0, BRASS, 'steel', 18), along(0.012, 0.012, -0.39, -0.36, 0, 0, BRASS, 'steel', 10), ...fins(4, 0.03, 0.085, 0.24, 0.07, 0.05, COAL, 0.005), along(0.036, 0.04, 0.27, 0.31, 0, 0, BLACK, 'steel', 18), along(0.032, 0.032, 0.309, 0.313, 0, 0, '#ffb54a', 'plain', 14, 3)],
  // The long rockets of the artillery
  heavyrocket: () => [nose(0.11, 0.42, -0.85, '#5d6458', 'steel', 1.15), along(0.11, 0.11, -0.85, 1.05, 0, 0, OLIVE, 'steel', 24), along(0.1115, 0.1115, -0.86, -0.78, 0, 0, RED, 'plain', 24), along(0.1115, 0.1115, -0.7, -0.67, 0, 0, YELLOW, 'plain', 24), ...[-0.35, 0.25, 0.8].map((z) => along(0.114, 0.114, z - 0.02, z + 0.02, 0, 0, COAL, 'steel', 24)), along(0.1112, 0.1112, 0.45, 0.62, 0, 0, WHITE, 'plain', 24), ...fins(4, 0.1, 0.2, 0.93, 0.24, 0.1, COAL, 0.012), along(0.1, 0.085, 1.05, 1.14, 0, 0, BLACK, 'steel', 22), along(0.08, 0.08, 1.139, 1.145, 0, 0, '#ffb54a', 'plain', 18, 3)],
  // Slender and white, against helicopters
  interceptor: () => [nose(0.055, 0.2, -0.7, IRON, 'steel', 1.1), along(0.055, 0.055, -0.7, 0.62, 0, 0, WHITE, 'steel', 20), along(0.056, 0.056, -0.62, -0.58, 0, 0, RED, 'plain', 20), along(0.056, 0.056, -0.2, -0.17, 0, 0, BLACK, 'plain', 20), ...fins(4, 0.05, 0.1, -0.45, 0.09, 0.05, IRON, 0.007), ...fins(4, 0.05, 0.17, 0.48, 0.2, 0.08, IRON, 0.008), along(0.05, 0.044, 0.62, 0.67, 0, 0, BLACK, 'steel', 18), along(0.04, 0.04, 0.669, 0.674, 0, 0, '#ffb54a', 'plain', 16, 3)],
  // The shell of the tank's gun, with a light at its foot
  slug: () => [nose(0.05, 0.2, -0.05, '#3f4348', 'steel', 1.05), along(0.05, 0.05, -0.05, 0.12, 0, 0, '#5b5e58', 'steel', 20), along(0.053, 0.053, 0.06, 0.08, 0, 0, '#b0713a', 'steel', 20), along(0.04, 0.04, 0.119, 0.124, 0, 0, '#ff8a3a', 'plain', 16, 3)],
  // A bomb that sticks: a dark brick in tape with a small clock and a light
  sticky: () => [block(0.2, 0.09, 0.13, 0, 0, 0, '#4a4f3c', 'cloth', 0.2), ...[-0.055, 0.055].map((x) => block(0.022, 0.095, 0.135, x, 0, 0, BLACK, 'polymer', 0.2)), block(0.08, 0.03, 0.07, 0, 0.055, 0, COAL, 'polymer', 0.2), block(0.05, 0.004, 0.03, 0, 0.071, 0.012, '#ff3a22', 'plain', 0.1, 0, 0, 1), across(0.008, 0.03, 0, 0.075, -0.022, RED, 'plain'), wire(0.004, RED, 'polymer', [0.03, 0.06, 0], [0.075, 0.075, 0.02], [0.085, 0.03, 0.05]), wire(0.004, YELLOW, 'polymer', [-0.03, 0.06, 0], [-0.07, 0.08, -0.01], [-0.085, 0.03, -0.05])],
  // What the Commander calls: a fast one with bombs below its wings, and a fat one with four propellers that carries crates
  jet: () => { const body = '#59616a', wing = '#4c545c', flat = (pts: [number, number][], thick: number, y: number, c: string, side = false) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: thick, bevelEnabled: false }); return of(side ? g.rotateY(-Math.PI / 2).translate(thick / 2, y, 0) : g.rotateX(Math.PI / 2).translate(0, y + thick / 2, 0), c, 'steel'); };
    return [nose(0.62, 3.4, -3.6, body, 'steel', 1.2), along(0.62, 0.72, -3.6, 0.5, 0, 0, body, 'steel', 20), along(0.72, 0.5, 0.5, 5.4, 0, 0, body, 'steel', 20), along(0.44, 0.36, 5.4, 6, 0, 0, BLACK, 'steel', 18), along(0.3, 0.3, 5.9, 6.02, 0, 0, '#ff9a4a', 'plain', 16, 3),
      of(new THREE.SphereGeometry(0.44, 16, 10).scale(1, 0.95, 2.6).translate(0, 0.52, -3), '#20303a', 'plain'), ...both((s) => [block(0.42, 0.8, 2.4, s * 0.78, -0.12, -0.9, wing, 'steel', 0.25), block(0.34, 0.66, 0.06, s * 0.78, -0.12, -2.1, BLACK, 'plain', 0.1),
        flat([[s * 0.6, -1.4], [s * 4.6, 2.3], [s * 4.6, 3.1], [s * 0.6, 3.3]], 0.12, 0, wing), flat([[s * 0.4, 4.2], [s * 2.3, 5.7], [s * 2.3, 6.3], [s * 0.4, 6]], 0.1, 0, wing), flat([[3.3, 0.5], [5, 2.6], [5.9, 2.6], [5.7, 0.4]], 0.09, 0, wing, true),
        ...[1.7, 2.9].flatMap((x) => [along(0.17, 0.17, 0.4, 2.2, s * x, -0.36, OLIVE, 'steel', 12), nose(0.17, 0.45, 0.4, OLIVE), block(0.08, 0.2, 0.9, s * x, -0.14, 1.5, COAL, 'steel')]), along(0.07, 0.07, 1.6, 3.4, s * 4.62, 0, '#8a9096', 'steel', 10)])]; },
  carrier: () => { const body = '#5d6656', wing = '#50594a'; return [nose(1.5, 2.6, -7, body, 'steel', 1.6), along(1.5, 1.5, -7, 3.5, 0, 0, body, 'steel', 24), of(new THREE.CylinderGeometry(0.35, 1.5, 7, 24).rotateX(Math.PI / 2).scale(1, 0.75, 1).translate(0, 0.38, 7), body, 'steel'), block(2.3, 0.5, 0.7, 0, 0.75, -7.9, '#20303a', 'plain', 0.3, 0.5),
    block(22, 0.28, 2.5, 0, 1.55, -1.2, wing, 'steel', 0.4), block(8.4, 0.18, 1.6, 0, 1.2, 9.3, wing, 'steel', 0.4), block(0.22, 3.8, 2.2, 0, 2.7, 9.2, wing, 'steel', 0.4, -0.2), block(2, 0.1, 3.6, 0, -0.95, 5.4, BLACK, 'plain', 0.1, -0.28),
    ...both((s) => [3.3, 6.8].flatMap((x) => [along(0.4, 0.46, -3.6, 0.2, s * x, 1.25, body, 'steel', 14), nose(0.28, 0.5, -3.6, COAL), along(1.35, 1.35, -3.66, -3.63, s * x, 1.25, '#3b3f41', 'plain', 24)]))]; },
  // Small grenades out of a barrel
  pellet: () => [nose(0.024, 0.035, -0.02, BRASS, 'steel', 1.4), along(0.024, 0.024, -0.02, 0.03, 0, 0, OLIVE, 'steel', 16), along(0.0246, 0.0246, 0.005, 0.011, 0, 0, BRASS, 'steel', 16)],
  // The drone on the ground, after the small tracked carriers that armies use: long tracks with road wheels, a toothed drive and rollers, a welded hull
  // between them with lamps, cameras and hooks, and boxes for bandages and power on the deck. It stands on the floor, its front towards -Z
  rover: () => {
    const SAND = '#6b6a4a', EDGE = '#575840', TRACK = '#1a1b1c', side = (pts: [number, number][], deep: number, x: number, c: string, on: Surface = 'steel', round = 0.006) => of(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: deep, bevelEnabled: true, bevelSize: round, bevelThickness: round, bevelSegments: 1 }).translate(0, 0, -deep / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), c, on);
    // The way of a track: flat below, up at both ends, and back over the rollers
    const loop: [number, number][] = [[-0.27, 0.012], [0.27, 0.012], [0.375, 0.095], [0.39, 0.15], [0.35, 0.2], [0.28, 0.212], [-0.28, 0.212], [-0.35, 0.2], [-0.39, 0.15], [-0.375, 0.095]], long = loop.map((p, k) => Math.hypot(loop[(k + 1) % 10][0] - p[0], loop[(k + 1) % 10][1] - p[1])), all = long.reduce((a, b) => a + b), N = 44;
    const link = (k: number) => { let d = (k / N) * all, n = 0; while (d > long[n]) d -= long[n++]; const a = loop[n], b = loop[(n + 1) % 10], t = d / long[n]; return { z: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, way: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
    return [...both((s) => { const x = s * 0.245; return [
      ...Array.from({ length: N }, (_, k) => { const q = link(k); return [block(0.112, 0.014, 0.0375, x, q.y, q.z, TRACK, 'polymer', 0.15, -q.way), of(new THREE.BoxGeometry(0.116, 0.011, 0.01).translate(0, q.y > 0.11 ? 0.011 : -0.011, 0).rotateX(-q.way).translate(x, q.y, q.z), '#2a2b2c', 'polymer')]; }).flat(),
      // Wheels in pairs on swinging arms, the toothed one in front, the smooth one behind, rollers above
      ...[-0.215, -0.107, 0, 0.107, 0.215].flatMap((z) => [across(0.049, 0.078, x, 0.073, z, '#222425', 'polymer', 18), across(0.034, 0.084, x, 0.073, z, SAND, 'steel', 16), across(0.013, 0.094, x, 0.073, z, IRON, 'steel', 8), ...[0, 1, 2, 3, 4].map((k) => across(0.004, 0.088, x, 0.073 + 0.023 * Math.cos(k * 1.257), z + 0.023 * Math.sin(k * 1.257), BLACK, 'steel', 6)), block(0.012, 0.022, 0.085, s * 0.187, 0.098, z + 0.03, EDGE, 'steel', 0.2, 0.5)]),
      across(0.055, 0.05, x, 0.138, -0.318, SAND, 'steel', 20), across(0.022, 0.09, x, 0.138, -0.318, IRON, 'steel', 10), ...Array.from({ length: 12 }, (_, k) => of(new THREE.BoxGeometry(0.03, 0.016, 0.012).translate(0, 0.06, 0).rotateX(k * 0.5236).translate(x, 0.138, -0.318), IRON, 'steel')),
      across(0.055, 0.074, x, 0.138, 0.318, '#222425', 'polymer', 20), across(0.038, 0.08, x, 0.138, 0.318, SAND, 'steel', 16), across(0.014, 0.09, x, 0.138, 0.318, IRON, 'steel', 8), ...[-0.13, 0.13].map((z) => across(0.02, 0.07, x, 0.182, z, IRON, 'steel', 12)),
      // The guard over the track with ribs, bolts and a mud flap at each end
      side([[-0.36, 0.232], [-0.3, 0.244], [0.3, 0.244], [0.36, 0.232], [0.36, 0.238], [0.3, 0.252], [-0.3, 0.252], [-0.36, 0.238]], 0.126, x, SAND, 'steel', 0.002), ...[-0.24, -0.12, 0, 0.12, 0.24].map((z) => block(0.128, 0.006, 0.012, x, 0.254, z, EDGE, 'steel', 0.3)), ...[-0.27, -0.09, 0.09, 0.27].map((z) => across(0.005, 0.004, s * 0.311, 0.246, z, IRON, 'steel', 6)), ...[-1, 1].map((e) => block(0.12, 0.05, 0.006, x, 0.21, e * 0.372, BLACK, 'polymer', 0.2, e * 0.2)),
      // On it: tools on one side, a tube with maps and a fire bottle on the other
      ...(s > 0 ? [along(0.007, 0.007, -0.24, 0.12, x, 0.268, '#7a5b34', 'cloth', 8), block(0.05, 0.012, 0.07, x, 0.268, -0.265, IRON, 'steel', 0.3), ...[-0.18, 0.06].map((z) => block(0.03, 0.022, 0.012, x, 0.267, z, BLACK, 'polymer', 0.2)), block(0.07, 0.045, 0.1, x, 0.28, 0.22, OLIVE, 'steel', 0.12), block(0.072, 0.008, 0.102, x, 0.294, 0.22, EDGE, 'steel', 0.2)] : [along(0.021, 0.021, -0.1, 0.12, x, 0.275, RED, 'steel', 14), nose(0.021, 0.018, -0.1, RED), along(0.008, 0.008, -0.135, -0.115, x, 0.275, BLACK, 'steel', 8), ...[-0.06, 0.08].map((z) => along(0.0225, 0.0225, z - 0.006, z + 0.006, x, 0.275, BLACK, 'polymer', 14)), block(0.06, 0.05, 0.08, x, 0.282, 0.22, SAND, 'steel', 0.15)]),
    ]; }),
      // The hull with a slanted front, a plate below, a deck with a hatch and slits for air
      side([[-0.33, 0.13], [-0.26, 0.085], [0.3, 0.085], [0.335, 0.13], [0.335, 0.235], [0.3, 0.262], [-0.2, 0.262], [-0.33, 0.19]], 0.33, 0, SAND, 'steel', 0.008), block(0.3, 0.014, 0.2, 0, 0.27, 0.0, EDGE, 'steel', 0.3), ...both((s) => [-0.08, 0.08].map((z) => of(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 6).translate(s * 0.135, 0.279, z), IRON, 'steel'))), ...[0, 1, 2, 3, 4].map((k) => block(0.2, 0.004, 0.006, 0, 0.268, 0.118 + k * 0.013, BLACK, 'plain', 0.1)),
      // The front: lamps in cages, a camera between them, hooks, a bumper and stripes
      ...both((s) => [along(0.034, 0.03, -0.348, -0.29, s * 0.125, 0.205, BLACK, 'steel', 18), along(0.026, 0.026, -0.351, -0.347, s * 0.125, 0.205, '#fff2cf', 'plain', 18, 2), ...[-0.012, 0.012].map((x) => block(0.003, 0.066, 0.004, s * 0.125 + x, 0.205, -0.356, IRON, 'steel', 0.2)), block(0.066, 0.003, 0.004, s * 0.125, 0.205, -0.356, IRON, 'steel', 0.2),
        of(new THREE.TorusGeometry(0.016, 0.005, 6, 12, 4.6).rotateZ(-0.7).translate(s * 0.075, 0.118, -0.345), RED, 'steel'), block(0.05, 0.05, 0.005, s * 0.13, 0.15, -0.335, s > 0 ? YELLOW : BLACK, 'plain', 0.1, 0.35), along(0.013, 0.013, 0.342, 0.349, s * 0.13, 0.21, '#b2261a', 'plain', 12, 1)]),
      block(0.075, 0.05, 0.04, 0, 0.215, -0.31, BLACK, 'polymer', 0.2), along(0.016, 0.016, -0.342, -0.32, -0.014, 0.216, COAL, 'steel', 16), along(0.012, 0.012, -0.3435, -0.341, -0.014, 0.216, '#3d7f96', 'plain', 16), along(0.008, 0.008, -0.34, -0.32, 0.02, 0.222, COAL, 'steel', 12), along(0.006, 0.006, -0.3415, -0.339, 0.02, 0.222, '#7b2c22', 'plain', 12), across(0.01, 0.3, 0, 0.106, -0.352, IRON, 'steel', 10),
      // At the back: a bag with bandages in a frame, a battery, a cable and three aerials
      block(0.25, 0.115, 0.13, 0, 0.332, 0.235, WHITE, 'cloth', 0.22), block(0.255, 0.012, 0.135, 0, 0.352, 0.235, '#b9b7ab', 'cloth', 0.3), ...both((s) => [block(0.014, 0.122, 0.138, s * 0.085, 0.332, 0.235, OLIVE, 'cloth', 0.3), across(0.006, 0.006, s * 0.13, 0.33, 0.235, IRON), wire(0.006, IRON, 'steel', [s * 0.14, 0.262, 0.16], [s * 0.145, 0.36, 0.165], [s * 0.145, 0.365, 0.3], [s * 0.14, 0.262, 0.31])]),
      block(0.085, 0.004, 0.028, 0, 0.3915, 0.235, RED, 'plain', 0.1), block(0.028, 0.004, 0.085, 0, 0.3915, 0.235, RED, 'plain', 0.1), block(0.075, 0.025, 0.004, 0, 0.332, 0.302, RED, 'plain', 0.1), block(0.025, 0.075, 0.004, 0, 0.332, 0.302, RED, 'plain', 0.1),
      block(0.11, 0.05, 0.07, 0, 0.185, 0.36, COAL, 'polymer', 0.15), ...[-0.03, 0, 0.03].map((x) => block(0.012, 0.052, 0.072, x, 0.185, 0.361, BLACK, 'polymer', 0.2)), wire(0.006, BLACK, 'polymer', [0.05, 0.2, 0.37], [0.1, 0.25, 0.36], [0.13, 0.285, 0.3], [0.12, 0.275, 0.12]),
      ...([[0.15, 0.72, 0.004], [-0.15, 0.6, -0.006]] as const).flatMap(([x, h, l]) => [of(new THREE.CylinderGeometry(0.011, 0.014, 0.05, 10).translate(x, 0.285, 0.3), BLACK, 'polymer'), of(new THREE.CylinderGeometry(0.0018, 0.0035, h, 6).rotateX(0.1).translate(x + l, 0.3 + h / 2, 0.335), BLACK, 'polymer')]), of(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 16).translate(0.12, 0.285, 0.16), '#d9d6c8', 'plain')];
  },
  // Its machine gun in a cradle that turns by itself: a ring, two plates, the gun with a belt from its box, a pod with two eyes, and tubes for smoke
  rovergun: () => {
    const SAND = '#6b6a4a', EDGE = '#575840';
    return [of(new THREE.CylinderGeometry(0.085, 0.092, 0.03, 28).translate(0, -0.15, 0), COAL, 'steel'), of(new THREE.CylinderGeometry(0.062, 0.075, 0.03, 24).translate(0, -0.122, 0), EDGE, 'steel'), ...Array.from({ length: 10 }, (_, k) => of(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6).translate(Math.cos(k * 0.628) * 0.08, -0.133, Math.sin(k * 0.628) * 0.08), IRON, 'steel')),
      ...both((s) => [of(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.055, -0.11], [0.055, -0.11], [0.038, 0.02], [0.015, 0.042], [-0.015, 0.042], [-0.038, 0.02]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.01, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }).translate(0, 0, -0.005).rotateY(-Math.PI / 2).translate(s * 0.052, 0, 0), SAND, 'steel'), across(0.02, 0.018, s * 0.064, 0, 0, IRON, 'steel', 16), across(0.008, 0.024, s * 0.064, 0, 0, BRIGHT, 'steel', 6)]), block(0.11, 0.02, 0.09, 0, -0.102, 0, EDGE, 'steel', 0.2),
      // The gun: a box of steel with a lid, a barrel with a shroud full of holes, a gas tube, a cone at the end
      block(0.052, 0.07, 0.26, 0, 0.012, 0.03, '#1f2123', 'steel', 0.08), block(0.056, 0.022, 0.16, 0, 0.054, 0.0, COAL, 'steel', 0.25), block(0.022, 0.012, 0.03, 0, 0.069, 0.06, IRON, 'steel', 0.3), across(0.006, 0.03, 0.04, 0.03, 0.08, BRIGHT), block(0.04, 0.05, 0.03, 0, 0.008, 0.172, BLACK, 'polymer', 0.2),
      along(0.013, 0.013, -0.5, -0.1, 0, 0.022, '#17181a', 'steel', 16), pipe(0.023, 0.003, -0.34, -0.1, 0, 0.022, COAL, 'steel', 20), ...[-0.13, -0.165, -0.2, -0.235, -0.27, -0.305].flatMap((z, k) => [0, 1, 2, 3].map((q) => of(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 10).translate(0, 0.0225, 0).rotateZ(q * 1.571 + (k % 2) * 0.785).translate(0, 0.022, z), '#050505', 'plain'))),
      along(0.007, 0.007, -0.36, -0.1, 0, -0.012, IRON, 'steel', 10), block(0.022, 0.05, 0.02, 0, 0.005, -0.365, IRON, 'steel', 0.2), along(0.021, 0.014, -0.545, -0.49, 0, 0.022, IRON, 'steel', 16), along(0.0095, 0.0095, -0.5465, -0.545, 0, 0.022, '#050505', 'plain', 12), block(0.004, 0.03, 0.008, 0, 0.052, -0.45, IRON, 'steel', 0.2),
      // The box with rounds, and the belt that climbs out of it
      block(0.075, 0.12, 0.16, 0.118, -0.045, 0.02, OLIVE, 'steel', 0.08), block(0.08, 0.012, 0.165, 0.118, 0.02, 0.02, '#3f482c', 'steel', 0.2), block(0.03, 0.03, 0.004, 0.118, -0.04, -0.062, YELLOW, 'plain', 0.1), ...Array.from({ length: 9 }, (_, k) => { const a = k / 8, x = 0.115 - a * 0.085, y = 0.03 + Math.sin(a * Math.PI) * 0.03 + a * 0.012; return along(0.0052, 0.0052, -0.012, 0.036, x, y, BRASS, 'steel', 8); }), ...Array.from({ length: 9 }, (_, k) => { const a = k / 8, x = 0.115 - a * 0.085, y = 0.03 + Math.sin(a * Math.PI) * 0.03 + a * 0.012; return along(0.001, 0.0045, -0.03, -0.012, x, y, '#a4572c', 'steel', 8); }),
      // The pod: a large eye for the day, a red one for warmth, a small one that measures how far it is
      block(0.075, 0.1, 0.13, -0.112, 0.018, -0.02, SAND, 'steel', 0.12), block(0.082, 0.008, 0.155, -0.112, 0.072, -0.03, EDGE, 'steel', 0.3), along(0.025, 0.025, -0.1, -0.08, -0.112, 0.038, BLACK, 'steel', 20), along(0.02, 0.02, -0.0925, -0.0915, -0.112, 0.038, '#3f8ba6', 'plain', 20), along(0.015, 0.015, -0.097, -0.08, -0.126, -0.01, BLACK, 'steel', 16), along(0.0115, 0.0115, -0.0905, -0.0895, -0.126, -0.01, '#8c2a1e', 'plain', 16), along(0.009, 0.009, -0.095, -0.08, -0.092, -0.012, BLACK, 'steel', 12), wire(0.005, BLACK, 'polymer', [-0.112, -0.03, 0.045], [-0.1, -0.09, 0.07], [-0.05, -0.13, 0.05]),
      ...both((s) => [0, 1].map((k) => [of(new THREE.CylinderGeometry(0.017, 0.017, 0.075, 14).rotateX(-0.95).rotateY(s * -(0.35 + k * 0.3)).translate(s * (0.1 + k * 0.034), -0.12, -0.075 + k * 0.03), COAL, 'steel'), of(new THREE.CylinderGeometry(0.0135, 0.0135, 0.077, 12).rotateX(-0.95).rotateY(s * -(0.35 + k * 0.3)).translate(s * (0.1 + k * 0.034), -0.12, -0.075 + k * 0.03), '#0b0b0c', 'plain')]).flat())];
  },
  ember: () => [nose(0.03, 0.05, 0, '#ffdf9a', 'plain', 1.4), along(0.03, 0.02, 0, 0.05, 0, 0, '#ff7a2a', 'plain', 12)].map((q) => ({ ...q, glow: 3 })),
};

/** Weapons whose model is made here. */
export const OWN: Record<string, () => Piece[]> = { javelin, torch, blade, whisper };
