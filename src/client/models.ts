// Every model in the game, built from primitives. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { RAIDER, type Role } from '../sim/config.ts';
import { Build } from './build.ts';

export const vinyl = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x333333 });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

const INK = '#22242e';
const SKIN = ['#f2c09a', '#c98a5e', '#8b5a3c', '#e6aa7c'];
const cache = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };

export interface FighterParts { root: THREE.Group; torso: THREE.Mesh; head: THREE.Mesh; aim: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh; gun: THREE.Group; pack: THREE.Mesh }

function raiderHead(v: number) {
  const b = new Build(), skin = SKIN[v % 4], hood = '#e8553a';
  b.soft(0.5, 0.48, 0.46, skin, [0, 0.24, 0], {}, 0.16);
  // Hood with a floppy point
  b.ball(0.34, hood, [0, 0.3, 0.06], { s: [1, 1, 0.92] });
  b.tube(0.02, 0.2, 0.36, hood, [0, 0.6, 0.2], { r: [0.95, 0, 0] });
  b.ball(0.06, '#f6c945', [0, 0.72, 0.36]);
  b.soft(0.44, 0.34, 0.12, skin, [0, 0.25, -0.22], {}, 0.06);
  // Goggles
  b.box(0.52, 0.07, 0.04, INK, [0, 0.31, -0.25]);
  for (const s of [-1, 1]) { b.tube(0.105, 0.105, 0.08, '#f6c945', [s * 0.12, 0.31, -0.29], { r: [Math.PI / 2, 0, 0] }); b.tube(0.078, 0.078, 0.02, '#3b2f5c', [s * 0.12, 0.31, -0.336], { r: [Math.PI / 2, 0, 0] }); b.ball(0.022, '#ffffff', [s * 0.12 + 0.025, 0.34, -0.345], {}, 6); }
  // Checked bandana
  const cloth = ['#fbe8c8', '#ffffff', '#ffd9a0', '#d7f0e6'][v % 4];
  b.soft(0.47, 0.17, 0.12, cloth, [0, 0.12, -0.235], {}, 0.05);
  b.add(new THREE.ConeGeometry(0.17, 0.2, 4), cloth, [0, 0.0, -0.24], { r: [Math.PI, Math.PI / 4, 0], s: [1, 1, 0.5] });
  for (let i = 0; i < 4; i++) b.box(0.045, 0.045, 0.01, hood, [-0.15 + i * 0.1, 0.1 + (i % 2) * 0.05, -0.299]);
  return b.geo();
}

function wardenHead(v: number) {
  const b = new Build(), skin = SKIN[(v + 1) % 4], hair = ['#4a2c1a', '#d9d4c8', '#1f1a1c', '#b5552a'][v % 4];
  b.soft(0.52, 0.5, 0.48, skin, [0, 0.25, 0], {}, 0.16);
  b.ball(0.075, skin, [0, 0.2, -0.27]);
  for (const s of [-1, 1]) {
    b.ball(0.05, '#ffffff', [s * 0.12, 0.3, -0.225], {}, 10); b.ball(0.028, INK, [s * 0.115, 0.3, -0.262], {}, 8);
    b.box(0.13, 0.035, 0.04, hair, [s * 0.12, 0.385, -0.235], { r: [0, 0, s * -0.18] });
    b.ball(0.07, skin, [s * 0.27, 0.24, 0]);
    // Handlebar moustache
    b.soft(0.17, 0.065, 0.07, hair, [s * 0.085, 0.125, -0.26], { r: [0, 0, s * 0.22] }, 0.03);
    b.ball(0.035, hair, [s * 0.18, 0.165, -0.25], {}, 8);
  }
  // Wide rain hat
  b.tube(0.44, 0.47, 0.045, '#17736f', [0, 0.45, 0.02], {}, 20);
  b.tube(0.24, 0.3, 0.22, '#1b8a84', [0, 0.56, 0.02], {}, 18);
  b.tube(0.302, 0.302, 0.06, '#f4ead0', [0, 0.49, 0.02], {}, 18);
  b.ball(0.24, '#1b8a84', [0, 0.66, 0.02], { s: [1, 0.35, 1] });
  b.ball(0.055, '#f6c945', [0, 0.53, -0.28], {}, 8);
  return b.geo();
}

function torso(role: Role) {
  const b = new Build();
  if (role === RAIDER) {
    b.soft(0.56, 0.62, 0.4, '#e8553a', [0, 0.31, 0], {}, 0.12);
    b.soft(0.4, 0.17, 0.06, '#c63f2a', [0, 0.18, -0.19], {}, 0.03);
    b.box(0.58, 0.075, 0.42, '#4b2e55', [0, 0.02, 0]); b.box(0.1, 0.09, 0.03, '#f6c945', [0, 0.02, -0.215]);
    b.box(0.03, 0.18, 0.02, '#fbe8c8', [-0.07, 0.48, -0.2]); b.box(0.03, 0.13, 0.02, '#fbe8c8', [0.07, 0.5, -0.2]);
  } else {
    b.soft(0.6, 0.62, 0.42, '#1b8a84', [0, 0.31, 0], {}, 0.12);
    // Factory apron and badge
    b.soft(0.42, 0.5, 0.05, '#f4ead0', [0, 0.23, -0.2], {}, 0.02);
    b.soft(0.24, 0.13, 0.03, '#dccfa8', [0, 0.12, -0.235], {}, 0.01);
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 6), '#f6c945', [-0.12, 0.4, -0.235], { r: [Math.PI / 2, 0, 0] });
    b.box(0.62, 0.07, 0.44, '#14304a', [0, 0.02, 0]);
  }
  return b.geo();
}

function leg(role: Role) {
  const b = new Build(), r = role === RAIDER;
  b.soft(0.23, 0.36, 0.25, r ? '#4b2e55' : '#14304a', [0, -0.17, 0], {}, 0.07);
  if (r) { b.soft(0.25, 0.17, 0.36, '#fbe8c8', [0, -0.44, -0.04], {}, 0.06); b.box(0.255, 0.05, 0.37, INK, [0, -0.51, -0.04]); } else { b.soft(0.25, 0.28, 0.26, '#f6c945', [0, -0.38, 0], {}, 0.06); b.soft(0.25, 0.14, 0.38, '#f6c945', [0, -0.47, -0.06], {}, 0.06); }
  return b.geo();
}

function arms(role: Role, v: number) {
  // Both arms reach forward to hold a weapon at (0.1, -0.05, -0.5).
  const b = new Build(), cloth = role === RAIDER ? '#e8553a' : '#1b8a84', glove = role === RAIDER ? '#4b2e55' : '#f6c945';
  const limb = (a: THREE.Vector3, z: THREE.Vector3, r: number, c: string) => {
    const d = z.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q), m = a.clone().add(z).multiplyScalar(0.5);
    b.add(new THREE.CapsuleGeometry(r, d.length(), 4, 10), c, [m.x, m.y, m.z], { r: [e.x, e.y, e.z] });
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  limb(V(0.33, 0, 0), V(0.36, -0.2, -0.16), 0.085, cloth); limb(V(0.36, -0.2, -0.16), V(0.17, -0.13, -0.34), 0.075, cloth);
  limb(V(-0.33, 0, 0), V(-0.28, -0.17, -0.28), 0.085, cloth); limb(V(-0.28, -0.17, -0.28), V(0.03, -0.12, -0.62), 0.075, cloth);
  b.ball(0.095, glove, [0.14, -0.12, -0.38]); b.ball(0.095, glove, [0.07, -0.13, -0.68]);
  if (v % 2) b.ring(0.085, 0.025, '#f4ead0', [0.26, -0.17, -0.25], { r: [0, 0.8, 0] });
  return b.geo();
}

export function makeFighter(role: Role, v: number): FighterParts {
  const root = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry) => new THREE.Mesh(g, vinyl);
  const t = mesh(memo(`t${role}`, () => torso(role))); t.position.y = 0.55;
  const h = mesh(memo(`h${role}${v % 4}`, () => (role === RAIDER ? raiderHead(v) : wardenHead(v)))); h.position.y = 1.2;
  const lg = memo(`l${role}`, () => leg(role));
  const legL = mesh(lg), legR = mesh(lg); legL.position.set(-0.15, 0.55, 0); legR.position.set(0.15, 0.55, 0);
  const aim = new THREE.Group(); aim.position.y = 1.08;
  aim.add(mesh(memo(`a${role}${v % 2}`, () => arms(role, v))));
  const gun = new THREE.Group(); gun.position.set(0.11, -0.03, -0.42); aim.add(gun);
  const pack = new THREE.Mesh(boomboxGeo(), vinyl); pack.position.set(0, 0.88, 0.36); pack.scale.setScalar(0.85); pack.visible = false;
  root.add(t, h, legL, legR, aim, pack);
  return { root, torso: t, head: h, aim, legL, legR, gun, pack };
}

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
};
const PAINT: Record<string, [string, string]> = {
  popper: ['#f4ead0', '#e8553a'], rattler: ['#5b4b9a', '#f6c945'], chugger: ['#2f7fb8', '#f4ead0'], knocker: ['#b8432f', '#39404f'],
  postcard: ['#3c8f63', '#e8553a'], lobber: ['#e98a2c', '#39404f'], honker: ['#f6c945', '#b8792a'],
};
export function makeGun(id: string, gold = false): { mesh: THREE.Mesh; muzzle: number } {
  let muzzle = -0.5;
  const g = memo(`g${id}${gold}`, () => { const b = new Build(), [m, t] = PAINT[id]; const z = gunBuild[id](b, gold ? '#ffc928' : m, gold ? '#fff2b0' : t); const geo = b.geo(); geo.userData.muzzle = z; return geo; });
  muzzle = g.userData.muzzle;
  return { mesh: new THREE.Mesh(g, vinyl), muzzle };
}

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

export const crateGeo = () => memo('mystery', () => {
  const b = new Build();
  b.soft(0.8, 0.8, 0.8, '#7b3fa0', [0, 0.45, 0], {}, 0.08);
  for (const s of [-1, 1]) { b.box(0.84, 0.09, 0.84, '#f6c945', [0, 0.45 + s * 0.33, 0]); }
  // A die-like pip pattern on each side instead of a letter
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; for (const [u, v] of [[0, 0], [-0.19, 0.17], [0.19, 0.17], [-0.19, -0.17], [0.19, -0.17]]) b.ball(0.06, '#ffffff', [Math.sin(a) * 0.4 + Math.cos(a) * u, 0.45 + v, Math.cos(a) * 0.4 - Math.sin(a) * u], { s: [1, 1, 1] }, 8); }
  return b.geo();
});
