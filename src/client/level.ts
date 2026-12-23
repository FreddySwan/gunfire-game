// Scenery for every map: walls, floor, props and sky, merged into few meshes.
import * as THREE from 'three';
import { CELL, WALL, type GameMap } from '../sim/map.ts';
import { Build } from './build.ts';
import { TOUGH } from '../sim/config.ts';
import { Cover } from './cover.ts';
import { AMBER, BONE, DARK_OLIVE, GUN, INK, KHAKI, OLIVE, STEEL } from './palette.ts';
import { LITE, SUN, TOUCH, finish } from './look.ts';
import { SHADES, drawProp } from './props.ts';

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
  if (kind === 'fair') { for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) each((x * 8 + (y % 2) * 4) * u, y * u * 4, u * 8, u * 4, rnd(y * 7 + ((x + 2) % 2))); return; }
  if (kind === 'snow') { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) each(x * u * 4, y * u * 4, u * 4, u * 4, rnd(y * 4 + x)); return; }
  for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) each((x * 2 + (y % 2)) * u, y * u, u * 2, u, rnd(y * 13 + ((x + 8) % 8)));
}
const wallTex = (kind: Theme['kind']) => canvasTex(512, (g, s) => {
  g.fillStyle = grey(kind === 'works' ? 178 : 150); g.fillRect(0, 0, s, s);
  blocks(kind, s, (x, y, w, h, r) => {
    g.fillStyle = grey(222 + r * 30); g.fillRect(x + 2, y + 2, w - 4, h - 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 2, y + 2, w - 4, 2); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 2, y + h - 4, w - 4, 2);
    if (kind === 'fair') { g.fillStyle = 'rgba(40,34,26,.4)'; for (const q of [0.2, 0.8]) { g.beginPath(); g.arc(x + w * q, y + h / 2, 5, 0, 7); g.fill(); } g.strokeStyle = 'rgba(50,40,30,.3)'; g.lineWidth = 1.5; if (r > 0.45) { g.beginPath(); let px = x + w * (0.3 + r * 0.3), py = y + 4; g.moveTo(px, py); for (let k = 0; k < 6; k++) g.lineTo((px += (rnd(k + r * 50) - 0.5) * 26), (py += (h - 8) / 6)); g.stroke(); } }
    if (kind === 'snow') { g.fillStyle = 'rgba(40,60,90,.35)'; for (const [q, v] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.beginPath(); g.arc(x + q, y + v, 3, 0, 7); g.fill(); } }
    if (kind === 'works' && r > 0.86) { g.fillStyle = 'rgba(90,50,40,.2)'; g.fillRect(x + 2, y + 2, w - 4, h - 4); }
  });
  // Stains, streaks below the edge and small chips
  for (let k = 0; k < 34; k++) { const x = rnd(k) * s, y = rnd(k + 60) * s, r = 18 + rnd(k + 7) * 46, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, k % 3 ? 'rgba(48,42,32,.17)' : 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(48,42,32,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 14; k++) { const x = rnd(k + 20) * s, l = 50 + rnd(k + 90) * 150, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(46,38,28,.26)'); q.addColorStop(1, 'rgba(46,38,28,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + rnd(k) * 9, l); }
  g.fillStyle = 'rgba(40,30,34,.22)'; for (let k = 0; k < 50; k++) g.fillRect(rnd(k + 200) * s, rnd(k + 300) * s, 2 + rnd(k) * 6, 1 + rnd(k + 9) * 3);
  // Old bullet marks in loose groups
  for (let k = 0; k < 22; k++) { const c = k % 4, x = (rnd(c + 500) + (rnd(k + 510) - 0.5) * 0.2) * s, y = (rnd(c + 530) + (rnd(k + 540) - 0.5) * 0.14) * s; g.fillStyle = 'rgba(255,250,235,.4)'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.fillStyle = 'rgba(28,24,20,.75)'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
});
const wallBump = (kind: Theme['kind']) => bumps(512, (g, s) => {
  g.fillStyle = grey(60); g.fillRect(0, 0, s, s); blocks(kind, s, (x, y, w, h, r) => { g.fillStyle = grey(150 + r * 60); g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, kind === 'works' ? 4 : 2); g.fill(); }); for (let k = 0; k < 900; k++) { g.fillStyle = grey(rnd(k + 5) * 255, 0.16); g.fillRect(rnd(k) * s, rnd(k + 0.5) * s, 2 + rnd(k + 2) * 4, 2 + rnd(k + 3) * 3); }
}, 1.6);
const floorTex = (t: Theme) => canvasTex(512, (g, s) => {
  g.fillStyle = t.grout; g.fillRect(0, 0, s, s);
  const [h, sat, l] = t.tile, u = s / 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = rnd(y * 4 + x + 40), a = x * u, b = y * u; g.fillStyle = `hsl(${h + v * 6} ${sat + v * 4}% ${l + v * 6}%)`; g.beginPath();
    g.roundRect(a + 2, b + 2, u - 4, u - 4, 3);
    g.fill(); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a + 14, b + 6); g.lineTo(a + u - 14, b + 6); g.moveTo(a + 6, b + 14); g.lineTo(a + 6, b + u - 14); g.stroke(); g.strokeStyle = 'rgba(40,25,45,.16)'; g.beginPath(); g.moveTo(a + 14, b + u - 6); g.lineTo(a + u - 14, b + u - 6); g.moveTo(a + u - 6, b + 14); g.lineTo(a + u - 6, b + u - 14); g.stroke();
    // A crack through some slabs
    if (v > 0.66) { g.strokeStyle = 'rgba(50,35,45,.32)'; g.lineWidth = 1.8; g.beginPath(); let px = a + 10 + v * 30, py = b + 6; g.moveTo(px, py); for (let n = 0; n < 5; n++) { px += 6 + rnd(n + v * 99) * 18; py += 20; g.lineTo(px, py); } g.stroke(); }
  }
  for (let i = 0; i < 700; i++) { g.fillStyle = i % 2 ? 'rgba(40,34,26,.16)' : 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(rnd(i) * s, rnd(i + 0.5) * s, 0.8 + rnd(i + 9) * 2.6, 0, 7); g.fill(); }
});
const floorBump = () => bumps(512, (g, s) => {
  g.fillStyle = grey(70); g.fillRect(0, 0, s, s); const u = s / 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = grey(165 + rnd(y * 4 + x) * 50); g.beginPath(); g.roundRect(x * u + 2, y * u + 2, u - 4, u - 4, 3); g.fill(); }
  for (let k = 0; k < 1100; k++) { g.fillStyle = grey(rnd(k + 5) * 255, 0.14); g.fillRect(rnd(k) * s, rnd(k + 0.5) * s, 2 + rnd(k + 2) * 4, 2 + rnd(k + 3) * 4); }
}, 1.1);

/** Soft darkness where the floor meets walls, props and steps, plus large faint stains so the tiles do not look repeated. */
function shade(map: GameMap) {
  // Cells whose neighbours are all as high as their own floor have nothing around that could darken them.
  const plain = (c: number) => { const f = map.floor[c], w = map.w; for (const d of [0, -1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) if ((map.heights[c + d] ?? WALL) > f + 0.12) return false; return true; }, bare = Array.from({ length: map.w * map.h }, (_, c) => map.heights[c] === WALL || plain(c));
  const n = 6, W = map.w * n, H = map.h * n, base = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) base[y * W + x] = map.heights[Math.floor(y / n) * map.w + Math.floor(x / n)];
  const dark = new Float32Array(W * H), R = 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (bare[Math.floor(y / n) * map.w + Math.floor(x / n)]) continue;
    const h = map.floor[Math.floor(y / n) * map.w + Math.floor(x / n)]; let a = 0, all = 0;
    for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { const d = Math.hypot(i, j); if (d > R) continue; const w = 1 - d / (R + 1), X = x + i, Y = y + j, up = X < 0 || Y < 0 || X >= W || Y >= H ? WALL : base[Y * W + X]; all += w; a += w * Math.min(1, Math.max(0, up - h - 0.12) / 1.1); }
    dark[y * W + x] = a / all;
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, img = g.createImageData(W, H);
  for (let k = 0; k < W * H; k++) { const x = k % W, y = Math.floor(k / W), blot = 0.5 + 0.5 * Math.sin(x * 0.055 + 3 * Math.sin(y * 0.021)) * Math.sin(y * 0.047 + 2 * Math.sin(x * 0.034)); img.data[k * 4] = 26; img.data[k * 4 + 1] = 24; img.data[k * 4 + 2] = 20; img.data[k * 4 + 3] = Math.min(150, dark[k] * 235 + blot * 20); }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

type V3 = [number, number, number];
export interface Theme {
  wall: (i: number, j: number) => string; trim: string; roofs: string[]; grout: string; tile: V3;
  sky: [V3, V3, V3]; hemi: [string, string, number]; sun: [string, number]; fog: string; around: string; clouds: string;
  /** Share of the ground with puddles, and how far the sky is covered. */
  wet: number; cover: number;
  /** Shapes of crates, barrels and tanks. */
  kind: 'works' | 'fair' | 'snow';
  scenery: (b: Build, solid: (i: number, j: number) => boolean, map: GameMap) => void;
}

/** Camouflage net on a frame, made of slats. */
function awning(b: Build, x: number, z: number, len: number, along: 'x' | 'z', out: number, c: string, c2: string) {
  const n = Math.round(len / 0.5);
  for (let k = 0; k < n; k++) {
    const o = (k + 0.5) * 0.5 - len / 2, cc = k % 2 ? c2 : c;
    if (along === 'x') b.box(0.5, 0.07, 1.3, cc, [x + o, 2.95, z + out * 0.6], { r: [out * 0.35, 0, 0] }); else b.box(1.3, 0.07, 0.5, cc, [x + out * 0.6, 2.95, z + o], { r: [0, 0, -out * 0.35] });
  }
}
/** Scenery is placed on the plan of a map, in metres. This gives the same edge of a wall on the full-size map. */
const edge = (map: GameMap) => (v: number) => Math.round((v / CELL) * map.k) * CELL;
const at = (i: number, j: number): [number, number] => [(i + 0.5) * CELL, (j + 0.5) * CELL];

/** Building tops picked at random but always the same: x, z and a number from 0 to 1. */
function tops(map: GameMap, share: number, salt: number) {
  // Larger maps have more roof, but about as many things in view.
  share /= map.k ** 1.3;
  const out: V3[] = [];
  for (let j = 1; j < map.h - 1; j++) for (let i = 1; i < map.w - 1; i++) {
    if (map.heights[j * map.w + i] !== WALL || rnd(i * 13 + j * 7 + salt) > share) continue;
    const [x, z] = at(i, j); out.push([x, z, rnd(i * 5 + j * 3 + salt)]);
  }
  return out;
}
const pine = (b: Build, x: number, y: number, z: number, k: number) => { b.tube(0.16 * k, 0.2 * k, 0.8 * k, '#5f4a36', [x, y + 0.4 * k, z], {}, 7); for (let n = 0; n < 3; n++) { b.add(new THREE.ConeGeometry((1.25 - n * 0.3) * k, 1.4 * k, 9), '#3d5c48', [x, y + (1.3 + n * 0.85) * k, z]); b.add(new THREE.ConeGeometry((0.72 - n * 0.18) * k, 0.8 * k, 9), '#ffffff', [x, y + (1.64 + n * 0.85) * k, z]); } };
function mountains(b: Build, W: number, H: number, G: number, rock: string) {
  for (let n = 0; n < 11; n++) { const a = (n / 11) * 6.28 + 0.3, r = (125 + rnd(n) * 40) * G, h = (38 + rnd(n + 4) * 34) * G, x = W + Math.cos(a) * r, z = H + Math.sin(a) * r; b.add(new THREE.ConeGeometry(h * 0.9, h, 7), rock, [x, h / 2 - 3, z], { r: [0, n, 0] }); b.add(new THREE.ConeGeometry(h * 0.42, h * 0.46, 7), '#ffffff', [x, h * 0.775 - 3 + 0.4, z], { r: [0, n, 0] }); }
}
/** Lamps on a string between two walls. */
function bulbs(b: Build, x0: number, z0: number, x1: number, z1: number, colors: string[]) {
  const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.4);
  for (let k = 0; k <= n; k++) { const t = k / n, y = 5.4 - Math.sin(t * Math.PI) * 1.1; b.ball(0.2, colors[k % colors.length], [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], { s: [1, 1.25, 1] }, 7); }
  b.box(Math.abs(x1 - x0) || 0.04, 0.03, Math.abs(z1 - z0) || 0.04, '#39404f', [(x0 + x1) / 2, 5.1, (z0 + z1) / 2]);
}

/** Watchtower on four legs with a roof and a searchlight. */
function tower(b: Build, x: number, y: number, z: number, h: number, c = OLIVE) {
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.16, h, 0.16, GUN, [x + s * 0.85, y + h / 2, z + t * 0.85]);
  for (const s of [-1, 1]) for (const r of [-0.8, 0.8]) { b.box(0.07, Math.hypot(h, 1.7) * 0.94, 0.07, GUN, [x + s * 0.85, y + h / 2, z], { r: [Math.sign(r) * Math.atan2(1.7, h), 0, 0] }); }
  b.box(2.2, 0.14, 2.2, KHAKI, [x, y + h, z]); for (const s of [-1, 1]) { b.box(2.2, 0.8, 0.08, c, [x, y + h + 0.45, z + s * 1.06]); b.box(0.08, 0.8, 2.2, c, [x + s * 1.06, y + h + 0.45, z]); for (const t of [-1, 1]) b.box(0.1, 1.9, 0.1, GUN, [x + s * 1, y + h + 0.95, z + t * 1]); }
  b.add(new THREE.ConeGeometry(1.95, 0.7, 4), DARK_OLIVE, [x, y + h + 2.2, z], { r: [0, Math.PI / 4, 0] }); b.tube(0.2, 0.15, 0.26, INK, [x + 0.7, y + h + 1.1, z + 1.15], { r: [1.2, 0, 0] }, 10); b.tube(0.17, 0.17, 0.02, '#fff3c4', [x + 0.7, y + h + 1.15, z + 1.28], { r: [1.2, 0, 0] }, 10);
}
/** Shipping container, six metres long. */
function container(b: Build, x: number, y: number, z: number, c: string, turn = 0) {
  const P = (u: number, v: number): [number, number] => [x + Math.cos(turn) * u + Math.sin(turn) * v, z - Math.sin(turn) * u + Math.cos(turn) * v], put = (w: number, h: number, d: number, q: string, u: number, k: number, v: number) => { const [a, e] = P(u, v); b.box(w, h, d, q, [a, y + k, e], { r: [0, turn, 0] }); };
  put(6, 2.4, 2.3, c, 0, 1.25, 0); for (let k = 0; k < 14; k++) for (const s of [-1, 1]) put(0.16, 2.1, 0.06, c, -2.7 + k * 0.415, 1.25, s * 1.17); for (const u of [-1, 1]) for (const k of [0.1, 2.42]) put(0.16, 0.16, 2.44, GUN, u * 2.96, k, 0); for (const s of [-1, 1]) for (const k of [0.1, 2.42]) put(6.05, 0.14, 0.12, GUN, 0, k, s * 1.16); for (const v of [-0.55, 0.55]) put(0.05, 2.1, 0.06, STEEL, 3.03, 1.25, v);
}
/** Lattice mast with a red lamp and dishes. */
function mast(b: Build, x: number, y: number, z: number, h: number) {
  for (const [s, t] of [[-1, -1], [1, -1], [0, 1]]) b.box(0.07, h, 0.07, STEEL, [x + s * 0.3, y + h / 2, z + t * 0.3]); for (let k = 0; k < h; k += 0.8) { b.box(0.66, 0.05, 0.05, STEEL, [x, y + k, z - 0.3]); b.box(0.05, 0.05, 0.7, STEEL, [x - 0.15, y + k + 0.3, z], { r: [0, 0.45, 0] }); }
  b.ball(0.14, '#ff4a34', [x, y + h + 0.12, z], {}, 8); for (const [k, a] of [[0.75, 0.4], [0.9, 2.6]]) b.add(new THREE.SphereGeometry(0.5, 12, 5, 0, 6.3, 0, 1), BONE, [x + Math.sin(a) * 0.45, y + h * k, z + Math.cos(a) * 0.45], { r: [Math.PI / 2 + 0.2, a, 0], s: [1, 0.6, 1] });
}
function radar(b: Build, x: number, y: number, z: number, k: number, turn: number) {
  b.tube(0.3 * k, 0.45 * k, 0.9 * k, STEEL, [x, y + 0.45 * k, z], {}, 12); b.add(new THREE.SphereGeometry(1.5 * k, 20, 8, 0, Math.PI * 2, 0, 0.95), BONE, [x - Math.sin(turn) * 0.9 * k, y + 0.95 * k, z - Math.cos(turn) * 0.9 * k], { r: [Math.PI / 2 - 0.35, turn, 0], s: [1, 1, 1] });
  b.tube(0.03 * k, 0.03 * k, 1.3 * k, GUN, [x + Math.sin(turn) * 0.45 * k, y + 1.65 * k, z + Math.cos(turn) * 0.45 * k], { r: [1.2, turn, 0] }, 6); b.ball(0.12 * k, '#a63a28', [x + Math.sin(turn) * 1.1 * k, y + 1.9 * k, z + Math.cos(turn) * 1.1 * k], {}, 8);
}
/** Columns of smoke that the map being built asked for. */
let plumes: [number, number, number, string][] = [];
/** Dark smoke far away, leaning with the wind. */
function smoke(b: Build, x: number, z: number, h: number, c = '#4b4a47') {
  if (!LITE) { plumes.push([x, z, h, c]); return; }
  for (let n = 0; n < 11; n++) { const t = n / 10; b.ball(2.4 + t * 7.5, c, [x + t * t * 26, t * h, z + Math.sin(n * 2.1) * 2.5], { s: [1.1, 0.85, 1] }, 8); }
}
/** Ridge tent. */
const tent = (b: Build, x: number, y: number, z: number, c: string, turn = 0) => { b.add(new THREE.CylinderGeometry(1.5, 1.5, 3.6, 3), c, [x, y + 0.75, z], { r: [Math.PI / 2, 0, turn], s: [1.1, 1, 1] }); };
const flat = (b: Build, x: number, y: number, z: number, n: number) => { b.box(1.2, 0.7, 1.2, STEEL, [x, y + 0.35, z]); b.ring(0.4, 0.04, GUN, [x, y + 0.72, z], { r: [Math.PI / 2, 0, 0] }); for (let k = 0; k < 3; k++) b.box(0.78, 0.03, 0.08, GUN, [x, y + 0.72, z], { r: [0, n + k * 1.047, 0] }); };
/** What stands on roofs in every theme. */
function roofs(b: Build, map: GameMap, share: number, salt: number, sheet: string[]) {
  for (const [x, z, k] of tops(map, share, salt)) {
    if (k < 0.16) mast(b, x, WALL, z, 4 + k * 12); else if (k < 0.3) tower(b, x, WALL, z, 2.2, sheet[0]); else if (k < 0.5) flat(b, x, WALL, z, k * 9);
    else if (k < 0.68) { b.tube(0.75, 0.75, 1.3, sheet[1], [x, 5.1, z], {}, 16); for (const y of [4.6, 5.6]) b.ring(0.75, 0.03, GUN, [x, y, z], { r: [Math.PI / 2, 0, 0] }); b.box(1.5, 0.25, 1.5, GUN, [x, 4.2, z]); }
    else if (k < 0.84) { for (let row = 0; row < 3; row++) for (let q = 0; q < 8; q++) { const a = q * 0.785 + row * 0.39; b.soft(0.62, 0.27, 0.36, q % 3 ? '#a89468' : '#9a8760', [x + Math.sin(a) * 0.82, 4.14 + row * 0.25, z + Math.cos(a) * 0.82], { r: [0, a, 0] }, 0.05); } } else radar(b, x, WALL, z, 0.8, k * 40);
  }
}
type Net = [string, string];
const NET: Net = ['#5d6844', '#46502f'], SANDNET: Net = ['#a48f62', '#83734c'], ICENET: Net = ['#c9d2d2', '#8f9c9c'];

export const THEMES: Record<string, Theme> = {
  harbour: {
    kind: 'works',
    wall: (i, j) => (i < 17 ? (j < 24 ? '#b8a77e' : '#a5765a') : i > 26 ? (j < 17 ? '#7f959c' : '#b3ab95') : j < 11 ? '#8c9673' : '#b9b3a2'),
    trim: '#7d7c72', roofs: ['#565c52', '#61675a', '#4d534a'], grout: '#6b695f', tile: [48, 7, 56],
    sky: [[0.98, 0.76, 0.54], [0.66, 0.7, 0.7], [0.32, 0.43, 0.52]], hemi: ['#e4e8ea', '#a58f68', 1.75], sun: ['#ffd9a6', 2.6], fog: '#cfc0a4', around: '#3a5f69', clouds: '#e8dcc8', wet: 0.36, cover: 0.55,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      roofs(b, map, 0.05, 3, [OLIVE, '#7b8070']);
      // Loading cranes along the quay
      for (const z of [30, 62, 88].map(e)) { const x = e(90), c = '#b98a34'; for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.5, 16, 0.5, c, [x + s * 2, 7, z + t * 2]); b.box(5, 0.7, 5, GUN, [x, 15, z]); b.box(24, 0.8, 1, c, [x - 6, 17.5, z]); b.box(2.4, 2, 2.4, STEEL, [x, 16.4, z]); b.box(0.08, 6, 0.08, INK, [x - 15, 14.2, z]); container(b, x - 15, 9, z, '#7a3f2c', Math.PI / 2); }
      for (const [x, z, c, k] of [[100, 40, '#59633f', 0], [100, 43, '#7a3f2c', 0], [100, 41.5, '#3f5a63', 2.5], [101, 72, '#3f5a63', 0], [101, 75, '#59633f', 0]] as [number, number, string, number][]) container(b, x + 100 * (G - 1), k - 1.2, z + (z < 60 ? 41 : 73) * (G - 1), c);
      // Patrol ships: hull, deck house, gun and mast
      for (const [x, z, k] of [[-24, e(62), 1.2], [e(86) + 40, e(50), 1.4], [e(40), e(100) + 26, 1.1], [e(28), -30, 1.3]]) { const c = '#6c7a80'; b.soft(6 * k, 3 * k, 26 * k, c, [x, 0, z], {}, 1.2); b.box(5.2 * k, 0.5, 20 * k, '#4d595e', [x, 1.6 * k, z]); b.box(3.6 * k, 3 * k, 7 * k, '#87949a', [x, 3.1 * k, z + 2 * k]); b.box(3.7 * k, 0.6 * k, 3 * k, '#22303a', [x, 4 * k, z - 0.4 * k]); b.tube(0.9 * k, 1.1 * k, 0.9 * k, c, [x, 2.2 * k, z - 7 * k], {}, 12); b.tube(0.12, 0.12, 4 * k, GUN, [x, 2.5 * k, z - 9 * k], { r: [Math.PI / 2 - 0.1, 0, 0] }, 8); mast(b, x, 4.5 * k, z + 3 * k, 6 * k); }
      smoke(b, e(150), -40, 80); smoke(b, -110, e(130), 66, '#5a5650');
      awning(b, e(42), e(6), 8, 'x', 1, ...NET); awning(b, e(36), e(60), 8, 'z', 1, ...NET); awning(b, e(84), e(48), 8, 'z', -1, ...SANDNET);
    },
  },
  bazaar: {
    kind: 'fair',
    wall: (i, j) => (j < 14 ? (i > 24 ? '#bf9a68' : '#a88a74') : j > 27 ? (i > 20 ? '#b4836a' : '#8d92a0') : i < 9 ? '#a0907e' : i > 38 ? '#93a08c' : '#c4ae82'),
    trim: '#8b7a5c', roofs: ['#5a5148', '#665c50', '#4e4640'], grout: '#6f6350', tile: [36, 18, 52],
    sky: [[0.78, 0.46, 0.32], [0.28, 0.27, 0.42], [0.06, 0.08, 0.18]], hemi: ['#cfd3f0', '#c99868', 1.95], sun: ['#ffd2a0', 1.9], fog: '#7c6a68', around: '#4a4038', clouds: '#8f6a60', wet: 0.12, cover: 0.42,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      roofs(b, map, 0.05, 11, ['#8a7a55', '#a98f63']);
      const lamp = ['#ffd98f'];
      for (const z of [35, 41, 50, 55].map(e)) bulbs(b, e(36), z, e(56), z, lamp); for (const x of [18, 24, 30, 62, 68].map(e)) bulbs(b, x, e(40), x, e(49), lamp);
      for (const x of [52, 60, 68].map(e)) bulbs(b, x, e(60), x, e(82), lamp); for (const x of [54, 62, 70].map(e)) bulbs(b, x, e(4), x, e(26), lamp); for (const z of [14, 24, 32].map(e)) bulbs(b, e(8), z, e(14), z, lamp); for (const z of [60, 68].map(e)) bulbs(b, e(6), z, e(12), z, lamp); for (const x of [16, 24].map(e)) bulbs(b, x, e(64), x, e(72), lamp);
      b.ball(15, '#fff3cf', [270, 160, -200], {}, 20);
      // The town beyond the walls: flat roofs, some lit windows
      for (let n = 0; n < 46; n++) { const a = (n / 46) * 6.28, r = (74 + rnd(n) * 26) * G, x = map.w + Math.cos(a) * r, z = map.h + Math.sin(a) * r, h = 8 + rnd(n + 3) * 14; b.box(11 + rnd(n + 1) * 7, h, 11 + rnd(n + 2) * 5, ['#8a7258', '#7d6a58', '#96805f'][n % 3], [x, h / 2 - 1.5, z], { r: [0, a, 0] }); if (n % 3 === 0) b.ball(0.5, '#ffd98f', [x - Math.cos(a) * 8, h * 0.6, z - Math.sin(a) * 8], {}, 6); }
      smoke(b, e(160), e(90), 84, '#3f3b3c'); smoke(b, -90, -80, 70, '#46403f');
      awning(b, e(20), e(40), 6, 'x', 1, ...SANDNET); awning(b, e(70), e(66), 8, 'x', 1, ...NET); awning(b, e(50), e(16), 6, 'z', 1, ...SANDNET); awning(b, e(70), e(40), 6, 'z', 1, ...NET); awning(b, e(14), e(10), 8, 'x', 1, ...SANDNET); awning(b, e(14), e(64), 8, 'x', 1, ...NET);
    },
  },
  glacier: {
    kind: 'snow',
    wall: (i, j) => (i < 17 && j < 18 ? '#a9705a' : i > 29 && j > 26 ? '#6f8d9e' : i > 13 && i < 33 && j > 13 && j < 34 ? '#a9b3b6' : i < 13 ? '#8b8f84' : '#7f9489'),
    trim: '#e8eef0', roofs: ['#eef3f6', '#e2eaef', '#f7fafb'], grout: '#8fa0aa', tile: [205, 13, 74],
    sky: [[0.8, 0.86, 0.88], [0.5, 0.64, 0.74], [0.22, 0.34, 0.5]], hemi: ['#e8f1f8', '#97a5b4', 1.75], sun: ['#ffeccc', 2.1], fog: '#c3d0d8', around: '#d3dee4', clouds: '#eef4f7', wet: 0, cover: 0.62,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      for (const [x, z, k] of tops(map, 0.1, 5)) {
        if (k < 0.5) pine(b, x, WALL, z, 0.8 + k); else if (k < 0.64) radar(b, x, WALL, z, 1, k * 30); else if (k < 0.8) mast(b, x, WALL, z, 5 + k * 4); else if (k < 0.92) tower(b, x, WALL, z, 2.4, '#7d8a86'); else { b.ball(1.5, '#e9eef0', [x, 4.5, z], {}, 14); b.tube(1.45, 1.5, 0.5, STEEL, [x, 4.2, z], {}, 16); }
      }
      mountains(b, map.w, map.h, G, '#6a7d8c');
      awning(b, e(14), e(11), 8, 'x', 1, ...ICENET); awning(b, e(76), e(65), 8, 'x', 1, ...ICENET);
    },
  },
  brine: {
    kind: 'works',
    wall: (i, j) => (j >= 24 ? '#ad8f5f' : i < 12 ? (j < 13 ? '#84906b' : '#b5aa8d') : i > 19 ? (j < 13 ? '#9c6a50' : '#b5aa8d') : '#7c9096'),
    trim: '#77756a', roofs: ['#5d5a50', '#69655a', '#524f47'], grout: '#69665c', tile: [52, 8, 54],
    sky: [[0.98, 0.7, 0.42], [0.72, 0.62, 0.54], [0.34, 0.38, 0.44]], hemi: ['#e8e4dc', '#b38c5c', 1.75], sun: ['#ffcf94', 2.6], fog: '#c9ab84', around: '#75674e', clouds: '#d9c3a2', wet: 0.33, cover: 0.5,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      roofs(b, map, 0.055, 9, [OLIVE, '#8d5a38']);
      // Storage tanks and a flare stack beyond the walls
      for (const [x, z, r] of [[-16, e(10), 10], [-18, e(34), 11], [e(64) + 16, e(18), 11], [e(64) + 18, e(44), 10], [e(20), -18, 10], [e(44), -20, 11], [e(30), e(72) + 20, 11]]) { b.tube(r, r, 9, '#b5b0a0', [x, 3, z], {}, 28); b.tube(r * 0.2, r, 1.4, '#a09b8c', [x, 8.2, z], {}, 28); b.tube(r + 0.03, r + 0.03, 0.9, '#a63a28', [x, 5.6, z], {}, 28); for (let k = 0; k < 9; k++) { const a = k * 0.3; b.box(0.9, 0.12, 0.7, GUN, [x + Math.sin(a) * (r + 0.4), k - 0.8, z + Math.cos(a) * (r + 0.4)], { r: [0, a, 0] }); } }
      for (const [x, z] of [[-10, e(62)], [e(64) + 14, e(70)]]) { mast(b, x, -1, z, 22); b.add(new THREE.ConeGeometry(0.8, 3.2, 8), '#ff9a3c', [x, 23.4, z]); b.add(new THREE.ConeGeometry(0.45, 2, 8), '#ffe08a', [x, 23, z]); smoke(b, x, z, 60, '#54504a'); }
      awning(b, e(28), e(50), 7, 'x', -1, ...NET); awning(b, e(10), e(50), 5, 'x', 1, ...NET); awning(b, e(50), e(50), 4, 'x', 1, ...SANDNET); awning(b, e(4), e(18), 6, 'z', 1, ...NET); awning(b, e(58), e(18), 6, 'z', -1, ...SANDNET);
    },
  },
  fair: {
    kind: 'fair',
    wall: (i, j) => (i + j < 20 ? '#a68c66' : i + j > 48 ? '#7f8f98' : i < 9 || i > 23 ? '#bba981' : '#8f8f78'),
    trim: '#7c7563', roofs: ['#6a6350', '#746c58', '#5f5948'], grout: '#8a7b5e', tile: [40, 24, 60],
    sky: [[0.96, 0.86, 0.68], [0.66, 0.76, 0.8], [0.28, 0.5, 0.7]], hemi: ['#f0f0e6', '#c9a468', 1.8], sun: ['#fff0cf', 2.7], fog: '#dccba4', around: '#c2a672', clouds: '#fbf2e0', wet: 0, cover: 0.4,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      roofs(b, map, 0.05, 21, ['#8a7a55', '#a98f63']);
      // Camp in the desert, dunes and flat-topped hills
      for (let n = 0; n < 14; n++) { const a = (n / 14) * 6.28, r = (62 + rnd(n) * 14) * G; tent(b, map.w + Math.cos(a) * r, -1.4, map.h + Math.sin(a) * r, n % 3 ? '#8a7f58' : '#6f7550', a); }
      for (let n = 0; n < 9; n++) { const a = (n / 9) * 6.28 + 0.5, r = (135 + rnd(n) * 40) * G, h = (20 + rnd(n + 4) * 22) * 1.6; b.tube(h * 0.75, h * 1.25, h, '#b0855a', [map.w + Math.cos(a) * r, h / 2 - 3, map.h + Math.sin(a) * r], { r: [0, n, 0] }, 7); b.tube(h * 0.76, h * 0.8, h * 0.16, '#8f6844', [map.w + Math.cos(a) * r, h * 0.8 - 3, map.h + Math.sin(a) * r], { r: [0, n, 0] }, 7); }
      for (const [x, z] of [[-8, -8], [e(64) + 8, -8], [-8, e(72) + 8], [e(64) + 8, e(72) + 8]]) tower(b, x, -1, z, 9, '#8a7a55');
      awning(b, e(30), e(24), 6, 'x', 1, ...SANDNET); awning(b, e(14), e(6), 6, 'x', 1, ...SANDNET); awning(b, e(50), e(66), 6, 'x', -1, ...NET);
    },
  },
  peak: {
    kind: 'snow',
    wall: (i, j) => (j < 12 ? '#8ea2a8' : j > 21 ? '#a27561' : i < 6 || i > 25 ? '#a89a80' : '#858d7c'),
    trim: '#eef3f5', roofs: ['#f4f8fa', '#e8eff3', '#ffffff'], grout: '#a3b3bd', tile: [205, 16, 82],
    sky: [[0.92, 0.9, 0.86], [0.56, 0.74, 0.86], [0.18, 0.42, 0.68]], hemi: ['#eef6fc', '#a3b3c2', 1.7], sun: ['#fff4dc', 2.2], fog: '#d6e2e9', around: '#e2ebf0', clouds: '#ffffff', wet: 0, cover: 0.45,
    scenery: (b, solid, map) => {
      const e = edge(map), G = map.k;
      const { w: W, h: H } = map;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = rnd(i * 13 + j * 7); if (!solid(i, j) || k < 0.92) continue; const [x, z] = at(i, j); if (k < 0.98) pine(b, x, WALL, z, 0.8 + rnd(i + j * 3) * 0.7); else if (k < 0.99) mast(b, x, WALL, z, 6); else radar(b, x, WALL, z, 1, i); }
      mountains(b, W, H, G, '#7b8c98');
      // Supply cable car
      for (const [x, z] of [[-6 * G, 10 * G], [70 * G, 62 * G]]) b.box(0.7, 18, 0.7, GUN, [x, 9, z]);
      const L = Math.hypot(76, 52), ang = -Math.atan2(52, 76); b.box(L * G, 0.07, 0.07, GUN, [32 * G, 17.5, 36 * G], { r: [0, ang, 0] });
      for (const [t, c] of [[0.22, OLIVE], [0.48, '#a63a28'], [0.77, OLIVE]] as [number, string][]) { const x = (-6 + 76 * t) * G, z = (10 + 52 * t) * G; b.box(0.1, 1.6, 0.1, GUN, [x, 16.7, z]); b.soft(2.6, 1.9, 1.8, c, [x, 15, z], { r: [0, ang, 0] }, 0.2); b.box(2.64, 0.5, 1.84, '#22303a', [x, 15.35, z], { r: [0, ang, 0] }); }
      awning(b, e(32), e(6), 8, 'x', 1, ...ICENET); awning(b, e(30), e(50), 5, 'x', 1, ...ICENET);
    },
  },
};

/** Splits scenery into squares, so whatever is behind the camera is not drawn at all. What lies outside the walls gets squares of its own. */
function chunks(scene: THREE.Group, g: THREE.BufferGeometry, mat: THREE.Material, W: number, H: number) {
  const NX = Math.round(W / 13), NZ = Math.round(H / 13), N = NX + 2, p = g.attributes.position.array, cells = Array.from({ length: N * (NZ + 2) }, () => [] as number[]), part = (v: number, size: number, n: number) => Math.max(0, Math.min(n + 1, Math.floor((v / (size * CELL)) * n) + 1)), out: THREE.Mesh[] = [];
  for (let t = 0; t < p.length; t += 9) cells[part((p[t + 2] + p[t + 5] + p[t + 8]) / 3, H, NZ) * N + part((p[t] + p[t + 3] + p[t + 6]) / 3, W, NX)].push(t / 3);
  for (const list of cells) {
    if (!list.length) continue;
    const q = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, part = new Float32Array(list.length * 3 * n), src = a.array;
      list.forEach((v, i) => { for (let k = 0; k < 3 * n; k++) part[i * 3 * n + k] = src[v * n + k]; });
      q.setAttribute(name, new THREE.BufferAttribute(part, n));
    }
    const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; q.computeBoundingSphere(); scene.add(m); out.push(m);
  }
  g.dispose(); return out;
}

/** Walls and floors. Pale parts are dry and rough, dark joints a little smoother. `wet` puts puddles in low spots that mirror the sky. */
function ground(o: { map: THREE.Texture; normalMap: THREE.Texture; vertexColors?: boolean }, wet: number) {
  if (LITE) return new THREE.MeshLambertMaterial(o);
  const m = new THREE.MeshStandardMaterial({ ...o, roughness: 0.9, metalness: 0, normalScale: new THREE.Vector2(1.25, 1.25) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `float lum = dot(diffuseColor.rgb, vec3(.33)), grain = noise2(vAt.xz * 9. + vAt.y * 7.); float roughnessFactor = clamp(.98 - .3 * lum + .1 * (grain - .5), .3, 1.);
        // Broad patches of dust and damp, so a repeating pattern does not show
        float broad = noise2(vAt.xz * .23 + vAt.y * .4) * .6 + noise2(vAt.xz * .9 + 7. + vAt.y) * .4; diffuseColor.rgb *= .84 + .3 * broad + .05 * (grain - .5);
        float pool = 0.; ${wet ? `{ float n = noise2(vAt.xz * .34 + 3.7) * .7 + noise2(vAt.xz * 1.5) * .22 + noise2(vAt.xz * 5.) * .08; pool = smoothstep(${(1 - wet).toFixed(2)}, ${(1.06 - wet).toFixed(2)}, n); float damp = smoothstep(${(0.86 - wet).toFixed(2)}, ${(1.03 - wet).toFixed(2)}, n); diffuseColor.rgb *= 1. - .42 * damp; roughnessFactor = mix(mix(roughnessFactor, .5, damp * .6), .05, pool); }` : ''}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, pool * .96));');
  };
  m.customProgramCacheKey = () => `ground${wet}`; return m;
}
const NOISE = /* glsl */ `
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y); }`;

/** Sky with a sun and drifting clouds. Colours of a theme are written as they look on a screen, so they are turned into light here. */
export function skyMaterial(theme: Theme, still = false) {
  const [c0, c1, c2] = theme.sky, light = (c: V3) => new THREE.Vector3(...c.map((v) => v ** 2.2)), cloud = new THREE.Color(theme.clouds), sun = new THREE.Color(theme.sun[0]);
  return new THREE.ShaderMaterial({
    uniforms: { c0: { value: light(c0) }, c1: { value: light(c1) }, c2: { value: light(c2) }, cc: { value: cloud }, sc: { value: sun }, dir: { value: SUN }, time: skyTime, cover: { value: theme.cover } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 cc; uniform vec3 sc; uniform vec3 dir; uniform float time; uniform float cover; varying vec3 p;\n${NOISE}
      float cloudy(vec2 q){ float a = .5, n = 0.; for (int i = 0; i < ${LITE || still ? 3 : 5}; i++) { n += a * noise2(q); q = q * 2.03 + 11.7; a *= .5; } return n; }
      void main(){ vec3 d = normalize(p); float h = max(d.y, 0.); vec3 c = mix(c0, c1, smoothstep(0., .3, h)); c = mix(c, c2, smoothstep(.22, .85, h));
        float s = max(dot(d, dir), 0.), low = pow(1. - h, 6.);
        c += sc * (pow(s, 7.) * .22 + pow(s, 60.) * .5) * (1. - .3 * h);
        // Clouds lie on a flat layer, so they shrink towards the horizon. Their edges towards the sun light up.
        vec2 q = d.xz / (h + .14) * 1.15 + vec2(time * .006, time * .0025); float n = cloudy(q), k = smoothstep(1. - cover, 1.22 - cover, n) * smoothstep(.015, .16, d.y);
        float thick = smoothstep(1.02 - cover, 1.4 - cover, cloudy(q + dir.xz * .16)); vec3 lit = cc * mix(1.18, .5, thick) + sc * pow(s, 5.) * .7 * (1. - thick * .7);
        c = mix(c, mix(lit, c0, low * .7), k * .92);
        ${still ? 'c += sc * pow(s, 400.) * 22.;' : `c += sc * (smoothstep(.9992, .9997, s) * ${LITE ? '1.2' : '26.'} + pow(s, 900.) * 1.4) * (1. - k);`}
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
const skyTime = { value: 0 };
export const moveSky = (t: number) => { skyTime.value = t; };

/** One upright picture that turns towards the camera, with smoke rolling up it. */
function plume(x: number, z: number, h: number, c: string, theme: Theme) {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { time: skyTime, dark: { value: new THREE.Color(c) }, haze: { value: new THREE.Color(theme.fog) }, sun: { value: new THREE.Color(theme.sun[0]) }, size: { value: new THREE.Vector2(h * 0.95, h * 1.25) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'uniform vec2 size; varying vec2 u; void main(){ u = uv; vec4 o = modelMatrix * vec4(0., 0., 0., 1.); vec3 to = normalize(vec3(cameraPosition.x - o.x, 0., cameraPosition.z - o.z)), side = vec3(to.z, 0., -to.x); gl_Position = projectionMatrix * viewMatrix * vec4(o.xyz + side * position.x * size.x + vec3(0., position.y * size.y, 0.), 1.); }',
    fragmentShader: `uniform float time; uniform vec3 dark; uniform vec3 haze; uniform vec3 sun; varying vec2 u;\n${NOISE}
      float puff(vec2 p){ float a = .5, n = 0.; for (int i = 0; i < 4; i++) { n += a * noise2(p); p = p * 2.05 + 3.3; a *= .5; } return n; }
      void main(){ float lean = u.y * u.y * .26, wide = .07 + .2 * pow(u.y, .7); vec2 q = vec2((u.x - .5 + .13 - lean) / wide, u.y); float s = q.x + (noise2(vec2(q.x * .7, u.y * 6. - time * .22)) - .5) * 1.1;
        vec2 n = vec2(q.x * 1.1, u.y * 9. / (.6 + u.y) - time * .16); float d = puff(n), lit = d - puff(n + vec2(-.22, -.28)); float a = smoothstep(1.1, .35, abs(s) + (1. - d) * .55) * smoothstep(1., .5, u.y) * smoothstep(0., .04, u.y);
        gl_FragColor = vec4(mix(dark * (.8 + lit * 2.2) + sun * max(0., lit) * .35, haze, .28 + .3 * u.y), a * .92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); m.position.set(x, -1, z); m.frustumCulled = false; return m;
}

/** The surroundings as models reflect them: the sky above, the colour of the ground below. */
export function reflections(renderer: THREE.WebGLRenderer, theme: Theme) {
  const s = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), skyMaterial(theme, true)), [h, sat, l] = theme.tile;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(h / 360, sat / 100, (l / 100) * 0.8), toneMapped: false })); s.add(dome, floor);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.02, 0.1, 100); p.dispose(); dome.geometry.dispose(); (dome.material as THREE.Material).dispose(); floor.geometry.dispose(); floor.material.dispose(); return t;
}

export function buildLevel(map: GameMap) {
  const scene = new THREE.Group(), theme = THEMES[map.id], { heights, props, w: W, h: H } = map;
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
      const base = new THREE.Color(theme.wall(ni / map.k, nj / map.k)), skirt = base.clone().multiplyScalar(0.55), trim = new THREE.Color(theme.trim);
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
    const face = new THREE.Color(theme.wall(i / map.k, j / map.k)).multiplyScalar(0.72), lip = new THREE.Color(theme.trim);
    for (const [di, dj, a, b, n] of [[-1, 0, [x0, z0], [x0, z1], [-1, 0, 0]], [1, 0, [x1, z1], [x1, z0], [1, 0, 0]], [0, -1, [x1, z0], [x0, z0], [0, 0, -1]], [0, 1, [x0, z1], [x1, z1], [0, 0, 1]]] as [number, number, number[], number[], number[]][]) {
      const low = solid(i + di, j + dj) ? y : map.floor[(j + dj) * W + i + di]; if (low >= y - 0.01) continue;
      const edge = Math.max(low, y - 0.14);
      if (edge > low) quad([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], edge, b[1]], [a[0], edge, a[1]]], n, 1, (edge - low) / 2, face);
      quad([[a[0], edge, a[1]], [b[0], edge, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], n, 1, 0.07, lip);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  chunks(scene, g, ground({ map: wallTex(theme.kind), normalMap: wallBump(theme.kind), vertexColors: true }, 0), W, H);

  const ft = floorTex(theme), fb = floorBump(); for (const q of [ft, fb]) q.repeat.set(W / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), ground({ map: ft, normalMap: fb }, theme.wet));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W, 0, H); floor.receiveShadow = true;
  scene.add(floor);
  const dim = new THREE.MeshBasicMaterial({ map: shade(map), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), low = new THREE.Mesh(floor.geometry.clone(), dim); low.rotation.copy(floor.rotation); low.position.copy(floor.position); low.position.y = 0.004; scene.add(low);
  if (tp.length) {
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2)); tg.computeVertexNormals();
    const top = new THREE.Mesh(tg, floor.material); top.castShadow = top.receiveShadow = true; scene.add(top); const over = new THREE.Mesh(tg.clone(), dim); over.position.y = 0.004; scene.add(over);
  }

  // --- Props ---
  const b = new Build();
  const cover = new Cover(map, theme.kind); scene.add(cover.group);
  for (const p of props) if (p.prop !== 'ride' && !TOUGH[p.prop]) drawProp(b, p.prop, theme.kind, rnd(p.x * 31 + p.y) * SHADES, [(p.x + 0.5) * CELL, p.base, (p.y + 0.5) * CELL]);
  const rides = props.filter((p) => p.prop === 'ride');
  if (rides.length) {
    const cx = (Math.min(...rides.map((p) => p.x)) + Math.max(...rides.map((p) => p.x)) + 1) * CELL / 2, cz = (Math.min(...rides.map((p) => p.y)) + Math.max(...rides.map((p) => p.y)) + 1) * CELL / 2;
    station(b, cx, cz);
  }
  // Bounce pads
  for (const [i, j] of map.pads) { const [x, z] = at(i, j); b.tube(0.92, 0.98, 0.1, AMBER, [x, 0.05, z], {}, 24); b.tube(0.74, 0.74, 0.04, INK, [x, 0.11, z], {}, 24); for (const r of [0.55, 0.3]) b.ring(r, 0.03, AMBER, [x, 0.13, z], { r: [Math.PI / 2, 0, 0] }); }
  if (map.ice.length) for (const [i, j, w, h] of map.ice) {
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(w * CELL, h * CELL), LITE ? new THREE.MeshPhongMaterial({ color: '#7fd0ee', shininess: 160, specular: '#ffffff', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }) : new THREE.MeshStandardMaterial({ color: '#6fb4d0', roughness: 0.08, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -1 }));
    ice.rotation.x = -Math.PI / 2; ice.position.set((i + w / 2) * CELL, 0.015, (j + h / 2) * CELL); ice.receiveShadow = true; scene.add(ice);
    for (let n = 0; n < 14; n++) b.box(0.6 + rnd(n) * 1.6, 0.012, 0.04, '#ffffff', [(i + 0.5 + rnd(n + 2) * (w - 1)) * CELL, 0.025, (j + 0.5 + rnd(n + 5) * (h - 1)) * CELL], { r: [0, rnd(n + 9) * 3, 0] });
  }
  const small = new Build(); decorate(small, theme, map, faces);
  theme.scenery(b, (i, j) => heights[j * W + i] === WALL, map);
  const paint = finish({ rough: 0.74, metal: 0.42 }); chunks(scene, b.geo(), paint, W, H); const details = chunks(scene, small.geo(), paint, W, H);

  // Site letters painted on the floor
  map.sites.forEach((s) => {
    const w = s.x1 - s.x0, h = s.z1 - s.z0;
    const t = canvasTex(512, (c, S) => {
      const color = AMBER;
      c.strokeStyle = color; c.lineWidth = 14; c.setLineDash([46, 26]); c.strokeRect(12, 12, S - 24, S - 24);
      c.globalAlpha = 0.85; c.fillStyle = color; c.beginPath(); c.arc(S / 2, S / 2, 128, 0, 7); c.fill();
      c.fillStyle = INK; c.font = "180px 'Russo One', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.name, S / 2, S / 2 + 10);
    }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set((s.x0 + s.x1) / 2, map.floorAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2) + 0.02, (s.z0 + s.z1) / 2); scene.add(m);
  });

  // --- Light, sea and sky ---
  scene.add(new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2] * (LITE ? 1.15 : 0.5)));
  const sun = new THREE.DirectionalLight(theme.sun[0], theme.sun[1] * (LITE ? 1.25 : 1.75));
  // The shadows cover the surroundings of the player and move along, see Stage.shadowsAt.
  sun.castShadow = true; const span = TOUCH ? 50 : 66, res = TOUCH ? 2048 : 3072; sun.shadow.mapSize.set(res, res);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 5 - (span - 46), far: 130 + (span - 46) });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const sea = new THREE.Mesh(new THREE.CircleGeometry(620, 48), new THREE.MeshBasicMaterial({ color: theme.around }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W, -1.5, H); scene.add(sea);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), skyMaterial(theme)); sky.renderOrder = -1; scene.add(sky);
  for (const [x, z, h, c] of plumes) scene.add(plume(x, z, h, c, theme)); plumes = [];
  return { group: scene, fog: theme.fog, cover, theme, sun, sky, details };
}

/** Round radar bunker in the middle of two maps. */
function station(b: Build, x: number, z: number) {
  b.tube(3.95, 4, 0.4, '#5c5a50', [x, 0.2, z], {}, 32); b.tube(3.5, 3.75, 2.2, '#8f8c7e', [x, 1.45, z], {}, 28); b.tube(3.8, 3.8, 0.3, '#6b695e', [x, 2.65, z], {}, 28); b.tube(1.5, 2.2, 0.7, OLIVE, [x, 3.1, z], {}, 20);
  // Slits, warning band and sandbags along the foot
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; b.box(1.1, 0.26, 0.2, INK, [x + Math.sin(a) * 3.55, 1.85, z + Math.cos(a) * 3.55], { r: [0, a, 0] }); b.box(1.3, 0.08, 0.26, GUN, [x + Math.sin(a) * 3.6, 2.03, z + Math.cos(a) * 3.6], { r: [0, a, 0] }); }
  b.tube(3.63, 3.66, 0.26, AMBER, [x, 1.25, z], {}, 28); for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2; b.box(0.2, 0.28, 0.02, INK, [x + Math.sin(a) * 3.65, 1.25, z + Math.cos(a) * 3.65], { r: [0, a, 0.6] }); }
  for (let row = 0; row < 2; row++) for (let k = 0; k < 26; k++) { const a = ((k + row / 2) / 26) * Math.PI * 2; if (k % 13 > 9) continue; b.box(0.84, 0.24, 0.34, k % 3 ? '#a89468' : '#978458', [x + Math.sin(a) * 3.82, 0.52 + row * 0.25, z + Math.cos(a) * 3.82], { r: [0, a, 0] }); }
  radar(b, x, 3.3, z, 1.55, 0.8);
}

interface Face { i: number; j: number; x: number; z: number; nx: number; nz: number }
/** Windows, doors, pipes, lamps and small things on walls and along their foot. They only stick out by a hand's width, so nobody bumps into them. */
function decorate(b: Build, theme: Theme, map: GameMap, faces: Face[]) {
  const { kind } = theme, paint = kind === 'snow' ? ['#59676b', '#8f4a34', OLIVE, '#4a6272'] : [OLIVE, '#6d4a34', '#4a6068', DARK_OLIVE, '#8a6f42'];
  faces.forEach(({ i, j, x, z, nx, nz }, n) => {
    const base = map.floor[j * map.w + i], k = rnd(i * 17.3 + j * 5.1 + nx * 3 + nz * 7), q = rnd(n + 0.7), ry = Math.atan2(nx, nz), c = paint[Math.floor(q * paint.length)], blocked = map.heights[j * map.w + i] > base;
    // u runs along the wall, y is height, o is how far out.
    const P = (u: number, y: number, o: number): V3 => [x + nz * u + nx * o, y, z - nx * u + nz * o], box = (w: number, h: number, d: number, col: string, u: number, y: number, o: number, tilt = 0) => b.box(w, h, d, col, P(u, y, o), { r: [0, ry, tilt] });
    if (k < 0.15) {
      // Window with steel shutters, some boarded up
      const y = 2.35, lit = q > 0.72; box(1.12, 1.22, 0.07, theme.trim, 0, y, 0.03); box(0.9, 1, 0.03, lit ? '#ffe6a0' : '#35506b', 0, y, 0.065); if (!lit) { box(0.09, 1.05, 0.005, '#6f93ad', -0.12, y, 0.083, -0.5); box(0.04, 0.95, 0.005, '#6f93ad', 0.06, y, 0.083, -0.5); }
      box(0.05, 1, 0.04, theme.trim, 0, y, 0.08); box(0.9, 0.05, 0.04, theme.trim, 0, y + 0.1, 0.08); box(1.28, 0.09, 0.2, theme.trim, 0, y - 0.64, 0.09);
      for (const s of [-1, 1]) { box(0.34, 1.12, 0.05, c, s * 0.76, y, 0.04); for (let m = 0; m < 6; m++) box(0.26, 0.05, 0.02, INK, s * 0.76, y - 0.42 + m * 0.165, 0.07); }
      if (kind === 'snow') b.ball(0.5, '#ffffff', P(0, y - 0.57, 0.11), { s: [1.2, 0.18, 0.24], r: [0, ry, 0] }, 9);
      else if (q < 0.3) for (const [m, t] of [[-0.3, 0.16], [0.04, -0.1], [0.33, 0.07]]) { box(1.16, 0.17, 0.03, '#8b7248', 0, y + m, 0.115, t); for (const s of [-1, 1]) box(0.03, 0.03, 0.02, INK, s * 0.5, y + m + s * t * 0.5, 0.135); }
      else if (q < 0.5) for (let m = 0; m < 5; m++) b.soft(0.36, 0.17, 0.2, m % 2 ? '#a89468' : '#978458', P(-0.36 + (m % 3) * 0.36 + (m > 2 ? 0.18 : 0), y - 0.5 + (m > 2 ? 0.15 : 0), 0.12), { r: [0, ry, 0] }, 0.05);
    } else if (k < 0.2 && !blocked) {
      // Door
      box(1.24, 2.36, 0.07, theme.trim, 0, base + 1.18, 0.03); box(1.02, 2.2, 0.05, c, 0, base + 1.12, 0.05); for (const s of [-1, 1]) for (const [y, h] of [[0.6, 0.7], [1.6, 0.85]]) box(0.36, h, 0.02, INK, s * 0.24, base + y, 0.073); for (const s of [-1, 1]) for (const [y, h] of [[0.6, 0.64], [1.6, 0.79]]) box(0.31, h, 0.02, c, s * 0.24, base + y, 0.078);
      box(1.02, 0.12, 0.01, AMBER, 0, base + 1.1, 0.09); for (let m = 0; m < 6; m++) box(0.08, 0.13, 0.012, INK, -0.4 + m * 0.16, base + 1.1, 0.092, 0.6); b.ball(0.045, STEEL, P(0.42, base + 1.08, 0.12), {}, 8); box(1.3, 0.06, 0.24, STEEL, 0, base + 2.44, 0.13); box(1.1, 0.02, 0.17, '#7a6a5a', 0, base + 0.012, 0.12);
    } else if (k < 0.29) {
      // Pipes with brackets and a valve
      for (const [u, r] of [[0.7, 0.07], [0.5, 0.045]]) { b.tube(r, r, WALL - base, kind === 'snow' ? '#7f8f98' : '#7d6248', P(u, (WALL + base) / 2, 0.1), {}, 8); for (const y of [0.7, 2.1, 3.4]) b.tube(r + 0.02, r + 0.02, 0.07, STEEL, P(u, y + base * (1 - y / WALL), 0.1), {}, 8); } box(0.44, 0.05, 0.05, STEEL, 0.6, 2.75, 0.05); b.ring(0.12, 0.022, '#a63a28', P(0.7, base + 1.35, 0.2), { r: [0, ry, 0] }); box(0.22, 0.025, 0.02, '#a63a28', 0.7, base + 1.35, 0.2);
    } else if (k < 0.39) {
      // Lamp
      box(0.14, 0.24, 0.05, INK, 0, 3.0, 0.03); b.tube(0.02, 0.02, 0.3, INK, P(0, 3.08, 0.17), { r: [Math.PI / 2, 0, -ry] }, 6); b.add(new THREE.ConeGeometry(0.2, 0.17, 12, 1, true), c, P(0, 3.0, 0.3)); b.add(new THREE.ConeGeometry(0.19, 0.16, 12, 1, true).scale(-1, 1, 1), BONE, P(0, 2.995, 0.3)); b.ball(0.075, '#fff3b0', P(0, 2.94, 0.3), {}, 8);
    } else if (k < 0.5) {
      // Warning plate, order of the day or a map on a board
      const y = Math.max(base, 0) + 1.65, t = (q - 0.5) * 0.12; box(0.86, 1.16, 0.012, INK, 0.012, y - 0.012, 0.008, t); box(0.84, 1.14, 0.014, BONE, 0, y, 0.012, t); box(0.74, 0.62, 0.006, c, 0, y + 0.16, 0.022, t); for (let m = 0; m < 3; m++) box(0.6 - m * 0.14, 0.055, 0.006, m ? STEEL : INK, 0, y - 0.27 - m * 0.095, 0.022, t);
      if (q < 0.4) { box(0.74, 0.62, 0.008, AMBER, 0, y + 0.16, 0.024, t); for (const s of [-1, 1]) box(0.09, 0.42, 0.006, INK, s * 0.1, y + 0.15, 0.031, s * 0.5 + t); box(0.4, 0.08, 0.006, INK, 0, y - 0.05, 0.031, t); }
      else if (q < 0.7) for (let m = -1; m <= 1; m++) for (const s of [-1, 1]) box(0.3, 0.09, 0.006, BONE, s * 0.1, y + 0.16 + m * 0.16, 0.03, s * -0.6); else { box(0.66, 0.54, 0.006, '#c9bf9c', 0, y + 0.16, 0.028, t); for (let m = 0; m < 4; m++) box(0.14 + rnd(m + n) * 0.2, 0.1, 0.006, m % 2 ? OLIVE : '#7f8f98', (rnd(m * 3 + n) - 0.5) * 0.36, y + 0.03 + m * 0.09, 0.033, m); b.ring(0.07, 0.01, '#a63a28', P(0.1, y + 0.2, 0.04), { r: [0, ry, 0] }); }
    } else if (k < 0.57) {
      // Vent, or an air conditioner above head height
      if (q < 0.5) { box(0.84, 0.56, 0.06, STEEL, 0, 3.05, 0.03); for (let m = 0; m < 5; m++) b.box(0.74, 0.03, 0.07, INK, P(0, 2.86 + m * 0.095, 0.06), { r: [0.5, ry, 0] }); }
      else { b.soft(0.94, 0.6, 0.3, '#e6e9ec', P(0, 3.05, 0.17), { r: [0, ry, 0] }, 0.05); b.ring(0.22, 0.02, STEEL, P(-0.14, 3.05, 0.325), { r: [0, ry, 0] }); b.tube(0.2, 0.2, 0.01, INK, P(-0.14, 3.05, 0.322), { r: [Math.PI / 2, 0, -ry] }, 14); for (let m = 0; m < 3; m++) box(0.36, 0.05, 0.01, STEEL, -0.14, 3.05, 0.33, m * 1.047); for (const s of [-1, 1]) box(0.05, 0.3, 0.26, INK, s * 0.34, 2.68, 0.14); }
    } else if (k < 0.64) {
      // Fuse box with a cable up the wall
      box(0.42, 0.56, 0.12, '#8f9aa5', -0.3, base + 1.55, 0.06); box(0.36, 0.5, 0.02, '#a9b4be', -0.3, base + 1.55, 0.125); box(0.16, 0.14, 0.01, AMBER, -0.3, base + 1.62, 0.137); box(0.03, 0.09, 0.012, INK, -0.3, base + 1.62, 0.142, -0.4); b.tube(0.018, 0.018, WALL - base - 1.8, INK, P(-0.38, (WALL + base + 1.8) / 2, 0.03), {}, 6); b.tube(0.018, 0.018, WALL - base - 1.8, INK, P(-0.24, (WALL + base + 1.8) / 2, 0.03), {}, 6);
    }
    // Razor wire on top of some walls
    if (k > 0.86) { b.coarse = true; for (let m = 0; m < 5; m++) b.add(new THREE.TorusGeometry(0.2, 0.014, 3, 9), '#9aa0a2', P(-0.8 + m * 0.4, WALL + 0.3, -0.1), { r: [0, ry + Math.PI / 2 + (m % 2 ? 0.35 : -0.35), 0] }); b.coarse = false; box(0.05, 0.5, 0.05, STEEL, -0.98, WALL + 0.3, -0.1); }
    // Along the foot of the wall: grass, gravel, snow drifts, bits of paper
    if (blocked || base > 0) return;
    if (kind === 'snow') { if (q < 0.55) b.ball(0.34, '#ffffff', P((k - 0.5) * 1.2, 0, 0.06), { s: [1.7 + k, 0.42 + q * 0.4, 0.8], r: [0, ry, 0] }, 9); }
    else if (q < 0.4) for (let m = 0; m < 6; m++) b.add(new THREE.ConeGeometry(0.025, 0.16 + rnd(n + m) * 0.16, 4), m % 2 ? '#6f7a42' : '#8a8a50', P((k - 0.5) * 1.4 + (rnd(n * 3 + m) - 0.5) * 0.34, 0.1, 0.05 + rnd(n + m * 5) * 0.1), { r: [(rnd(m + n) - 0.5) * 0.7, m, (rnd(m * 2 + n) - 0.5) * 0.7] });
    else if (q < 0.7) for (let m = 0; m < 4; m++) b.ball(0.035 + rnd(n + m) * 0.05, m % 2 ? '#a79a88' : '#8b8078', P((rnd(n * 7 + m) - 0.5) * 1.8, 0.02, 0.08 + rnd(n + m * 3) * 0.22), { s: [1.2, 0.7, 1] }, 5);
  });
  // Flat things on the ground: drains, hatches, papers
  for (let c = 0; c < map.w * map.h; c++) {
    if (!map.open(c) || map.floor[c] || map.ground[c]) continue; const k = rnd(c * 3.7), x = ((c % map.w) + 0.5) * CELL, z = (Math.floor(c / map.w) + 0.5) * CELL;
    if (map.siteAt(x, z) >= 0) continue;
    if (k < 0.022) { b.tube(0.52, 0.52, 0.012, '#4a5160', [x, 0.006, z], {}, 18); b.ring(0.5, 0.025, '#6b7482', [x, 0.006, z], { r: [Math.PI / 2, 0, 0] }); for (let m = -2; m <= 2; m++) b.box(0.7 - Math.abs(m) * 0.12, 0.02, 0.05, '#6b7482', [x, 0.008, z + m * 0.16]); }
    else if (k < 0.04) { b.box(0.9, 0.012, 0.5, '#4a5160', [x, 0.006, z]); for (let m = 0; m < 8; m++) b.box(0.05, 0.022, 0.46, '#8a93a0', [x - 0.38 + m * 0.109, 0.008, z]); }
    else if (k < 0.075) b.box(0.24, 0.008, 0.32, k < 0.06 ? BONE : '#a89468', [x + (k - 0.05) * 20, 0.008, z + (k - 0.06) * 30], { r: [0, k * 90, 0] });
  }
}
