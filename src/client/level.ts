// Scenery for every map: walls, floor, props and sky, merged into few meshes.
import * as THREE from 'three';
import { CELL, H, W, WALL, type GameMap } from '../sim/map.ts';
import { Build } from './build.ts';

const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const wallTex = () => canvasTex(256, (g, s) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
    const v = 226 + Math.floor(rnd(y * 7 + x) * 29); g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
  }
  g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 60; i++) g.fillRect(rnd(i) * s, rnd(i + 99) * s, 6 + rnd(i + 5) * 22, 3);
});
const floorTex = (t: Theme) => canvasTex(256, (g, s) => {
  g.fillStyle = t.grout; g.fillRect(0, 0, s, s);
  const [h, sat, l] = t.tile;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = rnd(y * 4 + x + 40); g.fillStyle = `hsl(${h + v * 6} ${sat + v * 10}% ${l + v * 9}%)`; g.beginPath();
    if (t.planks) g.rect(x * 64 + 1, y * 64 + 1, 62, 62); else g.roundRect(x * 64 + 2, y * 64 + 2, 60, 60, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(60,40,60,.09)'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(rnd(i) * s, rnd(i + 50) * s, 1 + rnd(i + 9) * 3, 0, 7); g.fill(); }
});

type V3 = [number, number, number];
export interface Theme {
  wall: (i: number, j: number) => string; trim: string; roofs: string[]; grout: string; tile: V3; planks?: boolean;
  sky: [V3, V3, V3]; hemi: [string, string, number]; sun: [string, number]; fog: string; around: string; clouds: string;
  scenery: (b: Build, solid: (i: number, j: number) => boolean) => void;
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

const THEMES: Record<string, Theme> = {
  brine: {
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
    wall: (i, j) => (j < 12 ? '#a7d3e8' : j > 21 ? '#f2b3bd' : i < 6 || i > 25 ? '#d8c3a5' : '#c7b5e0'),
    trim: '#ffffff', roofs: ['#f7fbff', '#eaf3fb', '#ffffff'], grout: '#c3d7e6', tile: [205, 34, 86],
    sky: [[0.95, 0.93, 0.92], [0.6, 0.82, 0.95], [0.2, 0.48, 0.8]], hemi: ['#eef8ff', '#a9c2dd', 1.7], sun: ['#fff4dc', 2.1], fog: '#dcebf5', around: '#e6f1f8', clouds: '#ffffff',
    scenery: (b, solid) => {
      const pine = (x: number, y: number, z: number, k: number) => { b.tube(0.16 * k, 0.2 * k, 0.8 * k, '#7a5236', [x, y + 0.4 * k, z], {}, 7); for (let n = 0; n < 3; n++) { b.add(new THREE.ConeGeometry((1.25 - n * 0.3) * k, 1.4 * k, 9), '#2f7a5a', [x, y + (1.3 + n * 0.85) * k, z]); b.add(new THREE.ConeGeometry((0.72 - n * 0.18) * k, 0.8 * k, 9), '#ffffff', [x, y + (1.64 + n * 0.85) * k, z]); } };
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (solid(i, j) && rnd(i * 13 + j * 7) > 0.86) { const [x, z] = at(i, j); pine(x, WALL, z, 0.8 + rnd(i + j * 3) * 0.7); }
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
function chunks(scene: THREE.Group, g: THREE.BufferGeometry, mat: THREE.Material) {
  const N = 4, p = g.attributes.position.array, cells = Array.from({ length: N * N }, () => [] as number[]), part = (v: number, size: number) => Math.max(0, Math.min(N - 1, Math.floor((v / (size * CELL)) * N)));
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
  const scene = new THREE.Group(), theme = THEMES[map.id], { heights, props } = map, snow = map.id === 'peak', fair = map.id === 'fair';
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const quad = (p: number[][], n: number[], w: number, h: number, c: THREE.Color, k0 = 1, k1 = 1) => {
    const [a, b, d, e] = p;
    for (const [v, u, t, k] of [[a, 0, 0, k0], [b, w, 0, k0], [d, w, h, k1], [a, 0, 0, k0], [d, w, h, k1], [e, 0, h, k1]] as [number[], number, number, number][]) {
      pos.push(...v); nor.push(...n); uv.push(u, t); col.push(c.r * k, c.g * k, c.b * k);
    }
  };
  const solid = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || heights[j * W + i] === WALL;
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
        const ox = n[0] * out, oz = n[2] * out;
        quad([[a[0] + ox, y0, a[1] + oz], [b[0] + ox, y0, b[1] + oz], [b[0] + ox, y1, b[1] + oz], [a[0] + ox, y1, a[1] + oz]], n, 1, (y1 - y0) / 2, c, k0, k1);
      };
      band(0, 0.5, skirt, 0.8, 1); band(0.5, 3.6, base, 0.86, 1.04); band(3.6, WALL + 0.12, trim, 1, 1, 0.07);
    }
    const roof = new THREE.Color(theme.roofs[Math.floor(rnd(j * W + i) * 3)]);
    quad([[x0, WALL, z1], [x1, WALL, z1], [x1, WALL, z0], [x0, WALL, z0]], [0, 1, 0], 1, 1, roof);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  chunks(scene, g, new THREE.MeshLambertMaterial({ map: wallTex(), vertexColors: true }));

  const ft = floorTex(theme); ft.repeat.set(W / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), new THREE.MeshLambertMaterial({ map: ft }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W, 0, H); floor.receiveShadow = true;
  scene.add(floor);

  // --- Props ---
  const b = new Build(), glass = new Build();
  for (const p of props) {
    const x = (p.x + 0.5) * CELL, z = (p.y + 0.5) * CELL, k = rnd(p.x * 31 + p.y);
    const wood = (fair ? ['#e58fb0', '#7fb7e8', '#f3d9a4'] : snow ? ['#bfe3f2', '#d6eefa', '#aed6ea'] : ['#c98d4e', '#b87a3f', '#d79c5b'])[Math.floor(k * 3)], edge = fair ? '#6b4a9c' : snow ? '#ffffff' : '#8c5a2e';
    if (p.prop === 'crate' || p.prop === 'tall') {
      for (let n = 0; n < (p.prop === 'tall' ? 2 : 1); n++) {
        const y = 0.55 + n * 1.1, tint = n && !fair && !snow ? '#d79c5b' : wood;
        b.box(1.92, 1.04, 1.92, tint, [x, y, z]);
        for (const s of [-1, 1]) { b.box(2, 0.16, 2, edge, [x, y + s * 0.47, z]); for (const t of [-1, 1]) b.box(0.18, 1.08, 0.18, edge, [x + s * 0.91, y, z + t * 0.91]); }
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
  theme.scenery(b, (i, j) => heights[j * W + i] === WALL);
  chunks(scene, b.geo(), new THREE.MeshLambertMaterial({ vertexColors: true }));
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
    m.rotation.x = -Math.PI / 2; m.position.set((s.x0 + s.x1) / 2, 0.02, (s.z0 + s.z1) / 2); scene.add(m);
  });

  // --- Light, sea and sky ---
  scene.add(new THREE.HemisphereLight(...theme.hemi));
  const sun = new THREE.DirectionalLight(...theme.sun);
  sun.position.set(W + 34, 52, H + 22); sun.target.position.set(W, 0, H); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 5, far: 130 });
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
