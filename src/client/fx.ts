// Pooled effects: confetti, flying bullets, marks on walls, empty cases, dust, flashes and rings.
import * as THREE from 'three';
import { CELL, MAPS, type GameMap, type Prop } from '../sim/map.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Shell } from './arsenal.ts';
import { LITE, lamp } from './look.ts';
import { Smoke } from './smoke.ts';

const COLORS = ['#6b5a44', '#8f7f58', '#59633f', '#a39a86', '#6f777b', '#54493c', '#7a6a52'].map((c) => new THREE.Color(c));
const MAX = 420, TR = 90, MARKS = 150, CASES = 280, SPARKS = 120, AXIS = new THREE.Vector3(0, 0, 1);
/** Seconds that empty cases and dropped magazines stay on the floor. */
export const LITTER = 45;

type Mark = 'hole' | 'frost' | 'tag';
/** How a weapon's shots look: width, colour, speed in metres per second, streak length, and what they leave behind. */
interface Look { w: number; c: string; v: number; len: number; mark: Mark; size: number; dust: string }
const SHOT: Look = { w: 1, c: '#ffe9a0', v: 150, len: 3.4, mark: 'hole', size: 0.13, dust: '#d8cdb8' };
/** By weapon number. */
export const SHOTS: Look[] = [
  { ...SHOT, w: 0.9, len: 2.6, size: 0.11 }, { ...SHOT, w: 0.85, len: 2.6, size: 0.1 }, { ...SHOT, len: 4 }, { ...SHOT, w: 0.7, v: 120, len: 1.8, size: 0.085 }, { ...SHOT, w: 1.9, v: 240, len: 9, c: '#fff6d8', size: 0.24 },
  SHOT, SHOT, { ...SHOT, w: 0.95, c: '#ffcf7a', v: 170, len: 3, size: 0.12 }, { ...SHOT, w: 2.7, c: '#ffc27a', v: 260, len: 11, size: 0.34 }, { ...SHOT, c: '#ff7a2e', v: 140, len: 4.2, mark: 'tag', size: 0.17, dust: '#ffb27a' },
  { ...SHOT, w: 1.7, c: '#8fe3ff', v: 46, len: 1.7, mark: 'frost', size: 0.32, dust: '#dff6ff' }, { ...SHOT, w: 0.75, c: '#cfd8ff', v: 190, len: 3.2, size: 0.12 }, { ...SHOT, w: 1.5, c: '#ffc65c', v: 170, len: 5, size: 0.18 }, SHOT, { ...SHOT, w: 0.9, len: 2.2, size: 0.1 }, SHOT,
  { ...SHOT, w: 1.05, c: '#ffd884', v: 165, len: 4 }, { ...SHOT, w: 0.85, c: '#c4ffd2', len: 2.6, size: 0.1 }, { ...SHOT, w: 0.75, c: '#ffb45c', v: 115, len: 1.8, size: 0.11 }, { ...SHOT, w: 1.1, c: '#dfe8ff', v: 230, len: 6, size: 0.17 }, { ...SHOT, w: 1.15, c: '#ffb86a', v: 160, len: 4.4, size: 0.14 },
  { ...SHOT, w: 0.7, c: '#7be0a0', v: 90, len: 1.2, size: 0.07 }, { ...SHOT, w: 0.8, c: '#ffb45c', v: 110, len: 1.6, size: 0.1 }, { ...SHOT, w: 1.5, c: '#ffe2a0', v: 200, len: 5, size: 0.19 }, SHOT,
];
/** Props that are round, or smaller than the square they block. */
const ROUND: Partial<Record<Prop, number>> = { barrel: 0.86, vat: 0.97 };

const canvas = (s: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const holeTex = () => canvas(128, (g) => {
  // Chipped surface around a dark hole: many small uneven flakes instead of one outline, thin cracks, soot in the middle
  g.translate(64, 64); const rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  const soot = g.createRadialGradient(0, 0, 6, 0, 0, 52); soot.addColorStop(0, 'rgba(20,17,15,.6)'); soot.addColorStop(0.5, 'rgba(34,30,27,.22)'); soot.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = soot; g.fillRect(-64, -64, 128, 128);
  for (let k = 0; k < 90; k++) { const a = rnd(k) * 6.283, d = 8 + rnd(k + 200) ** 1.6 * 27, r = (1 - d / 46) * 8 * rnd(k + 400) + 1.4, v = Math.round(92 + rnd(k + 600) * 74); g.fillStyle = `rgba(${v},${v - 7},${v - 17},${0.35 + rnd(k + 50) * 0.5})`; g.beginPath(); for (let n = 0; n < 5; n++) { const b = a + n * 1.257, q = r * (0.6 + rnd(k * 7 + n) * 0.8); g[n ? 'lineTo' : 'moveTo'](Math.cos(a) * d + Math.cos(b) * q, Math.sin(a) * d + Math.sin(b) * q); } g.fill(); }
  g.strokeStyle = 'rgba(24,20,18,.6)'; for (let k = 0; k < 6; k++) { let a = k * 1.05 + rnd(k + 9) * 0.7, x = Math.cos(a) * 9, y = Math.sin(a) * 9; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); for (let n = 0; n < 4; n++) { a += (rnd(k * 5 + n) - 0.5) * 0.9; x += Math.cos(a) * (4 + rnd(k + n) * 6); y += Math.sin(a) * (4 + rnd(k + n) * 6); g.lineTo(x, y); } g.stroke(); }
  const r = g.createRadialGradient(0, 0, 4, 0, 0, 15); r.addColorStop(0, '#050404'); r.addColorStop(0.7, 'rgba(12,10,9,.96)'); r.addColorStop(1, 'rgba(24,20,18,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill();
});
const frostTex = () => canvas(128, (g) => {
  // Ice that grew outwards in needles
  g.translate(64, 64); const r = g.createRadialGradient(0, 0, 4, 0, 0, 46); r.addColorStop(0, 'rgba(240,252,255,.95)'); r.addColorStop(0.6, 'rgba(190,232,248,.6)'); r.addColorStop(1, 'rgba(170,220,245,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.9)'; for (let k = 0; k < 12; k++) { const a = k * 0.5236, l = 34 + ((k * 7) % 4) * 7, x = Math.cos(a), y = Math.sin(a); g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(x * l, y * l); for (const d of [0.45, 0.7]) for (const q of [-0.7, 0.7]) { g.moveTo(x * l * d, y * l * d); g.lineTo(x * l * d + Math.cos(a + q) * 10, y * l * d + Math.sin(a + q) * 10); } g.stroke(); }
});
const tagTex = () => canvas(128, (g) => {
  // Glowing marker paint around a hole
  g.translate(64, 64); g.fillStyle = 'rgba(255,122,46,.95)'; g.beginPath(); for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283, r = 27 + Math.sin(k * 2.4) * 8 + ((k * 7) % 5) * 2.4; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.fill(); for (let k = 0; k < 8; k++) { const a = k * 2.1, r = 42 + (k % 3) * 6; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 2 + (k % 3) * 1.6, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,214,150,.9)'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); g.fillStyle = '#1d1512'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
});
const starTex = () => canvas(128, (g) => {
  // Hot core with a few uneven tongues of flame
  g.translate(64, 64); const ball = (r: number, c: string[]) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); c.forEach((v, n) => q.addColorStop(n / (c.length - 1), v)); return q; };
  g.fillStyle = ball(62, ['rgba(255,190,90,.55)', 'rgba(255,130,40,.16)', 'rgba(255,90,20,0)']); g.fillRect(-64, -64, 128, 128);
  g.fillStyle = ball(58, ['rgba(255,240,200,1)', 'rgba(255,190,90,.8)', 'rgba(255,110,30,.25)', 'rgba(255,90,20,0)']); g.filter = 'blur(1.6px)';
  for (let k = 0; k < 9; k++) { const a = k * 0.698 + ((k * 37) % 7) * 0.07, l = 26 + ((k * 23) % 9) * 4, w = 0.1 + ((k * 13) % 5) * 0.022; g.beginPath(); g.moveTo(Math.cos(a - w * 3) * 9, Math.sin(a - w * 3) * 9); g.quadraticCurveTo(Math.cos(a - w) * l * 0.6, Math.sin(a - w) * l * 0.6, Math.cos(a) * l, Math.sin(a) * l); g.quadraticCurveTo(Math.cos(a + w) * l * 0.6, Math.sin(a + w) * l * 0.6, Math.cos(a + w * 3) * 9, Math.sin(a + w * 3) * 9); g.fill(); }
  g.fillStyle = ball(18, ['rgba(255,255,245,1)', 'rgba(255,236,180,.9)', 'rgba(255,200,110,0)']); g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill();
});

interface Bullet { on: boolean; at: number; far: number; a: THREE.Vector3; d: THREE.Vector3; q: THREE.Quaternion; look: Look; }
interface Loose { o: THREE.Object3D; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; life: number; low: number; flat: boolean }

export class Fx {
  map: GameMap = MAPS[0];
  private bits: THREE.InstancedMesh; private p = Array.from({ length: MAX }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0, life: 0 })); private n = 0; private busy = 0;
  private lines: THREE.InstancedMesh; private halo: THREE.InstancedMesh; private tr: Bullet[] = Array.from({ length: TR }, () => ({ on: false, at: 0, far: 0, a: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion(), look: SHOT })); private tn = 0;
  private marks: Record<Mark, { m: THREE.InstancedMesh; n: number; at: THREE.Vector3[] }>;
  private cases: THREE.InstancedMesh; private c = Array.from({ length: CASES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0, life: 0, s: 1, l: 1, low: 0, hit: 0 })); private cn = 0;
  readonly smoke: Smoke; private sparks: THREE.InstancedMesh; private k = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1, w: 1, low: 0 })); private kn = 0; private lively = 0;
  /** One light for all muzzle flashes and explosions. It stays in the scene, because adding a light would stall the picture. */
  light: THREE.PointLight | null = null; private glare = 0; private glareFor = 0.05;
  private rings: { m: THREE.Mesh; t: number; r: number }[] = []; private flashes: { m: THREE.Sprite; t: number; s: number }[] = [];
  private loose: Loose[] = [];
  private o = new THREE.Object3D(); private dir = new THREE.Vector3(); private none = new THREE.Matrix4().makeScale(0, 0, 0); private col = new THREE.Color();
  /** Called when an empty case first touches the floor. */
  onClink: ((x: number, z: number) => void) | null = null;

  constructor(private scene: THREE.Scene) {
    const pool = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.visible = false; for (let i = 0; i < n; i++) q.setMatrixAt(i, this.none); scene.add(q); return q; };
    this.bits = pool(new THREE.BoxGeometry(0.11, 0.02, 0.16), new THREE.MeshBasicMaterial(), MAX); for (let i = 0; i < MAX; i++) this.bits.setColorAt(i, COLORS[i % COLORS.length]);
    // A bullet is a bright core with a thin tail, inside a wider glow. The head is at z 0 and the tail at -1.
    const streak = (r: number) => new THREE.CylinderGeometry(r, r * 0.12, 1, 6, 1).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    this.lines = pool(streak(0.02), lamp(new THREE.MeshBasicMaterial({ color: '#fff1c8' }), 5), TR);
    this.halo = pool(streak(0.05), lamp(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 2.2), TR); for (let i = 0; i < TR; i++) this.halo.setColorAt(i, COLORS[1]);
    const mark = (t: THREE.Texture) => { const m = pool(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MARKS); m.renderOrder = 1; return { m, n: 0, at: Array.from({ length: MARKS }, () => new THREE.Vector3(0, -99, 0)) }; };
    this.marks = { hole: mark(holeTex()), frost: mark(frostTex()), tag: mark(tagTex()) };
    // Tube, rim and the dark hole where the bullet was
    const tube = new THREE.CylinderGeometry(0.018, 0.018, 0.085, 7), rim = new THREE.CylinderGeometry(0.021, 0.021, 0.009, 7).translate(0, 0.041, 0), hole = new THREE.CircleGeometry(0.0145, 7).rotateX(Math.PI / 2).translate(0, -0.0432, 0), shell = [tube, rim, hole].map((g, n) => { const v = n === 2 ? 0.12 : n ? 0.85 : 1; return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3)); });
    this.cases = pool(mergeGeometries(shell).rotateX(Math.PI / 2), LITE ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: '#fff2c0' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 }), CASES); for (let i = 0; i < CASES; i++) this.cases.setColorAt(i, COLORS[1]);
    this.sparks = pool(streak(0.012), lamp(new THREE.MeshBasicMaterial({ color: '#ffb04a' }), 5), SPARKS); this.smoke = new Smoke(scene, (x, y, z) => this.map ? this.ground(x, y, z) : 0);
    if (!LITE) { this.light = new THREE.PointLight('#ffb25c', 0, 13, 1.7); scene.add(this.light); }
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), new THREE.MeshBasicMaterial({ color: '#fff0d8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); this.rings.push({ m, t: 9, r: 1 }); }
    const star = starTex(); for (let i = 0; i < 8; i++) { const m = new THREE.Sprite(lamp(new THREE.SpriteMaterial({ map: star, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 4)); m.visible = false; scene.add(m); this.flashes.push({ m, t: 9, s: 1 }); }
  }

  /** Pieces in the given colours. They are larger and heavier than confetti. */
  bitsOf(x: number, y: number, z: number, n: number, v: number, colors: string[], size = 1.6, wide = 0.4) {
    this.busy = 2.6;
    for (let i = 0; i < n; i++) {
      const k = this.n++ % MAX, a = Math.random() * 6.28, u = v * (0.3 + Math.random() * 0.7); this.bits.setColorAt(k, this.col.set(colors[i % colors.length]));
      Object.assign(this.p[k], { x: x + Math.cos(a) * wide, y: y + (Math.random() - 0.5) * wide * 2, z: z + Math.sin(a) * wide, vx: Math.cos(a) * u, vy: 1 + Math.random() * v, vz: Math.sin(a) * u, r: Math.random() * 6, s: size * (0.5 + Math.random()), life: 0.9 + Math.random() * 1.2 });
    }
    this.bits.instanceColor!.needsUpdate = true;
  }
  /** Takes away what stuck to a prop that is gone, and lets cases that lay on it fall. */
  release(x: number, z: number, floor: number) {
    const on = (px: number, pz: number) => Math.abs(px - x) < CELL / 2 + 0.05 && Math.abs(pz - z) < CELL / 2 + 0.05;
    for (const k of Object.values(this.marks)) { k.at.forEach((p, i) => { if (p.y > floor + 0.05 && on(p.x, p.z)) { p.y = -99; k.m.setMatrixAt(i, this.none); } }); k.m.instanceMatrix.needsUpdate = true; }
    for (const c of this.c) if (c.life > 0 && c.low > floor + 0.05 && on(c.x, c.z)) Object.assign(c, { low: floor, spin: 9, vy: 0, vx: 0, vz: 0 }); for (const l of this.loose) if (on(l.x, l.z)) { l.flat = false; l.vy = l.vx = l.vz = 0; }
  }

  confetti(x: number, y: number, z: number, n: number, v = 4) {
    this.busy = 2.6;
    for (let i = 0; i < n; i++) {
      const j = this.n++ % MAX, q = this.p[j], a = Math.random() * 6.28, u = Math.random() * v; this.bits.setColorAt(j, COLORS[j % COLORS.length]);
      Object.assign(q, { x, y, z, vx: Math.cos(a) * u, vy: 1 + Math.random() * v, vz: Math.sin(a) * u, r: Math.random() * 6, s: 0.6 + Math.random(), life: 1.2 + Math.random() * 1.2 });
    }
    this.bits.instanceColor!.needsUpdate = true;
  }

  /** Sends a bullet from a to b once it has flown `after` metres elsewhere. It leaves a mark if there is a wall, a prop or the floor. */
  bullet(a: THREE.Vector3, b: THREE.Vector3, weapon: number, after = 0) {
    const t = this.tr[this.tn++ % TR]; t.d.copy(b).sub(a); t.far = t.d.length(); if (t.far < 0.05) return;
    t.d.normalize(); t.q.setFromUnitVectors(AXIS, t.d); t.a.copy(a); t.look = SHOTS[weapon] ?? SHOT; t.at = -after; t.on = true;
    this.halo.setColorAt((this.tn - 1) % TR, this.col.set(t.look.c)); this.halo.instanceColor!.needsUpdate = true;
  }
  /** Leaves a mark where a shot met a wall, a prop or the floor. */
  private strike(t: Bullet) {
    const e = this.o.position.copy(t.a).addScaledVector(t.d, t.far), h = this.map.raycast(e.x - t.d.x * 0.4, e.y - t.d.y * 0.4, e.z - t.d.z * 0.4, t.d.x, t.d.y, t.d.z, 0.75); if (!h) return;
    let x = e.x + t.d.x * (h.t - 0.4), y = e.y + t.d.y * (h.t - 0.4), z = e.z + t.d.z * (h.t - 0.4), nx = h.nx, nz = h.nz;
    const i = Math.floor((x - nx * 0.05) / CELL), j = Math.floor((z - nz * 0.05) / CELL), prop = this.map.props.find((q) => q.x === i && q.y === j && y > q.base + 0.01), r = prop && ROUND[prop.prop];
    if (r && !h.ny) {
      // Barrels and vats are round: carry on to the curved side.
      const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL, dx = t.d.x, dz = t.d.z, A = dx * dx + dz * dz, B = (x - cx) * dx + (z - cz) * dz, C = (x - cx) ** 2 + (z - cz) ** 2 - r * r, D = B * B - A * C; if (D < 0 || A < 1e-6) return;
      const s = (-B - Math.sqrt(D)) / A; x += dx * s; y += t.d.y * s; z += dz * s; nx = (x - cx) / r; nz = (z - cz) / r;
    } else if (r && h.ny && Math.hypot(x - (i + 0.5) * CELL, z - (j + 0.5) * CELL) > r) return;
    const k = this.marks[t.look.mark], o = this.o,
      // Marks far away are drawn larger, so whoever fired can still see where the shots land.
      size = t.look.size * 1.4 * (0.85 + Math.random() * 0.35) * Math.min(3, 1 + Math.max(0, t.far - 5) / 11);
    o.position.set(x + nx * 0.012, y + h.ny * 0.012, z + nz * 0.012); o.quaternion.setFromUnitVectors(AXIS, new THREE.Vector3(nx, h.ny, nz)); if (t.look.mark === 'hole' || h.ny) o.rotateZ(Math.random() * 6.28); else o.rotateZ(Math.random() * 6.28);
    o.scale.set(size, size, 1); o.updateMatrix(); k.at[k.n % MARKS].copy(o.position); k.m.setMatrixAt(k.n++ % MARKS, o.matrix); k.m.visible = true; k.m.instanceMatrix.needsUpdate = true; k.m.count = Math.min(MARKS, k.n);
    const dust = t.look.dust, far = 1 + Math.min(1.2, t.far / 30); this.smoke.add(x + nx * 0.08, y + h.ny * 0.08, z + nz * 0.08, nx * 1.5, h.ny * 1.3 + 0.35, nz * 1.5, (0.05 + size * 0.34) * far, 0.55, dust, 0, 0.34, 1.1); this.smoke.add(x + nx * 0.05, y + h.ny * 0.05, z + nz * 0.05, nx * 3.4 + (Math.random() - 0.5), h.ny * 3 + 0.5, nz * 3.4 + (Math.random() - 0.5), (0.03 + size * 0.16) * far, 0.34, dust, 0, 0.55, 1.2);
    if (t.look.mark === 'hole') this.spray(x, y, z, nx, h.ny, nz, 3, 4.5); this.bitsOf(x + nx * 0.08, y, z + nz * 0.08, 2, 1.6, [dust, '#8d8272'], 0.28, 0.03);
  }
  /** `heat`, `dense`, `grow` and `rise` as in Smoke. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, life: number, c: string, heat = 0, dense = 0.6, grow = 1, rise = 0) { this.smoke.add(x, y, z, vx, vy, vz, r, life, c, heat, dense, grow, rise); }
  /** Sparks that fly off in a direction, bounce and go out. */
  spray(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, v: number) {
    for (let i = 0; i < n; i++) { const u = v * (0.35 + Math.random()), life = 0.16 + Math.random() * 0.34; Object.assign(this.k[this.kn++ % SPARKS], { x, y, z, vx: (nx + (Math.random() - 0.5) * 1.5) * u, vy: (ny + (Math.random() - 0.3) * 1.4) * u, vz: (nz + (Math.random() - 0.5) * 1.5) * u, t: 0, life, w: 0.6 + Math.random() * 0.8, low: this.ground(x, y, z) + 0.01 }); }
    this.lively = 0.6;
  }
  /** A shot that met somebody: scraps of cloth, dust and, on armour, sparks. */
  hit(x: number, y: number, z: number, hard: boolean) {
    this.smoke.add(x, y, z, 0, 0.5, 0, 0.13, 0.45, '#cbb79a', 0, 0.55, 1.3); this.bitsOf(x, y, z, hard ? 9 : 4, 2.2, ['#6b6048', '#8f7f58', '#463f33'], 0.4, 0.06); this.spray(x, y, z, 0, 0.4, 0, hard ? 9 : 3, 4);
  }
  /** Somebody is out. */
  out(x: number, y: number, z: number) {
    for (let n = 0; n < 7; n++) { const a = n * 0.9; this.smoke.add(x, y - 0.4, z, Math.cos(a) * 1.7, 0.6, Math.sin(a) * 1.7, 0.24, 0.9, '#bcae96', 0, 0.42, 1.2); } this.bitsOf(x, y, z, 16, 3, ['#6b6048', '#8f7f58', '#463f33', '#59633f'], 0.55, 0.2);
  }

  /** Throws an empty case out of a weapon. `right` points out of its side. */
  shell(kind: Shell, p: THREE.Vector3, right: THREE.Vector3) {
    const i = this.cn++ % CASES, c = this.c[i], v = 1.7 + Math.random() * 0.9, size = { brass: [0.6, 0.62], long: [0.85, 1.05], red: [1.05, 0.85] }[kind];
    Object.assign(c, { x: p.x, y: p.y, z: p.z, vx: right.x * v + (Math.random() - 0.5) * 0.5, vy: 1.7 + Math.random() * 1.1, vz: right.z * v + (Math.random() - 0.5) * 0.5, rx: Math.random() * 6, ry: Math.random() * 6, spin: 14 + Math.random() * 16, life: LITTER, s: size[0], l: size[1], low: this.ground(p.x, p.y, p.z), hit: kind === 'red' ? 1 : 0 });
    this.cases.setColorAt(i, this.col.set({ brass: '#e9b83f', long: '#dca832', red: '#c8452e' }[kind])); this.cases.instanceColor!.needsUpdate = true; this.cases.count = Math.min(CASES, this.cn); this.cases.visible = true;
  }
  private ground(x: number, y: number, z: number) { const h = this.map.heightAt(x, z); return h <= y + 0.1 ? h : this.map.floorAt(x, z); }
  /** Lets a dropped magazine or weapon fall and lie on the floor for a while. The object keeps its place in the world. */
  drop(o: THREE.Object3D, vx: number, vy: number, vz: number, life: number, low = 0.05) {
    this.scene.add(o); if (this.loose.length > 24) this.clearLoose(this.loose.shift()!);
    this.loose.push({ o, x: o.position.x, y: o.position.y, z: o.position.z, vx, vy, vz, spin: 3 + Math.random() * 4, life, low, flat: false });
  }
  private clearLoose(l: Loose) { l.o.removeFromParent(); }

  /** Forgets marks and litter, for a new round or map. */
  clean() {
    for (const k of Object.values(this.marks)) { k.n = 0; k.m.visible = false; }
    for (const c of this.c) c.life = 0; this.cn = 0; this.cases.visible = false; for (const t of this.tr) t.on = false; for (const l of this.loose) this.clearLoose(l); this.loose = []; this.smoke.clean();
  }
  flash(p: THREE.Vector3, s = 1) {
    const f = this.flashes.find((q) => q.t > 0.06) ?? this.flashes[0]; f.t = 0; f.s = (0.42 + Math.random() * 0.2) * s; f.m.position.copy(p); f.m.material.rotation = Math.random() * 6.28; f.m.visible = true;
    this.smoke.add(p.x, p.y, p.z, (Math.random() - 0.5) * 0.3, 0.45, (Math.random() - 0.5) * 0.3, 0.05 * s, 0.45, '#d9d5cd', 0, 0.16, 1.4); this.glint(p, 9 * s, 0.05);
  }
  /** Lights up the surroundings for a moment. */
  glint(p: THREE.Vector3, power: number, time: number) { if (!this.light || power < this.light.intensity) return; this.light.position.copy(p); this.light.position.y += 0.15; this.light.intensity = this.glare = power; this.glareFor = time; this.light.distance = 6 + power * 0.25; }
  boom(x: number, y: number, z: number, r: number) {
    const q = this.rings.find((o) => o.t > 0.4) ?? this.rings[0]; q.t = 0; q.r = r * 1.15; q.m.position.set(x, y, z); q.m.visible = true; const S = this.smoke, any = Math.random;
    this.bitsOf(x, y + 0.3, z, Math.min(90, Math.round(r * 12)), 5 + r, ['#3a3431', '#5b534d', '#2a2523', '#7a6d5e'], 0.75); this.spray(x, y + 0.3, z, 0, 0.8, 0, Math.min(48, Math.round(r * 9)), 9 + r);
    this.flash(this.o.position.set(x, y + 0.5, z), r * 1.5); this.glint(this.o.position, 30 + r * 16, 0.22);
    // Fireball, then a column that rises, and a ring of dust along the floor
    for (let n = 0; n < 16; n++) { const a = n * 2.4, d = Math.sqrt(n / 16) * r * 0.42; S.add(x + Math.cos(a) * d, y + 0.35 + (n % 4) * 0.28, z + Math.sin(a) * d, Math.cos(a) * r * 0.9, 1.2 + any() * 2.4, Math.sin(a) * r * 0.9, r * (0.15 + (n % 3) * 0.05), 0.5 + any() * 0.4, '#2b2522', 1, 0.95, 0.8, 1.5); }
    for (let n = 0; n < 11; n++) { const a = n * 2.4; S.add(x + Math.cos(a) * r * 0.2, y + 0.5 + any() * 0.8, z + Math.sin(a) * r * 0.2, Math.cos(a) * 1.5, 2.2 + any() * 1.6, Math.sin(a) * 1.5, r * 0.19, 1.6 + any() * 1.1, n % 2 ? '#4a443f' : '#6a625a', 0.35, 0.62, 1.1, 0.9); }
    for (let n = 0; n < 14; n++) { const a = n * 0.449 + any() * 0.2; S.add(x, y + 0.2, z, Math.cos(a) * r * 3.4, 0.35, Math.sin(a) * r * 3.4, 0.4 + any() * 0.3, 1.1 + any() * 0.5, '#b7a88e', 0, 0.42, 1.2); }
  }
  /** White flash that spreads out, for a flashbang. */
  sparkle(x: number, y: number, z: number) { const q = this.rings.find((o) => o.t > 0.4) ?? this.rings[0]; q.t = 0; q.r = 2.4; q.m.position.set(x, y, z); q.m.visible = true; this.flash(this.o.position.set(x, y, z), 5); this.glint(this.o.position, 160, 0.3); this.spray(x, y, z, 0, 0.5, 0, 40, 11); for (let n = 0; n < 9; n++) { const a = n * 0.7; this.puff(x, y, z, Math.cos(a) * 3, 1, Math.sin(a) * 3, 0.4, 1.3, '#e4e7e8', 0, 0.5); } }

  update(dt: number) {
    const o = this.o;
    // Nothing in the air: skip the work and the upload to the graphics chip.
    this.busy -= dt; this.bits.visible = this.busy > 0;
    if (this.bits.visible) {
      for (let i = 0; i < MAX; i++) {
        const q = this.p[i];
        if (q.life > 0) {
          q.life -= dt; q.vy = Math.max(-2.2, q.vy - 9 * dt); q.vx *= 1 - 1.6 * dt; q.vz *= 1 - 1.6 * dt;
          q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt; q.r += dt * 7;
        }
        o.position.set(q.x, q.y, q.z); o.rotation.set(q.r, q.r * 0.7, 0); o.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 2) : 0); o.updateMatrix(); this.bits.setMatrixAt(i, o.matrix);
      }
      this.bits.instanceMatrix.needsUpdate = true;
    }
    this.fly(dt); this.fall(dt);
    this.smoke.update(dt); this.lively -= dt; this.sparks.visible = this.lively > 0;
    if (this.sparks.visible) {
      const v = this.dir;
      this.k.forEach((q, i) => {
        if (q.t >= q.life) { this.sparks.setMatrixAt(i, this.none); return; }
        q.t += dt; q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < q.low) { q.y = q.low; q.vy = Math.abs(q.vy) * 0.4; q.vx *= 0.6; q.vz *= 0.6; }
        const speed = v.set(q.vx, q.vy, q.vz).length() || 1, w = q.w * (1 - q.t / q.life); o.position.set(q.x, q.y, q.z); o.quaternion.setFromUnitVectors(AXIS, v.divideScalar(speed)); o.scale.set(w, w, Math.min(0.5, 0.03 + speed * 0.03)); o.updateMatrix(); this.sparks.setMatrixAt(i, o.matrix);
      }); this.sparks.instanceMatrix.needsUpdate = true;
    }
    if (this.light && this.light.intensity > 0) { this.light.intensity = Math.max(0, this.light.intensity - (this.glare / this.glareFor) * dt); }
    for (const q of this.rings) { if (q.t > 0.4) { q.m.visible = false; continue; } q.t += dt; const k = q.t / 0.4; q.m.scale.setScalar(q.r * (0.25 + 0.75 * Math.sqrt(k))); (q.m.material as THREE.MeshBasicMaterial).opacity = 0.07 * Math.max(0, 1 - k) ** 1.5; }
    for (const f of this.flashes) { f.t += dt; if (f.t > 0.06) f.m.visible = false; else f.m.scale.setScalar(f.s * (1 + f.t * 9)); }
  }

  private fly(dt: number) {
    let any = false; const o = this.o;
    this.tr.forEach((t, i) => {
      if (!t.on) { this.lines.setMatrixAt(i, this.none); this.halo.setMatrixAt(i, this.none); return; }
      any = true; const before = t.at; t.at += t.look.v * dt;
      if (before < t.far && t.at >= t.far) this.strike(t);
      const head = Math.min(t.at, t.far), tail = Math.max(0, t.at - t.look.len); if (tail >= t.far) t.on = false;
      const len = Math.max(0, head - tail), w = t.look.w;
      o.position.copy(t.a).addScaledVector(t.d, head); o.quaternion.copy(t.q); o.scale.set(w, w, t.on ? len : 0); o.updateMatrix(); this.lines.setMatrixAt(i, o.matrix); this.halo.setMatrixAt(i, o.matrix);
    });
    this.lines.visible = this.halo.visible = any; if (any) this.lines.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
  }
  private fall(dt: number) {
    const o = this.o; let moved = false; o.rotation.order = 'YXZ';
    for (let i = 0, n = Math.min(CASES, this.cn); i < n; i++) {
      const c = this.c[i]; if (c.life <= 0) continue;
      c.life -= dt;
      // Cases that lie still cost nothing until they shrink away.
      if (c.spin <= 0 && c.life > 0.5) continue;
      if (c.spin > 0) {
        c.vy -= 12 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.spin * dt; c.ry += c.spin * 0.4 * dt;
        const low = c.low + 0.014 * c.s;
        if (c.y < low) { c.y = low; c.rx = 0; if (!c.hit++) this.onClink?.(c.x, c.z); if (c.vy < -1.1) { c.vy *= -0.36; c.vx *= 0.5; c.vz *= 0.5; c.spin *= 0.6; } else c.spin = 0; }
      }
      // Small at first, because it leaves right next to the eye.
      const k = Math.max(0, Math.min(1, c.life * 2)) * Math.min(1, 0.45 + (LITTER - c.life) * 1.8); o.position.set(c.x, c.y, c.z); o.rotation.set(c.rx, c.ry, 0); o.scale.set(c.s * k, c.s * k, c.l * k); o.updateMatrix(); this.cases.setMatrixAt(i, o.matrix); moved = true;
    }
    o.rotation.order = 'XYZ'; if (moved) this.cases.instanceMatrix.needsUpdate = true;
    this.loose = this.loose.filter((l) => {
      l.life -= dt; if (l.life <= 0) { this.clearLoose(l); return false; }
      if (!l.flat) {
        l.vy -= 13 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.o.rotation.z += l.spin * dt; const low = this.ground(l.x, l.y, l.z) + l.low;
        if (l.y < low) { l.y = low; if (l.vy < -1.6) { l.vy *= -0.28; l.vx *= 0.45; l.vz *= 0.45; l.spin *= -0.5; } else { l.flat = true; l.o.rotation.set(0, l.o.rotation.y, Math.PI / 2); } }
        l.o.position.set(l.x, l.y, l.z);
      }
      if (l.life < 0.3) l.o.scale.setScalar(Math.max(0.01, (l.life / 0.3) * (l.o.userData.size ?? 1)));
      return true;
    });
  }
}
