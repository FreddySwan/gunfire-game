// Every model in the game, built from primitives. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { FACE0, HAT0 } from '../sim/items.ts';
import { Build, type V3 } from './build.ts';

const INK = '#22242e';
const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

const HAIR = ['#4a2c1a', '#d9d4c8', '#1f1a1c', '#b5552a'];

/** Head from its parts: skin, face item and hat. "Classic" is what the side normally wears. */
export function headGeo(role: Role, [skinN, hat, face]: Look, coarse = false) {
  const b = new Build(); b.coarse = coarse; const raider = role === RAIDER, skin = LOOK.skin[skinN], hood = '#e8553a', hair = HAIR[(skinN + hat) % 4];
  b.soft(0.51, 0.49, 0.47, skin, [0, 0.245, 0], {}, 0.16);
  for (const s of [-1, 1]) if (!raider || hat) b.ball(0.07, skin, [s * 0.265, 0.24, 0]);

  const eyes = (skip = 0) => {
    for (const s of [-1, 1]) if (s !== skip) { b.ball(0.05, '#ffffff', [s * 0.12, 0.3, -0.225], {}, 10); b.ball(0.028, INK, [s * 0.115, 0.3, -0.262], {}, 8); b.box(0.13, 0.035, 0.04, hair, [s * 0.12, 0.385, -0.235], { r: [0, 0, s * -0.18] }); }
  };
  const moustache = (k: number) => {
    for (const s of [-1, 1]) { b.soft(0.17 * k, 0.065 * k, 0.07, hair, [s * 0.085 * k, 0.125, -0.26], { r: [0, 0, s * 0.22] }, 0.03); b.ball(0.035 * k, hair, [s * 0.18 * k, 0.125 + 0.04 * k, -0.25], {}, 8); }
  };
  const smile = () => { for (let k = -2; k <= 2; k++) b.ball(0.018, INK, [k * 0.032, 0.1 + k * k * 0.006, -0.236], {}, 6); };
  const nose = (r = 0.06, c: string = skin) => b.ball(r, c, [0, 0.21, -0.26]);
  if (face === 0 && raider) {
    b.box(0.52, 0.07, 0.04, INK, [0, 0.31, -0.24]);
    for (const s of [-1, 1]) { b.tube(0.105, 0.105, 0.08, '#f6c945', [s * 0.12, 0.31, -0.29], { r: [Math.PI / 2, 0, 0] }); b.tube(0.078, 0.078, 0.02, '#3b2f5c', [s * 0.12, 0.31, -0.336], { r: [Math.PI / 2, 0, 0] }); b.ball(0.022, '#ffffff', [s * 0.12 + 0.025, 0.34, -0.345], {}, 6); }
    b.soft(0.47, 0.17, 0.12, '#fbe8c8', [0, 0.12, -0.235], {}, 0.05);
    b.add(new THREE.ConeGeometry(0.17, 0.2, 4), '#fbe8c8', [0, 0.0, -0.24], { r: [Math.PI, Math.PI / 4, 0], s: [1, 1, 0.5] });
    for (let i = 0; i < 4; i++) b.box(0.045, 0.045, 0.01, hood, [-0.15 + i * 0.1, 0.1 + (i % 2) * 0.05, -0.299]);
  } else if (face === 0) { eyes(); nose(0.075); moustache(1); }
  if (face === 1) { eyes(); nose(); smile(); for (const s of [-1, 1]) b.ring(0.095, 0.016, INK, [s * 0.12, 0.3, -0.285]); b.box(0.06, 0.02, 0.02, INK, [0, 0.31, -0.285]); }
  if (face === 2) { eyes(-1); nose(); smile(); b.tube(0.08, 0.08, 0.03, INK, [-0.12, 0.3, -0.245], { r: [Math.PI / 2, 0, 0] }, 12); b.box(0.56, 0.03, 0.03, INK, [0.02, 0.38, -0.232], { r: [0, 0, 0.35] }); }
  if (face === 3) { eyes(); nose(0.09, '#e8553a'); smile(); }
  if (face === 4) { eyes(); nose(0.075); moustache(1.55); }
  if (face === 5) { nose(); smile(); b.soft(0.5, 0.15, 0.06, '#7fb7e8', [0, 0.3, -0.24], {}, 0.03); for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) b.box(0.045, 0.014, 0.01, INK, [s * 0.12 + k * 0.035, 0.29 - (k ? 0 : 0.014), -0.275], { r: [0, 0, k * 0.5] }); }
  if (face === 6) { eyes(); nose(); smile(); }
  if (face === FACE0) { eyes(); smile(); b.soft(0.46, 0.21, 0.07, '#1b8a84', [0, 0.31, -0.25], {}, 0.05); b.soft(0.4, 0.15, 0.03, '#bfeefb', [0, 0.31, -0.285], {}, 0.02); b.soft(0.11, 0.09, 0.07, '#1b8a84', [0, 0.22, -0.28], {}, 0.03); b.box(0.54, 0.045, 0.44, INK, [0, 0.32, -0.03]); b.tube(0.025, 0.025, 0.5, '#f6c945', [0.31, 0.4, -0.1], {}, 8); b.tube(0.028, 0.028, 0.08, '#e8553a', [0.31, 0.68, -0.1], {}, 8); }
  if (face === FACE0 + 1) {
    nose(); smile(); const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, q = k % 2 ? 0.055 : 0.13; if (k) star.lineTo(Math.cos(a) * q, Math.sin(a) * q); else star.moveTo(Math.cos(a) * q, Math.sin(a) * q); } star.closePath();
    const plate = (d: number) => new THREE.ExtrudeGeometry(star, { depth: d, bevelEnabled: false });
    for (const q of [-1, 1]) { b.add(plate(0.03), '#f6c945', [q * 0.125, 0.31, -0.28]); b.add(plate(0.02), '#e0439b', [q * 0.125, 0.31, -0.29], { s: [0.72, 0.72, 1] }); } b.box(0.08, 0.025, 0.02, '#f6c945', [0, 0.32, -0.265]);
  }
  if (face === FACE0 + 2) { b.soft(0.54, 0.2, 0.12, '#39404f', [0, 0.31, -0.21], {}, 0.05); b.soft(0.44, 0.07, 0.03, '#58f0ff', [0, 0.32, -0.275], {}, 0.02); b.soft(0.26, 0.1, 0.05, '#9fb4c0', [0, 0.11, -0.235], {}, 0.02); for (let k = -2; k <= 2; k++) b.box(0.012, 0.07, 0.01, INK, [k * 0.045, 0.11, -0.262]); for (const q of [-1, 1]) b.tube(0.06, 0.06, 0.05, '#e8553a', [q * 0.29, 0.31, -0.12], { r: [0, 0, Math.PI / 2] }, 12); }

  if (hat === 0 && raider) {
    b.ball(0.34, hood, [0, 0.3, 0.06], { s: [1, 1, 0.92] }); b.tube(0.02, 0.2, 0.36, hood, [0, 0.6, 0.2], { r: [0.95, 0, 0] }); b.ball(0.06, '#f6c945', [0, 0.72, 0.36]);
    b.soft(0.44, 0.34, 0.12, skin, [0, 0.25, -0.2], {}, 0.06);
  } else if (hat === 0) {
    b.tube(0.44, 0.47, 0.045, '#17736f', [0, 0.45, 0.02], {}, 20); b.tube(0.24, 0.3, 0.22, '#1b8a84', [0, 0.56, 0.02], {}, 18); b.tube(0.302, 0.302, 0.06, '#f4ead0', [0, 0.49, 0.02], {}, 18);
    b.ball(0.24, '#1b8a84', [0, 0.66, 0.02], { s: [1, 0.35, 1] }); b.ball(0.055, '#f6c945', [0, 0.53, -0.28], {}, 8); b.soft(0.53, 0.24, 0.32, hair, [0, 0.36, 0.1], {}, 0.07);
  } else if (hat !== 3) b.soft(0.53, 0.14, 0.5, hair, [0, 0.45, 0.02], {}, 0.06);
  if (hat === 1) { b.add(new THREE.ConeGeometry(0.2, 0.46, 16), '#7b3fa0', [0, 0.73, 0]); for (let k = 0; k < 7; k++) { const h = 0.56 + (k % 3) * 0.1, r = 0.2 * (1 - (h - 0.5) / 0.46); b.ball(0.028, '#f6c945', [Math.sin(k * 2.2) * r, h, Math.cos(k * 2.2) * r], {}, 6); } b.ball(0.06, '#e8553a', [0, 0.97, 0]); }
  if (hat === 2) { b.tube(0.23, 0.3, 0.36, '#9fb4c0', [0, 0.65, 0], {}, 18); b.ring(0.3, 0.022, '#7b909c', [0, 0.48, 0], { r: [Math.PI / 2, 0, 0] }); b.ring(0.25, 0.014, '#5d707b', [0, 0.52, -0.02], { r: [0.5, 0, 0] }); }
  if (hat === 3) { b.ball(0.3, '#ffffff', [0, 0.49, 0], { s: [1.12, 0.22, 1] }); b.ball(0.13, '#ffffff', [0.27, 0.46, -0.13], { s: [1, 0.35, 1] }); b.ball(0.12, '#ffffff', [-0.24, 0.46, 0.18], { s: [1, 0.35, 1] }); b.ball(0.13, '#f6b221', [0.02, 0.55, -0.03], { s: [1, 0.7, 1] }); }
  if (hat === 4) { b.tube(0.25, 0.18, 0.26, '#c96a45', [0, 0.63, 0], {}, 16); b.tube(0.28, 0.28, 0.07, '#d9785a', [0, 0.77, 0], {}, 16); b.tube(0.02, 0.02, 0.24, '#4f8a2c', [0, 0.9, 0], {}, 6); for (let k = 0; k < 6; k++) b.ball(0.06, '#f28aa5', [Math.sin(k * 1.047) * 0.09, 1.04, Math.cos(k * 1.047) * 0.09], { s: [1, 0.5, 1] }, 8); b.ball(0.05, '#f6c945', [0, 1.06, 0], {}, 8); }
  if (hat === 5) { for (let k = 0; k < 4; k++) b.add(new THREE.SphereGeometry(0.31, 6, 8, (k * Math.PI) / 2, Math.PI / 2, 0, Math.PI / 2), ['#e8553a', '#f6c945', '#1b8a84', '#7b3fa0'][k], [0, 0.44, 0]); b.soft(0.34, 0.035, 0.2, '#e8553a', [0, 0.45, -0.34], {}, 0.015); b.tube(0.015, 0.015, 0.14, INK, [0, 0.8, 0], {}, 6); b.soft(0.5, 0.025, 0.08, '#2f7fb8', [0, 0.87, 0], { r: [0, 0.6, 0] }, 0.01); b.ball(0.035, '#f6c945', [0, 0.89, 0], {}, 8); }
  if (hat === 6) { b.ball(0.19, '#5b9a32', [0, 0.78, 0], { s: [1, 1.75, 1], r: [0, 0, 0.12] }); for (let k = 0; k < 12; k++) b.ball(0.026, '#8cc152', [Math.sin(k * 2.4) * 0.18, 0.6 + (k % 5) * 0.085, Math.cos(k * 2.4) * 0.18], {}, 6); b.tube(0.02, 0.03, 0.1, '#3d6b20', [-0.045, 1.14, 0], {}, 6); }
  const flat: V3 = [Math.PI / 2, 0, 0];
  if (hat === HAT0) { b.soft(0.52, 0.05, 0.52, '#e98a2c', [0, 0.54, 0], {}, 0.02); for (let k = 0; k < 5; k++) { const w = (n: number) => 0.2 - n * 0.034; b.tube(w(k + 1), w(k), 0.11, k % 2 ? '#ffffff' : '#f0702c', [0, 0.62 + k * 0.11, 0], {}, 16); } }
  if (hat === HAT0 + 1) { b.tube(0.27, 0.3, 0.24, '#8896a3', [0, 0.6, 0], {}, 20); b.tube(0.275, 0.275, 0.02, '#66727e', [0, 0.725, 0], {}, 20); b.ring(0.3, 0.018, '#c8d2da', [0, 0.49, 0], { r: flat }); b.soft(0.07, 0.04, 0.44, INK, [0, 0.55, 0.5], { r: [0.12, 0, 0] }, 0.02); }
  if (hat === HAT0 + 2) { b.ball(0.25, '#a24fc4', [0, 0.72, 0], { s: [1, 1.08, 1] }); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39, x = Math.sin(a), z = Math.cos(a); for (let n = 0; n < 4; n++) b.ball(0.072 - n * 0.011, n % 2 ? '#c77be3' : '#a24fc4', [x * (0.2 + n * 0.055), 0.56 - n * n * 0.022 + (n === 3 ? 0.06 : 0), z * (0.2 + n * 0.055)], {}, 8); } for (const q of [-1, 1]) { b.ball(0.062, '#ffffff', [q * 0.1, 0.77, -0.2], {}, 10); b.ball(0.032, INK, [q * 0.1, 0.77, -0.252], {}, 8); } }
  if (hat === HAT0 + 3) { b.ring(0.2, 0.115, '#dd9d55', [0, 0.6, 0], { r: flat }); b.ring(0.2, 0.108, '#ff86b3', [0, 0.632, 0], { r: flat }); for (let k = 0; k < 16; k++) { const a = k * 0.393, q = 0.2 + (k % 3 - 1) * 0.055; b.box(0.018, 0.018, 0.06, ['#f6c945', '#58c7e8', '#ffffff', '#7fd17a'][k % 4], [Math.sin(a) * q, 0.738 - Math.abs(k % 3 - 1) * 0.018, Math.cos(a) * q], { r: [0, k * 1.3, 0] }); } }
  if (hat === HAT0 + 4) { b.tube(0.42, 0.42, 0.035, '#23232f', [0, 0.52, 0], {}, 24); b.tube(0.27, 0.23, 0.42, '#23232f', [0, 0.73, 0], {}, 22); b.tube(0.243, 0.237, 0.08, '#c63f4a', [0, 0.58, 0], {}, 22); b.box(0.02, 0.14, 0.1, '#ffffff', [0.25, 0.66, -0.03], { r: [0, 0, -0.15] }); }
  if (hat === HAT0 + 5) { b.tube(0.27, 0.25, 0.14, '#ffc928', [0, 0.57, 0], {}, 21); b.tube(0.235, 0.235, 0.01, '#7b1f3a', [0, 0.645, 0], {}, 21); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283, x = Math.sin(a), z = Math.cos(a); b.add(new THREE.ConeGeometry(0.075, 0.2, 4), '#ffc928', [x * 0.245, 0.72, z * 0.245], { r: [0, a, 0] }); b.ball(0.032, '#fff2b0', [x * 0.245, 0.83, z * 0.245], {}, 8); b.ball(0.034, ['#e8553a', '#2f7fb8', '#2f9a5a'][k % 3], [x * 0.262, 0.575, z * 0.262], {}, 8); } }
  if (hat === HAT0 + 6) { b.add(new THREE.TorusGeometry(0.33, 0.032, 8, 20, Math.PI), '#2b2b3a', [0, 0.27, 0]); for (const q of [-1, 1]) { b.tube(0.13, 0.13, 0.09, '#e8553a', [q * 0.32, 0.25, 0], { r: [0, 0, Math.PI / 2] }, 18); b.tube(0.09, 0.09, 0.1, '#f6c945', [q * 0.325, 0.25, 0], { r: [0, 0, Math.PI / 2] }, 18); } }
  if (hat === HAT0 + 7) { b.add(new THREE.SphereGeometry(0.33, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#8f9aa5', [0, 0.45, 0.01]); b.tube(0.335, 0.335, 0.07, '#8a5a33', [0, 0.47, 0.01], {}, 20); b.box(0.06, 0.34, 0.68, '#b98a3a', [0, 0.62, 0.01], { s: [1, 0.55, 0.9] }); for (const q of [-1, 1]) for (let n = 0; n < 5; n++) b.tube(0.062 - n * 0.013, 0.074 - n * 0.013, 0.11, '#fff1d6', [q * (0.34 + n * 0.055 - n * n * 0.007), 0.57 + n * 0.055 + n * n * 0.012, 0.01], { r: [0, 0, q * (-1.15 + n * 0.28)] }, 10); }
  if (hat === HAT0 + 8) { b.ring(0.23, 0.035, '#ffe27a', [0, 0.82, 0], { r: [Math.PI / 2 - 0.12, 0, 0] }); b.ring(0.23, 0.014, '#ffffff', [0, 0.852, 0], { r: [Math.PI / 2 - 0.12, 0, 0] }); }
  return b.geo();
}

export const ammoGeo = () => memo('ammo', () => {
  const b = new Build();
  b.soft(0.95, 0.42, 0.62, '#4c8a4f', [0, 0.23, 0], {}, 0.05); b.box(0.97, 0.07, 0.64, '#f4ead0', [0, 0.3, 0]); b.box(0.86, 0.05, 0.53, '#2b3a2d', [0, 0.44, 0]);
  for (let i = 0; i < 6; i++) for (const z of [-0.13, 0.13]) { const x = -0.34 + i * 0.136; b.tube(0.045, 0.045, 0.2, '#f6c945', [x, 0.52, z], {}, 8); b.add(new THREE.ConeGeometry(0.045, 0.09, 8), '#e98a2c', [x, 0.665, z]); }
  for (const s of [-1, 1]) b.box(0.05, 0.06, 0.24, '#2b3a2d', [s * 0.5, 0.26, 0]);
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

export const boomboxGeo = () => memo('boombox', () => {
  const b = new Build(), up: V3 = [Math.PI / 2, 0, 0], P = '#7b3fa0', EDGE = '#5d2f7d';
  b.soft(0.74, 0.4, 0.2, P, [0, 0.2, 0], {}, 0.045); for (const y of [0.012, 0.388]) b.soft(0.75, 0.024, 0.212, EDGE, [0, y, 0], {}, 0.01); for (const x of [-1, 1]) for (const y of [0.05, 0.35]) b.soft(0.07, 0.09, 0.225, INK, [x * 0.35, y, 0], {}, 0.018);
  // Speakers with cones, rims and bolts
  for (const s of [-1, 1]) {
    b.tube(0.128, 0.128, 0.03, INK, [s * 0.215, 0.165, -0.1], { r: up }, 22); b.ring(0.118, 0.011, '#d5d5d5', [s * 0.215, 0.165, -0.117]); b.tube(0.1, 0.055, 0.02, '#ff7a59', [s * 0.215, 0.165, -0.112], { r: up }, 20); b.ring(0.082, 0.006, '#c94f36', [s * 0.215, 0.165, -0.122]); b.ball(0.036, '#f4ead0', [s * 0.215, 0.165, -0.118], { s: [1, 1, 0.6] }, 10);
    for (let k = 0; k < 4; k++) b.ball(0.008, '#8a8f99', [s * 0.215 + Math.cos(k * 1.571 + 0.785) * 0.12, 0.165 + Math.sin(k * 1.571 + 0.785) * 0.12, -0.118], {}, 5); b.box(0.035, 0.11, 0.035, INK, [s * 0.28, 0.45, 0]); b.ball(0.017, '#8a8f99', [s * 0.299, 0.42, 0], {}, 6);
  }
  // Tape deck, tuning scale and knobs
  b.soft(0.15, 0.13, 0.02, INK, [0, 0.135, -0.103], {}, 0.008); b.box(0.12, 0.075, 0.01, '#bfeee2', [0, 0.145, -0.112]); for (const s of [-1, 1]) { b.tube(0.015, 0.015, 0.008, '#ffffff', [s * 0.03, 0.145, -0.117], { r: up }, 10); b.box(0.012, 0.004, 0.01, INK, [s * 0.03, 0.145, -0.121]); }
  b.box(0.46, 0.05, 0.012, '#f6c945', [-0.06, 0.335, -0.102]); for (let k = 0; k < 15; k++) b.box(0.004, k % 5 ? 0.014 : 0.026, 0.004, INK, [-0.26 + k * 0.028, 0.34, -0.109]); b.box(0.007, 0.044, 0.006, '#e8553a', [0.03, 0.335, -0.111]); for (let k = 0; k < 2; k++) { b.tube(0.021, 0.023, 0.03, '#d5d5d5', [0.22 + k * 0.065, 0.335, -0.112], { r: up }, 12); b.box(0.004, 0.017, 0.006, INK, [0.22 + k * 0.065, 0.342, -0.129]); }
  // Row of keys on top, a red one for play
  b.box(0.36, 0.012, 0.09, INK, [0, 0.402, -0.03]); for (let k = 0; k < 6; k++) b.soft(0.046, 0.026, 0.06, k === 3 ? '#e8553a' : '#f4ead0', [-0.14 + k * 0.056, 0.415, -0.03], {}, 0.008);
  b.soft(0.6, 0.05, 0.055, INK, [0, 0.51, 0], {}, 0.02); for (let k = 0; k < 7; k++) b.box(0.012, 0.056, 0.06, '#39404f', [-0.09 + k * 0.03, 0.51, 0]);
  b.tube(0.007, 0.01, 0.4, '#d5d5d5', [0.3, 0.57, 0.06], { r: [0, 0, -0.5] }, 6); b.ball(0.02, '#e8553a', [0.396, 0.746, 0.06], {}, 8);
  // Back: battery hatch, vents, screws
  b.soft(0.3, 0.14, 0.012, EDGE, [0, 0.12, 0.1], {}, 0.005); b.box(0.06, 0.014, 0.012, INK, [0, 0.182, 0.105]); for (let k = 0; k < 6; k++) b.box(0.2, 0.008, 0.008, INK, [-0.17, 0.25 + k * 0.018, 0.1]); b.box(0.14, 0.08, 0.006, '#f4ead0', [0.17, 0.29, 0.101]); for (let k = 0; k < 3; k++) b.box(0.1, 0.007, 0.004, '#8a8f99', [0.17, 0.31 - k * 0.02, 0.105]);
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

export const crateGeo = () => memo('mystery', () => {
  const b = new Build();
  b.soft(0.8, 0.8, 0.8, '#7b3fa0', [0, 0.45, 0], {}, 0.08);
  for (const s of [-1, 1]) { b.box(0.84, 0.09, 0.84, '#f6c945', [0, 0.45 + s * 0.33, 0]); }
  // A die-like pip pattern on each side instead of a letter
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; for (const [u, v] of [[0, 0], [-0.19, 0.17], [0.19, 0.17], [-0.19, -0.17], [0.19, -0.17]]) b.ball(0.06, '#ffffff', [Math.sin(a) * 0.4 + Math.cos(a) * u, 0.45 + v, Math.cos(a) * 0.4 - Math.sin(a) * u], { s: [1, 1, 1] }, 8); }
  return b.geo();
});
