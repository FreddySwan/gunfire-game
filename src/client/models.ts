// Every model in the game, built from primitives. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { LOOK, RAIDER, type Look, type Role } from '../sim/config.ts';
import { FACE0, HAT0, ITEMS, type Gear, type Paint } from '../sim/items.ts';
import { Build, type V3 } from './build.ts';
import { paintMaterial } from './paint.ts';

export const vinyl = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x333333 });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

const INK = '#22242e';
const cache = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

export interface FighterParts { root: THREE.Group; torso: THREE.Mesh; head: THREE.Mesh; aim: THREE.Group; armL: THREE.Mesh; mag: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh; gun: THREE.Group; pack: THREE.Mesh }

const HAIR = ['#4a2c1a', '#d9d4c8', '#1f1a1c', '#b5552a'];

/** Head from its parts: skin, face item and hat. "Classic" is what the side normally wears. */
function head(role: Role, [skinN, hat, face]: Look) {
  const b = new Build(), raider = role === RAIDER, skin = LOOK.skin[skinN], hood = '#e8553a', hair = HAIR[(skinN + hat) % 4];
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
    b.ball(0.24, '#1b8a84', [0, 0.66, 0.02], { s: [1, 0.35, 1] }); b.ball(0.055, '#f6c945', [0, 0.53, -0.28], {}, 8);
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

const CLOTH = ['#e8553a', '#1b8a84'];
const TROUSERS = ['#4b2e55', '#14304a'];
/** Marks jacket and trousers so a suit can paint them. */
const wearable = (role: Role, accent: string) => { const b = new Build(); b.main = CLOTH[role]; b.trims = [accent || TROUSERS[role]]; return b; };
function torso(role: Role, accent: string) {
  const b = wearable(role, accent);
  if (role === RAIDER) {
    b.soft(0.56, 0.62, 0.4, '#e8553a', [0, 0.31, 0], {}, 0.12);
    b.soft(0.4, 0.17, 0.06, '#c63f2a', [0, 0.18, -0.19], {}, 0.03);
    b.box(0.58, 0.075, 0.42, accent || TROUSERS[0], [0, 0.02, 0]); b.box(0.1, 0.09, 0.03, '#f6c945', [0, 0.02, -0.215]);
    b.box(0.03, 0.18, 0.02, '#fbe8c8', [-0.07, 0.48, -0.2]); b.box(0.03, 0.13, 0.02, '#fbe8c8', [0.07, 0.5, -0.2]);
  } else {
    b.soft(0.6, 0.62, 0.42, '#1b8a84', [0, 0.31, 0], {}, 0.12);
    // Factory apron and badge
    b.soft(0.42, 0.5, 0.05, '#f4ead0', [0, 0.23, -0.2], {}, 0.02);
    b.soft(0.24, 0.13, 0.03, '#dccfa8', [0, 0.12, -0.235], {}, 0.01);
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 6), '#f6c945', [-0.12, 0.4, -0.235], { r: [Math.PI / 2, 0, 0] });
    b.box(0.62, 0.07, 0.44, accent || TROUSERS[1], [0, 0.02, 0]);
  }
  return b.geo();
}

function leg(role: Role, accent: string) {
  const b = wearable(role, accent), r = role === RAIDER;
  b.soft(0.23, 0.36, 0.25, accent || TROUSERS[role], [0, -0.17, 0], {}, 0.07);
  if (r) { b.soft(0.25, 0.17, 0.36, '#fbe8c8', [0, -0.44, -0.04], {}, 0.06); b.box(0.255, 0.05, 0.37, INK, [0, -0.51, -0.04]); } else { b.soft(0.25, 0.28, 0.26, '#f6c945', [0, -0.38, 0], {}, 0.06); b.soft(0.25, 0.14, 0.38, '#f6c945', [0, -0.47, -0.06], {}, 0.06); }
  return b.geo();
}

/** One arm, pivoting at its shoulder. Both reach the weapon in front of the chest. */
function arm(role: Role, left: boolean, accent: string) {
  const b = wearable(role, accent), cloth = CLOTH[role], glove = accent || (role === RAIDER ? '#4b2e55' : '#f6c945');
  const limb = (a: THREE.Vector3, z: THREE.Vector3, r: number) => {
    const d = z.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())), m = a.clone().add(z).multiplyScalar(0.5);
    b.add(new THREE.CapsuleGeometry(r, d.length(), 4, 10), cloth, [m.x, m.y, m.z], { r: [e.x, e.y, e.z] });
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (left) { limb(V(0, 0, 0), V(0.05, -0.17, -0.28), 0.085); limb(V(0.05, -0.17, -0.28), V(0.36, -0.12, -0.62), 0.075); b.ball(0.095, glove, [0.4, -0.13, -0.68]); } else { limb(V(0, 0, 0), V(0.03, -0.2, -0.16), 0.085); limb(V(0.03, -0.2, -0.16), V(-0.16, -0.13, -0.34), 0.075); b.ball(0.095, glove, [-0.19, -0.12, -0.38]); }
  return b.geo();
}

export function makeFighter(role: Role, look: Look, gear: Gear = []): FighterParts {
  const root = new THREE.Group(), accent = LOOK.accent[look[3]], key = `${role}${accent}`;
  const suit = ITEMS[(gear[2] || 0) - 1]?.paint, body = suit ? paintMaterial(suit, CLOTH[role]) : vinyl;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material = body) => new THREE.Mesh(g, m);
  const t = mesh(memo(`t${key}`, () => torso(role, accent))); t.position.y = 0.55;
  const h = mesh(memo(`h${role}${look.slice(0, 3)}`, () => head(role, look)), vinyl); h.position.y = 1.2;
  const lg = memo(`l${key}`, () => leg(role, accent));
  const legL = mesh(lg), legR = mesh(lg); legL.position.set(-0.15, 0.55, 0); legR.position.set(0.15, 0.55, 0);
  const aim = new THREE.Group(); aim.position.y = 1.08;
  const armR = mesh(memo(`r${key}`, () => arm(role, false, accent))), armL = mesh(memo(`a${key}`, () => arm(role, true, accent)));
  armR.position.x = 0.33; armL.position.x = -0.33;
  const gun = new THREE.Group(); gun.position.set(0.11, -0.03, -0.42);
  const mag = new THREE.Group(); mag.visible = false; mag.position.set(0.4, -0.05, -0.68); armL.add(mag);
  aim.add(armR, armL, gun);
  const pack = new THREE.Mesh(boomboxGeo(), vinyl); pack.position.set(0, 0.88, 0.36); pack.scale.setScalar(0.85); pack.visible = false;
  root.add(t, h, legL, legR, aim, pack);
  return { root, torso: t, head: h, aim, armL, mag, legL, legR, gun, pack };
}

/** What the left hand brings to the weapon while reloading. */
export function makeMag(id: string) {
  return new THREE.Mesh(memo(`m${id}`, () => {
    const b = new Build();
    if (id === 'lobber') { b.tube(0.07, 0.07, 0.14, '#a9d86e', [0, 0, 0]); b.tube(0.072, 0.072, 0.03, '#e8553a', [0, 0.085, 0]); }
    else if (id === 'knocker') for (const s of [-1, 0, 1]) { b.tube(0.026, 0.026, 0.1, '#d6453a', [s * 0.06, 0.01, 0], {}, 8); b.tube(0.028, 0.028, 0.03, '#f6c945', [s * 0.06, -0.05, 0], {}, 8); }
    else if (id === 'popcorn') { b.box(0.12, 0.14, 0.12, '#e8553a', [0, 0, 0]); b.box(0.04, 0.142, 0.122, '#ffffff', [0, 0, 0]); for (let k = 0; k < 6; k++) b.ball(0.035, '#fff0b8', [Math.sin(k) * 0.04, 0.09, Math.cos(k * 2) * 0.04], {}, 6); }
    else if (id === 'labeler') b.ring(0.055, 0.035, '#ffffff', [0, 0, 0], { r: [0, Math.PI / 2, 0] });
    else if (id === 'hose') { b.tube(0.06, 0.06, 0.2, '#7fd0ee', [0, 0, 0]); b.tube(0.03, 0.05, 0.05, '#f6c945', [0, 0.12, 0]); }
    else if (id === 'rocket') { b.tube(0.06, 0.06, 0.16, '#ffffff', [0, 0, 0]); b.add(new THREE.ConeGeometry(0.075, 0.12, 12), '#e8553a', [0, 0.14, 0]); }
    else if (id === 'organ') { b.tube(0.05, 0.05, 0.22, '#f4ead0', [0, 0, 0], { r: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) b.tube(0.06, 0.06, 0.02, '#b8792a', [s * 0.11, 0, 0], { r: [0, 0, Math.PI / 2] }); }
    else if (id === 'honker') b.ball(0.09, '#d6453a', [0, 0, 0]);
    else b.soft(0.07, 0.17, 0.1, '#39404f', [0, 0, 0], {}, 0.02).box(0.072, 0.03, 0.102, '#f6c945', [0, 0.05, 0]);
    return b.geo();
  }), vinyl);
}

export const ammoGeo = () => memo('ammo', () => {
  const b = new Build();
  b.soft(0.95, 0.42, 0.62, '#4c8a4f', [0, 0.23, 0], {}, 0.05); b.box(0.97, 0.07, 0.64, '#f4ead0', [0, 0.3, 0]); b.box(0.86, 0.05, 0.53, '#2b3a2d', [0, 0.44, 0]);
  for (let i = 0; i < 6; i++) for (const z of [-0.13, 0.13]) { const x = -0.34 + i * 0.136; b.tube(0.045, 0.045, 0.2, '#f6c945', [x, 0.52, z], {}, 8); b.add(new THREE.ConeGeometry(0.045, 0.09, 8), '#e98a2c', [x, 0.665, z]); }
  for (const s of [-1, 1]) b.box(0.05, 0.06, 0.24, '#2b3a2d', [s * 0.5, 0.26, 0]);
  return b.geo();
});

// --- Weapons: grip at the origin, muzzle towards -Z -----------------------

const gunBuild: Record<string, (b: Build, m: string, t: string) => number> = {
  popper: (b, m, t) => {
    b.soft(0.09, 0.12, 0.34, m, [0, 0.05, -0.1], {}, 0.03); b.pipe(0.05, 0.035, 0.12, t, [0, 0.06, -0.32]); b.ring(0.05, 0.015, INK, [0, 0.06, -0.38]);
    b.soft(0.075, 0.18, 0.1, INK, [0, -0.07, 0.02], { r: [0.2, 0, 0] }, 0.03); b.ball(0.04, t, [0, 0.13, 0.03], {}, 8); return -0.42;
  },
  rattler: (b, m, t) => {
    b.soft(0.12, 0.14, 0.42, m, [0, 0.05, -0.1], {}, 0.05); b.tube(0.13, 0.13, 0.09, t, [0, -0.06, -0.2], { r: [0, 0, Math.PI / 2] }, 18); b.tube(0.05, 0.05, 0.1, INK, [0, -0.06, -0.2], { r: [0, 0, Math.PI / 2] });
    b.pipe(0.035, 0.035, 0.2, INK, [0, 0.07, -0.4]); b.pipe(0.055, 0.045, 0.06, t, [0, 0.07, -0.5]);
    b.soft(0.075, 0.17, 0.1, INK, [0, -0.08, 0.05], { r: [0.2, 0, 0] }, 0.03); b.soft(0.05, 0.1, 0.16, m, [0, 0.03, 0.18], {}, 0.02); return -0.54;
  },
  chugger: (b, m, t) => {
    b.soft(0.11, 0.15, 0.46, m, [0, 0.05, -0.12], {}, 0.04); b.pipe(0.075, 0.075, 0.26, t, [0, 0.06, -0.45]);
    for (let i = 0; i < 3; i++) b.ring(0.078, 0.012, INK, [0, 0.06, -0.37 - i * 0.075]);
    b.pipe(0.035, 0.035, 0.18, INK, [0, 0.06, -0.64]); b.pipe(0.06, 0.04, 0.05, m, [0, 0.06, -0.73]);
    b.soft(0.08, 0.2, 0.12, t, [0, -0.11, -0.18], { r: [-0.25, 0, 0] }, 0.03); b.soft(0.075, 0.17, 0.09, INK, [0, -0.08, 0.05], { r: [0.2, 0, 0] }, 0.03);
    b.soft(0.07, 0.15, 0.24, t, [0, 0.01, 0.22], {}, 0.03); b.tube(0.02, 0.035, 0.09, INK, [0, 0.16, -0.08]); return -0.77;
  },
  knocker: (b, m, t) => {
    b.soft(0.15, 0.14, 0.3, m, [0, 0.04, -0.05], {}, 0.04); for (const s of [-1, 1]) b.pipe(0.05, 0.05, 0.46, t, [s * 0.052, 0.07, -0.4]);
    b.soft(0.17, 0.09, 0.2, '#8a5a33', [0, 0, -0.38], {}, 0.03); b.soft(0.08, 0.14, 0.32, '#8a5a33', [0, -0.03, 0.22], { r: [0.2, 0, 0] }, 0.04);
    b.ring(0.055, 0.016, '#f6c945', [0, 0.05, -0.215]); return -0.64;
  },
  postcard: (b, m, t) => {
    b.soft(0.1, 0.13, 0.5, m, [0, 0.04, -0.12], {}, 0.04); b.pipe(0.032, 0.032, 0.62, INK, [0, 0.06, -0.66]); b.box(0.13, 0.1, 0.09, t, [0, 0.06, -0.98]);
    b.pipe(0.055, 0.045, 0.28, t, [0, 0.19, -0.1]); b.pipe(0.065, 0.065, 0.04, INK, [0, 0.19, -0.25]); b.box(0.03, 0.06, 0.05, INK, [0, 0.13, -0.1]);
    b.soft(0.07, 0.17, 0.3, t, [0, 0, 0.26], {}, 0.03); b.soft(0.07, 0.16, 0.09, INK, [0, -0.08, 0.06], { r: [0.2, 0, 0] }, 0.03);
    b.box(0.012, 0.09, 0.13, '#ffffff', [0.056, 0.05, -0.12]); return -1.04;
  },
  lobber: (b, m, t) => {
    b.pipe(0.13, 0.11, 0.62, m, [0, 0.08, -0.2], 16); b.ring(0.135, 0.025, t, [0, 0.08, -0.51]); b.ring(0.115, 0.02, t, [0, 0.08, 0.1]);
    b.tube(0.1, 0.1, 0.17, '#a9d86e', [0, 0.27, -0.06]); b.tube(0.105, 0.105, 0.04, t, [0, 0.37, -0.06]); b.ball(0.05, '#4f8a2c', [0.02, 0.27, -0.06], { s: [0.7, 1.4, 0.7] });
    b.soft(0.08, 0.17, 0.1, INK, [0, -0.1, 0.03], { r: [0.2, 0, 0] }, 0.03); return -0.56;
  },
  honker: (b, m, t) => {
    b.pipe(0.24, 0.05, 0.36, m, [0, 0.07, -0.42], 20); b.ring(0.24, 0.022, t, [0, 0.07, -0.6]); b.pipe(0.05, 0.05, 0.3, t, [0, 0.07, -0.12]);
    b.ball(0.12, '#d6453a', [0, 0.07, 0.12]); b.soft(0.07, 0.16, 0.09, INK, [0, -0.07, 0.0], { r: [0.2, 0, 0] }, 0.03); b.pipe(0.05, 0.05, 0.02, INK, [0, 0.07, -0.44]); return -0.64;
  },
  popcorn: (b, m, t) => {
    b.box(0.19, 0.2, 0.26, t, [0, 0.16, -0.1]); for (const s of [-1, 0, 1]) b.box(0.03, 0.202, 0.262, m, [s * 0.065, 0.16, -0.1]);
    for (let i = 0; i < 11; i++) b.ball(0.045, '#fff0b8', [Math.sin(i * 2.4) * 0.065, 0.28 + (i % 3) * 0.02, -0.1 + Math.cos(i * 2.4) * 0.09], {}, 7);
    b.soft(0.12, 0.1, 0.4, m, [0, 0.02, -0.12], {}, 0.03); b.pipe(0.07, 0.045, 0.34, t, [0, 0.06, -0.4]); b.ring(0.07, 0.016, m, [0, 0.06, -0.57]);
    b.soft(0.075, 0.17, 0.09, INK, [0, -0.09, 0.05], { r: [0.2, 0, 0] }, 0.03); b.tube(0.02, 0.02, 0.12, INK, [0.14, 0.12, 0], { r: [0, 0, 1.57] }); b.ball(0.035, m, [0.21, 0.12, 0], {}, 8); return -0.6;
  },
  woofer: (b, m, t) => {
    b.soft(0.3, 0.3, 0.26, m, [0, 0.08, -0.36], {}, 0.04); b.pipe(0.13, 0.13, 0.04, INK, [0, 0.08, -0.5], 20); b.pipe(0.095, 0.095, 0.05, t, [0, 0.08, -0.51], 18); b.ball(0.045, '#f4ead0', [0, 0.08, -0.535], {}, 8);
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.ball(0.018, '#f6c945', [x * 0.12, 0.08 + y * 0.12, -0.49], {}, 6);
    b.soft(0.1, 0.12, 0.34, INK, [0, 0.04, -0.08], {}, 0.03); b.soft(0.07, 0.14, 0.22, m, [0, 0, 0.18], {}, 0.03); b.soft(0.075, 0.17, 0.09, INK, [0, -0.09, 0.04], { r: [0.2, 0, 0] }, 0.03); b.box(0.04, 0.05, 0.2, t, [0, 0.26, -0.36]); return -0.56;
  },
  labeler: (b, m, t) => {
    b.soft(0.1, 0.13, 0.34, m, [0, 0.05, -0.12], {}, 0.04); b.tube(0.12, 0.12, 0.08, '#ffffff', [0, 0.18, -0.06], { r: [0, 0, Math.PI / 2] }, 20); b.tube(0.05, 0.05, 0.09, t, [0, 0.18, -0.06], { r: [0, 0, Math.PI / 2] });
    b.box(0.08, 0.05, 0.12, INK, [0, 0.05, -0.33]); b.box(0.075, 0.01, 0.1, '#ffffff', [0, 0.02, -0.42], { r: [0.35, 0, 0] }); b.box(0.05, 0.012, 0.03, '#e8553a', [0, 0.028, -0.42], { r: [0.35, 0, 0] });
    b.soft(0.075, 0.18, 0.09, t, [0, -0.08, 0.04], { r: [0.2, 0, 0] }, 0.03); return -0.44;
  },
  hose: (b, m, t) => {
    b.tube(0.1, 0.1, 0.3, m, [0, 0.12, 0.05], { r: [Math.PI / 2, 0, 0] }, 16); b.ball(0.1, m, [0, 0.12, 0.2]); b.ball(0.1, m, [0, 0.12, -0.1]); b.box(0.21, 0.04, 0.06, t, [0, 0.12, 0.05]);
    b.pipe(0.04, 0.04, 0.4, INK, [0, 0.07, -0.3]); b.pipe(0.075, 0.045, 0.1, t, [0, 0.07, -0.54]); for (let i = 0; i < 3; i++) b.ring(0.05, 0.014, t, [0, 0.07, -0.24 - i * 0.08]);
    b.soft(0.075, 0.17, 0.09, INK, [0, -0.06, 0.03], { r: [0.2, 0, 0] }, 0.03); b.tube(0.035, 0.035, 0.03, '#ffffff', [0, 0.235, 0.05]); return -0.6;
  },
  washer: (b, m, t) => {
    b.soft(0.14, 0.2, 0.4, m, [0, 0.05, -0.02], {}, 0.05); b.tube(0.075, 0.075, 0.26, t, [0, 0.2, 0.02], { r: [Math.PI / 2, 0, 0] }, 16); b.box(0.16, 0.03, 0.3, INK, [0, 0.12, -0.02]);
    b.tube(0.045, 0.045, 0.03, '#ffffff', [0.085, 0.07, -0.06], { r: [0, 0, Math.PI / 2] }, 14); b.box(0.02, 0.035, 0.008, '#e8553a', [0.1, 0.08, -0.06]);
    b.pipe(0.03, 0.03, 0.56, INK, [0, 0.07, -0.5]); b.pipe(0.052, 0.052, 0.18, m, [0, 0.07, -0.42]); b.pipe(0.075, 0.035, 0.09, t, [0, 0.07, -0.82]); for (const s of [-1, 1]) b.box(0.03, 0.03, 0.08, t, [s * 0.05, 0.07, -0.76]);
    b.soft(0.075, 0.17, 0.09, INK, [0, -0.1, 0.06], { r: [0.2, 0, 0] }, 0.03); b.soft(0.07, 0.13, 0.2, t, [0, 0.02, 0.28], {}, 0.03); return -0.87;
  },
  organ: (b, m, t) => {
    b.soft(0.32, 0.26, 0.38, m, [0, 0.05, -0.1], {}, 0.04); b.box(0.33, 0.035, 0.39, t, [0, 0.12, -0.1]); b.box(0.33, 0.035, 0.39, t, [0, -0.03, -0.1]);
    for (let i = 0; i < 5; i++) { const x = -0.112 + i * 0.056, h = 0.34 + (2 - Math.abs(i - 2)) * 0.08; b.pipe(0.026, 0.026, h, t, [x, 0.06, -0.26 - h / 2], 10); b.ring(0.028, 0.008, INK, [x, 0.06, -0.26 - h]); }
    for (let i = 0; i < 3; i++) b.tube(0.022, 0.022, 0.12 + (i % 2) * 0.05, t, [-0.09 + i * 0.09, 0.24, -0.06], {}, 10);
    b.tube(0.016, 0.016, 0.14, INK, [0.22, 0.05, 0], { r: [0, 0, Math.PI / 2] }); b.box(0.02, 0.15, 0.03, INK, [0.29, 0.11, 0]); b.ball(0.035, '#e8553a', [0.32, 0.18, 0], {}, 8);
    b.soft(0.075, 0.17, 0.09, INK, [0, -0.13, 0.05], { r: [0.2, 0, 0] }, 0.03); return -0.78;
  },
  rocket: (b, m, t) => {
    b.pipe(0.115, 0.115, 0.74, m, [0, 0.12, -0.18], 18); for (const z of [0.16, -0.12, -0.54]) b.ring(0.118, 0.022, t, [0, 0.12, z]);
    b.tube(0.075, 0.075, 0.2, '#ffffff', [0, 0.12, -0.52], { r: [Math.PI / 2, 0, 0] }, 14); b.add(new THREE.ConeGeometry(0.09, 0.17, 14), '#e8553a', [0, 0.12, -0.69], { r: [-Math.PI / 2, 0, 0] });
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.78; b.box(0.02, 0.13, 0.15, t, [Math.sin(a) * 0.15, 0.12 + Math.cos(a) * 0.15, 0.12], { r: [0, 0, -a] }); }
    b.box(0.03, 0.09, 0.03, INK, [0.1, 0.27, -0.2]); b.ring(0.04, 0.01, INK, [0.1, 0.33, -0.2]); b.soft(0.075, 0.17, 0.09, INK, [0, -0.07, 0.0], { r: [0.2, 0, 0] }, 0.03); b.soft(0.06, 0.13, 0.07, INK, [0, -0.05, -0.3], {}, 0.02); return -0.8;
  },
};
const PAINT: Record<string, [string, string]> = {
  popper: ['#f4ead0', '#e8553a'], rattler: ['#5b4b9a', '#f6c945'], chugger: ['#2f7fb8', '#f4ead0'], knocker: ['#b8432f', '#39404f'],
  postcard: ['#3c8f63', '#e8553a'], lobber: ['#e98a2c', '#39404f'], honker: ['#f6c945', '#b8792a'], popcorn: ['#e8553a', '#ffffff'], woofer: ['#7b3fa0', '#ff7a59'], labeler: ['#1b8a84', '#f6c945'], hose: ['#58b6d8', '#f6c945'],
  washer: ['#f6c945', '#2b3a6b'], organ: ['#8c2f39', '#f2c14e'], rocket: ['#2b3a6b', '#ff7a59'],
};
const GOLD: Paint = { p: 'solid', c: ['#ffc928', '#fff2b0', '#ffc928'] };
/** Skin number for the golden weapon a card or crate can give. It always shows, so others are warned. */
export const GOLDEN = -1;
/** `skin` is an item number + 1, 0 for the plain weapon, or GOLDEN. */
export function makeGun(id: string, skin = 0): { mesh: THREE.Mesh; muzzle: number } {
  const g = memo(`g${id}`, () => { const b = new Build(); b.main = '#fffffe'; b.trims = ['#fffffd']; const z = gunBuild[id](b, b.main, b.trims[0]); const geo = b.geo(); geo.userData.muzzle = z; return geo; });
  const [m, t] = PAINT[id], paint = skin === GOLDEN ? GOLD : ITEMS[skin - 1]?.paint ?? { p: 'solid', c: [m, t, m] };
  return { mesh: new THREE.Mesh(g, paintMaterial(paint as Paint)), muzzle: g.userData.muzzle };
}

/** Case for skins: a chunky box with a band and a lock. */
export const caseGeo = (a: string, c: string) => memo(`case${a}`, () => {
  const b = new Build();
  b.soft(1.1, 0.52, 0.72, a, [0, 0.28, 0], {}, 0.07); b.soft(1.14, 0.24, 0.76, a, [0, 0.66, 0], {}, 0.09); b.box(1.12, 0.05, 0.74, INK, [0, 0.54, 0]);
  for (const s of [-1, 1]) { b.box(0.13, 0.82, 0.8, c, [s * 0.34, 0.39, 0]); for (const y of [0.16, 0.66]) b.ball(0.028, INK, [s * 0.34, y, -0.41], {}, 6); }
  b.soft(0.26, 0.26, 0.08, c, [0, 0.53, -0.38], {}, 0.04); b.tube(0.045, 0.045, 0.03, INK, [0, 0.55, -0.42], { r: [Math.PI / 2, 0, 0] }, 12); b.box(0.028, 0.08, 0.03, INK, [0, 0.5, -0.42]);
  return b.geo();
});

export const boomboxGeo = () => memo('boombox', () => {
  const b = new Build();
  b.soft(0.74, 0.4, 0.22, '#7b3fa0', [0, 0.2, 0], {}, 0.05); b.box(0.64, 0.07, 0.02, '#f6c945', [0, 0.33, -0.115]);
  for (const s of [-1, 1]) {
    b.tube(0.125, 0.125, 0.04, INK, [s * 0.22, 0.16, -0.115], { r: [Math.PI / 2, 0, 0] }, 18); b.tube(0.085, 0.085, 0.05, '#ff7a59', [s * 0.22, 0.16, -0.12], { r: [Math.PI / 2, 0, 0] }, 16);
    b.ball(0.035, '#f4ead0', [s * 0.22, 0.16, -0.145], {}, 8); b.box(0.04, 0.12, 0.04, INK, [s * 0.28, 0.45, 0]);
  }
  b.box(0.6, 0.045, 0.05, INK, [0, 0.51, 0]); b.box(0.14, 0.12, 0.03, '#bfeee2', [0, 0.15, -0.11]);
  b.tube(0.01, 0.01, 0.42, '#d5d5d5', [0.3, 0.58, 0.06], { r: [0, 0, -0.5] }, 6); b.ball(0.022, '#e8553a', [0.4, 0.76, 0.06], {}, 6);
  return b.geo();
});

export const jarGeo = () => memo('jar', () => {
  const b = new Build();
  b.tube(0.13, 0.13, 0.24, '#b4e07a', [0, 0, 0]); b.tube(0.115, 0.115, 0.06, '#e8553a', [0, 0.15, 0]); b.box(0.02, 0.13, 0.17, '#f4ead0', [0.125, 0, 0]);
  return b.geo();
});

/** Grenades by kind: pickle jar, flour bag, glitter ball, hot sauce. */
export const nadeGeo = (kind: number) => (kind === 0 ? jarGeo() : memo(`nade${kind}`, () => {
  const b = new Build();
  if (kind === 1) { b.soft(0.26, 0.28, 0.2, '#f4ead0', [0, 0, 0], {}, 0.08); b.soft(0.2, 0.08, 0.12, '#e3d3ac', [0, 0.17, 0], {}, 0.03); b.box(0.14, 0.12, 0.21, '#2f7fb8', [0, -0.01, 0]); }
  if (kind === 2) { b.ball(0.15, '#dfe6f2', [0, 0, 0], {}, 12); for (let n = 0; n < 18; n++) { const y = 1 - (n / 17) * 2, r = Math.sqrt(1 - y * y), a = n * 2.4; b.box(0.055, 0.055, 0.055, ['#ff6f91', '#f6c945', '#6fd0ff', '#ffffff'][n % 4], [Math.cos(a) * r * 0.14, y * 0.14, Math.sin(a) * r * 0.14], { r: [a, n, 0] }); } b.tube(0.03, 0.03, 0.07, '#f6c945', [0, 0.17, 0], {}, 8); }
  if (kind === 3) { b.tube(0.09, 0.1, 0.24, '#d8321c', [0, -0.03, 0]); b.tube(0.035, 0.08, 0.1, '#d8321c', [0, 0.13, 0]); b.tube(0.045, 0.045, 0.07, '#2f8a3a', [0, 0.21, 0]); b.box(0.02, 0.1, 0.12, '#ffe27a', [0.095, -0.03, 0]); }
  return b.geo();
}));

export const crateGeo = () => memo('mystery', () => {
  const b = new Build();
  b.soft(0.8, 0.8, 0.8, '#7b3fa0', [0, 0.45, 0], {}, 0.08);
  for (const s of [-1, 1]) { b.box(0.84, 0.09, 0.84, '#f6c945', [0, 0.45 + s * 0.33, 0]); }
  // A die-like pip pattern on each side instead of a letter
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; for (const [u, v] of [[0, 0], [-0.19, 0.17], [0.19, 0.17], [-0.19, -0.17], [0.19, -0.17]]) b.ball(0.06, '#ffffff', [Math.sin(a) * 0.4 + Math.cos(a) * u, 0.45 + v, Math.cos(a) * 0.4 - Math.sin(a) * u], { s: [1, 1, 1] }, 8); }
  return b.geo();
});
