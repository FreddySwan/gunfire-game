// Brine Works scenery: walls, floor, props, sea and sky, merged into few meshes.
import * as THREE from 'three';
import { CELL, H, SITES, W, WALL, heights, props } from '../sim/map.ts';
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
const floorTex = () => canvasTex(256, (g, s) => {
  g.fillStyle = '#d9c9a3'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = rnd(y * 4 + x + 40); g.fillStyle = `hsl(${40 + v * 6} ${34 + v * 10}% ${72 + v * 9}%)`; g.beginPath(); g.roundRect(x * 64 + 2, y * 64 + 2, 60, 60, 7); g.fill();
  }
  g.fillStyle = 'rgba(90,60,20,.10)'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(rnd(i) * s, rnd(i + 50) * s, 1 + rnd(i + 9) * 3, 0, 7); g.fill(); }
});

function wallColor(i: number, j: number) {
  if (j >= 24) return '#f0b45c';                 // south street: apricot
  if (i < 12) return j < 13 ? '#8ccfb4' : '#f1e2bd'; // A side: mint, then cream
  if (i > 19) return j < 13 ? '#ef8a6c' : '#f1e2bd'; // B side: coral, then cream
  return '#7fc0d6';                              // mid: sky blue
}

export function buildLevel(scene: THREE.Scene) {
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
      const base = new THREE.Color(wallColor(ni, nj)), skirt = base.clone().multiplyScalar(0.55), trim = new THREE.Color('#fff6de');
      const band = (y0: number, y1: number, c: THREE.Color, k0: number, k1: number, out = 0) => {
        const ox = n[0] * out, oz = n[2] * out;
        quad([[a[0] + ox, y0, a[1] + oz], [b[0] + ox, y0, b[1] + oz], [b[0] + ox, y1, b[1] + oz], [a[0] + ox, y1, a[1] + oz]], n, 1, (y1 - y0) / 2, c, k0, k1);
      };
      band(0, 0.5, skirt, 0.8, 1); band(0.5, 3.6, base, 0.86, 1.04); band(3.6, WALL + 0.12, trim, 1, 1, 0.07);
    }
    const roof = new THREE.Color(['#c95f45', '#d9785a', '#b9543f'][Math.floor(rnd(j * W + i) * 3)]);
    quad([[x0, WALL, z1], [x1, WALL, z1], [x1, WALL, z0], [x0, WALL, z0]], [0, 1, 0], 1, 1, roof);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const walls = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: wallTex(), vertexColors: true }));
  walls.castShadow = walls.receiveShadow = true;
  scene.add(walls);

  const ft = floorTex(); ft.repeat.set(W / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), new THREE.MeshLambertMaterial({ map: ft }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W, 0, H); floor.receiveShadow = true;
  scene.add(floor);

  // --- Props ---
  const b = new Build(), glass = new Build();
  for (const p of props) {
    const x = (p.x + 0.5) * CELL, z = (p.y + 0.5) * CELL, k = rnd(p.x * 31 + p.y);
    const wood = ['#c98d4e', '#b87a3f', '#d79c5b'][Math.floor(k * 3)];
    if (p.prop === 'crate' || p.prop === 'tall') {
      for (let n = 0; n < (p.prop === 'tall' ? 2 : 1); n++) {
        const y = 0.55 + n * 1.1, tint = n ? '#d79c5b' : wood;
        b.box(1.92, 1.04, 1.92, tint, [x, y, z]);
        for (const s of [-1, 1]) { b.box(2, 0.16, 2, '#8c5a2e', [x, y + s * 0.47, z]); for (const t of [-1, 1]) b.box(0.18, 1.08, 0.18, '#8c5a2e', [x + s * 0.91, y, z + t * 0.91]); }
        // Pickle stencil on two sides
        for (const s of [-1, 1]) { b.ball(0.24, '#4f8a2c', [x + s * 0.93, y, z], { s: [0.25, 0.8, 1.4], r: [0.6, 0, 0] }, 10); b.ball(0.24, '#4f8a2c', [x, y, z + s * 0.93], { s: [1.4, 0.8, 0.25], r: [0, 0, 0.6] }, 10); }
      }
    } else if (p.prop === 'barrel') {
      b.tube(0.78, 0.78, 0.36, '#2f7fb8', [x, 0.2, z], {}, 18); b.tube(0.9, 0.78, 0.36, '#2f7fb8', [x, 0.38, z], {}, 18); b.tube(0.78, 0.9, 0.4, '#2f7fb8', [x, 0.76, z], {}, 18);
      b.tube(0.72, 0.72, 0.06, '#8fd0e0', [x, 1.0, z], {}, 18); for (const y of [0.16, 0.9]) b.ring(0.82, 0.05, '#f6c945', [x, y, z], { r: [Math.PI / 2, 0, 0] });
    } else if (p.prop === 'counter') {
      b.box(2, 0.86, 1.7, '#f4ead0', [x, 0.43, z]); b.box(2.02, 0.14, 1.9, '#1b8a84', [x, 0.96, z]);
      for (let n = 0; n < 3; n++) { b.tube(0.16, 0.16, 0.3, '#a9d86e', [x - 0.6 + n * 0.6, 1.17, z + (n % 2) * 0.2], {}, 10); b.tube(0.15, 0.15, 0.07, '#e8553a', [x - 0.6 + n * 0.6, 1.35, z + (n % 2) * 0.2], {}, 10); }
    } else if (p.prop === 'vat') {
      b.tube(0.99, 0.99, 0.35, '#39404f', [x, 0.17, z], {}, 22); b.tube(0.98, 0.98, 0.32, '#e8553a', [x, 3.05, z], {}, 22); b.tube(0.8, 0.98, 0.14, '#c63f2a', [x, 3.27, z], {}, 22);
      for (let n = 0; n < 9; n++) { const a = rnd(n + p.x) * 6.3, r = 0.2 + rnd(n * 3 + p.y) * 0.42; b.ball(0.2, n % 2 ? '#4f8a2c' : '#6fae3a', [x + Math.cos(a) * r, 0.6 + n * 0.26, z + Math.sin(a) * r], { s: [0.75, 1.9, 0.75], r: [rnd(n) * 2, 0, rnd(n + 7) * 2] }, 9); }
      glass.tube(0.95, 0.95, 2.55, '#d6f5a8', [x, 1.62, z], {}, 22);
    }
  }
  // Rooftop scenery on solid blocks
  const block = (i: number, j: number) => heights[j * W + i] === WALL;
  for (const [i, j, kind] of [[8, 22, 0], [21, 24, 1], [10, 17, 2], [22, 13, 0], [9, 1, 1], [23, 1, 2], [0, 18, 1], [30, 20, 0], [6, 30, 2], [25, 31, 1], [12, 21, 2], [19, 21, 0]] as number[][]) {
    if (!block(i, j)) continue;
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
    if (kind === 0) { b.tube(1.3, 1.5, 2.6, '#1b8a84', [x, 6.4, z], {}, 16); b.add(new THREE.ConeGeometry(1.7, 1.1, 16), '#e8553a', [x, 8.2, z]); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.16, 1.4, 0.16, '#39404f', [x + s, 4.6, z + t]); }
    if (kind === 1) { b.tube(0.55, 0.75, 6, '#d9785a', [x, 7, z], {}, 14); for (const y of [8.4, 9.5]) b.tube(0.68, 0.68, 0.4, '#fff6de', [x, y, z], {}, 14); }
    if (kind === 2) { b.box(2.4, 1.6, 2.4, '#f1e2bd', [x, 4.8, z]); b.add(new THREE.CylinderGeometry(1.75, 1.75, 2.5, 3), '#2f7fb8', [x, 6.0, z], { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.55] }); }
  }
  // Awnings and painted signs along openings
  const awn = (x: number, z: number, len: number, along: 'x' | 'z', out: number, c: string) => {
    const n = Math.round(len / 0.5);
    for (let k = 0; k < n; k++) { const o = (k + 0.5) * 0.5 - len / 2, cc = k % 2 ? '#fff6de' : c; if (along === 'x') b.box(0.5, 0.07, 1.3, cc, [x + o, 2.95, z + out * 0.6], { r: [out * 0.35, 0, 0] }); else b.box(1.3, 0.07, 0.5, cc, [x + out * 0.6, 2.95, z + o], { r: [0, 0, -out * 0.35] }); }
  };
  awn(28, 50, 7, 'x', -1, '#e8553a'); awn(10, 50, 5, 'x', 1, '#1b8a84'); awn(50, 50, 4, 'x', 1, '#e8553a'); awn(4, 18, 6, 'z', 1, '#1b8a84'); awn(58, 18, 6, 'z', -1, '#e8553a'); awn(31, 10, 0, 'x', 1, '#1b8a84');
  const pm = new THREE.Mesh(b.geo(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  pm.castShadow = pm.receiveShadow = true; scene.add(pm);
  scene.add(new THREE.Mesh(glass.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.38, shininess: 90, depthWrite: false })));

  // Site letters painted on the floor
  SITES.forEach((s, n) => {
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
  scene.add(new THREE.HemisphereLight('#dff3ff', '#d9a86a', 1.75));
  const sun = new THREE.DirectionalLight('#ffe9c2', 2.5);
  sun.position.set(W + 34, 52, H + 22); sun.target.position.set(W, 0, H); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 5, far: 130 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const sea = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshBasicMaterial({ color: '#2fa4b8' }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W, -1.5, H); scene.add(sea);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(250, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float h = max(p.y,0.); vec3 c = mix(vec3(1.,.86,.62), vec3(.45,.80,.88), smoothstep(0.,.28,h)); c = mix(c, vec3(.13,.50,.72), smoothstep(.25,.9,h)); float s = max(dot(p, normalize(vec3(.6,.55,.4))),0.); c += vec3(1.,.8,.5)*(pow(s,300.)*1.2 + pow(s,12.)*.18); gl_FragColor = vec4(c,1.); }',
  }));
  sky.position.set(W, 0, H); scene.add(sky);
  const cl = new Build();
  for (let n = 0; n < 14; n++) { const a = (n / 14) * 6.28 + rnd(n), r = 130 + rnd(n + 3) * 60, y = 34 + rnd(n + 8) * 40; for (let m = 0; m < 4; m++) cl.ball(7 + rnd(n * 4 + m) * 6, '#ffffff', [W + Math.cos(a) * r + (m - 1.5) * 9 * Math.sin(a), y + rnd(m + n) * 3, H + Math.sin(a) * r - (m - 1.5) * 9 * Math.cos(a)], { s: [1, 0.55, 1] }, 8); }
  scene.add(new THREE.Mesh(cl.geo(), new THREE.MeshBasicMaterial({ color: '#fffaf0', fog: false })));
  return { sky, sun };
}
