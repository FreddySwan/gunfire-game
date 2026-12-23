// Scenery for every map: walls, floor, props and sky, merged into few meshes.
import * as THREE from 'three';
import { CELL, WALL, type GameMap } from '../sim/map.ts';
import { Build } from './build.ts';

const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
type Pen = CanvasRenderingContext2D;
/** Bumps from a drawing: white stands out, black lies deep. */
function bumps(size: number, draw: (g: Pen, s: number) => void, depth: number) {
  const t = canvasTex(size, (g, s) => {
    draw(g, s); const src = g.getImageData(0, 0, s, s).data, out = g.createImageData(s, s), at = (x: number, y: number) => src[(((y + s) % s) * s + ((x + s) % s)) * 4];
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * depth, dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * depth, l = Math.hypot(dx, dy, 1), k = (y * s + x) * 4;
      out.data[k] = (dx / l) * 127 + 128; out.data[k + 1] = (dy / l) * 127 + 128; out.data[k + 2] = (1 / l) * 127 + 128; out.data[k + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace; return t;
}
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
/** One block of a wall: x, y, width, height and a random number. Four metres of wall repeat. */
function blocks(kind: Theme['kind'], s: number, each: (x: number, y: number, w: number, h: number, r: number) => void) {
  const u = s / 16;
  if (kind === 'fair') { for (let x = 0; x < 16; x++) { const cut = 3 + Math.floor(rnd(x + 3) * 10); each(x * u, 0, u, cut * u, rnd(x)); each(x * u, cut * u, u, (16 - cut) * u, rnd(x + 40)); } return; }
  if (kind === 'snow') { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) each(x * u * 4, y * u * 4, u * 4, u * 4, rnd(y * 4 + x)); return; }
  for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) each((x * 2 + (y % 2)) * u, y * u, u * 2, u, rnd(y * 13 + ((x + 8) % 8)));
}
const wallTex = (kind: Theme['kind']) => canvasTex(512, (g, s) => {
  g.fillStyle = grey(kind === 'works' ? 178 : 150); g.fillRect(0, 0, s, s);
  blocks(kind, s, (x, y, w, h, r) => {
    g.fillStyle = grey(222 + r * 30); g.fillRect(x + 2, y + 2, w - 4, h - 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 2, y + 2, w - 4, 2); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 2, y + h - 4, w - 4, 2);
    if (kind === 'fair') { g.fillStyle = 'rgba(70,40,30,.10)'; for (let k = 0; k < 4; k++) g.fillRect(x + 5 + rnd(k + r * 90) * (w - 10), y + 4, 1.5, h - 8); }
    if (kind === 'snow') { g.fillStyle = 'rgba(40,60,90,.35)'; for (const [q, v] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.beginPath(); g.arc(x + q, y + v, 3, 0, 7); g.fill(); } }
    if (kind === 'works' && r > 0.86) { g.fillStyle = 'rgba(90,50,40,.2)'; g.fillRect(x + 2, y + 2, w - 4, h - 4); }
  });
  // Stains, streaks below the edge and small chips
  for (let k = 0; k < 26; k++) { const x = rnd(k) * s, y = rnd(k + 60) * s, r = 18 + rnd(k + 7) * 46, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, k % 3 ? 'rgba(60,45,50,.10)' : 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(60,45,50,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 14; k++) { const x = rnd(k + 20) * s, l = 50 + rnd(k + 90) * 150, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(50,40,45,.16)'); q.addColorStop(1, 'rgba(50,40,45,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + rnd(k) * 9, l); }
  g.fillStyle = 'rgba(40,30,34,.22)'; for (let k = 0; k < 50; k++) g.fillRect(rnd(k + 200) * s, rnd(k + 300) * s, 2 + rnd(k) * 6, 1 + rnd(k + 9) * 3);
});
const wallBump = (kind: Theme['kind']) => bumps(512, (g, s) => {
  g.fillStyle = grey(60); g.fillRect(0, 0, s, s); blocks(kind, s, (x, y, w, h, r) => { g.fillStyle = grey(150 + r * 60); g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, kind === 'works' ? 4 : 2); g.fill(); }); for (let k = 0; k < 900; k++) { g.fillStyle = grey(rnd(k + 5) * 255, 0.16); g.fillRect(rnd(k) * s, rnd(k + 0.5) * s, 2 + rnd(k + 2) * 4, 2 + rnd(k + 3) * 3); }
}, 1.6);
const floorTex = (t: Theme) => canvasTex(512, (g, s) => {
  g.fillStyle = t.grout; g.fillRect(0, 0, s, s);
  const [h, sat, l] = t.tile, u = s / 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = rnd(y * 4 + x + 40), a = x * u, b = y * u; g.fillStyle = `hsl(${h + v * 6} ${sat + v * 10}% ${l + v * 9}%)`; g.beginPath();
    if (t.planks) g.rect(a + 2, b + 2, u - 4, u - 4); else g.roundRect(a + 4, b + 4, u - 8, u - 8, 14);
    g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a + 14, b + 6); g.lineTo(a + u - 14, b + 6); g.moveTo(a + 6, b + 14); g.lineTo(a + 6, b + u - 14); g.stroke(); g.strokeStyle = 'rgba(40,25,45,.16)'; g.beginPath(); g.moveTo(a + 14, b + u - 6); g.lineTo(a + u - 14, b + u - 6); g.moveTo(a + u - 6, b + 14); g.lineTo(a + u - 6, b + u - 14); g.stroke();
    if (t.planks) for (let n = 1; n < 4; n++) { g.fillStyle = 'rgba(40,20,50,.26)'; if ((x + y) % 2) g.fillRect(a + 2, b + (u * n) / 4, u - 4, 2.5); else g.fillRect(a + (u * n) / 4, b + 2, 2.5, u - 4); }
    // A crack through some tiles
    if (!t.planks && v > 0.66) { g.strokeStyle = 'rgba(50,35,45,.32)'; g.lineWidth = 1.8; g.beginPath(); let px = a + 10 + v * 30, py = b + 6; g.moveTo(px, py); for (let n = 0; n < 5; n++) { px += 6 + rnd(n + v * 99) * 18; py += 20; g.lineTo(px, py); } g.stroke(); }
  }
  for (let i = 0; i < 700; i++) { g.fillStyle = i % 2 ? 'rgba(50,30,55,.10)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(rnd(i) * s, rnd(i + 0.5) * s, 0.8 + rnd(i + 9) * 2.6, 0, 7); g.fill(); }
});
const floorBump = (t: Theme) => bumps(512, (g, s) => {
  g.fillStyle = grey(70); g.fillRect(0, 0, s, s); const u = s / 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = grey(165 + rnd(y * 4 + x) * 50); g.beginPath(); g.roundRect(x * u + 4, y * u + 4, u - 8, u - 8, t.planks ? 2 : 14); g.fill(); if (t.planks) for (let n = 1; n < 4; n++) { g.fillStyle = grey(80); if ((x + y) % 2) g.fillRect(x * u + 4, y * u + (u * n) / 4, u - 8, 3); else g.fillRect(x * u + (u * n) / 4, y * u + 4, 3, u - 8); } }
  for (let k = 0; k < 1100; k++) { g.fillStyle = grey(rnd(k + 5) * 255, 0.14); g.fillRect(rnd(k) * s, rnd(k + 0.5) * s, 2 + rnd(k + 2) * 4, 2 + rnd(k + 3) * 4); }
}, 1.1);

/** Soft darkness where the floor meets walls, props and steps, plus large faint stains so the tiles do not look repeated. */
function shade(map: GameMap) {
  const n = 8, W = map.w * n, H = map.h * n, base = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) base[y * W + x] = map.heights[Math.floor(y / n) * map.w + Math.floor(x / n)];
  const dark = new Float32Array(W * H), R = 5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = map.floor[Math.floor(y / n) * map.w + Math.floor(x / n)]; let a = 0, all = 0;
    for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { const d = Math.hypot(i, j); if (d > R) continue; const w = 1 - d / (R + 1), X = x + i, Y = y + j, up = X < 0 || Y < 0 || X >= W || Y >= H ? WALL : base[Y * W + X]; all += w; a += w * Math.min(1, Math.max(0, up - h - 0.12) / 1.1); }
    dark[y * W + x] = a / all;
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, img = g.createImageData(W, H);
  for (let k = 0; k < W * H; k++) { const x = k % W, y = Math.floor(k / W), blot = 0.5 + 0.5 * Math.sin(x * 0.055 + 3 * Math.sin(y * 0.021)) * Math.sin(y * 0.047 + 2 * Math.sin(x * 0.034)); img.data[k * 4] = 34; img.data[k * 4 + 1] = 22; img.data[k * 4 + 2] = 48; img.data[k * 4 + 3] = Math.min(150, dark[k] * 235 + blot * 20); }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

type V3 = [number, number, number];
export interface Theme {
  wall: (i: number, j: number) => string; trim: string; roofs: string[]; grout: string; tile: V3; planks?: boolean;
  sky: [V3, V3, V3]; hemi: [string, string, number]; sun: [string, number]; fog: string; around: string; clouds: string;
  /** Shapes of crates, barrels and tanks. */
  kind: 'works' | 'fair' | 'snow';
  scenery: (b: Build, solid: (i: number, j: number) => boolean, map: GameMap) => void;
}

/** Striped awning made of slats. */
function awning(b: Build, x: number, z: number, len: number, along: 'x' | 'z', out: number, c: string, c2 = '#fff6de') {
  const n = Math.round(len / 0.5);
  for (let k = 0; k < n; k++) {
    const o = (k + 0.5) * 0.5 - len / 2, cc = k % 2 ? c2 : c;
    if (along === 'x') b.box(0.5, 0.07, 1.3, cc, [x + o, 2.95, z + out * 0.6], { r: [out * 0.35, 0, 0] }); else b.box(1.3, 0.07, 0.5, cc, [x + out * 0.6, 2.95, z + o], { r: [0, 0, -out * 0.35] });
  }
}
const at = (i: number, j: number): [number, number] => [(i + 0.5) * CELL, (j + 0.5) * CELL];

/** Building tops picked at random but always the same: x, z and a number from 0 to 1. */
function tops(map: GameMap, share: number, salt: number) {
  const out: V3[] = [];
  for (let j = 1; j < map.h - 1; j++) for (let i = 1; i < map.w - 1; i++) {
    if (map.heights[j * map.w + i] !== WALL || rnd(i * 13 + j * 7 + salt) > share) continue;
    const [x, z] = at(i, j); out.push([x, z, rnd(i * 5 + j * 3 + salt)]);
  }
  return out;
}
const pine = (b: Build, x: number, y: number, z: number, k: number) => { b.tube(0.16 * k, 0.2 * k, 0.8 * k, '#7a5236', [x, y + 0.4 * k, z], {}, 7); for (let n = 0; n < 3; n++) { b.add(new THREE.ConeGeometry((1.25 - n * 0.3) * k, 1.4 * k, 9), '#2f7a5a', [x, y + (1.3 + n * 0.85) * k, z]); b.add(new THREE.ConeGeometry((0.72 - n * 0.18) * k, 0.8 * k, 9), '#ffffff', [x, y + (1.64 + n * 0.85) * k, z]); } };
function mountains(b: Build, W: number, H: number, rock: string) {
  for (let n = 0; n < 11; n++) { const a = (n / 11) * 6.28 + 0.3, r = 125 + rnd(n) * 40, h = 38 + rnd(n + 4) * 34, x = W + Math.cos(a) * r, z = H + Math.sin(a) * r; b.add(new THREE.ConeGeometry(h * 0.9, h, 7), rock, [x, h / 2 - 3, z], { r: [0, n, 0] }); b.add(new THREE.ConeGeometry(h * 0.42, h * 0.46, 7), '#ffffff', [x, h * 0.775 - 3 + 0.4, z], { r: [0, n, 0] }); }
}
/** Lamps on a string between two walls. */
function bulbs(b: Build, x0: number, z0: number, x1: number, z1: number, colors: string[]) {
  const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3);
  for (let k = 0; k <= n; k++) { const t = k / n, y = 5.4 - Math.sin(t * Math.PI) * 1.1; b.ball(0.2, colors[k % colors.length], [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], { s: [1, 1.25, 1] }, 7); }
  b.box(Math.abs(x1 - x0) || 0.04, 0.03, Math.abs(z1 - z0) || 0.04, '#39404f', [(x0 + x1) / 2, 5.1, (z0 + z1) / 2]);
}

const THEMES: Record<string, Theme> = {
  harbour: {
    kind: 'works',
    wall: (i, j) => (i < 17 ? (j < 24 ? '#e9c46a' : '#d98f6a') : i > 26 ? (j < 17 ? '#7fb4c9' : '#e6d3b1') : j < 11 ? '#9cc5a1' : '#efe3c8'),
    trim: '#fffaf0', roofs: ['#3f6f86', '#4a7d95', '#386477'], grout: '#b9b09c', tile: [32, 20, 70],
    sky: [[1, 0.78, 0.56], [0.62, 0.78, 0.86], [0.2, 0.44, 0.68]], hemi: ['#e6f0ff', '#d0a878', 1.75], sun: ['#ffdca8', 2.6], fog: '#e3d3bb', around: '#2b86a3', clouds: '#fff0dc',
    scenery: (b, solid, map) => {
      for (const [x, z, k] of tops(map, 0.05, 3)) {
        if (k < 0.4) { b.box(1.8, 1.1, 1.8, '#efe3c8', [x, 4.55, z]); b.add(new THREE.ConeGeometry(1.55, 1.1, 4), '#c95f45', [x, 5.6, z], { r: [0, Math.PI / 4, 0] }); }
        else if (k < 0.7) { b.tube(0.4, 0.5, 2.6, '#d9785a', [x, 5.3, z], {}, 10); b.tube(0.5, 0.5, 0.25, '#fff6de', [x, 6.5, z], {}, 10); } else for (let n = 0; n < 3; n++) b.box(1.8, 0.55, 0.8, ['#e8553a', '#1b8a84', '#f6c945'][(n + Math.floor(k * 30)) % 3], [x, 4.3 + n * 0.56, z + (n % 2) * 0.12]);
      }
      // Loading cranes along the quay
      for (const z of [30, 62, 88]) { const x = 90; for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.5, 16, 0.5, '#e8553a', [x + s * 2, 7, z + t * 2]); b.box(5, 0.7, 5, '#c63f2a', [x, 15, z]); b.box(24, 0.8, 1, '#e8553a', [x - 6, 17.5, z]); b.box(2.4, 2, 2.4, '#fff6de', [x, 16.4, z]); b.box(0.08, 6, 0.08, '#39404f', [x - 15, 14.2, z]); b.box(2.6, 1.5, 1.6, '#2f7fb8', [x - 15, 10.6, z]); }
      // Lighthouse and boats
      for (let n = 0; n < 6; n++) b.tube(2.5 - n * 0.22, 2.7 - n * 0.22, 3, n % 2 ? '#e8553a' : '#fff6de', [-14, n * 3, 24], {}, 16); b.tube(1.4, 1.4, 1.8, '#ffe27a', [-14, 17.6, 24], {}, 12); b.add(new THREE.ConeGeometry(1.9, 1.6, 14), '#c63f2a', [-14, 19.3, 24]);
      for (const [x, z, c] of [[-18, 62, '#1b8a84'], [112, 44, '#e8553a'], [108, 84, '#f6c945'], [40, 118, '#2f7fb8'], [30, -20, '#c63f2a']] as [number, number, string][]) { b.soft(5, 2.2, 14, c, [x, -0.4, z], {}, 0.9); b.box(3, 2.4, 4, '#fff6de', [x, 1.9, z + 2.4]); b.tube(0.12, 0.16, 9, '#7a5236', [x, 5, z - 2], {}, 8); b.add(new THREE.ConeGeometry(2.6, 6.5, 3), '#fffaf0', [x, 5.8, z - 2], { s: [0.12, 1, 1] }); }
      awning(b, 42, 6, 8, 'x', 1, '#e8553a'); awning(b, 36, 60, 8, 'z', 1, '#1b8a84'); awning(b, 84, 48, 8, 'z', -1, '#2f7fb8');
    },
  },
  bazaar: {
    kind: 'fair',
    wall: (i, j) => (j < 14 ? (i > 24 ? '#e0a05f' : '#c98aa8') : j > 27 ? (i > 20 ? '#e58f7a' : '#8fa8d8') : i < 9 ? '#b08ad0' : i > 38 ? '#7fc0b0' : '#e8c987'),
    trim: '#ffe9b8', roofs: ['#3d3470', '#4a3f82', '#352d63'], grout: '#6d5f86', tile: [28, 24, 58],
    sky: [[0.95, 0.5, 0.42], [0.36, 0.28, 0.58], [0.08, 0.09, 0.28]], hemi: ['#d8ccff', '#e0a070', 1.95], sun: ['#ffd2a8', 1.9], fog: '#a5708f', around: '#3b4a5e', clouds: '#c98aa8',
    scenery: (b, solid, map) => {
      for (const [x, z, k] of tops(map, 0.06, 11)) {
        if (k < 0.55) { const c = ['#e8553a', '#1b8a84', '#2f7fb8', '#c94f8a'][Math.floor(k * 7)]; for (let n = 0; n < 8; n++) b.add(new THREE.ConeGeometry(1.5, 1.6, 2, 1, false, (n / 8) * Math.PI * 2, Math.PI / 4), n % 2 ? '#fff1d6' : c, [x, 4.8, z]); b.ball(0.16, '#f6c945', [x, 5.65, z], {}, 7); }
        else { b.ball(1, k < 0.8 ? '#2f8f8a' : '#d9a441', [x, 4.6, z], { s: [1, 1.15, 1] }, 12); b.box(2, 0.7, 2, '#fff1d6', [x, 4.3, z]); b.tube(0.03, 0.06, 1, '#f6c945', [x, 6.1, z], {}, 6); }
      }
      const c = ['#ffd873', '#ff9a5c', '#ff6f91', '#8fe0d0'];
      for (const z of [35, 41, 50, 55]) bulbs(b, 36, z, 56, z, c); for (const x of [18, 24, 30, 62, 68]) bulbs(b, x, 40, x, 49, c);
      for (const x of [52, 60, 68]) bulbs(b, x, 60, x, 82, c); for (const x of [54, 62, 70]) bulbs(b, x, 4, x, 26, c); for (const z of [14, 24, 32]) bulbs(b, 8, z, 14, z, c); for (const z of [60, 68]) bulbs(b, 6, z, 12, z, c); for (const x of [16, 24]) bulbs(b, x, 64, x, 72, c);
      b.ball(9, '#fff3cf', [150, 95, -120], {}, 20);
      awning(b, 20, 40, 6, 'x', 1, '#e8553a'); awning(b, 70, 66, 8, 'x', 1, '#c94f8a'); awning(b, 50, 16, 6, 'z', 1, '#1b8a84'); awning(b, 70, 40, 6, 'z', 1, '#2f7fb8'); awning(b, 14, 10, 8, 'x', 1, '#7b3fa0'); awning(b, 14, 64, 8, 'x', 1, '#1b8a84');
    },
  },
  glacier: {
    kind: 'snow',
    wall: (i, j) => (i < 17 && j < 18 ? '#e79a8a' : i > 29 && j > 26 ? '#7fb0dc' : i > 13 && i < 33 && j > 13 && j < 34 ? '#cfd8e6' : i < 13 ? '#b3a0d8' : '#93cdbf'),
    trim: '#ffffff', roofs: ['#f4f8ff', '#e6eefb', '#ffffff'], grout: '#a9bfd6', tile: [214, 30, 80],
    sky: [[0.72, 0.9, 0.86], [0.36, 0.62, 0.82], [0.12, 0.24, 0.55]], hemi: ['#e8f4ff', '#a2b4d8', 1.75], sun: ['#ffeccc', 2.1], fog: '#c6dcea', around: '#d5e6f2', clouds: '#f2fbff',
    scenery: (b, solid, map) => {
      for (const [x, z, k] of tops(map, 0.1, 5)) {
        if (k < 0.72) pine(b, x, WALL, z, 0.8 + k); else if (k < 0.88) { b.ball(1.15, '#ffffff', [x, 4.1, z], {}, 12); b.box(0.5, 0.7, 2.5, '#5b86b8', [x, 4.3, z]); } else { b.tube(0.1, 0.1, 4, '#39404f', [x, 6, z], {}, 6); b.add(new THREE.SphereGeometry(1, 14, 6, 0, 6.3, 0, 1.1), '#e8eef5', [x, 7.6, z], { r: [1.9, k * 20, 0] }); b.ball(0.16, '#e8553a', [x, 8.1, z], {}, 7); }
      }
      mountains(b, map.w, map.h, '#6f8cb8');
      awning(b, 14, 11, 8, 'x', 1, '#e8553a', '#ffffff'); awning(b, 76, 65, 8, 'x', 1, '#2f7fb8', '#ffffff');
    },
  },
  brine: {
    kind: 'works',
    wall: (i, j) => (j >= 24 ? '#f0b45c' : i < 12 ? (j < 13 ? '#8ccfb4' : '#f1e2bd') : i > 19 ? (j < 13 ? '#ef8a6c' : '#f1e2bd') : '#7fc0d6'),
    trim: '#fff6de', roofs: ['#c95f45', '#d9785a', '#b9543f'], grout: '#d9c9a3', tile: [40, 34, 72],
    sky: [[1, 0.86, 0.62], [0.45, 0.8, 0.88], [0.13, 0.5, 0.72]], hemi: ['#dff3ff', '#d9a86a', 1.75], sun: ['#ffe9c2', 2.5], fog: '#cfe9dc', around: '#2fa4b8', clouds: '#fffaf0',
    scenery: (b, solid) => {
      for (const [i, j, kind] of [[8, 22, 0], [21, 24, 1], [10, 17, 2], [22, 13, 0], [9, 1, 1], [23, 1, 2], [0, 18, 1], [30, 20, 0], [6, 30, 2], [25, 31, 1], [12, 21, 2], [19, 21, 0]]) {
        if (!solid(i, j)) continue;
        const [x, z] = at(i, j);
        if (kind === 0) { b.tube(1.3, 1.5, 2.6, '#1b8a84', [x, 6.4, z], {}, 16); b.add(new THREE.ConeGeometry(1.7, 1.1, 16), '#e8553a', [x, 8.2, z]); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.16, 1.4, 0.16, '#39404f', [x + s, 4.6, z + t]); }
        if (kind === 1) { b.tube(0.55, 0.75, 6, '#d9785a', [x, 7, z], {}, 14); for (const y of [8.4, 9.5]) b.tube(0.68, 0.68, 0.4, '#fff6de', [x, y, z], {}, 14); }
        if (kind === 2) { b.box(2.4, 1.6, 2.4, '#f1e2bd', [x, 4.8, z]); b.add(new THREE.CylinderGeometry(1.75, 1.75, 2.5, 3), '#2f7fb8', [x, 6.0, z], { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.55] }); }
      }
      awning(b, 28, 50, 7, 'x', -1, '#e8553a'); awning(b, 10, 50, 5, 'x', 1, '#1b8a84'); awning(b, 50, 50, 4, 'x', 1, '#e8553a'); awning(b, 4, 18, 6, 'z', 1, '#1b8a84'); awning(b, 58, 18, 6, 'z', -1, '#e8553a');
    },
  },
  fair: {
    kind: 'fair',
    wall: (i, j) => (i + j < 20 ? '#e58fb0' : i + j > 48 ? '#7fb7e8' : i < 9 || i > 23 ? '#f3d9a4' : '#b79be0'),
    trim: '#fff1d6', roofs: ['#6b4a9c', '#7a56ad', '#5d3f8c'], grout: '#8d7a9a', tile: [285, 14, 70], planks: true,
    sky: [[1, 0.66, 0.5], [0.72, 0.47, 0.75], [0.24, 0.2, 0.5]], hemi: ['#e9d4ff', '#c98a8f', 1.8], sun: ['#ffc79a', 2.3], fog: '#d9a6b8', around: '#5a8a6a', clouds: '#ffc9c0',
    scenery: (b, solid) => {
      // Striped tents
      for (const [i, j, c] of [[8, 13, '#e8553a'], [8, 25, '#1b8a84'], [24, 14, '#2f7fb8'], [20, 9, '#e8553a'], [12, 26, '#7b3fa0'], [13, 1, '#1b8a84'], [30, 14, '#e8553a'], [22, 32, '#1b8a84']] as [number, number, string][]) {
        if (!solid(i, j)) continue;
        const [x, z] = at(i, j);
        for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, cc = k % 2 ? '#fff1d6' : c; b.add(new THREE.CylinderGeometry(1.9, 1.9, 1.5, 3, 1, false, a, Math.PI / 5), cc, [x, 4.75, z]); b.add(new THREE.ConeGeometry(2.2, 2.4, 3, 1, false, a, Math.PI / 5), cc, [x, 6.7, z]); }
        b.tube(0.04, 0.04, 1, '#fff1d6', [x, 8.3, z], {}, 6); b.box(0.6, 0.3, 0.03, '#f6c945', [x + 0.32, 8.6, z]);
      }
      // Big wheel beyond the wall
      const wx = 22, wy = 18, wz = -7, R = 13;
      b.ring(R, 0.28, '#fff1d6', [wx, wy, wz]); b.ring(R * 0.62, 0.16, '#f6c945', [wx, wy, wz]); b.tube(0.8, 0.8, 1.6, '#e8553a', [wx, wy, wz], { r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, cx = wx + Math.cos(a) * R, cy = wy + Math.sin(a) * R; b.box(R, 0.14, 0.14, '#fff1d6', [wx + (Math.cos(a) * R) / 2, wy + (Math.sin(a) * R) / 2, wz], { r: [0, 0, a] }); b.soft(1.9, 1.6, 1.6, ['#e8553a', '#1b8a84', '#f6c945', '#7b3fa0'][k % 4], [cx, cy - 1.1, wz + 0.4], {}, 0.4); }
      for (const s of [-1, 1]) b.box(0.6, 20, 0.6, '#6b4a9c', [wx + s * 4.4, 9, wz - 0.8], { r: [0, 0, s * 0.45] });
      // Slide tower
      b.tube(1.6, 2, 11, '#f3d9a4', [66, 8, 60], {}, 14); b.add(new THREE.ConeGeometry(2.6, 3, 14), '#e8553a', [66, 15, 60]);
      for (let k = 0; k < 26; k++) { const a = k * 0.5; b.box(1.4, 0.16, 1.5, k % 2 ? '#2f7fb8' : '#4f9bd0', [66 + Math.cos(a) * 2.5, 12.6 - k * 0.32, 60 + Math.sin(a) * 2.5], { r: [0, -a, 0] }); }
      // Bulb strings over the middle
      for (const [x0, z0, x1, z1] of [[18, 24, 46, 48], [46, 24, 18, 48], [18, 36, 46, 36]]) for (let k = 0; k <= 22; k++) { const t = k / 22; b.ball(0.13, k % 2 ? '#fff0a8' : '#ffb35c', [x0 + (x1 - x0) * t, 6.2 - Math.sin(t * Math.PI) * 1.3, z0 + (z1 - z0) * t], {}, 6); }
      awning(b, 30, 24, 6, 'x', 1, '#e8553a'); awning(b, 14, 6, 6, 'x', 1, '#7b3fa0'); awning(b, 50, 66, 6, 'x', -1, '#2f7fb8');
    },
  },
  peak: {
    kind: 'snow',
    wall: (i, j) => (j < 12 ? '#a7d3e8' : j > 21 ? '#f2b3bd' : i < 6 || i > 25 ? '#d8c3a5' : '#c7b5e0'),
    trim: '#ffffff', roofs: ['#f7fbff', '#eaf3fb', '#ffffff'], grout: '#c3d7e6', tile: [205, 34, 86],
    sky: [[0.95, 0.93, 0.92], [0.6, 0.82, 0.95], [0.2, 0.48, 0.8]], hemi: ['#eef8ff', '#a9c2dd', 1.7], sun: ['#fff4dc', 2.1], fog: '#dcebf5', around: '#e6f1f8', clouds: '#ffffff',
    scenery: (b, solid, { w: W, h: H }) => {
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (solid(i, j) && rnd(i * 13 + j * 7) > 0.86) { const [x, z] = at(i, j); pine(b, x, WALL, z, 0.8 + rnd(i + j * 3) * 0.7); }
      // Giant cones on the plant roof
      for (const [i, j, c] of [[10, 12, '#f28aa5'], [21, 11, '#9be0c4'], [15, 23, '#f6c945'], [8, 23, '#9be0c4'], [16, 1, '#f28aa5']] as [number, number, string][]) {
        if (!solid(i, j)) continue;
        const [x, z] = at(i, j); b.add(new THREE.ConeGeometry(1.1, 2.6, 14), '#d79c5b', [x, 5.4, z], { r: [Math.PI, 0, 0] }); b.ball(1.2, c, [x, 7.2, z]); b.ball(0.85, '#fff6de', [x, 8.5, z]); b.ball(0.24, '#e8553a', [x, 9.4, z], {}, 8);
      }
      // Mountains around the plant
      for (let n = 0; n < 11; n++) { const a = (n / 11) * 6.28 + 0.3, r = 105 + rnd(n) * 40, h = 38 + rnd(n + 4) * 34, x = W + Math.cos(a) * r, z = H + Math.sin(a) * r; b.add(new THREE.ConeGeometry(h * 0.9, h, 7), '#7f9cc0', [x, h / 2 - 3, z], { r: [0, n, 0] }); b.add(new THREE.ConeGeometry(h * 0.42, h * 0.46, 7), '#ffffff', [x, h * 0.775 - 3 + 0.4, z], { r: [0, n, 0] }); }
      // Cable car
      for (const [x, z] of [[-6, 10], [32, 36], [70, 62]]) if (x !== 32) b.box(0.7, 18, 0.7, '#39404f', [x, 9, z]);
      const L = Math.hypot(76, 52), ang = -Math.atan2(52, 76); b.box(L, 0.07, 0.07, '#39404f', [32, 17.5, 36], { r: [0, ang, 0] });
      for (const [t, c] of [[0.22, '#e8553a'], [0.48, '#1b8a84'], [0.77, '#f6c945']] as [number, string][]) { const x = -6 + 76 * t, z = 10 + 52 * t; b.box(0.1, 1.6, 0.1, '#39404f', [x, 16.7, z]); b.soft(2.6, 1.9, 1.8, c, [x, 15, z], { r: [0, ang, 0] }, 0.4); b.box(2.64, 0.6, 1.84, '#cdeaf7', [x, 15.3, z], { r: [0, ang, 0] }); }
      awning(b, 32, 6, 8, 'x', 1, '#f28aa5', '#ffffff'); awning(b, 30, 50, 5, 'x', 1, '#9be0c4', '#ffffff');
    },
  },
};

/** Splits scenery into squares, so whatever is behind the camera is not drawn at all. */
function chunks(scene: THREE.Group, g: THREE.BufferGeometry, mat: THREE.Material, W: number, H: number) {
  const N = W > 40 ? 6 : 4, p = g.attributes.position.array, cells = Array.from({ length: N * N }, () => [] as number[]), part = (v: number, size: number) => Math.max(0, Math.min(N - 1, Math.floor((v / (size * CELL)) * N)));
  for (let t = 0; t < p.length; t += 9) cells[part((p[t + 2] + p[t + 5] + p[t + 8]) / 3, H) * N + part((p[t] + p[t + 3] + p[t + 6]) / 3, W)].push(t / 3);
  for (const list of cells) {
    if (!list.length) continue;
    const q = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, out = new Float32Array(list.length * 3 * n), src = a.array;
      list.forEach((v, i) => { for (let k = 0; k < 3 * n; k++) out[i * 3 * n + k] = src[v * n + k]; });
      q.setAttribute(name, new THREE.BufferAttribute(out, n));
    }
    const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  g.dispose();
}

export function buildLevel(map: GameMap) {
  const scene = new THREE.Group(), theme = THEMES[map.id], { heights, props, w: W, h: H } = map, snow = theme.kind === 'snow', fair = theme.kind === 'fair';
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  /** `at` is where on the wall pattern the quad starts, so four metres pass before it repeats. */
  const quad = (p: number[][], n: number[], w: number, h: number, c: THREE.Color, k0 = 1, k1 = 1, at: [number, number] = [0, 0]) => {
    const [a, b, d, e] = p;
    for (const [v, u, t, k] of [[a, 0, 0, k0], [b, w, 0, k0], [d, w, h, k1], [a, 0, 0, k0], [d, w, h, k1], [e, 0, h, k1]] as [number[], number, number, number][]) {
      pos.push(...v); nor.push(...n); uv.push(at[0] + u / 2, at[1] + t / 2); col.push(c.r * k, c.g * k, c.b * k);
    }
  };
  const faces: Face[] = [], solid = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || heights[j * W + i] === WALL;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!solid(i, j)) continue;
    const x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL;
    const sides: [number, number, number[], number[], number[]][] = [
      [i - 1, j, [x0, z0], [x0, z1], [-1, 0, 0]], [i + 1, j, [x1, z1], [x1, z0], [1, 0, 0]],
      [i, j - 1, [x1, z0], [x0, z0], [0, 0, -1]], [i, j + 1, [x0, z1], [x1, z1], [0, 0, 1]],
    ];
    for (const [ni, nj, a, b, n] of sides) {
      if (solid(ni, nj)) continue;
      const base = new THREE.Color(theme.wall(ni, nj)), skirt = base.clone().multiplyScalar(0.55), trim = new THREE.Color(theme.trim);
      const band = (y0: number, y1: number, c: THREE.Color, k0: number, k1: number, out = 0) => {
        // Whatever sticks out is also a bit longer, so it closes at the corners, and gets an underside.
        const ox = n[0] * out, oz = n[2] * out, tx = (Math.sign(b[0] - a[0]) * out), tz = (Math.sign(b[1] - a[1]) * out), p = [a[0] + ox - tx, a[1] + oz - tz], q = [b[0] + ox + tx, b[1] + oz + tz];
        if (out) quad([[a[0] - tx, y0, a[1] - tz], [b[0] + tx, y0, b[1] + tz], [q[0], y0, q[1]], [p[0], y0, p[1]]], [0, -1, 0], 1, 0.05, c, 0.7, 0.7);
        quad([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], n, 1, (y1 - y0) / 2, c, k0, k1, [((n[0] ? nj : ni) % 2) / 2, y0 / 4]);
      };
      band(0, 0.5, skirt, 0.62, 1); band(0.5, 1.6, base, 0.78, 0.98); band(1.6, 3.6, base, 0.98, 1.05);
      faces.push({ i: ni, j: nj, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx: n[0], nz: n[2] }); band(3.6, WALL + 0.12, trim, 1, 1, 0.07);
    }
    const roof = new THREE.Color(theme.roofs[Math.floor(rnd(j * W + i) * 3)]);
    quad([[x0, WALL, z1], [x1, WALL, z1], [x1, WALL, z0], [x0, WALL, z0]], [0, 1, 0], 1, 1, roof);
  }
  // Raised floors: the sides go with the walls, the tops get the floor pattern.
  const tp: number[] = [], tuv: number[] = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = map.floor[j * W + i]; if (!y || solid(i, j)) continue;
    const x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]]) { tp.push(x, y, z); tuv.push(x / (W * CELL), 1 - z / (H * CELL)); }
    const face = new THREE.Color(theme.wall(i, j)).multiplyScalar(0.72), lip = new THREE.Color(theme.trim);
    for (const [di, dj, a, b, n] of [[-1, 0, [x0, z0], [x0, z1], [-1, 0, 0]], [1, 0, [x1, z1], [x1, z0], [1, 0, 0]], [0, -1, [x1, z0], [x0, z0], [0, 0, -1]], [0, 1, [x0, z1], [x1, z1], [0, 0, 1]]] as [number, number, number[], number[], number[]][]) {
      const low = solid(i + di, j + dj) ? y : map.floor[(j + dj) * W + i + di]; if (low >= y - 0.01) continue;
      const edge = Math.max(low, y - 0.14);
      if (edge > low) quad([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], edge, b[1]], [a[0], edge, a[1]]], n, 1, (edge - low) / 2, face);
      quad([[a[0], edge, a[1]], [b[0], edge, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], n, 1, 0.07, lip);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  chunks(scene, g, new THREE.MeshLambertMaterial({ map: wallTex(theme.kind), normalMap: wallBump(theme.kind), vertexColors: true }), W, H);

  const ft = floorTex(theme), fb = floorBump(theme); for (const q of [ft, fb]) q.repeat.set(W / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), new THREE.MeshLambertMaterial({ map: ft, normalMap: fb }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W, 0, H); floor.receiveShadow = true;
  scene.add(floor);
  const dim = new THREE.MeshBasicMaterial({ map: shade(map), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), low = new THREE.Mesh(floor.geometry.clone(), dim); low.rotation.copy(floor.rotation); low.position.copy(floor.position); low.position.y = 0.004; scene.add(low);
  if (tp.length) {
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2)); tg.computeVertexNormals();
    const top = new THREE.Mesh(tg, floor.material); top.castShadow = top.receiveShadow = true; scene.add(top); const over = new THREE.Mesh(tg.clone(), dim); over.position.y = 0.004; scene.add(over);
  }

  // --- Props ---
  const b = new Build(), glass = new Build();
  for (const p of props) {
    const x = (p.x + 0.5) * CELL, z = (p.y + 0.5) * CELL, k = rnd(p.x * 31 + p.y); b.lift = glass.lift = p.base;
    const wood = (fair ? ['#e58fb0', '#7fb7e8', '#f3d9a4'] : snow ? ['#bfe3f2', '#d6eefa', '#aed6ea'] : ['#c98d4e', '#b87a3f', '#d79c5b'])[Math.floor(k * 3)], edge = fair ? '#6b4a9c' : snow ? '#ffffff' : '#8c5a2e';
    if (p.prop === 'crate' || p.prop === 'tall') {
      for (let n = 0; n < (p.prop === 'tall' ? 2 : 1); n++) {
        const y = 0.55 + n * 1.1, tint = n && !fair && !snow ? '#d79c5b' : wood;
        b.box(1.92, 1.04, 1.92, tint, [x, y, z]);
        for (const s of [-1, 1]) { b.box(2, 0.16, 2, edge, [x, y + s * 0.47, z]); for (const t of [-1, 1]) b.box(0.18, 1.08, 0.18, edge, [x + s * 0.91, y, z + t * 0.91]); }
        // Gaps between the boards, nails and an iron corner
        for (const s of [-1, 1]) { for (const q of [-0.13, 0.13]) { b.box(1.66, 0.018, 0.012, '#5b3a22', [x, y + q, z + s * 0.958]); b.box(0.012, 0.018, 1.66, '#5b3a22', [x + s * 0.958, y + q, z]); } for (const t of [-1, 1]) for (const v of [-1, 1]) { b.box(0.04, 0.04, 0.012, '#39404f', [x + t * 0.91, y + v * 0.47, z + s * 1.002]); b.box(0.012, 0.04, 0.04, '#39404f', [x + s * 1.002, y + v * 0.47, z + t * 0.91]); } }
        for (let q = -1; q <= 1; q++) b.box(1.98, 0.008, 0.02, '#5b3a22', [x, y + 0.551, z + q * 0.5]);
        // Pickle, star or cherry on each side
        for (const s of [-1, 1]) for (const side of [0, 1]) {
          const q: V3 = side ? [x, y, z + s * 0.93] : [x + s * 0.93, y, z], thin = 0.25;
          if (fair) b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 5), '#f6c945', q, { r: side ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2] });
          else if (snow) b.ball(0.24, '#f28aa5', q, { s: side ? [1, 1, thin] : [thin, 1, 1] }, 10);
          else b.ball(0.24, '#4f8a2c', q, { s: side ? [1.4, 0.8, thin] : [thin, 0.8, 1.4], r: side ? [0, 0, 0.6] : [0.6, 0, 0] }, 10);
        }
      }
    } else if (p.prop === 'barrel') {
      const body = fair ? '#e8553a' : snow ? '#f28aa5' : '#2f7fb8', band = snow ? '#ffffff' : '#f6c945';
      b.tube(0.78, 0.78, 0.36, body, [x, 0.2, z], {}, 18); b.tube(0.9, 0.78, 0.36, body, [x, 0.38, z], {}, 18); b.tube(0.78, 0.9, 0.4, body, [x, 0.76, z], {}, 18);
      b.tube(0.72, 0.72, 0.06, fair ? '#fff1d6' : snow ? '#ffffff' : '#8fd0e0', [x, 1.0, z], {}, 18); for (const y of [0.16, 0.9]) b.ring(0.82, 0.05, band, [x, y, z], { r: [Math.PI / 2, 0, 0] });
      for (let n = 0; n < 12; n++) { const q = n * 0.5236; b.box(0.012, 0.62, 0.012, '#22242e', [x + Math.cos(q) * 0.872, 0.53, z + Math.sin(q) * 0.872]); } b.tube(0.09, 0.09, 0.03, '#39404f', [x + 0.4, 1.045, z], {}, 10); b.box(0.44, 0.02, 0.05, '#39404f', [x - 0.2, 1.04, z + 0.1]);
    } else if (p.prop === 'counter') {
      b.box(2, 0.86, 1.7, '#f4ead0', [x, 0.43, z]); b.box(2.02, 0.14, 1.9, '#1b8a84', [x, 0.96, z]);
      for (let n = 0; n < 3; n++) { b.tube(0.16, 0.16, 0.3, '#a9d86e', [x - 0.6 + n * 0.6, 1.17, z + (n % 2) * 0.2], {}, 10); b.tube(0.15, 0.15, 0.07, '#e8553a', [x - 0.6 + n * 0.6, 1.35, z + (n % 2) * 0.2], {}, 10); }
    } else if (p.prop === 'vat' && fair) {
      // Gumball machine
      b.tube(0.8, 0.98, 1.2, '#e8553a', [x, 0.6, z], {}, 20); b.box(0.5, 0.4, 0.1, '#f6c945', [x, 0.7, z + 0.93]); b.tube(0.5, 0.86, 0.3, '#e8553a', [x, 3.08, z], {}, 20); b.ball(0.16, '#f6c945', [x, 3.3, z], {}, 10);
      for (let n = 0; n < 34; n++) { const a = n * 2.4, r = 0.2 + (n % 4) * 0.17; b.ball(0.17, ['#e8553a', '#f6c945', '#1b8a84', '#7b3fa0', '#fff1d6'][n % 5], [x + Math.cos(a) * r, 1.35 + n * 0.035, z + Math.sin(a) * r], {}, 7); }
      glass.ball(0.95, '#e6f4ff', [x, 2.1, z], {}, 20);
    } else if (p.prop === 'vat' && snow) {
      // Soft-serve tower
      b.tube(0.98, 0.8, 1.1, '#d79c5b', [x, 0.55, z], {}, 18); for (const y of [0.35, 0.75]) b.ring(0.9, 0.05, '#b87a3f', [x, y, z], { r: [Math.PI / 2, 0, 0] });
      for (let n = 0; n < 4; n++) b.add(new THREE.TorusGeometry(0.62 - n * 0.15, 0.34 - n * 0.045, 10, 20), n % 2 ? '#fff6de' : '#f28aa5', [x, 1.4 + n * 0.48, z], { r: [Math.PI / 2 + 0.08, 0, 0] }); b.add(new THREE.ConeGeometry(0.2, 0.5, 10), '#f28aa5', [x, 3.05, z]);
    } else if (p.prop === 'vat') {
      b.tube(0.99, 0.99, 0.35, '#39404f', [x, 0.17, z], {}, 22); b.tube(0.98, 0.98, 0.32, '#e8553a', [x, 3.05, z], {}, 22); b.tube(0.8, 0.98, 0.14, '#c63f2a', [x, 3.27, z], {}, 22);
      for (let n = 0; n < 9; n++) { const a = rnd(n + p.x) * 6.3, r = 0.2 + rnd(n * 3 + p.y) * 0.42; b.ball(0.2, n % 2 ? '#4f8a2c' : '#6fae3a', [x + Math.cos(a) * r, 0.6 + n * 0.26, z + Math.sin(a) * r], { s: [0.75, 1.9, 0.75], r: [rnd(n) * 2, 0, rnd(n + 7) * 2] }, 9); }
      glass.tube(0.95, 0.95, 2.55, '#d6f5a8', [x, 1.62, z], {}, 22);
    }
  }
  b.lift = glass.lift = 0;
  const rides = props.filter((p) => p.prop === 'ride');
  if (rides.length) {
    const cx = (Math.min(...rides.map((p) => p.x)) + Math.max(...rides.map((p) => p.x)) + 1) * CELL / 2, cz = (Math.min(...rides.map((p) => p.y)) + Math.max(...rides.map((p) => p.y)) + 1) * CELL / 2;
    carousel(b, cx, cz);
  }
  // Bounce pads
  for (const [i, j] of map.pads) { const [x, z] = at(i, j); b.tube(0.92, 0.98, 0.1, '#e8553a', [x, 0.05, z], {}, 24); b.tube(0.74, 0.74, 0.04, '#2b2b3a', [x, 0.11, z], {}, 24); for (const r of [0.55, 0.3]) b.ring(r, 0.03, '#f6c945', [x, 0.13, z], { r: [Math.PI / 2, 0, 0] }); }
  if (map.ice.length) for (const [i, j, w, h] of map.ice) {
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(w * CELL, h * CELL), new THREE.MeshPhongMaterial({ color: '#7fd0ee', shininess: 160, specular: '#ffffff', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }));
    ice.rotation.x = -Math.PI / 2; ice.position.set((i + w / 2) * CELL, 0.015, (j + h / 2) * CELL); ice.receiveShadow = true; scene.add(ice);
    for (let n = 0; n < 14; n++) b.box(0.6 + rnd(n) * 1.6, 0.012, 0.04, '#ffffff', [(i + 0.5 + rnd(n + 2) * (w - 1)) * CELL, 0.025, (j + 0.5 + rnd(n + 5) * (h - 1)) * CELL], { r: [0, rnd(n + 9) * 3, 0] });
  }
  decorate(b, theme, map, faces);
  theme.scenery(b, (i, j) => heights[j * W + i] === WALL, map);
  chunks(scene, b.geo(), new THREE.MeshLambertMaterial({ vertexColors: true }), W, H);
  if (!glass.empty) scene.add(new THREE.Mesh(glass.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.38, shininess: 90, depthWrite: false })));

  // Site letters painted on the floor
  map.sites.forEach((s, n) => {
    const w = s.x1 - s.x0, h = s.z1 - s.z0;
    const t = canvasTex(512, (c, S) => {
      const color = n ? '#e8553a' : '#1b8a84';
      c.strokeStyle = color; c.lineWidth = 14; c.setLineDash([46, 26]); c.strokeRect(12, 12, S - 24, S - 24);
      c.globalAlpha = 0.85; c.fillStyle = color; c.beginPath(); c.arc(S / 2, S / 2, 128, 0, 7); c.fill();
      c.fillStyle = '#fff6de'; c.font = "190px 'Lilita One', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.name, S / 2, S / 2 + 10);
    }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set((s.x0 + s.x1) / 2, map.floorAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2) + 0.02, (s.z0 + s.z1) / 2); scene.add(m);
  });

  // --- Light, sea and sky ---
  scene.add(new THREE.HemisphereLight(...theme.hemi));
  const sun = new THREE.DirectionalLight(...theme.sun);
  sun.position.set(W + 34, 52, H + 22); sun.target.position.set(W, 0, H); sun.castShadow = true;
  const span = Math.max(46, Math.hypot(W, H) * 0.97), res = span > 50 ? 3072 : 2048; sun.shadow.mapSize.set(res, res);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 5 - (span - 46), far: 130 + (span - 46) });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const sea = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshBasicMaterial({ color: theme.around }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W, -1.5, H); scene.add(sea);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(250, 24, 12), new THREE.ShaderMaterial({
    uniforms: { c0: { value: theme.sky[0] }, c1: { value: theme.sky[1] }, c2: { value: theme.sky[2] } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; varying vec3 p; void main(){ float h = max(p.y,0.); vec3 c = mix(c0, c1, smoothstep(0.,.28,h)); c = mix(c, c2, smoothstep(.25,.9,h)); float s = max(dot(p, normalize(vec3(.6,.55,.4))),0.); c += vec3(1.,.8,.5)*(pow(s,300.)*1.2 + pow(s,12.)*.18); gl_FragColor = vec4(c,1.); }',
  }));
  sky.position.set(W, 0, H); scene.add(sky);
  const cl = new Build();
  for (let n = 0; n < 14; n++) { const a = (n / 14) * 6.28 + rnd(n), r = 130 + rnd(n + 3) * 60, y = 34 + rnd(n + 8) * 40; for (let m = 0; m < 4; m++) cl.ball(7 + rnd(n * 4 + m) * 6, '#ffffff', [W + Math.cos(a) * r + (m - 1.5) * 9 * Math.sin(a), y + rnd(m + n) * 3, H + Math.sin(a) * r - (m - 1.5) * 9 * Math.cos(a)], { s: [1, 0.55, 1] }, 8); }
  scene.add(new THREE.Mesh(cl.geo(), new THREE.MeshBasicMaterial({ color: theme.clouds, fog: false })));
  return { group: scene, fog: theme.fog };
}

function carousel(b: Build, x: number, z: number) {
  b.tube(3.95, 3.95, 0.3, '#6b4a9c', [x, 0.15, z], {}, 32); b.tube(3.7, 3.7, 0.08, '#f3d9a4', [x, 0.33, z], {}, 32); b.tube(1.1, 1.1, 2.6, '#fff1d6', [x, 1.6, z], {}, 16);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, c = k % 2 ? '#fff1d6' : '#e8553a';
    b.add(new THREE.CylinderGeometry(3.95, 3.95, 0.45, 2, 1, false, a, Math.PI / 8), c, [x, 2.95, z]); b.add(new THREE.ConeGeometry(4.2, 1.7, 2, 1, false, a, Math.PI / 8), c, [x, 4.0, z]);
    b.ball(0.1, '#fff0a8', [x + Math.sin(a) * 4, 2.72, z + Math.cos(a) * 4], {}, 6);
  }
  b.ball(0.3, '#f6c945', [x, 4.95, z]);
  // Fish and snails to ride on
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, px = x + Math.sin(a) * 2.9, pz = z + Math.cos(a) * 2.9, y = 1.15 + (k % 2) * 0.35, c = ['#1b8a84', '#f6c945', '#e58fb0', '#2f7fb8'][k % 4], q = a + Math.PI / 2;
    b.tube(0.05, 0.05, 2.5, '#f6c945', [px, 1.55, pz], {}, 8);
    if (k % 2) { b.ball(0.45, c, [px, y, pz], { s: [0.6, 0.8, 1.35], r: [0, q, 0] }); b.add(new THREE.ConeGeometry(0.4, 0.5, 4), c, [px - Math.sin(q) * 0.75, y, pz - Math.cos(q) * 0.75], { r: [Math.PI / 2, 0, -q], s: [1, 1, 0.4] }); } else { b.ball(0.42, c, [px, y + 0.1, pz], { s: [0.6, 1, 1], r: [0, q, 0] }); b.soft(0.4, 0.25, 1.4, '#f3d9a4', [px, y - 0.3, pz], { r: [0, q, 0] }, 0.1); }
  }
}

interface Face { i: number; j: number; x: number; z: number; nx: number; nz: number }
/** Windows, doors, pipes, lamps and small things on walls and along their foot. They only stick out by a hand's width, so nobody bumps into them. */
function decorate(b: Build, theme: Theme, map: GameMap, faces: Face[]) {
  const { kind } = theme, INK = '#2b2f3a', STEEL = '#7b8794', CREAM = '#fff6de', bright = kind === 'snow' ? ['#e8553a', '#2f7fb8', '#7b3fa0', '#1b8a84'] : ['#1b8a84', '#e8553a', '#2f7fb8', '#c94f8a', '#7b3fa0'];
  faces.forEach(({ i, j, x, z, nx, nz }, n) => {
    const base = map.floor[j * map.w + i], k = rnd(i * 17.3 + j * 5.1 + nx * 3 + nz * 7), q = rnd(n + 0.7), ry = Math.atan2(nx, nz), c = bright[Math.floor(q * bright.length)], blocked = map.heights[j * map.w + i] > base;
    // u runs along the wall, y is height, o is how far out.
    const P = (u: number, y: number, o: number): V3 => [x + nz * u + nx * o, y, z - nx * u + nz * o], box = (w: number, h: number, d: number, col: string, u: number, y: number, o: number, tilt = 0) => b.box(w, h, d, col, P(u, y, o), { r: [0, ry, tilt] });
    if (k < 0.15) {
      // Window with shutters
      const y = 2.35, lit = q > 0.72; box(1.12, 1.22, 0.07, theme.trim, 0, y, 0.03); box(0.9, 1, 0.03, lit ? '#ffe6a0' : '#35506b', 0, y, 0.065); if (!lit) { box(0.09, 1.05, 0.005, '#6f93ad', -0.12, y, 0.083, -0.5); box(0.04, 0.95, 0.005, '#6f93ad', 0.06, y, 0.083, -0.5); }
      box(0.05, 1, 0.04, theme.trim, 0, y, 0.08); box(0.9, 0.05, 0.04, theme.trim, 0, y + 0.1, 0.08); box(1.28, 0.09, 0.2, theme.trim, 0, y - 0.64, 0.09);
      for (const s of [-1, 1]) { box(0.34, 1.12, 0.05, c, s * 0.76, y, 0.04); for (let m = 0; m < 6; m++) box(0.26, 0.05, 0.02, INK, s * 0.76, y - 0.42 + m * 0.165, 0.07); }
      if (kind === 'snow') b.ball(0.5, '#ffffff', P(0, y - 0.57, 0.11), { s: [1.2, 0.18, 0.24], r: [0, ry, 0] }, 9);
      else if (q < 0.5) { box(0.96, 0.17, 0.17, '#a85a3a', 0, y - 0.52, 0.12); for (let m = 0; m < 9; m++) { b.ball(0.075, m % 2 ? '#4f8a2c' : '#6fae3a', P(-0.42 + m * 0.105, y - 0.4 + rnd(m + n) * 0.05, 0.13), {}, 6); if (m % 2) b.ball(0.05, ['#ff86b3', '#ffd34d', '#ffffff', '#e8553a'][(m + n) % 4], P(-0.42 + m * 0.105, y - 0.31 + rnd(m + n) * 0.06, 0.15), {}, 6); } }
    } else if (k < 0.2 && !blocked) {
      // Door
      box(1.24, 2.36, 0.07, theme.trim, 0, base + 1.18, 0.03); box(1.02, 2.2, 0.05, c, 0, base + 1.12, 0.05); for (const s of [-1, 1]) for (const [y, h] of [[0.6, 0.7], [1.6, 0.85]]) box(0.36, h, 0.02, INK, s * 0.24, base + y, 0.073); for (const s of [-1, 1]) for (const [y, h] of [[0.6, 0.64], [1.6, 0.79]]) box(0.31, h, 0.02, c, s * 0.24, base + y, 0.078);
      b.ball(0.045, '#f6c945', P(0.42, base + 1.08, 0.12), {}, 8); box(1.3, 0.06, 0.24, STEEL, 0, base + 2.44, 0.13); box(1.1, 0.02, 0.17, '#7a6a5a', 0, base + 0.012, 0.12);
    } else if (k < 0.29) {
      // Pipes with brackets and a valve
      for (const [u, r] of [[0.7, 0.07], [0.5, 0.045]]) { b.tube(r, r, WALL - base, kind === 'snow' ? '#8fa8c4' : '#a8683f', P(u, (WALL + base) / 2, 0.1), {}, 8); for (const y of [0.7, 2.1, 3.4]) b.tube(r + 0.02, r + 0.02, 0.07, STEEL, P(u, y + base * (1 - y / WALL), 0.1), {}, 8); } box(0.44, 0.05, 0.05, STEEL, 0.6, 2.75, 0.05); b.ring(0.12, 0.022, '#e8553a', P(0.7, base + 1.35, 0.2), { r: [0, ry, 0] }); box(0.22, 0.025, 0.02, '#e8553a', 0.7, base + 1.35, 0.2);
    } else if (k < 0.39) {
      // Lamp
      box(0.14, 0.24, 0.05, INK, 0, 3.0, 0.03); b.tube(0.02, 0.02, 0.3, INK, P(0, 3.08, 0.17), { r: [Math.PI / 2, 0, -ry] }, 6); b.add(new THREE.ConeGeometry(0.2, 0.17, 12, 1, true), c, P(0, 3.0, 0.3)); b.add(new THREE.ConeGeometry(0.19, 0.16, 12, 1, true).scale(-1, 1, 1), CREAM, P(0, 2.995, 0.3)); b.ball(0.075, '#fff3b0', P(0, 2.94, 0.3), {}, 8);
    } else if (k < 0.5) {
      // Poster, or a chalk board
      const y = Math.max(base, 0) + 1.65, t = (q - 0.5) * 0.12; box(0.86, 1.16, 0.012, INK, 0.012, y - 0.012, 0.008, t); box(0.84, 1.14, 0.014, CREAM, 0, y, 0.012, t); box(0.74, 0.62, 0.006, c, 0, y + 0.16, 0.022, t); for (let m = 0; m < 3; m++) box(0.6 - m * 0.14, 0.055, 0.006, m ? STEEL : INK, 0, y - 0.27 - m * 0.095, 0.022, t);
      const o = { s: [1, 1, 0.12] as V3, r: [0, ry, 0] as V3 }; if (q < 0.4) { b.ball(0.2, '#f6c945', P(0, y + 0.16, 0.025), o, 12); b.ball(0.11, CREAM, P(0, y + 0.16, 0.04), o, 10); } else if (q < 0.7) b.ball(0.15, '#78b545', P(0, y + 0.16, 0.025), { s: [0.75, 1.6, 0.14], r: [0, ry, 0.5] }, 12); else for (let m = -1; m <= 1; m++) box(0.12, 0.5, 0.006, '#f6c945', m * 0.22, y + 0.16, 0.03, 0.3);
    } else if (k < 0.57) {
      // Vent, or an air conditioner above head height
      if (q < 0.5) { box(0.84, 0.56, 0.06, STEEL, 0, 3.05, 0.03); for (let m = 0; m < 5; m++) b.box(0.74, 0.03, 0.07, INK, P(0, 2.86 + m * 0.095, 0.06), { r: [0.5, ry, 0] }); }
      else { b.soft(0.94, 0.6, 0.3, '#e6e9ec', P(0, 3.05, 0.17), { r: [0, ry, 0] }, 0.05); b.ring(0.22, 0.02, STEEL, P(-0.14, 3.05, 0.325), { r: [0, ry, 0] }); b.tube(0.2, 0.2, 0.01, INK, P(-0.14, 3.05, 0.322), { r: [Math.PI / 2, 0, -ry] }, 14); for (let m = 0; m < 3; m++) box(0.36, 0.05, 0.01, STEEL, -0.14, 3.05, 0.33, m * 1.047); for (const s of [-1, 1]) box(0.05, 0.3, 0.26, INK, s * 0.34, 2.68, 0.14); }
    } else if (k < 0.64) {
      // Fuse box with a cable up the wall
      box(0.42, 0.56, 0.12, '#8f9aa5', -0.3, base + 1.55, 0.06); box(0.36, 0.5, 0.02, '#a9b4be', -0.3, base + 1.55, 0.125); box(0.16, 0.14, 0.01, '#f6c945', -0.3, base + 1.62, 0.137); box(0.03, 0.09, 0.012, INK, -0.3, base + 1.62, 0.142, -0.4); b.tube(0.018, 0.018, WALL - base - 1.8, INK, P(-0.38, (WALL + base + 1.8) / 2, 0.03), {}, 6); b.tube(0.018, 0.018, WALL - base - 1.8, INK, P(-0.24, (WALL + base + 1.8) / 2, 0.03), {}, 6);
    }
    // Along the foot of the wall: grass, gravel, snow drifts, bits of paper
    if (blocked || base > 0) return;
    if (kind === 'snow') { if (q < 0.55) b.ball(0.34, '#ffffff', P((k - 0.5) * 1.2, 0, 0.06), { s: [1.7 + k, 0.42 + q * 0.4, 0.8], r: [0, ry, 0] }, 9); }
    else if (q < 0.4) for (let m = 0; m < 6; m++) b.add(new THREE.ConeGeometry(0.025, 0.16 + rnd(n + m) * 0.16, 4), m % 2 ? '#5f9c34' : '#7fb548', P((k - 0.5) * 1.4 + (rnd(n * 3 + m) - 0.5) * 0.34, 0.1, 0.05 + rnd(n + m * 5) * 0.1), { r: [(rnd(m + n) - 0.5) * 0.7, m, (rnd(m * 2 + n) - 0.5) * 0.7] });
    else if (q < 0.7) for (let m = 0; m < 4; m++) b.ball(0.035 + rnd(n + m) * 0.05, m % 2 ? '#a79a88' : '#8b8078', P((rnd(n * 7 + m) - 0.5) * 1.8, 0.02, 0.08 + rnd(n + m * 3) * 0.22), { s: [1.2, 0.7, 1] }, 5);
  });
  // Flat things on the ground: drains, hatches, papers
  for (let c = 0; c < map.w * map.h; c++) {
    if (!map.open(c) || map.floor[c] || map.ground[c]) continue; const k = rnd(c * 3.7), x = ((c % map.w) + 0.5) * CELL, z = (Math.floor(c / map.w) + 0.5) * CELL;
    if (map.siteAt(x, z) >= 0) continue;
    if (k < 0.022) { b.tube(0.52, 0.52, 0.012, '#4a5160', [x, 0.006, z], {}, 18); b.ring(0.5, 0.025, '#6b7482', [x, 0.006, z], { r: [Math.PI / 2, 0, 0] }); for (let m = -2; m <= 2; m++) b.box(0.7 - Math.abs(m) * 0.12, 0.02, 0.05, '#6b7482', [x, 0.008, z + m * 0.16]); }
    else if (k < 0.04) { b.box(0.9, 0.012, 0.5, '#4a5160', [x, 0.006, z]); for (let m = 0; m < 8; m++) b.box(0.05, 0.022, 0.46, '#8a93a0', [x - 0.38 + m * 0.109, 0.008, z]); }
    else if (k < 0.075) b.box(0.24, 0.008, 0.32, k < 0.06 ? '#fff6de' : '#f6c945', [x + (k - 0.05) * 20, 0.008, z + (k - 0.06) * 30], { r: [0, k * 90, 0] });
  }
}
