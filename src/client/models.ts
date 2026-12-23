// Every model in the game, built from primitives. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { FACE0, HAT0 } from '../sim/items.ts';
import { Build, type V3 } from './build.ts';
import { AMBER, BONE, DARK_OLIVE, GUN, INK, KHAKI, OLIVE, SAND, SIDE, SIDE_DARK, STEEL } from './palette.ts';

const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

const HAIR = ['#4a2c1a', '#d9d4c8', '#1f1a1c', '#b5552a'];

/** Head from its parts: skin, face item and hat. "Classic" is what the side normally wears. */
export function headGeo(role: Role, [skinN, hat, face]: Look, coarse = false) {
  const b = new Build(); b.coarse = coarse; const raider = role === RAIDER, skin = LOOK.skin[skinN], side = SIDE[role], side2 = SIDE_DARK[role], hair = HAIR[(skinN + hat) % 4];
  b.soft(0.51, 0.49, 0.47, skin, [0, 0.245, 0], {}, 0.16);
  for (const s of [-1, 1]) b.ball(0.07, skin, [s * 0.265, 0.24, 0]);

  const eyes = (skip = 0) => {
    for (const s of [-1, 1]) if (s !== skip) { b.ball(0.036, '#eee9e0', [s * 0.12, 0.3, -0.216], { s: [1.15, 0.72, 0.8] }, 10); b.ball(0.021, INK, [s * 0.116, 0.3, -0.236], { s: [1, 0.95, 0.8] }, 8); b.soft(0.092, 0.022, 0.03, skin, [s * 0.12, 0.328, -0.232], { r: [0, 0, s * 0.08] }, 0.01); b.box(0.13, 0.035, 0.04, hair, [s * 0.12, 0.375, -0.238], { r: [0, 0, s * 0.14] }); }
  };
  const moustache = (k: number) => {
    for (const s of [-1, 1]) { b.soft(0.17 * k, 0.065 * k, 0.07, hair, [s * 0.085 * k, 0.125, -0.26], { r: [0, 0, s * 0.22] }, 0.03); b.ball(0.035 * k, hair, [s * 0.18 * k, 0.125 + 0.04 * k, -0.25], {}, 8); }
  };
  const smile = () => { for (const q of [-1, 1]) b.box(0.07, 0.014, 0.012, '#5a2f28', [q * 0.032, 0.105, -0.237], { r: [0, 0, q * 0.1] }); };
  const nose = () => b.soft(0.062, 0.1, 0.07, skin, [0, 0.225, -0.25], { r: [-0.18, 0, 0] }, 0.028), lie: V3 = [Math.PI / 2, 0, 0];
  /** Cloth over the lower half of the face. */
  const mask = (c: string, d: string) => { b.soft(0.525, 0.2, 0.49, c, [0, 0.115, 0], {}, 0.09); for (const y of [0.09, 0.15]) b.box(0.3, 0.008, 0.01, d, [0, y, -0.247], { r: [0, 0, y > 0.1 ? 0.06 : -0.05] }); };
  const glasses = (lens: string, frame = INK) => { b.box(0.54, 0.045, 0.44, frame, [0, 0.31, -0.03]); b.soft(0.46, 0.15, 0.07, frame, [0, 0.305, -0.255], {}, 0.04); for (const q of [-1, 1]) { b.soft(0.19, 0.1, 0.02, lens, [q * 0.105, 0.305, -0.288], {}, 0.008); b.box(0.05, 0.012, 0.006, '#ffffff', [q * 0.105 + 0.03, 0.332, -0.3], { r: [0, 0, 0.5] }); } };
  if (face === 0 && raider) { mask('#d8c59a', side2); glasses('#e0a045'); }
  else if (face === 0) { eyes(); nose(); b.soft(0.5, 0.11, 0.44, INK, [0, 0.05, -0.02], {}, 0.05); for (const s of [-1, 1]) b.box(0.012, 0.22, 0.03, INK, [s * 0.262, 0.17, -0.08], { r: [0.25, 0, 0] }); }
  if (face === 1) { nose(); smile(); glasses('#3d4d55'); }
  if (face === 2) { eyes(-1); nose(); smile(); b.tube(0.08, 0.08, 0.03, INK, [-0.12, 0.3, -0.245], { r: lie }, 12); b.box(0.56, 0.03, 0.03, INK, [0.02, 0.38, -0.232], { r: [0, 0, 0.35] }); }
  if (face === 3) { eyes(); nose(); smile(); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) b.box(0.12, 0.022, 0.012, k % 2 ? '#39402b' : '#59633f', [q * (0.165 - k * 0.012), 0.225 - k * 0.038, -0.232], { r: [0, q * 0.12, q * 0.25] }); b.box(0.3, 0.026, 0.012, '#39402b', [0, 0.425, -0.236], { r: [0, 0, 0.08] }); }
  if (face === 4) { eyes(); nose(); moustache(0.95); }
  if (face === 5) { b.soft(0.535, 0.51, 0.49, GUN, [0, 0.245, 0], {}, 0.16); b.soft(0.4, 0.13, 0.05, skin, [0, 0.305, -0.228], {}, 0.03); eyes(); b.box(0.24, 0.008, 0.01, INK, [0, 0.13, -0.247]); }
  if (face === 6) { eyes(); nose(); smile(); }
  if (face === FACE0) { // Gas mask
    b.soft(0.5, 0.42, 0.12, '#3a4034', [0, 0.23, -0.215], {}, 0.06); for (const q of [-1, 1]) { b.tube(0.092, 0.092, 0.04, INK, [q * 0.12, 0.31, -0.275], { r: lie }, 16); b.tube(0.072, 0.072, 0.02, '#a9c4b0', [q * 0.12, 0.31, -0.292], { r: lie }, 16); b.box(0.54, 0.03, 0.03, INK, [0, 0.31 + q * 0.09, -0.02], { r: [0, 0, 0] }); }
    b.tube(0.085, 0.095, 0.1, GUN, [0, 0.13, -0.31], { r: lie }, 16); for (let k = 0; k < 5; k++) b.box(0.1, 0.008, 0.01, STEEL, [0, 0.1 + k * 0.016, -0.362]); b.tube(0.06, 0.06, 0.07, OLIVE, [-0.19, 0.12, -0.27], { r: [Math.PI / 2, 0, -0.7] }, 12);
  }
  if (face === FACE0 + 1) { nose(); smile(); glasses('#ffb03a', '#c9962c'); }
  if (face === FACE0 + 2) { b.soft(0.54, 0.44, 0.14, GUN, [0, 0.23, -0.2], {}, 0.06); b.soft(0.44, 0.07, 0.03, '#ff5a34', [0, 0.32, -0.275], {}, 0.02); b.box(0.36, 0.018, 0.01, '#ffd0a8', [0, 0.32, -0.292]); b.soft(0.24, 0.13, 0.06, STEEL, [0, 0.13, -0.265], {}, 0.02); for (let k = -2; k <= 2; k++) b.box(0.014, 0.09, 0.01, INK, [k * 0.042, 0.13, -0.298]); for (const q of [-1, 1]) b.tube(0.06, 0.06, 0.05, INK, [q * 0.28, 0.31, -0.12], { r: [0, 0, Math.PI / 2] }, 12); }

  /** Modern helmet with rails, a mount in front, ear covers and a band in the colour of the side. */
  const helmet = (c: string, d: string, ears = true) => {
    b.add(new THREE.SphereGeometry(0.325, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, [0, 0.4, 0.02], { s: [1, 0.98, 1.06] }); b.soft(0.6, 0.1, 0.2, c, [0, 0.37, 0.19], {}, 0.05); b.soft(0.5, 0.055, 0.12, c, [0, 0.425, -0.27], { r: [0.15, 0, 0] }, 0.025);
    b.ring(0.322, 0.018, side, [0, 0.45, 0.02], { r: lie, s: [1, 1.05, 1] }); b.soft(0.1, 0.09, 0.04, GUN, [0, 0.53, -0.3], { r: [-0.4, 0, 0] }, 0.012); b.box(0.045, 0.045, 0.04, INK, [0, 0.535, -0.315], { r: [-0.4, 0, 0] });
    for (const q of [-1, 1]) { b.soft(0.03, 0.045, 0.26, GUN, [q * 0.318, 0.42, 0.02], {}, 0.01); b.soft(0.012, 0.07, 0.1, d, [q * 0.27, 0.58, 0.06], { r: [0, 0, q * 0.75] }, 0.004); if (ears) { b.soft(0.075, 0.17, 0.15, d, [q * 0.29, 0.25, 0.02], {}, 0.034); b.soft(0.03, 0.1, 0.09, INK, [q * 0.325, 0.25, 0.02], {}, 0.012); } } b.box(0.1, 0.05, 0.012, d, [0, 0.62, 0.285], { r: [0.75, 0, 0] });
  };
  const microphone = () => { b.tube(0.01, 0.01, 0.2, INK, [-0.25, 0.14, -0.16], { r: [1.25, 0, 0.35] }, 6); b.soft(0.045, 0.03, 0.03, INK, [-0.2, 0.11, -0.26], {}, 0.01); };
  if (hat === 0) { helmet(raider ? '#c2a675' : '#56656f', raider ? '#8f7446' : '#38444c'); if (!raider) microphone(); }
  else if (![2, 6, HAT0, HAT0 + 1, HAT0 + 2, HAT0 + 5, HAT0 + 7, HAT0 + 8].includes(hat)) b.soft(0.53, 0.14, 0.5, hair, [0, 0.45, 0.02], {}, 0.06);
  if (hat === 1) { b.soft(0.55, 0.06, 0.52, GUN, [0, 0.48, 0.02], {}, 0.025); b.ball(0.3, side, [0.05, 0.53, 0.02], { s: [1.08, 0.34, 1.02], r: [0, 0, -0.16] }, 18); b.soft(0.07, 0.08, 0.02, AMBER, [-0.13, 0.545, -0.25], { r: [-0.2, 0, 0] }, 0.008); }
  if (hat === 2) helmet(OLIVE, DARK_OLIVE, false);
  if (hat === 3) { b.tube(0.41, 0.45, 0.03, KHAKI, [0, 0.47, 0.01], {}, 22); b.tube(0.25, 0.29, 0.19, KHAKI, [0, 0.57, 0.01], {}, 20); b.ball(0.25, KHAKI, [0, 0.665, 0.01], { s: [1, 0.22, 1] }, 16); b.tube(0.288, 0.292, 0.045, side, [0, 0.51, 0.01], {}, 20); }
  const cap = (c: string) => { b.add(new THREE.SphereGeometry(0.295, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), c, [0, 0.44, 0.015], { s: [1, 0.85, 1] }); b.soft(0.36, 0.028, 0.23, c, [0, 0.45, -0.33], { r: [-0.1, 0, 0] }, 0.012); b.ball(0.025, c, [0, 0.69, 0.015], {}, 8); };
  const headset = (c: string, high = 0.63) => { b.add(new THREE.TorusGeometry(0.325, 0.022, 8, 20, Math.PI), INK, [0, 0.36, 0.02], { s: [1, high, 1] }); for (const q of [-1, 1]) { b.soft(0.085, 0.18, 0.15, c, [q * 0.29, 0.26, 0.02], {}, 0.036); b.soft(0.03, 0.11, 0.09, INK, [q * 0.33, 0.26, 0.02], {}, 0.012); } };
  if (hat === 4) { cap(OLIVE); headset(GUN, 1.1); microphone(); b.soft(0.12, 0.07, 0.014, side, [0, 0.55, -0.262], { r: [-0.35, 0, 0] }, 0.005); }
  if (hat === 5) { cap(side); b.soft(0.12, 0.07, 0.014, BONE, [0, 0.55, -0.262], { r: [-0.35, 0, 0] }, 0.005); }
  if (hat === 6) { b.add(new THREE.SphereGeometry(0.292, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), side, [0, 0.38, 0.015], { s: [1, 0.78, 1] }); b.tube(0.297, 0.297, 0.06, side2, [0, 0.4, 0.015], {}, 20); for (const q of [-1, 1]) b.soft(0.07, 0.17, 0.02, side, [q * 0.045, 0.3, 0.32], { r: [0.25, 0, q * 0.35] }, 0.008); b.ball(0.045, side2, [0, 0.39, 0.31], {}, 8); }
  // Found in cases
  if (hat === HAT0) { for (let k = 0; k < 90; k++) { const y = 1 - (k / 90) * 1.05, r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.4; if (Math.cos(a) < -0.55 && y < 0.45) continue; b.box(0.07, 0.17, 0.02, [OLIVE, DARK_OLIVE, KHAKI, '#6f7a42'][k % 4], [Math.sin(a) * r * 0.33, 0.38 + y * 0.32, Math.cos(a) * r * 0.33 + 0.02], { r: [Math.cos(a) * r * 1.1 + 0.2, a, Math.sin(k * 5) * 0.6] }); } }
  if (hat === HAT0 + 1) { b.add(new THREE.SphereGeometry(0.32, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), DARK_OLIVE, [0, 0.42, 0.01], { s: [1, 0.9, 1.05] }); b.tube(0.335, 0.4, 0.06, DARK_OLIVE, [0, 0.42, 0.01], {}, 22); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; b.box(0.012, 0.3, 0.012, KHAKI, [Math.sin(a) * 0.25, 0.58, Math.cos(a) * 0.26], { r: [Math.cos(a) * -0.85, 0, Math.sin(a) * 0.85] }); } b.tube(0.34, 0.352, 0.03, KHAKI, [0, 0.46, 0.01], {}, 20); }
  if (hat === HAT0 + 2) { helmet(GUN, INK); for (const q of [-1, 1]) { b.tube(0.05, 0.055, 0.17, INK, [q * 0.075, 0.5, -0.4], { r: lie }, 12); b.tube(0.042, 0.042, 0.012, '#6dffa0', [q * 0.075, 0.5, -0.488], { r: lie }, 12); } b.soft(0.12, 0.05, 0.07, GUN, [0, 0.53, -0.35], {}, 0.015); }
  if (hat === HAT0 + 3) { headset(OLIVE); microphone(); }
  if (hat === HAT0 + 4) { b.tube(0.3, 0.27, 0.1, side, [0, 0.51, 0.01], {}, 20); b.tube(0.39, 0.31, 0.1, side, [0, 0.61, 0.0], { r: [-0.08, 0, 0] }, 22); b.tube(0.305, 0.305, 0.045, INK, [0, 0.49, 0.01], {}, 20); b.soft(0.4, 0.025, 0.17, INK, [0, 0.455, -0.32], { r: [-0.3, 0, 0] }, 0.01); b.soft(0.09, 0.1, 0.03, AMBER, [0, 0.58, -0.32], { r: [-0.35, 0, 0] }, 0.012); for (const q of [-1, 1]) b.box(0.17, 0.016, 0.02, AMBER, [q * 0.1, 0.505, -0.3], { r: [0, q * -0.32, 0] }); }
  if (hat === HAT0 + 5) helmet('#e8b83c', '#a8781c');
  if (hat === HAT0 + 6) headset('#c8743a');
  if (hat === HAT0 + 7) { b.ball(0.35, BONE, [0, 0.37, 0.04], { s: [1, 1, 1.02] }, 18); b.soft(0.5, 0.4, 0.16, skin, [0, 0.2, -0.19], {}, 0.06); b.soft(0.53, 0.17, 0.12, GUN, [0, 0.47, -0.265], { r: [-0.25, 0, 0] }, 0.05); b.box(0.09, 0.012, 0.6, side, [0, 0.72, 0.05], { s: [1, 1, 0.6] }); for (const q of [-1, 1]) b.tube(0.1, 0.1, 0.06, side, [q * 0.33, 0.28, 0.03], { r: [0, 0, Math.PI / 2] }, 16); if (face !== FACE0 && face !== FACE0 + 2 && face !== 5) eyes(); }
  if (hat === HAT0 + 8) { helmet('#23282c', '#111416'); b.ring(0.33, 0.012, '#5fe0ff', [0, 0.5, 0.02], { r: lie, s: [0.97, 1.03, 1] }); for (const q of [-1, 1]) b.soft(0.02, 0.03, 0.24, '#5fe0ff', [q * 0.335, 0.42, 0.02], {}, 0.008); b.soft(0.07, 0.05, 0.03, '#5fe0ff', [0, 0.54, -0.33], { r: [-0.4, 0, 0] }, 0.01); }
  return b.geo();
}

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
