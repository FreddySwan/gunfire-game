// Every model in the game, built from primitives. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { vinyl } from './look.ts';
import { Build, type V3 } from './build.ts';
import { AMBER, BONE, DARK_OLIVE, GUN, INK, KHAKI, OLIVE, SAND, SIDE, SIDE_DARK, STEEL } from './palette.ts';

const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

/** The beacon as something to hold or to carry. */
export const shapeOfBeacon = () => { const m = new THREE.Mesh(beaconGeo(), vinyl); m.receiveShadow = true; return m; };
export const ammoGeo = () => memo('ammo', () => {
  const b = new Build();
  b.soft(0.95, 0.42, 0.62, OLIVE, [0, 0.23, 0], {}, 0.04); b.box(0.97, 0.06, 0.64, AMBER, [0, 0.3, 0]); b.box(0.86, 0.05, 0.53, INK, [0, 0.44, 0]); for (let k = 0; k < 3; k++) b.box(0.05, 0.14, 0.01, BONE, [-0.08 + k * 0.08, 0.16, -0.312]);
  for (let i = 0; i < 6; i++) for (const z of [-0.13, 0.13]) { const x = -0.34 + i * 0.136; b.tube(0.045, 0.045, 0.2, '#d9a13b', [x, 0.52, z], {}, 8); b.add(new THREE.ConeGeometry(0.045, 0.11, 8), '#b8653a', [x, 0.675, z]); }
  for (const s of [-1, 1]) b.box(0.05, 0.06, 0.24, GUN, [s * 0.5, 0.26, 0]);
  return b.geo();
});

/** Case for skins: a chunky box with a band and a lock. */
export const caseGeo = (a: string, c: string) => memo(`case${a}`, () => {
  const b = new Build();
  b.soft(1.1, 0.52, 0.72, a, [0, 0.28, 0], {}, 0.07); b.soft(1.14, 0.24, 0.76, a, [0, 0.66, 0], {}, 0.09); b.box(1.12, 0.05, 0.74, INK, [0, 0.54, 0]);
  for (const s of [-1, 1]) { b.box(0.13, 0.82, 0.8, c, [s * 0.34, 0.39, 0]); for (const y of [0.16, 0.66]) b.ball(0.028, INK, [s * 0.34, y, -0.41], {}, 6); }
  b.soft(0.26, 0.26, 0.08, c, [0, 0.53, -0.38], {}, 0.04); b.tube(0.045, 0.045, 0.03, INK, [0, 0.55, -0.42], { r: [Math.PI / 2, 0, 0] }, 12); b.box(0.028, 0.08, 0.03, INK, [0, 0.5, -0.42]);
  return b.geo();
});

/** The strike beacon: a rugged case with a screen, keys, two lamps and a folding aerial. */
export const beaconGeo = () => memo('beacon', () => {
  const b = new Build(), up: V3 = [Math.PI / 2, 0, 0];
  b.soft(0.74, 0.4, 0.2, OLIVE, [0, 0.2, 0], {}, 0.03); for (const y of [0.012, 0.388]) b.soft(0.75, 0.024, 0.212, DARK_OLIVE, [0, y, 0], {}, 0.01); for (const x of [-1, 1]) for (const y of [0.05, 0.35]) b.soft(0.08, 0.1, 0.228, INK, [x * 0.35, y, 0], {}, 0.02);
  // Screen with a target on it
  b.soft(0.3, 0.24, 0.02, INK, [-0.13, 0.2, -0.1], {}, 0.012); b.box(0.25, 0.19, 0.01, '#1d3a2a', [-0.13, 0.2, -0.109]); b.ring(0.065, 0.005, '#7dff9c', [-0.13, 0.2, -0.115]); b.ring(0.03, 0.005, '#7dff9c', [-0.13, 0.2, -0.115]); for (const q of [0, 1]) b.box(q ? 0.005 : 0.18, q ? 0.16 : 0.005, 0.004, '#7dff9c', [-0.13, 0.2, -0.115]);
  // Keys, a red switch under a guard, knobs
  b.soft(0.19, 0.24, 0.018, GUN, [0.16, 0.2, -0.1], {}, 0.008); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) b.soft(0.034, 0.03, 0.02, y + x === 4 ? AMBER : BONE, [0.115 + x * 0.045, 0.155 - y * 0.04, -0.11], {}, 0.006);
  b.box(0.06, 0.05, 0.02, '#c23a24', [0.135, 0.265, -0.112]); b.ring(0.035, 0.007, STEEL, [0.135, 0.265, -0.122]); b.tube(0.02, 0.022, 0.03, STEEL, [0.215, 0.265, -0.112], { r: up }, 12); b.box(0.71, 0.035, 0.008, AMBER, [0, 0.352, -0.1]); for (let k = 0; k < 14; k++) b.box(0.02, 0.04, 0.004, INK, [-0.32 + k * 0.05, 0.352, -0.105], { r: [0, 0, 0.6] });
  // Lamps, carrying handle, two aerials
  for (const s of [-1, 1]) { b.tube(0.034, 0.04, 0.03, INK, [s * 0.24, 0.41, -0.03], {}, 12); b.ball(0.032, '#ff4a2e', [s * 0.24, 0.43, -0.03], {}, 10); b.box(0.035, 0.11, 0.035, INK, [s * 0.17, 0.45, 0.02]); } b.soft(0.4, 0.045, 0.05, INK, [0, 0.505, 0.02], {}, 0.02);
  b.tube(0.008, 0.012, 0.4, STEEL, [0.33, 0.58, 0.05], { r: [0, 0, -0.22] }, 6); b.ball(0.02, '#ff4a2e', [0.375, 0.785, 0.05], {}, 8); b.tube(0.014, 0.014, 0.16, INK, [-0.33, 0.47, 0.05], {}, 8); b.tube(0.012, 0.012, 0.1, STEEL, [-0.32, 0.44, 0.05], {}, 6);
  // Back: battery hatch, vents and a plate
  b.soft(0.3, 0.14, 0.012, DARK_OLIVE, [0, 0.12, 0.1], {}, 0.005); b.box(0.06, 0.014, 0.012, INK, [0, 0.182, 0.105]); for (let k = 0; k < 6; k++) b.box(0.2, 0.008, 0.008, INK, [-0.17, 0.25 + k * 0.018, 0.1]); b.box(0.14, 0.08, 0.006, SAND, [0.17, 0.29, 0.101]); for (let k = 0; k < 3; k++) b.box(0.1, 0.007, 0.004, INK, [0.17, 0.31 - k * 0.02, 0.105]);
  return b.geo();
});

/** Lever, pin and head that all hand grenades share. */
function fuse(b: Build, y: number) { b.tube(0.036, 0.042, 0.05, '#6f777b', [0, y, 0], {}, 12); b.box(0.034, 0.016, 0.075, '#8b9296', [0, y + 0.03, 0.022]); b.box(0.034, 0.19, 0.012, '#8b9296', [0, y - 0.055, 0.075], { r: [-0.22, 0, 0] }); b.ring(0.032, 0.006, '#d9a83c', [0.055, y + 0.012, 0], { r: [0, 0.5, 0] }); }
/** Grenades by kind: frag, smoke, flash, incendiary. */
export const nadeGeo = (kind: number) => memo(`nade${kind}`, () => {
  const b = new Build();
  if (kind === 0) { b.ball(0.108, '#59633f', [0, 0, 0], { s: [1, 1.18, 1] }, 16); for (const y of [-0.055, 0, 0.055]) b.ring(Math.sqrt(0.108 ** 2 - (y / 1.18) ** 2), 0.007, '#2c3224', [0, y, 0], { r: [Math.PI / 2, 0, 0] }); for (let n = 0; n < 4; n++) b.ring(0.11, 0.006, '#2c3224', [0, 0, 0], { r: [0, (n * Math.PI) / 4, 0], s: [1, 1.16, 1] }); b.tube(0.05, 0.05, 0.02, '#e9a92c', [0, 0.118, 0], {}, 12); fuse(b, 0.145); }
  if (kind === 1) { b.tube(0.085, 0.085, 0.25, '#8b9489', [0, -0.02, 0], {}, 18); b.tube(0.087, 0.087, 0.05, '#e6e1d0', [0, 0.02, 0], {}, 18); for (const y of [-0.145, 0.105]) b.tube(0.09, 0.09, 0.018, '#363d29', [0, y, 0], {}, 18); for (let n = 0; n < 4; n++) b.ball(0.012, '#1b1e1f', [Math.cos(n * 1.571) * 0.055, 0.115, Math.sin(n * 1.571) * 0.055], {}, 6); fuse(b, 0.14); }
  if (kind === 2) { b.tube(0.066, 0.066, 0.25, '#33383b', [0, -0.02, 0], {}, 6); for (const y of [-0.15, 0.11]) b.tube(0.085, 0.085, 0.03, '#6f777b', [0, y, 0], {}, 6); for (let n = 0; n < 6; n++) for (const y of [-0.085, -0.02, 0.045]) b.ball(0.016, '#f4f7f8', [Math.cos(n * 1.047 + 0.52) * 0.056, y, Math.sin(n * 1.047 + 0.52) * 0.056], {}, 7); fuse(b, 0.15); }
  if (kind === 3) { b.tube(0.085, 0.085, 0.25, '#a33d27', [0, -0.02, 0], {}, 18); b.tube(0.0865, 0.0865, 0.06, '#e9a92c', [0, -0.02, 0], {}, 18); for (let n = 0; n < 12; n++) { const a = n * 0.5236; b.box(0.022, 0.066, 0.006, '#1b1e1f', [Math.sin(a) * 0.087, -0.02, Math.cos(a) * 0.087], { r: [0, a, 0.5] }); } for (const y of [-0.145, 0.105]) b.tube(0.09, 0.09, 0.018, '#2b2f33', [0, y, 0], {}, 18); fuse(b, 0.14); }
  return b.geo();
});

/** Supply drop. */
export const crateGeo = () => memo('mystery', () => {
  const b = new Build();
  b.soft(0.8, 0.8, 0.8, OLIVE, [0, 0.45, 0], {}, 0.05); for (const s of [-1, 1]) { b.box(0.83, 0.08, 0.83, GUN, [0, 0.45 + s * 0.35, 0]); b.box(0.09, 0.84, 0.84, AMBER, [s * 0.2, 0.45, 0]); b.box(0.84, 0.84, 0.09, AMBER, [0, 0.45, s * 0.2]); }
  // A parachute mark on each side
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, at = (u: number, v: number): V3 => [Math.sin(a) * 0.428 + Math.cos(a) * u, 0.45 + v, Math.cos(a) * 0.428 - Math.sin(a) * u]; b.box(0.3, 0.42, 0.012, DARK_OLIVE, at(0, 0), { r: [0, a, 0] }); b.box(0.22, 0.07, 0.02, BONE, at(0, 0.1), { r: [0, a, 0] }); b.box(0.14, 0.05, 0.02, BONE, at(0, 0.155), { r: [0, a, 0] }); for (const s of [-1, 1]) b.box(0.018, 0.16, 0.02, BONE, at(s * 0.05, 0), { r: [0, a, s * -0.55] }); b.box(0.07, 0.07, 0.02, BONE, at(0, -0.1), { r: [0, a, 0] }); }
  return b.geo();
});
