// Weapons of the engineer, and the light launcher. Built like those in arms.ts: the grip is at 0, the barrel goes towards -z.
import * as THREE from 'three';
import { across, along, block, both, BLACK, BRASS, BRIGHT, COAL, grip, IRON, nose, of, OLIVE, MOSS, pipe, STEEL, strap, wire, YELLOW, type Piece } from './arms.ts';

const TAN = '#8d7a58', ORANGE = '#d2691e';
/** Slots along a rail. */
const rail = (y: number, z0: number, z1: number, w = 0.022): Piece[] => [block(w, 0.008, z1 - z0, 0, y, (z0 + z1) / 2, BLACK, 'steel', 0.2), ...Array.from({ length: Math.floor((z1 - z0) / 0.012) }, (_, k) => block(w + 0.002, 0.005, 0.006, 0, y + 0.0055, z0 + 0.008 + k * 0.012, COAL, 'steel', 0.2))];
/** A curved magazine from `y` down, leaning forward by `lean` for every piece. */
const curved = (w: number, long: number, z: number, y: number, n: number, step: number, lean: number, c: string): Piece[] => Array.from({ length: n }, (_, k) => block(w, step * 1.12, long, 0, y - step * (k + 0.5), z - lean * k * k, c, 'polymer', 0.12, lean * k * 9));

/** Volt: a short gun with its magazine lying on top, as wide as a hand and full of round edges. */
export const volt = (): Piece[] => {
  const y = 0.075;
  return [
    // The body in one piece, with a hole for the thumb behind the grip
    ...grip(COAL, 0.05), block(0.044, 0.062, 0.36, 0, y - 0.005, 0.03, COAL, 'polymer', 0.3), block(0.046, 0.04, 0.12, 0, 0.03, -0.12, COAL, 'polymer', 0.35), block(0.04, 0.15, 0.05, 0, 0.022, 0.2, BLACK, 'polymer', 0.3), block(0.036, 0.03, 0.13, 0, -0.034, 0.135, COAL, 'polymer', 0.4, 0.35),
    block(0.042, 0.03, 0.09, 0, 0.024, -0.2, BLACK, 'polymer', 0.35), block(0.03, 0.05, 0.028, 0, 0.0, -0.235, BLACK, 'polymer', 0.35, -0.25), block(0.047, 0.17, 0.014, 0, 0.03, 0.227, BLACK, 'cloth', 0.3),
    // The clear magazine with its rounds
    block(0.034, 0.024, 0.26, 0, y + 0.041, 0.055, '#6b7a6c', 'polymer', 0.25), ...Array.from({ length: 17 }, (_, k) => across(0.0042, 0.027, 0, y + 0.0445, -0.06 + k * 0.0145, BRASS, 'steel', 8)), block(0.038, 0.03, 0.03, 0, y + 0.041, 0.182, BLACK, 'polymer', 0.3), block(0.038, 0.028, 0.02, 0, y + 0.04, -0.075, BLACK, 'polymer', 0.3),
    // Barrel with a brake, and a light beside it
    along(0.0125, 0.0125, -0.31, -0.14, 0, y - 0.004, STEEL), along(0.017, 0.017, -0.36, -0.29, 0, y - 0.004, BLACK, 'steel', 12), ...[-0.345, -0.328, -0.311].map((z) => across(0.004, 0.0355, 0, y - 0.004, z, '#050505', 'plain', 8)), along(0.007, 0.007, -0.3608, -0.3598, 0, y - 0.004, '#050505', 'plain', 12),
    along(0.0115, 0.0115, -0.245, -0.17, 0.031, y - 0.012, BLACK, 'steel', 14), along(0.0095, 0.0095, -0.2465, -0.2445, 0.031, y - 0.012, '#f1ead0', 'plain', 12, 0.6),
    ...rail(y + 0.034, -0.17, -0.085), ...both((s) => [block(0.004, 0.022, 0.075, s * 0.0235, y, -0.05, IRON, 'steel', 0.2), across(0.006, 0.006, s * 0.024, 0.03, 0.02, BRIGHT), across(0.0045, 0.006, s * 0.0235, 0.052, 0.09, IRON), ...[0, 1, 2, 3].map((k) => block(0.003, 0.034, 0.006, s * 0.0225, y - 0.006, 0.12 + k * 0.014, BLACK, 'polymer', 0.2))]),
    block(0.02, 0.012, 0.03, 0.033, y + 0.01, -0.12, BRIGHT, 'steel', 0.3), block(0.003, 0.014, 0.05, 0.0236, 0.026, -0.125, ORANGE, 'plain', 0.1),
  ];
};

/** Girder: a compact carbine in the colour of sand, with a short stock of rods and a thick brake. */
export const girder = (): Piece[] => {
  const y = 0.066;
  return [
    ...grip(TAN, 0.04), block(0.036, 0.05, 0.2, 0, 0.03, -0.045, IRON, 'steel', 0.18), block(0.038, 0.04, 0.23, 0, y + 0.006, -0.04, TAN, 'steel', 0.2), block(0.032, 0.04, 0.066, 0, 0.004, -0.085, IRON, 'steel', 0.15),
    ...curved(0.026, 0.056, -0.085, -0.004, 6, 0.024, 0.0011, BLACK), block(0.03, 0.012, 0.062, 0, -0.152, -0.118, COAL, 'polymer', 0.3, 0.3),
    // The hand guard with its holes, eight-sided
    along(0.03, 0.03, -0.33, -0.155, 0, y + 0.002, TAN, 'steel', 8), ...both((s) => [0, 1, 2, 3, 4].map((k) => block(0.004, 0.011, 0.022, s * 0.0285, y + 0.003, -0.18 - k * 0.031, BLACK, 'plain', 0.4))), ...[0, 1, 2, 3, 4].map((k) => block(0.011, 0.004, 0.022, 0, y - 0.0262, -0.18 - k * 0.031, BLACK, 'plain', 0.4)),
    ...rail(y + 0.032, -0.33, 0.07), along(0.0105, 0.0105, -0.42, -0.32, 0, y, STEEL), along(0.0175, 0.0175, -0.46, -0.395, 0, y, BLACK, 'steel', 10), ...[-0.445, -0.428, -0.411].map((z) => block(0.038, 0.008, 0.007, 0, y, z, '#080808', 'plain', 0.2)), along(0.0075, 0.0075, -0.4608, -0.4598, 0, y, '#050505', 'plain', 12),
    // The stock slides on two rods
    ...both((s) => [along(0.0055, 0.0055, 0.06, 0.22, s * 0.013, y - 0.004, STEEL)]), along(0.017, 0.017, 0.06, 0.1, 0, y, IRON, 'steel', 12), block(0.034, 0.12, 0.024, 0, y - 0.045, 0.225, BLACK, 'polymer', 0.3), block(0.036, 0.122, 0.01, 0, y - 0.045, 0.241, COAL, 'cloth', 0.3), block(0.03, 0.03, 0.09, 0, y + 0.004, 0.175, TAN, 'polymer', 0.35),
    // Bolt, port, switches, and a tape measure of yellow marks for the builder
    block(0.003, 0.018, 0.058, 0.0193, y + 0.004, -0.045, BRIGHT, 'steel', 0.2), across(0.0055, 0.022, 0.026, y + 0.016, 0.0, IRON), ...both((s) => [across(0.0055, 0.005, s * 0.0195, 0.032, 0.012, BRIGHT), across(0.0035, 0.004, s * 0.0185, 0.018, -0.06, STEEL), block(0.0025, 0.006, 0.05, s * 0.0195, 0.045, -0.11, YELLOW, 'plain', 0.1)]),
    block(0.03, 0.018, 0.045, 0, y - 0.034, -0.3, BLACK, 'polymer', 0.3), block(0.03, 0.055, 0.03, 0, y - 0.064, -0.302, BLACK, 'polymer', 0.4, 0.12),
    block(0.026, 0.022, 0.05, 0.036, y + 0.002, -0.27, BLACK, 'polymer', 0.25), along(0.0085, 0.0085, -0.2965, -0.2945, 0.036, y + 0.002, '#b03a2a', 'plain', 12, 0.5),
  ];
};

/** Riveter: a heavy rifle that looks like a tool from a shipyard. Its slugs lie in a drum, and a hose cools the barrel. */
export const riveter = (): Piece[] => {
  const y = 0.07;
  return [
    ...grip(BLACK, 0.045), block(0.05, 0.066, 0.23, 0, 0.055, -0.03, YELLOW, 'steel', 0.16), block(0.052, 0.018, 0.232, 0, 0.026, -0.03, BLACK, 'steel', 0.2), block(0.044, 0.03, 0.12, 0, y + 0.028, 0.0, BLACK, 'steel', 0.2),
    // Black and yellow bars on the side
    ...both((s) => [-0.09, -0.06, -0.03].map((z) => block(0.002, 0.04, 0.011, s * 0.0256, 0.06, z, BLACK, 'plain', 0.1, 0.5))),
    // The drum
    across(0.056, 0.044, 0, -0.028, -0.105, COAL, 'steel', 22), across(0.05, 0.048, 0, -0.028, -0.105, IRON, 'steel', 22), across(0.014, 0.052, 0, -0.028, -0.105, STEEL, 'steel', 10), ...Array.from({ length: 6 }, (_, k) => across(0.0065, 0.051, 0, -0.028 + Math.sin((k * Math.PI) / 3) * 0.034, -0.105 + Math.cos((k * Math.PI) / 3) * 0.034, BRASS, 'steel', 10)),
    // A thick barrel in a jacket with ribs, and a square brake
    along(0.027, 0.027, -0.34, -0.14, 0, y, COAL, 'steel', 18), ...Array.from({ length: 9 }, (_, k) => along(0.0315, 0.0315, -0.325 + k * 0.02, -0.317 + k * 0.02, 0, y, BLACK, 'steel', 18)), along(0.0155, 0.0155, -0.47, -0.33, 0, y, STEEL, 'steel', 16), block(0.05, 0.036, 0.062, 0, y, -0.495, BLACK, 'steel', 0.15), ...[-0.51, -0.49].map((z) => block(0.052, 0.02, 0.009, 0, y, z, '#070707', 'plain', 0.1)), along(0.0115, 0.0115, -0.5268, -0.5258, 0, y, '#050505', 'plain', 14),
    // The hand guard, a gas tube, and the hose
    block(0.044, 0.034, 0.17, 0, y - 0.033, -0.27, BLACK, 'polymer', 0.3), along(0.009, 0.009, -0.4, -0.13, 0, y + 0.036, IRON), ...[-0.39, -0.28].map((z) => block(0.02, 0.022, 0.016, 0, y + 0.03, z, BLACK, 'steel', 0.2)), wire(0.0055, '#1c1c1c', 'polymer', [0.028, 0.045, -0.02], [0.043, 0.05, -0.1], [0.041, 0.055, -0.22], [0.026, y - 0.006, -0.3]),
    // Stock with a pad, a pressure gauge on the left
    block(0.036, 0.04, 0.12, 0, 0.055, 0.135, BLACK, 'steel', 0.25), block(0.034, 0.1, 0.05, 0, 0.026, 0.205, BLACK, 'polymer', 0.3), block(0.036, 0.11, 0.016, 0, 0.025, 0.235, ORANGE, 'cloth', 0.3), across(0.017, 0.012, -0.03, 0.062, 0.045, BRIGHT, 'steel', 18), across(0.0145, 0.0135, -0.03, 0.062, 0.045, '#e9e6d8', 'plain', 18), block(0.001, 0.011, 0.002, -0.0372, 0.066, 0.043, '#b3261a', 'plain', 0.1, 0.6),
    ...rail(y + 0.047, -0.06, 0.055), across(0.006, 0.03, 0.036, y + 0.02, 0.0, BRIGHT), of(new THREE.SphereGeometry(0.009, 12, 8).translate(0.052, y + 0.02, 0), BLACK, 'polymer'),
  ];
};

/** Spike: a thin tube that is thrown away after its only rocket. The head sticks out in front. */
export const spike = (): Piece[] => {
  const y = 0.1, r = 0.037;
  return [
    ...grip(BLACK, 0.06), pipe(r, 0.005, -0.42, 0.42, 0, y, OLIVE), along(r + 0.003, r + 0.003, -0.12, 0.05, 0, y, MOSS, 'polymer', 22), along(r + 0.0035, r + 0.0035, -0.425, -0.4, 0, y, BLACK, 'polymer', 22), of(new THREE.CylinderGeometry(0.056, 0.036, 0.07, 20, 1).rotateX(Math.PI / 2).translate(0, y, 0.45), BLACK, 'polymer'), along(0.045, 0.045, 0.4855, 0.4865, 0, y, '#090909', 'plain', 20),
    // The rocket: a fat head with a pointed tip
    along(0.022, 0.03, -0.44, -0.4, 0, y, COAL), along(0.03, 0.05, -0.49, -0.44, 0, y, MOSS, 'steel', 22), along(0.05, 0.05, -0.55, -0.49, 0, y, OLIVE, 'steel', 22), along(0.0506, 0.0506, -0.532, -0.522, 0, y, YELLOW, 'plain', 22), { ...nose(0.05, 0.1, -0.55, OLIVE, 'steel', 1.4) }, along(0.007, 0.007, -0.675, -0.64, 0, y, BRIGHT, 'steel', 10),
    // Shoulder pad, front handle, a strap and the writing
    block(0.05, 0.03, 0.12, 0, y - 0.046, 0.18, BLACK, 'cloth', 0.35), block(0.032, 0.034, 0.05, 0, y - 0.045, -0.3, BLACK, 'polymer', 0.3), block(0.03, 0.085, 0.036, 0, y - 0.095, -0.3, BLACK, 'polymer', 0.4, 0.15), block(0.003, 0.03, 0.11, 0.0365, y + 0.006, 0.2, YELLOW, 'plain', 0.1), ...[0.17, 0.2, 0.23].map((z) => block(0.0035, 0.016, 0.014, 0.0368, y + 0.006, z, BLACK, 'plain', 0.1)),
    strap(0.013, '#56613c', [0.03, y + 0.02, -0.36], [0.055, y - 0.07, -0.2], [0.06, y - 0.12, 0.02], [0.055, y - 0.07, 0.25], [0.03, y + 0.02, 0.36]),
    // A frame to aim through, on the left
    block(0.012, 0.022, 0.03, -0.036, y + 0.03, -0.12, BLACK, 'steel', 0.2), across(0.005, 0.03, 0, y + 0.047, 0.03, IRON),
  ];
};
