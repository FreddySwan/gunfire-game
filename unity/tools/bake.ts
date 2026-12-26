// Works out everything about the maps that never changes and writes it to unity/Assets/: collision, routes, houses and props
// in squares, which squares can be seen from where, shadows of the sun, and the postures of the soldiers. bake.mjs runs it once for each file.
// The browser game's own code builds all of it, so both games show the same place and the same people.
import './globals.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { CELL, WALL, MAPS, type GameMap } from '../../src/sim/map.ts';
import { CLASSES, FENCE, NADES, POINT, RAIDER, TOUGH, WARDEN, WEAPONS, type Role } from '../../src/sim/config.ts';
import { UK } from '../../src/client/i18n.ts';
import { BOT_NAMES } from '../../src/sim/people.ts';
import { THEMES, TURNS, aimSun, kit, land, loadScenery, plan, fences } from '../../src/client/level.ts';
import { Surfaces, type Shape } from '../../src/client/kit.ts';
import { Grid, type P3 } from '../../src/client/soup.ts';
import { container, plots, rnd, town, type Thing } from '../../src/client/town.ts';
import { crude } from '../../src/client/crude.ts';
import { SUN } from '../../src/client/look.ts';
import { loadMen, clips, bonesOf } from '../../src/client/body.ts';
import { FighterView } from '../../src/client/fighter.ts';
import { DEFS, PAINT } from '../../src/client/arsenal.ts';
// @ts-expect-error bake.mjs makes this one public
import { aimOf, cleared, sightParts } from './sights.ts';
import { model as modelPieces } from '../../src/client/guns.ts';
import { suitOf } from '../../src/client/paint.ts';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { laid, THINGS } from './outfits.ts';
import { FLYING, OWN, type Piece } from './arms.ts';
import { girder, riveter, spike, volt } from './guns.ts';
import * as PISTOLS from './pistols.ts';
import { FLING, GONE, TOSS, WOUND, apart, natural } from './hands.ts';
import { ninja, STANCES } from './ninja.ts';
import { ARMS, KINDS, PLAIN, TRICKS } from './next.ts';
import { type Land, FIELDS as OPEN } from './fields.ts';
import { DEN, den, type Block } from './dens.ts';
import { crest, homes, shaped } from './homes.ts';
import { byName, LAYERS } from './parts.ts';
import { DECOYS, yule } from './yule.ts';
import { cars } from './cars.ts';
import { CASES, CASE_PRICE, ITEMS, PATTERNS, RANKS, shopOf } from '../../src/sim/items.ts';
import { COLORS, ICONS, TITLES } from '../../src/sim/people.ts';
import { MASTERY_MAX, POOL, missionsOf } from '../../src/sim/progress.ts';
import { COUNT, J } from '../../src/client/motion.ts';
import { strideOf } from '../../src/client/gait.ts';

/** Maps that only this game has. What one of them has to offer beyond the others is left out where it is missing. */
interface Only { rooms?(h: House): boolean; posts?: number[]; items?: number[][]; dim?: number; bright?: number; firm?: boolean; land?: Land }
const FIELDS = [...OPEN, yule] as ((typeof OPEN)[0] & Only)[];
void container; void FENCE; await MeshoptSimplifier.ready;
/** A model as fine as it was made. */
const piecesOf = modelPieces as (id: string) => { body: THREE.BufferGeometry[]; clip: THREE.BufferGeometry[]; bolt: THREE.BufferGeometry | null; rounds: THREE.BufferGeometry | null; glass: THREE.BufferGeometry | null };
const fine = (id: string) => piecesOf(id).body[0];
const OUT = resolve(process.cwd(), 'unity/Assets/Resources/Baked'), MAPS_OUT = resolve(process.cwd(), 'unity/Assets/StreamingAssets/maps'); mkdirSync(OUT, { recursive: true }); mkdirSync(MAPS_OUT, { recursive: true });

// --- One file with a table of contents ------------------------------------------------------------
class Pack {
  private parts: Uint8Array[] = []; private at = 0; readonly head: Record<string, unknown> = {};
  /** Remembers numbers and returns where they are: start and length in bytes. */
  put(a: ArrayBufferView): [number, number] { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength).slice(), from = this.at; this.parts.push(b); this.at += b.length; const pad = (4 - (this.at % 4)) % 4; if (pad) { this.parts.push(new Uint8Array(pad)); this.at += pad; } return [from, b.length]; }
  save(name: string) { const h = new TextEncoder().encode(JSON.stringify(this.head)), pad = (4 - (h.length % 4)) % 4, n = new Uint32Array([h.length + pad]), f = resolve(OUT, name); const raw = Buffer.concat([new Uint8Array(n.buffer), h, new Uint8Array(pad).fill(32), ...this.parts]), zip = gzipSync(raw, { level: 6 }); writeFileSync(f, zip); console.log(name, (raw.length / 1e6).toFixed(1), 'MB, packed', (zip.length / 1e6).toFixed(1)); }
}

/** A shape as the engine wants it. `a` is colour (a hundredth of 255 / 100) and light, `b` surface, metal or lift, dirt or paint, and glow. */
class Mesh {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; a: number[] = []; b: number[] = []; ix: number[] = []; /** Two joints and how much each one pulls. */ bones: number[] = [];
  /** How many of `ix` belong to everything but the head, when that is known. */ bare = 0;
  get tris() { return this.ix.length / 3; }
  add(g: THREE.BufferGeometry, m = new THREE.Matrix4()) {
    const at = this.pos.length / 3, p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv'), mat = g.getAttribute('mat'), tint = g.getAttribute('tint'), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), M = mat.array as Uint8Array, T = tint.array as Uint8Array;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z); this.uv.push(u.getX(i), u.getY(i));
      this.a.push(T[i * 4], T[i * 4 + 1], T[i * 4 + 2], M[i * 4 + 2]); this.b.push(M[i * 4], M[i * 4 + 1], T[i * 4 + 3], M[i * 4 + 3]);
    }
    const ix = g.index!; for (let i = 0; i < ix.count; i += 3) this.ix.push(at + ix.getX(i), at + ix.getX(i + 2), at + ix.getX(i + 1));
    return at;
  }
  /** Takes over everything from another one. */
  join(m: Mesh) { const at = this.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'a', 'b', 'bones'] as const) for (const v of m[k]) this[k].push(v); for (const v of m.ix) this.ix.push(at + v); }
  save(p: Pack) {
    if (!this.ix.length) return null; const box = new THREE.Box3().setFromArray(this.pos);
    // Pictures repeat, so whole turns can go. Small numbers keep their precision when the engine packs them.
    for (const k of [0, 1]) { let sum = 0; for (let i = k; i < this.uv.length; i += 2) sum += this.uv[i]; const by = Math.round(sum / (this.uv.length / 2)); for (let i = k; i < this.uv.length; i += 2) this.uv[i] -= by; }
    // The engine reads whole numbers of eight bits wrongly, so they travel in the digits of larger ones.
    const n = this.pos.length / 3, look = new Float32Array(n * 2), pull = new Float32Array(this.bones.length / 4), { a, b, bones } = this, man = pull.length > 0, shine = (v: number) => Math.round(Math.min(1, (v / 255) * bright) * 3);
    for (let i = 0; i < n; i++) { const o = i * 4; look[i * 2] = a[o] + a[o + 1] * 256 + a[o + 2] * 65536; look[i * 2 + 1] = b[o] + a[o + 3] * 64 + (man ? Math.min(3, b[o + 2]) * 16384 + LIFTS.indexOf(b[o + 1]) * 65536 + shine(b[o + 3]) * 262144 : b[o + 2] * 16384 + shine(b[o + 3]) * 4194304); if (man) pull[i] = bones[o] + bones[o + 1] * 32 + bones[o + 2] * 1024; }
    return { n, t: this.tris, ...(this.bare ? { bare: this.bare } : {}), box: [...box.min.toArray(), ...box.max.toArray()].map((v) => +v.toFixed(3)), pos: p.put(new Float32Array(this.pos)), nor: p.put(new Float32Array(this.nor)), uv: p.put(new Float32Array(this.uv)), look: p.put(look), ix: p.put(new Int32Array(this.ix)), ...(man ? { pull: p.put(pull) } : {}) };
  }
}
/** How much brighter neutral pictures are shown, in tenths. */
const LIFTS = [10, 26, 90];
/** How much stronger lamps shine on a map at night. */
let bright = 1;
const S = new Surfaces([]);

// --- The map ---------------------------------------------------------------------------------------
await loadScenery(); await loadMen(); for (const f of FIELDS) THEMES[f.map.id] = f.themeOf(THEMES.valley as never);
/** The maps of the browser game, then those that only this game has. */
const PLACES = [...MAPS, ...FIELDS.map((f) => f.map)];
const ONLY = process.argv[2], sides = (id: string) => { const { floor, land: far, style } = THEMES[id]; return [floor.base[0], floor.dirt[0], floor.slab[0], far[0], ...[...style.walls, style.trim, style.base, style.roof].map((l) => l.s)]; };
// Every map asks for its pictures at once, so that all files count them the same way
new Surfaces([...sides('valley'), 'rusty_painted_metal', 'container_side', 'worn_corrugated_iron', 'weathered_planks', 'rock_face', 'rust_coarse_01', 'sandstone_blocks_05', ...kit.surfaces, ...MAPS.flatMap((m) => sides(m.id))]);
// After everything else, so that maps that were baked before keep their numbers
new Surfaces(['grass', 'foliage', 'straw', ...LAYERS]);
for (const map of PLACES.filter((m) => m.id === ONLY)) {
const { w: W, h: H } = map, theme = THEMES[map.id], style = theme.style, world = new Pack(), open = FIELDS.find((f) => f.map === map);
aimSun(map.id); const soils = open?.land;
/** How high the ground lies somewhere. Between known places it is made of two triangles, like the one that is drawn. */
const lay = (px: number, pz: number) => {
  if (!soils) return 0; const { w, y } = soils, x = Math.max(0, Math.min(w - 1.001, px / 4)), z = Math.max(0, Math.min(w - 1.001, pz / 4)), i = Math.floor(x), j = Math.floor(z), n = j * w + i, u = x - i, v = z - j;
  return u > v ? y[n] + (y[n + 1] - y[n]) * u + (y[n + w + 1] - y[n + 1]) * v : y[n] + (y[n + w + 1] - y[n + w]) * u + (y[n + w] - y[n]) * v;
}, lifted = (m: Mesh) => { if (soils) for (let k = 0; k < m.pos.length; k += 3) m.pos[k + 1] += lay(m.pos[k], m.pos[k + 2]); };
 bright = open?.bright ?? 1;
/** Squares are this many cells wide. */
const STEP = W > 128 ? 10 : 8, NX = Math.ceil(W / STEP), NZ = Math.ceil(H / STEP), square = (x: number, z: number) => Math.max(0, Math.min(NZ - 1, Math.floor(z / CELL / STEP))) * NX + Math.max(0, Math.min(NX - 1, Math.floor(x / CELL / STEP)));

const big = new Grid(S, STEP * CELL), small = new Grid(S, STEP * CELL), afar = new Grid(S, 1e6), things: Thing[] = [], houses = shaped(map.id, plots(map, style).filter((h) => !open?.wild(h)), (h) => !!open?.rooms?.(h)), dens = houses.filter((h) => open?.rooms?.(h));
for (const h of dens) h.top = DEN;
const dress = homes(map.id, style, big, small, things);
town(map, style, houses.filter((h) => !dens.includes(h)), big, small, things, dress.side, dress.fit); for (const h of houses) if (dens.includes(h)) dress.open(h); else dress.roof(h);
fences(map, theme.kind, small, things); theme.extra?.(map, afar, small, things); open?.grow(map, big, things);
// Sides of raised floors
const solid = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || map.heights[j * W + i] === WALL, lip = { ...style.trim, c: [0.85, 0.85, 0.85] as P3 };
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const y = map.floor[j * W + i]; if (!y || solid(i, j)) continue; const x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL, q = big.at(x0 + 1, z0 + 1);
  for (const [di, dj, a, b] of [[-1, 0, [x0, z0], [x0, z1]], [1, 0, [x1, z1], [x1, z0]], [0, -1, [x1, z0], [x0, z0]], [0, 1, [x0, z1], [x1, z1]]] as [number, number, number[], number[]][]) {
    const low = solid(i + di, j + dj) ? y : map.floor[(j + dj) * W + i + di]; if (low >= y - 0.01) continue; const s = a[0] + a[1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    q.quad([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], [di, 0, dj], [[s, -low], [s + l, -low], [s + l, -y], [s, -y]], style.base, [0.6, 0.6, 1, 1], [0.8, 0.8, 0.2, 0.2]);
    q.box([(a[0] + b[0]) / 2 + di * 0.03, y - 0.13, (a[1] + b[1]) / 2 + dj * 0.03], l, 0.135, 0.1, Math.atan2(di, dj), lip, { open: 'b', dirt: 0.2 });
  }
}

/** Walls are always there. Props and small things have a rough copy, or none, further away. */
const squares = Array.from({ length: NX * NZ }, () => ({ walls: new Mesh(), near: new Mesh(), far: new Mesh(), /** Things that can break: number, then where their corners start and how many there are, near and far. */ cuts: [] as number[][] })), outside = new Mesh();
const each = (g: Grid, f: (k: number, q: THREE.BufferGeometry) => void) => { for (const [key, soup] of (g as unknown as { cells: Map<string, { empty: boolean; raw(): THREE.BufferGeometry }> }).cells) if (!soup.empty) { const [x, z] = key.split(',').map(Number); f(square((x + 0.5) * STEP * CELL, (z + 0.5) * STEP * CELL), soup.raw()); } };
console.log('small soup', [...(small as unknown as { cells: Map<string, { ix: { length: number } }> }).cells.values()].reduce((n, q) => n + q.ix.length / 3, 0));
each(big, (k, g) => squares[k].walls.add(g)); each(small, (k, g) => squares[k].near.add(g)); each(afar, (_, g) => outside.add(g));

const shape = (s: Shape) => { const g = new THREE.BufferGeometry(), m = s.mat.slice(); for (let k = 0; k < m.length; k += 4) m[k] = S.layer(kit.surfaces[m[k]]); g.setAttribute('position', new THREE.BufferAttribute(s.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); g.setAttribute('mat', new THREE.BufferAttribute(m, 4)); g.setAttribute('tint', new THREE.BufferAttribute(s.tint, 4)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); return g; };
const models = open ? open.shapes(S) : new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>(), model = (n: string) => { let q = models.get(n); if (!q && n.startsWith('piece:')) models.set(n, (q = byName(S, n))); if (!q) { const b = kit.models[n][1] ?? kit.models[n][0]; models.set(n, (q = b.index.length / 3 > 800 ? [shape(crude(b, 750)), shape(crude(b, 220))] : [shape(b), shape(b)])); } return q; };
const placed: { model: string; x: number; y: number; z: number; turn: number; size?: Thing['size']; big: boolean; n?: number }[] = things.map((t) => ({ ...t, big: t.model === 'barrier' || !!(t as { big?: boolean }).big }));
map.props.forEach((p, n) => {
  if (p.prop === 'ride') return;
  const r = rnd(p.x * 31 + p.y), turn = Math.floor(rnd(p.x * 7 + p.y * 3) * 4) * (Math.PI / 2), v = Math.floor(r * 3);
  placed.push({ model: open ? open.modelFor(p.prop, p.x, p.y, v) : p.prop === 'counter' && theme.kind !== 'fair' && v === 2 ? 'block' : `${p.prop}${v}`, x: (p.x + 0.5) * CELL, y: p.base, z: (p.y + 0.5) * CELL, turn, big: true, n: TOUGH[p.prop] && !open?.firm ? n : undefined });
});
const rides = map.props.filter((p) => p.prop === 'ride'), middle = (a: number[]) => (Math.min(...a) + Math.max(...a) + 1) * CELL / 2;
if (rides.length) placed.push({ model: 'bunker', x: middle(rides.map((p) => p.x)), y: 0, z: middle(rides.map((p) => p.y)), turn: 0, big: true });
/** What houses with rooms are made of. They count on after the props. */
const blocks: Block[] = dens.flatMap((h, n) => den(S, h, n % (dens.length / 2 || 1)));
blocks.forEach((b, n) => { if (!b.g && !b.more) return; const q = squares[square((b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2)], a = q.near.ix.length, c = q.far.ix.length; for (const [to, k] of [[q.near, 0], [q.far, 1]] as [Mesh, number][]) { if (b.g) to.add(b.g); for (const [what, m] of b.more ?? []) to.add(what[k], m); } q.cuts.push([map.props.length + n, a, q.near.ix.length - a, c, q.far.ix.length - c]); });
const cover = new Mesh(), up = new THREE.Vector3(0, 1, 0);
for (const t of placed) {
  const k = t.size ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(up, t.turn), typeof k === 'number' ? new THREE.Vector3(k, k, k) : new THREE.Vector3(...k)), q = squares[square(t.x, t.z)], [fine, rough] = model(t.model), a = q.near.ix.length, b = q.far.ix.length;
  q.near.add(fine, m); if (t.big) { q.far.add(rough, m); cover.add(rough, m); } if (t.n !== undefined) q.cuts.push([t.n, a, q.near.ix.length - a, b, q.far.ix.length - b]);
}

// --- Shadows of the sun ----------------------------------------------------------------------------
// Everything stands on the ground, so the shadow over a place is one number: how high up it reaches.
const RES = 8, X = W * RES, Z = H * RES, px = CELL / RES, top = new Float32Array(X * Z);
function raster(m: Mesh) {
  for (let t = 0; t < m.ix.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.ix[t + k] * 3).map((i) => [m.pos[i] / px, m.pos[i + 1], m.pos[i + 2] / px]), x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(X - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), z0 = Math.max(0, Math.floor(Math.min(a[2], b[2], c[2]))), z1 = Math.min(Z - 1, Math.ceil(Math.max(a[2], b[2], c[2])));
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]); if (Math.abs(area) < 1e-6) continue;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const u = ((x + 0.5 - a[0]) * (c[2] - a[2]) - (z + 0.5 - a[2]) * (c[0] - a[0])) / area, v = ((b[0] - a[0]) * (z + 0.5 - a[2]) - (b[2] - a[2]) * (x + 0.5 - a[0])) / area; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; const y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]); if (y > top[z * X + x]) top[z * X + x] = y; }
  }
}
for (const q of squares) raster(q.walls); raster(cover);
for (const h of houses) for (let j = h.y * RES; j < (h.y + h.h) * RES; j++) for (let i = h.x * RES; i < (h.x + h.w) * RES; i++) top[j * X + i] = Math.max(top[j * X + i], h.top);
for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const c = Math.floor(j / RES) * W + Math.floor(i / RES); if (map.floor[c] && map.heights[c] !== WALL) top[j * X + i] = Math.max(top[j * X + i], map.floor[c]); }
/** Heights are kept in one byte up to this many metres. */
const HIGH = 10, flat = Math.hypot(SUN.x, SUN.z), sx = SUN.x / flat, sz = SUN.z / flat, tan = SUN.y / flat, shade = new Float32Array(X * Z), soil = new Float32Array(X * Z); if (soils) for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) soil[j * X + i] = lay((i + 0.5) * px, (j + 0.5) * px);
for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) {
  let y = 0; for (let s = 1.2; s * px * tan < HIGH; s += 0.75) { const a = Math.floor(i + 0.5 + sx * s), b = Math.floor(j + 0.5 + sz * s); if (a < 0 || b < 0 || a >= X || b >= Z) break; const q = top[b * X + a] + soil[b * X + a] - soil[j * X + i] - s * px * tan; if (q > y) y = q; } shade[j * X + i] = y;
}
const spots = plan(map, theme.kind !== 'snow').image as { data: Uint8Array; width: number; height: number }, ground = new Uint8Array(X * Z * 4);
const from = (x: number, z: number, k: number) => { const u = Math.max(0, Math.min(spots.width - 1.001, ((x + 0.5) / X) * spots.width - 0.5)), v = Math.max(0, Math.min(spots.height - 1.001, ((z + 0.5) / Z) * spots.height - 0.5)), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, at = (i: number, j: number) => spots.data[(j * spots.width + i) * 4 + k]; return (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - g) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * g; };
// Dirt, slabs, shadow, light from the sky
for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const o = (j * X + i) * 4; ground[o] = from(i, j, 0); ground[o + 1] = from(i, j, 1); ground[o + 2] = Math.min(255, Math.round((shade[j * X + i] / HIGH) * 255)); ground[o + 3] = from(i, j, 3); }
open?.paint(ground, X, Z, houses, map);

for (const q of squares) { lifted(q.walls); lifted(q.near); lifted(q.far); } for (const b of blocks) { const y = lay((b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2); b.lo = [b.lo[0], b.lo[1] + y, b.lo[2]]; b.hi = [b.hi[0], b.hi[1] + y, b.hi[2]]; }

// --- Ground: the fewest rectangles that cover every open cell ---------------------------------------
const earth = { pos: [] as number[], ix: [] as number[] }, done = new Uint8Array(W * H).fill(soils ? 1 : 0);
if (soils) {
  // Hills are drawn as they are, but not below houses
  const { w, y } = soils, under = (i: number, j: number) => houses.some((h) => i * 2 >= h.x && i * 2 + 2 <= h.x + h.w && j * 2 >= h.y && j * 2 + 2 <= h.y + h.h); for (let n = 0; n < y.length; n++) earth.pos.push((n % w) * 4, y[n], Math.floor(n / w) * 4);
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const n = j * w + i; if (!under(i, j)) earth.ix.push(n, n + 1, n + w + 1, n, n + w + 1, n + w); }
}
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  if (done[j * W + i] || solid(i, j)) continue; const y = map.floor[j * W + i], ok = (a: number, b: number) => a < W && b < H && !done[b * W + a] && !solid(a, b) && map.floor[b * W + a] === y;
  let w = 1; while (ok(i + w, j)) w++; let h = 1; while ([...Array(w).keys()].every((a) => ok(i + a, j + h))) h++;
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done[(j + b) * W + i + a] = 1;
  const k = earth.pos.length / 3, x0 = i * CELL, x1 = (i + w) * CELL, z0 = j * CELL, z1 = (j + h) * CELL; earth.pos.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0); earth.ix.push(k, k + 2, k + 1, k, k + 3, k + 2);
}

// --- What can be seen from where --------------------------------------------------------------------
const boxes = squares.map((q) => { const b = new THREE.Box3(); for (const m of [q.walls, q.near]) if (m.pos.length) b.union(new THREE.Box3().setFromArray(m.pos)); return b; });
/** Heights that the camera hangs at behind the shoulder: on flat ground, looking down, and looking down from a raised floor. */
const EYES = [2.3, 3, 3.9], row = Math.ceil((NX * NZ) / 8), seen = new Uint8Array(W * H * row * EYES.length), roofs = map.heights.map((v) => (v === WALL ? WALL : 0)), tall = Math.max(...boxes.map((b) => (b.isEmpty() ? 0 : b.max.y)));
// One looks through houses with windows and holes
for (const h of dens) for (let j = h.y; j < h.y + h.h; j++) for (let i = h.x; i < h.x + h.w; i++) roofs[j * W + i] = 0;
for (const h of houses.filter((q) => !dens.includes(q))) for (let j = h.y; j < h.y + h.h; j++) for (let i = h.x; i < h.x + h.w; i++) roofs[j * W + i] = Math.max(roofs[j * W + i], h.top);
const deep = roofs.map((_, c) => lay(((c % W) + 0.5) * CELL, (Math.floor(c / W) + 0.5) * CELL)), RAYS = 240, near = squares.map((_, k) => { const b = boxes[k], i0 = (k % NX) * STEP, j0 = Math.floor(k / NX) * STEP; return { b, i0, j0 }; }), squareOf = new Uint8Array(W * H).map((_, c) => Math.floor(Math.floor(c / W) / STEP) * NX + Math.floor((c % W) / STEP));
/** Marks every square that a line of sight reaches below its highest point. Lines pass over roofs. */
function look(x: number, y: number, z: number, at: number) {
  y += lay(x, z);
  for (let n = 0; n < RAYS; n++) {
    const a = ((n + 0.5) / RAYS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = Math.abs(CELL / dx), az = Math.abs(CELL / dz);
    let i = Math.floor(x / CELL), j = Math.floor(z / CELL), d = 0, slope = -Infinity, tx = ((dx > 0 ? i + 1 : i) * CELL - x) / dx, tz = ((dz > 0 ? j + 1 : j) * CELL - z) / dz;
    while (i >= 0 && j >= 0 && i < W && j < H) {
      const c = j * W + i, k = squareOf[c]; if (near[k].b.max.y >= y + (slope > 0 ? slope * Math.max(0, d - 1) : slope === -Infinity ? -9 : slope * (d + 3))) seen[at + (k >> 3)] |= 1 << (k & 7);
      const r = roofs[c] && roofs[c] + deep[c]; if (r) { const s = (r - y) / Math.max(d + (r > y ? 2 : 0), 0.01); if (s > slope) slope = s; }
      if (tx < tz) { d = tx; tx += ax; i += si; } else { d = tz; tz += az; j += sj; }
      if (y + slope * d > tall) break;
    }
  }
}
EYES.forEach((y, e) => {
  let sum = 0, cells = 0;
  for (let c = 0; c < W * H; c++) {
    if (map.heights[c] === WALL) continue; const x = (c % W) * CELL, z = Math.floor(c / W) * CELL, at = (e * W * H + c) * row; cells++;
    for (const [a, b] of [[0.1, 0.1], [1.9, 0.1], [0.1, 1.9], [1.9, 1.9]]) look(x + a, y, z + b, at);
    for (let k = 0; k < NX * NZ; k++) sum += (seen[at + (k >> 3)] >> (k & 7)) & 1;
  }
  console.log('squares', NX * NZ, 'seen from', y, 'on average', (sum / cells).toFixed(1));
});

// --- Routes ------------------------------------------------------------------------------------------
// Bots only ever walk to capture points, ammo boxes and the two bases, so all ways can be known beforehand.
const goals = [...map.points.map((p) => p.cell), ...map.ammoSpots.map(([x, z]) => map.cellAt(x, z)), ...(open?.posts ?? []), ...map.spawns.map((s) => map.cellAt(...s[2]))], routes = new Int32Array(goals.length * W * H);
goals.forEach((g, n) => routes.set(map.distanceField(g), n * W * H));
const edges = (map as unknown as { edges: Uint8Array }).edges, inside = (map as unknown as { inside: Uint8Array }).inside;

// Cells on even floor with nothing next to them. Whoever stands there cannot touch anything, so most steps need no closer look.
const easy = new Uint8Array(W * H); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const c = j * W + i, y = map.floor[c]; let ok = 1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = c + b * W + a; if (map.heights[q] !== y) ok = 0; } for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) { const q = c + b * W + a; if ((a < 2 && edges[q * 2 + 1]) || (b < 2 && edges[q * 2])) ok = 0; } easy[c] = ok; }
const rims = map.points.map((p, k) => {
  const pos: number[] = [], ix: number[] = [], N = 72, at = (n: number, r: number): P3 => { const a = (n / N) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, map.floorAt(x, z) + lay(x, z) + (soils ? 0.07 : 0.05), z]; };
  for (let n = 0; n < N; n++) { const [x, , z] = at(n + 0.5, POINT.r - 0.3); if (map.pointAt(x, z) !== k) continue; const q = [at(n, POINT.r), at(n + 1, POINT.r), at(n + 1, POINT.r - 0.2), at(n, POINT.r - 0.2)], i = pos.length / 3; if (Math.max(...q.map((v) => v[1])) - Math.min(...q.map((v) => v[1])) > 0.6) continue; pos.push(...q.flat()); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  return { pos: world.put(new Float32Array(pos)), ix: world.put(new Int32Array(ix)) };
});
// Bounce pads: a steel plate with a painted ring. Ice lies on the ground.
for (const [i, j] of map.pads) { const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, g = new Grid(S, 1e6), q = g.at(x, z); q.box([x, 0, z], 1.7, 0.05, 1.7, 0, { s: 'rust_coarse_01', size: 1.4, c: [0.6, 0.6, 0.6], metal: 0.4 }); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; q.box([x + Math.sin(a) * 0.72, 0.05, z + Math.cos(a) * 0.72], 1.5, 0.012, 0.12, a, { s: 'plain', c: [0.85, 0.5, 0.05], glow: 0.06 }); } each(g, (_, m) => squares[square(x, z)].walls.add(m)); }
const ice = new Mesh(); { const g = new Grid(S, 1e6); for (const [i, j, w, h] of map.ice) g.at(0, 0).quad([[i * CELL, 0.02, (j + h) * CELL], [(i + w) * CELL, 0.02, (j + h) * CELL], [(i + w) * CELL, 0.02, j * CELL], [i * CELL, 0.02, j * CELL]], [0, 1, 0], [[0, 0], [w, 0], [w, h], [0, h]], { s: 'plain', c: [0.42, 0.62, 0.72] }, [1, 1, 1, 1]); each(g, (_, m) => ice.add(m)); }
const rubble = [open?.map.id === 'steppe' ? 'chaff' : 'wood', 'torn'].map((n) => { const m = new Mesh(); m.add(model(n)[0]); return m; }), rim = new Mesh(); rim.add(land(map, theme, S));
const ammo = new Mesh(); ammo.add(simple(fine('ammo'), 0.003)); const beacon = new Mesh(); beacon.add(simple(fine('beacon'), 0.003)); const frag = new Mesh(); frag.add(simple(fine('nade0'), 0.002));
const col = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b].map((v) => +v.toFixed(4)); };
const all = (f: (q: (typeof squares)[0]) => number) => squares.reduce((n, q) => n + f(q), 0);
const triangles = ['triangles: walls', all((q) => q.walls.tris), 'near', all((q) => q.near.tris), 'far', all((q) => q.far.tris), 'outside', outside.tris, 'land', rim.tris, 'ground', earth.ix.length / 3];
// Walls are drawn together with whatever stands in front of them, because every single shape costs the processor time. What can break stays at the start.
for (const q of squares) { q.near.join(q.walls); q.far.join(q.walls); }
if (open?.items) Object.assign(world.head, { items: open.items, decoys: DECOYS.map(([name, r, h]) => [name, r, h]), lures: DECOYS.map(([, , , id]) => { const m = new Mesh(); m.add(model(id)[0]); return m.save(world); }), posts: open.posts!.length });
if (open?.dim) world.head.dim = open.dim;
Object.assign(world.head, {
  blocks: blocks.map((b) => [b.what, ...[...b.lo, ...b.hi].map((v) => +v.toFixed(3)), b.hp]), dens: dens.map((h) => [h.x, h.y, h.w, h.h]),
  land: soils ? { w: soils.w, y: world.put(soils.y) } : null, cars: open?.cars ?? [], racks: open?.racks ?? [],
  w: W, h: H, step: STEP, eyes: EYES, nx: NX, nz: NZ, row, heights: world.put(map.heights), floor: world.put(map.floor), edges: world.put(edges), inside: world.put(inside), easy: world.put(easy), seen: world.put(seen), routes: world.put(routes), goals,
  points: map.points.map((p, k) => ({ name: p.name, x: p.x, z: p.z, cell: p.cell, cells: p.cells, rim: rims[k] })), spawns: map.spawns.map((s) => s.map(([x, z]) => [x, z, +map.spawnYaw(x, z).toFixed(3)])), ammoSpots: map.ammoSpots, crateSpots: map.crateSpots,
  id: map.id, name: map.name, haze: theme.haze, snow: theme.style.snow ? 1 : 0, photo: theme.photo ?? map.id, kinds: world.put(open?.lanes ?? map.ground), props: map.props.map((p) => [p.prop, p.x, p.y, p.base, open?.firm ? 0 : TOUGH[p.prop]?.hp ?? 0]), ice: ice.save(world), rubble: rubble.map((m) => m.save(world)),
  ground: { data: world.put(ground), w: X, h: Z, high: HIGH }, earth: { pos: world.put(new Float32Array(earth.pos)), ix: world.put(new Int32Array(earth.ix)) },
  squares: squares.map((q, k) => ({ box: boxes[k].isEmpty() ? null : [...boxes[k].min.toArray(), ...boxes[k].max.toArray()], near: q.near.save(world), far: q.far.save(world), cuts: q.cuts })), outside: outside.save(world), rim: rim.save(world), ammo: ammo.save(world), beacon: beacon.save(world), frag: frag.save(world),
  sun: { dir: SUN.toArray(), color: col(theme.sun[2]), power: theme.sun[3], sky: theme.sky, fog: col(theme.fog), turn: (theme.sun[0] - TURNS[theme.photo ?? map.id]) / 360 },
  floors: [theme.floor.base, theme.floor.dirt, theme.floor.slab].map(([n, s, k]) => [S.layer(n), s, k]), wet: theme.floor.wet, names: BOT_NAMES,
});
console.log(...triangles);
world.save(resolve(MAPS_OUT, `${map.id}.bin`));
}
if (ONLY !== 'men') process.exit(0);

// --- Soldiers ----------------------------------------------------------------------------------------
interface Clip { at: number; n: number; hip: number[] }
/** All weapons in the order of the list, then the shapes that skins give to the melee weapon. */
const men = new Pack(), SHAPES = ['knife', 'axe', 'talon'], GUNS = WEAPONS.map((q) => q.id), BONES = COUNT + 1, rows: Float32Array[] = [], table: Record<string, Clip>[] = [];
const cloth = new Set(['cloth', 'cordura', 'knit', 'leather', 'steel', 'polymer']);
/** How much brighter a neutral picture is shown, in tenths. */
const lift = (layer: number, painted: boolean) => { const n = (S.names as string[])[layer]; return cloth.has(n) ? 26 : painted && /^arms/.test(n) ? 90 : 10; };
function body(role: Role, look: [number, number, number, number], lod: number) {
  const f = new FighterView(role, look, new THREE.MeshBasicMaterial(), [], lod), g = f.parts.lods[0], m = new Mesh(); m.add(g);
  const jo = g.getAttribute('skinIndex').array as Uint8Array, sh = g.getAttribute('skinWeight').array as Uint8Array, n = g.getAttribute('position').count;
  // Two joints for every corner are enough on a tablet, and cost half as much
  for (let i = 0; i < n; i++) { const o = [0, 1, 2, 3].map((k) => [jo[i * 4 + k], sh[i * 4 + k]]).sort((a, b) => b[1] - a[1]), all = o[0][1] + o[1][1] || 1, w = Math.round((o[0][1] / all) * 255); m.bones.push(o[0][0], o[1][0], w, 255 - w); m.b[i * 4 + 1] = lift(m.b[i * 4], false); }
  return m;
}
/** Keeps the triangles that `take` picks, and only the corners they need. */
function part(m: Mesh, take: (v: number) => boolean) {
  const to = new Map<number, number>(), q = new Mesh(); for (let i = 0; i < m.ix.length; i += 3) for (const v of take(m.ix[i]) ? m.ix.slice(i, i + 3) : []) { let n = to.get(v); if (n === undefined) { to.set(v, (n = to.size)); q.pos.push(...m.pos.slice(v * 3, v * 3 + 3)); q.nor.push(...m.nor.slice(v * 3, v * 3 + 3)); q.uv.push(...m.uv.slice(v * 2, v * 2 + 2)); for (const k of ['a', 'b', 'bones'] as const) q[k].push(...m[k].slice(v * 4, v * 4 + 4)); } q.ix.push(n); }
  return q;
}
// --- Realistic people, see people.mjs and people.py ---
const crowd = (() => {
  const b = gunzipSync(readFileSync(resolve(process.cwd(), 'unity/tools/people/people.gz'))), h = b.readUInt32LE(0), list = JSON.parse(b.subarray(4, 4 + h).toString()) as { corners: number; index: number; bare: number; at: number }[];
  return list.map((q) => { const o = b.byteOffset + 4 + h + q.at, c = b.buffer.slice(o, o + q.corners * 24 + q.index * 2); return { ...q, rows: new Int16Array(c, 0, q.corners * 12), ix: new Uint16Array(c, q.corners * 24, q.index) }; });
})();
/** The number that says that a surface is in the picture of the people. */
const PHOTO = 63;
/** Cloth and webbing of both sides, in light. Pictures of both are grey and reflect this much. */
const DYES = [['#83694a', '#5e4c31'], ['#434f5b', '#2a3239']].map((q) => q.map((c) => new THREE.Color(c))), GREY = 0.4;
/** The dark suits of the Hunter and the Infiltrator keep only a breath of the colour of their side. */
const SUITS: Record<number, THREE.Color[][]> = Object.fromEntries([[6, '#3b352f', '#2f363e'], [8, '#3b352f', '#2f363e']].map(([k, a, b]) => [k, [a, b].map((c) => [new THREE.Color(c), new THREE.Color(c)])]));
/** Who wears black gloves: the Commander. */
const GLOVES = 11;
/** One of the crowd in the colours of a side, with fewer triangles when `rough` and `bulk` metres thicker. The hands are those of the old figure, which know how to hold a weapon. */
function person(who: number, role: Role, rough: boolean, bulk = 0) {
  const q = crowd[who], m = new Mesh(), R = q.rows, tint = SUITS[who]?.[role === RAIDER ? 0 : 1] ?? DYES[role === RAIDER ? 0 : 1];
  for (let i = 0; i < q.corners; i++) {
    const o = i * 12, kind = R[o + 11], c = kind === 1 || kind === 2 ? tint[kind - 1] : null; m.pos.push(R[o] / 5000, R[o + 1] / 5000, R[o + 2] / 5000); const n = new THREE.Vector3(R[o + 3], R[o + 4], R[o + 5]).normalize(); if (bulk && R[o + 8] !== J.Head && R[o + 9] !== J.Head && m.pos[i * 3 + 1] > 0.4) { m.pos[i * 3] += n.x * bulk; m.pos[i * 3 + 2] += n.z * bulk; } m.nor.push(n.x, n.y, n.z); m.uv.push(R[o + 6] / 8192, R[o + 7] / 8192);
    m.a.push(...(c ? [c.r, c.g, c.b].map((v) => Math.min(255, Math.round((v / GREY) * 100))) : [100, 100, 100]), 255); m.b.push(PHOTO, 10, c ? kind : 0, 0); m.bones.push(R[o + 8], R[o + 9], R[o + 10], 255 - R[o + 10]);
  }
  const less = (from: number, to: number) => {
    let ix = new Uint32Array(q.ix.subarray(from, to));
    if (rough) { const more = new Float32Array(q.corners * 5); for (let i = 0; i < q.corners; i++) more.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5); ix = MeshoptSimplifier.simplifyWithAttributes(ix, new Float32Array(m.pos), 3, more, 5, [0.05, 0.05, 0.05, 0.6, 0.6], null, Math.floor((ix.length * 0.24) / 3) * 3, 0.05, ['Permissive'])[0] as Uint32Array<ArrayBuffer>; }
    const out: number[] = []; for (let i = 0; i < ix.length; i += 3) out.push(ix[i], ix[i + 2], ix[i + 1]); return out;
  };
  const low = less(0, q.bare), top = less(q.bare, q.index), old = body(role, [0, 0, 0, 0], rough ? 2 : 1), grip = (v: number) => [0, 1].reduce((n, k) => n + ([J.LeftHand, J.RightHand].includes(old.bones[v * 4 + k]) ? old.bones[v * 4 + 2 + k] : 0), 0);
  old.ix = old.ix.filter((_, i) => { const t = i - (i % 3); return Math.max(grip(old.ix[t]), grip(old.ix[t + 1]), grip(old.ix[t + 2])) > 60; });
  m.ix = low; const hands = part(old, () => true); if (who === GLOVES) { const on = S.layer('leather'); for (let i = 0; i < hands.a.length; i += 4) { hands.a.splice(i, 3, 2, 2, 2); hands.b.splice(i, 4, on, lift(on, false), 0, 0); } } return { body: m, hands, top };
}
/** Somebody complete: body, hands and what the class wears, and the head at the end. */
function complete(who: number, role: Role, rough: boolean, extra: Mesh, bulk = 0) {
  const p = person(who, role, rough, bulk), m = p.body, top = p.top; m.join(p.hands); m.join(extra); const bare = m.ix.length; m.ix.push(...top); const r = part(m, () => true); r.bare = bare; return r;
}
/** Arms alone, for the view through the player's own eyes. */
function arms(who: number, role: Role, extra: Mesh) {
  const p = person(who, role, false), m = p.body, on = new Set<number>([J.LeftArm, J.LeftForeArm, J.LeftHand, J.RightArm, J.RightForeArm, J.RightHand]), of = (v: number) => [0, 1].reduce((n, k) => n + (on.has(m.bones[v * 4 + k]) ? m.bones[v * 4 + 2 + k] : 0), 0), ix = m.ix; m.ix = [];
  for (let i = 0; i < ix.length; i += 3) if (Math.min(of(ix[i]), of(ix[i + 1]), of(ix[i + 2])) > 140) m.ix.push(ix[i], ix[i + 1], ix[i + 2]);
  // Of what the class wears only the forearms are ever seen
  const low = new Set<number>([J.LeftForeArm, J.LeftHand, J.RightForeArm, J.RightHand]);
  m.join(p.hands); m.join(part(extra, (v) => low.has(extra.bones[v * 4]))); return part(m, () => true);
}
/** How closely a weapon is looked at: in the player's own hands, in the hands of somebody close by, or further away. */
const CLOSE = [0, 1, 2];
function gun(id: string, level: number) {
  const m = new Mesh();
  if (OWN[id]) { for (const q of OWN[id]()) plain(m, lean(q, level), [0, 0, 0], -1, false); if (aimOf(id, same(id)).new) for (const s of sightParts(aimOf(id, same(id)), sightOf(id))) plain(m, s, [0, 0, 0], -1, false); m.pos = m.pos.map((v) => v * 1.06); return held(m); }
  for (const g of gunParts(id)) m.add(simple(cleared(g, aimOf(id, same(id)).clear), [0.0002, 0.0015, 0.003][level]), new THREE.Matrix4().makeScale(1.06, 1.06, 1.06));
  const aim = aimOf(id, same(id));
  if (aim.new) for (const s of sightParts(aim, sightOf(id))) plain(m, { ...s, g: s.g.clone().scale(1.06, 1.06, 1.06) }, [0, 0, 0], -1, false);
  // What a scan says about light is of no use here
  for (let i = 3; i < m.b.length; i += 4) m.b[i] = 0;
  return held(m);
}
/** Hangs a weapon on its joint. Painted corners stay marked, because skins dye them. */
function held(m: Mesh) { for (let i = 0; i < m.pos.length / 3; i++) { const o = i * 4; m.b[o + 1] = lift(m.b[o], m.b[o + 2] > 0); m.bones.push(COUNT, COUNT, 255, 0); } return m; }
/** A piece with as few triangles as one can see from where it is looked at. The smallest ones are left out far away. */
function lean(q: Piece, level: number): Piece {
  const g = q.g.clone(); g.deleteAttribute('uv'); const r = mergeVertices(g, 1e-5), p = r.getAttribute('position'), n = r.getAttribute('normal').array as Float32Array;
  const ix = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(r.index!.array), new Float32Array(p.array), 3, n, 3, [0.002, 0.002, 0.002], null, 0, [0.0003, 0.0012, 0.0035][level], ['ErrorAbsolute', ...(level ? ['Permissive' as const, 'Prune' as const] : [])])[0];
  r.setIndex(new THREE.BufferAttribute(ix, 1)); return { ...q, g: r };
}
/** All pieces of a weapon with its magazine in place, as fine as they were made. */
function gunParts(id: string) {
  const m = piecesOf(same(id));
  // What only the hand holds while loading is not on the weapon
  return [m.body[0], def(id).loose ? null : m.clip[0], m.bolt, m.rounds, aimOf(id, same(id)).new ? null : m.glass].filter((g): g is THREE.BufferGeometry => !!g);
}
/** The same geometry with fewer triangles. No surface moves further than `off` metres, so that plates never fall together and leave holes. */
function simple(g: THREE.BufferGeometry, off: number) {
  const p = g.getAttribute('position').array as Float32Array, n = p.length / 3, side = g.getAttribute('normal'), uv = g.getAttribute('uv'), more = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) more.set([side.getX(i), side.getY(i), side.getZ(i), uv.getX(i), uv.getY(i)], i * 5);
  // A photo that is wrapped around a model may not slide on it. Everywhere else corners may lose their seams.
  const photo = /^arms/.test((S.names as string[])[(g.getAttribute('mat').array as Uint8Array)[0]]), how = photo ? 0.05 : 0.004;
  const ix = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index!.array), p, 3, more, 5, [0.002, 0.002, 0.002, how, how], null, 0, off, off > 0.001 && !photo ? ['ErrorAbsolute', 'Permissive', 'Prune'] : ['ErrorAbsolute'])[0], to = new Map<number, number>(), from: number[] = [];
  const index = Uint32Array.from(ix, (v) => { let k = to.get(v); if (k === undefined) { to.set(v, (k = from.length)); from.push(v); } return k; }), r = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'mat', 'tint']) { const a = g.getAttribute(k), w = a.itemSize, src = a.array as Float32Array, out = new (src.constructor as Float32ArrayConstructor)(from.length * w); from.forEach((v, i) => { for (let q = 0; q < w; q++) out[i * w + q] = src[v * w + q]; }); r.setAttribute(k, new THREE.BufferAttribute(out, w, a.normalized)); }
  r.setIndex(new THREE.BufferAttribute(index, 1)); return r;
}

Object.assign(OWN, { volt, girder, riveter, spike }, PISTOLS);
/** Whose model a weapon is made from. */
const MADE: Record<string, string> = { blade: 'machete', torch: 'hose', javelin: 'rocket', mounted: 'organ', autocannon: 'organ', cannon: 'rocket', whisper: 'corker', chin: 'organ', pods: 'rocket', salvo: 'rocket', flak: 'rocket', volt: 'rattler', girder: 'labeler', riveter: 'chugger', spike: 'rocket', eagle: 'calmer' };
function same(id: string) { return MADE[id] ?? id; }
function same2(id: string) { return id === 'blade' ? id : id === 'knife' ? 'wrench' : same(id); }
/** Where the rounds leave weapons with a model of their own. */
const NEWER: Record<string, object> = { volt: { muzzle: -0.36, bore: 0.071 }, girder: { muzzle: -0.46, bore: 0.066 }, riveter: { muzzle: -0.525, bore: 0.07 }, spike: { muzzle: -0.68, bore: 0.1 }, 
  popper: { muzzle: -0.153, bore: 0.05, sight: 0.0662, port: [0.012, 0.055, -0.063] }, eagle: { muzzle: -0.22, bore: 0.058, sight: 0.081, port: [0.014, 0.066, -0.043], shell: 'brass' }, whisper: { muzzle: -0.334, bore: 0.053, sight: 0.0739, port: [0.013, 0.058, -0.055] },
  judge: { muzzle: -0.219, bore: 0.062, sight: 0.0848 }, calmer: { muzzle: -0.24, bore: 0.052 }, flare: { muzzle: -0.161, bore: 0.056, sight: 0.0808 } };
const def = (id: string) => (id === 'torch' ? { ...DEFS.hose, muzzle: -0.7, bore: 0.062 } : id === 'javelin' ? { ...DEFS.rocket, muzzle: -0.58, bore: 0.115 } : NEWER[id] ? { ...DEFS[same(id)], ...NEWER[id] } : DEFS[same(id)]), sightOf = (id: string) => aimOf(id, same(id)).sight ?? def(id).sight, dyes = (id: string) => (OWN[id] ? null : id === 'woofer' ? ['#2a2c2f', '#1b1d1f'] : PAINT[same(id)] ?? null);
const DIRS = 8, inv = (role: Role) => bonesOf(role).map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
/** Plays one movement on a figure and writes down where all its joints are. */
function record(weapon: number, n: number, dt: number, o: { v?: [number, number]; warm?: number; pose?: Record<string, unknown>; before?: (v: FighterView) => void; each?: (k: number) => Record<string, unknown>; /** Changes the posture afterwards. `k` runs from 0 to 1. */ bend?: (v: FighterView, k: number) => void }) {
  const v = new FighterView(WARDEN, [0, 0, 0, 0], new THREE.MeshBasicMaterial(), []), I = inv(WARDEN), p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, alive: true, ground: true, gold: false, weapon, even: true, floor: 0 }, [vx, vz] = o.v ?? [0, 0], at = rows.length, m = new THREE.Matrix4(), home = new THREE.Matrix4();
  const go = (h: number, more: Record<string, unknown>) => { p.x += vx * h; p.z += vz * h; (v as unknown as { ready: number }).ready = 1; v.update({ ...p, ...o.pose, ...more }, h); };
  const warm = o.warm ?? 2; for (let t = 0; t < warm - 1e-6; t += 1 / 60) go(1 / 60, o.each && warm < 0.1 ? o.each(0) : {}); o.before?.(v);
  for (let k = 0; k < n; k++) {
    // Small steps, because springs and turns inside depend on them
    for (let q = 0; q < 4; q++) go(dt / 4, o.each?.(k) ?? {});
    v.group.updateMatrixWorld(true); if (o.bend) { o.bend(v, k / Math.max(1, n - 1)); v.group.updateMatrixWorld(true); } home.copy(v.group.matrixWorld).invert(); const r = new Float32Array(BONES * 12);
    for (let j = 0; j < BONES; j++) { if (j < COUNT) m.multiplyMatrices(home, v.parts.joints[j].matrixWorld).multiply(I[j]); else m.multiplyMatrices(home, v.parts.gun.matrixWorld); const e = m.elements; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) r[j * 12 + a * 4 + b] = e[b * 4 + a]; }
    rows.push(r);
  }
  const r = rows[at], q = bonesOf(WARDEN)[0]; return { at, n, hip: [0, 1, 2].map((a) => +(r[a * 4] * q[0] + r[a * 4 + 1] * q[1] + r[a * 4 + 2] * q[2] + r[a * 4 + 3]).toFixed(4)) };
}
/** Every weapon of the browser game, then those that move like nothing else there. */
const SETS = [...GUNS, 'whisper', 'eagle', 'knife'];
SETS.forEach((id) => {
  const w = WEAPONS.findIndex((q) => q.id === same2(id)), t: Record<string, Clip> = {}, aim = clips.get('Rifle aim idle').sec, sit = clips.get('Crouch aim idle').sec;
  const st = (what: string, as = what) => { const f = STANCES[id]?.[what]; return { bend: (v: FighterView, k: number) => { natural(v, WARDEN, id, as); if (f) ninja(v, WARDEN, k, f); } }; }, toss = (f: typeof TOSS, as: string) => ({ bend: (v: FighterView, k: number) => { st('idle', as).bend(v, 0); ninja(v, WARDEN, k, f); } });
  // Loops have one row more, the same as the first, so that a place between two rows always has both
  t.idle = record(w, 25, aim / 24, { ...st('idle') }); t.sit = record(w, 21, sit / 20, { pose: { crouch: true }, ...st('sit') });
  for (let d = 0; d < DIRS; d++) {
    const a = (d / DIRS) * Math.PI * 2, back = Math.cos(a) < -0.35, cyc = strideOf(5.4, back) / 5.4; t[`run${d}`] = record(w, 25, cyc / 24, { v: [Math.sin(a) * 5.4, -Math.cos(a) * 5.4], warm: Math.ceil(2 / cyc) * cyc, ...st(back ? 'back' : 'run') });
    const slow = 1.45 / 2.6; t[`creep${d}`] = record(w, 17, slow / 16, { v: [Math.sin(a) * 2.6, -Math.cos(a) * 2.6], pose: { crouch: true }, warm: Math.ceil(2 / slow) * slow, ...st('sit') });
  }
  const s = strideOf(6.75) / 6.75; t.sprint = record(w, 25, s / 24, { v: [0, -6.75], pose: { sprint: true }, warm: Math.ceil(2 / s) * s, ...st('sprint') });
  t.air = record(w, 2, 0.02, { v: [0, -4], pose: { ground: false }, warm: 1, ...st('air') }); t.slide = record(w, 2, 0.01, { v: [0, -8], pose: { slide: true }, warm: 0.45, ...st('slide') });
  t.vault = record(w, 16, 0.6 / 15, { v: [0, -3.4], warm: 0.02, pose: {}, each: () => ({ vault: true, ground: false, rail: [0, 1.05, -1.2] }), ...st('vault') });
  if (WEAPONS[w].kind === 'melee') { t.swing = record(w, 21, 0.5 / 20, { ...(STANCES[id] ? st('swing') : { before: (v) => v.recoil() }) }); if (STANCES[id]) t.swing2 = record(w, 21, 0.5 / 20, st('swing2')); } else for (const n of apart(id) ? ['load', 'loadown'] : ['load']) t[n] = record(w, 41, WEAPONS[w].reload / 40, { pose: { reloading: true, ammo: 0 }, warm: 0.02, ...st(n) });
  t.toss = record(w, 29, 0.02, toss(TOSS, 'idle')); t.tossown = record(w, 29, 0.02, toss(FLING, 'own'));
  if (STANCES[id]?.own || apart(id)) t.own = record(w, 2, 0.02, st('own'));
  for (const [k, [head, way]] of [[false, Math.PI], [false, 0], [true, Math.PI]].entries()) t[`fall${k}`] = record(w, 31, 1.5 / 30, { before: (v) => v.flinch(head as boolean, way as number), each: () => ({ alive: false }) });
  table.push(t);
});
// Rows lie side by side in columns, because no picture may be higher than this. One weapon never spans two columns.
const HOLD = 3, starts = table.map((t) => t.idle.at), EACH = Math.max(...starts.map((from, k) => (starts[k + 1] ?? rows.length) - from)), TALL = EACH * HOLD, COLS = Math.ceil(SETS.length / HOLD);
table.forEach((t, k) => { const to = Math.floor(k / HOLD) * TALL + (k % HOLD) * EACH; for (const c of Object.values(t)) c.at += to - starts[k]; });
const LINE = BONES * 12, half = new Uint16Array(COLS * TALL * LINE);
starts.forEach((from, k) => { for (let n = from; n < (starts[k + 1] ?? rows.length); n++) { const y = table[k].idle.at - Math.floor(k / HOLD) * TALL + n - from; if (y >= TALL) throw new Error('column'); for (let i = 0; i < LINE; i++) half[(y * COLS + Math.floor(k / HOLD)) * LINE + i] = THREE.DataUtils.toHalfFloat(rows[n][i]); } });
console.log('rows of joints', rows.length, 'in', COLS, 'columns of', TALL);
/** Things without joints. Neutral pictures are shown brighter, as on people. */
const thing = (id: string) => { const m = new Mesh(); m.add(simple(fine(id), 0.002)); for (let i = 0; i < m.b.length; i += 4) { const k = lift(m.b[i], false) / 10; for (let q = 0; q < 3; q++) m.a[i + q] = Math.min(255, Math.round(m.a[i + q] * k)); } return m.save(men); };
/** The picture of a surface laid on from the side that a corner faces, four times in a metre. */
const flat = ([x, y, z]: number[], n: number[]) => { const [a, b, c] = n.map(Math.abs); return (b > a && b > c ? [x, z] : a > c ? [z, y] : [x, y]).map((v) => v * 4); };
/** Adds a plain shape. With a joint `lift` goes where the shader looks for it, without one the colour is brighter by as much. */
function plain(m: Mesh, { g, color, on, glow = 0, paint = 0 }: { g: THREE.BufferGeometry; color: THREE.Color; on: string; glow?: number; paint?: number }, o: ArrayLike<number> = [0, 0, 0], joint = -1, bright = joint < 0) {
  const at = m.pos.length / 3, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), ix = g.index, layer = S.layer(on), up = lift(layer, false), k = bright ? up * 10 : 100, corner = (i: number) => at + (ix ? ix.getX(i) : i);
  for (let i = 0; i < p.count; i++) {
    m.pos.push(p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]); m.nor.push(n.getX(i), n.getY(i), n.getZ(i)); m.uv.push(...flat([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]));
    m.a.push(...[color.r * (c ? c.getX(i) : 1), color.g * (c ? c.getY(i) : 1), color.b * (c ? c.getZ(i) : 1)].map((v) => Math.min(255, Math.round(v * k))), 255); m.b.push(layer, joint < 0 ? 0 : up, paint, glow * 85); if (joint >= 0) m.bones.push(joint, joint, 255, 0);
  }
  for (let i = 0; i < (ix ?? p).count; i += 3) m.ix.push(corner(i), corner(i + 2), corner(i + 1));
}
const BULK = (k: number) => (KINDS[k].id === 'juggernaut' ? 0.022 : 0);
/** What a class wears on top, each piece on its own joint. */
function dress(k: number, role: Role, rough: boolean, bulk = 0) {
  const p = person(CAST[k], role, false, bulk), skin = { pos: p.body.pos, ix: [...p.body.ix, ...p.top], bones: p.body.bones }, [cloth, web] = DYES[role === RAIDER ? 0 : 1], m = new Mesh();
  for (const q of laid(KINDS[k].id, skin, bonesOf(role), { cloth, web, mark: role === RAIDER ? '#d2542a' : '#3f93d6' }, rough)) plain(m, q, [0, 0, 0], q.joint);
  return m;
}
/** Something that is made of plain shapes only. */
const built = (id: string) => { const m = new Mesh(); for (const q of FLYING[id] ? FLYING[id]().map((p) => lean(p, 1)) : THINGS[id]()) plain(m, q); console.log(id, m.tris); return m.save(men); };
/** Who plays which class, from the list in people.mjs. The Infiltrator has taken over the figure of the Hunter. */
const CAST = [0, 1, 2, 3, 4, 6, 6, 7, 5, 9, 10, 4, 10, 2, 11], PEOPLE = ([RAIDER, WARDEN] as Role[]).flatMap((role) => KINDS.map((_, k): [Role, number] => [role, k]));
/** Whoever sits in a vehicle of their own is never seen in it, so they share the figure of another class. */
const LIKE: Record<string, number> = { tanker: 4, flyer: 10, battery: 2, commando: 6 }, kept = new Map<string, unknown>(), once = <T>(key: string, make: () => T): T => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key) as T; }, figure = (c: number) => LIKE[KINDS[c].id] ?? c;
const LOOKS: [Role, [number, number, number, number]][] = [[RAIDER, [1, 0, 0, 0]], [WARDEN, [0, 0, 0, 0]]];
/** Heads with every face that can be won, and all hats, for whoever wears something of that. The figures below have it all in one piece. */
function heads() {
  const worn = (kind: string) => [0, ...ITEMS.filter((q) => q.kind === kind).map((q) => q.model!)], faces: Record<string, unknown> = {}, hats: Record<string, unknown> = {}, NONE = 6;
  const same = (a: Mesh, b: Mesh) => { let n = 0; while (n < a.pos.length && a.pos[n] === b.pos[n]) n++; return Math.floor(n / 3); };
  for (const [r, l] of LOOKS) {
    // Corners come in this order: body, head, hat, face
    const like = (h: number, f: number, skin = l[0]) => body(r, [skin, h, f, 0], 1), a = like(l[1], NONE), own = same(a, like(l[1], NONE, 5)), head = same(a, like(2, NONE)), end = a.pos.length / 3;
    for (const f of worn('face')) faces[`${r}-${f}`] = part(like(l[1], f || l[2]), (v) => (v >= own && v < head) || v >= end).save(men);
    for (const h of worn('hat')) hats[`${r}-${h}`] = part(like(h || l[1], NONE), (v) => v >= head).save(men);
  }
  return { faces, hats };
}
if (process.env.POSES) {
  // The Infiltrator in every posture of theirs, for a quick look without the engine
  const c = KINDS.findIndex((q) => q.id === 'commando'), flat = (m: Mesh) => ({ pos: m.pos, a: m.a, b: m.b, bones: m.bones, ix: m.ix, uv: m.uv }), sets = Object.fromEntries(['blade', 'whisper'].map((id) => { const k = SETS.indexOf(id); return [id, { gun: flat(gun(id, 0)), clips: Object.fromEntries(Object.entries(table[k]).map(([n, t]) => [n, { ...t, at: t.at - table[k].idle.at + starts[k] }])) }]; }));
  writeFileSync(process.env.POSES, JSON.stringify({ man: flat(complete(CAST[c], WARDEN, false, dress(figure(c), WARDEN, false))), sets, rows: rows.slice(starts[SETS.indexOf('blade')], starts[SETS.indexOf('blade')] + EACH).map((r) => [...r]), first: starts[SETS.indexOf('blade')], late: rows.slice(starts[SETS.length - 1]).map((r) => [...r]), lateAt: starts[SETS.length - 1] })); process.exit(0);
}
if (process.env.LOOK) {
  // Everybody at rest, for a quick look without the engine, in rest
  const all = PEOPLE.map(([r, c]) => { const m = complete(CAST[c], r, false, dress(c, r, false, BULK(c)), BULK(c)); console.log(r, KINDS[c].id, m.tris); return { id: KINDS[c].id, who: CAST[c], pos: m.pos.map((v) => +v.toFixed(4)), nor: m.nor.map((v) => +v.toFixed(2)), uv: m.uv.map((v) => +v.toFixed(4)), a: m.a, b: m.b, ix: m.ix }; });
  writeFileSync(process.env.LOOK, JSON.stringify({ people: all, names: S.names, drone: (() => { const m = new Mesh(); for (const q of THINGS.drone()) plain(m, q); return { pos: m.pos, nor: m.nor, uv: m.uv, a: m.a, b: m.b, ix: m.ix }; })() })); process.exit(0);
}
Object.assign(men.head, {
  bones: BONES, spine: J.Spine2, left: J.LeftHand, palm: bonesOf(WARDEN)[J.LeftHand].map((q, i) => +(q + clips.grip.Left.palm[i]).toFixed(4)), wound: WOUND, away: GONE, columns: COLS, rows: TALL, poses: men.put(half), clips: [...table.slice(0, WEAPONS.length), ...ARMS.slice(WEAPONS.length).map((q) => table[SETS.includes(q.id) ? SETS.indexOf(q.id) : SETS.indexOf(same(q.id))])], stab: table[SETS.indexOf('knife')], dirs: DIRS, reach: { run: strideOf(5.4), back: strideOf(5.4, true), sprint: strideOf(6.75), creep: 1.45 },
  men: PEOPLE.map(([r, k]): [Role, number] => [r, figure(k)]).map(([r, c]) => once(`man ${r} ${c}`, () => ({ role: r, lods: [false, true].map((rough) => { const m = complete(CAST[c], r, rough, dress(c, r, rough, BULK(c)), BULK(c)); console.log('soldier', r, KINDS[c].id, rough, m.tris, m.pos.length / 3); return m.save(men); }) }))), cast: CAST,
  cars: cars(S).map(({ parts, ...q }) => ({ ...q, parts: Object.fromEntries(Object.entries(parts).map(([n, g]) => [n, g.map((s) => { const m = new Mesh(); m.add(s); console.log('car', n, m.tris); return m.save(men); })])) })),
  things: Object.fromEntries([...['nade0', 'nade1', 'nade2', 'nade3', 'supply', 'sentrylegs', 'sentryhead', 'sentryguns', 'medkit', 'sentrybox', 'tablet', 'case'].map((n) => [n, thing(n)]), ...Object.keys({ ...THINGS, ...FLYING }).map((n) => [n, built(n)])]), items: ITEMS, patterns: PATTERNS,
  guns: [...ARMS.map((q) => q.id), ...SHAPES].map((id) => ({ id, dye: dyes(id), melee: !!def(id).melee, muzzle: def(id).muzzle, bore: def(id).bore, sight: sightOf(id), aim: aimOf(id, same(id)), shell: def(id).shell, port: def(id).port, lods: CLOSE.map((k) => once(`gun ${['mounted', 'autocannon', 'chin', 'pods', 'salvo', 'flak', 'cannon'].includes(id) ? same(id) : id} ${k}`, () => { const m = gun(id, k); console.log(id, k, m.tris); return m.save(men); })) })),
  ...heads(),
  arms: PEOPLE.map(([r, k]) => { const c = figure(k); return once(`arms ${r} ${c}`, () => { const m = arms(CAST[c], r, dress(c, r, false)); console.log('arms', m.tris); return m.save(men); }); }),
  suits: [RAIDER, WARDEN].map((r) => { const s = suitOf(undefined, r, ''); return [s.a, s.b, s.c, s.d]; }),
  weapons: ARMS.map((q) => ({ ...q, aim: aimOf(q.id, same(q.id)).mark })), old: PLAIN.map((q) => ({ ...q, aim: aimOf(q.id, same(q.id)).mark })), classes: KINDS, skills: TRICKS, nades: NADES,
  // What the server plays by
  server: CLASSES,
  // Houses with their tops, which the routes on the ground know nothing about. Drones do
  roofs: Object.fromEntries(PLACES.map((m) => [m.id, shaped(m.id, plots(m, THEMES[m.id].style), (h) => { const f = FIELDS.find((f) => f.map === m); return !!f?.wild(h) || !!f?.rooms?.(h); }).flatMap((h) => [h.x, h.y, h.w, h.h, FIELDS.find((f) => f.map === m)?.wild(h) ? 8 : FIELDS.find((f) => f.map === m)?.rooms?.(h) ? DEN + crest(m.id, h) : +(h.top + crest(m.id, h)).toFixed(2)])])),
});
// The Ukrainian text of the browser game, and what the menus need to know about the maps before one is loaded
writeFileSync(resolve(OUT, 'uk.json'), JSON.stringify(UK));
writeFileSync(resolve(OUT, 'maps.json'), JSON.stringify(PLACES.map((m) => ({ id: m.id, name: m.name, w: m.w, h: m.h, points: m.points.length, ...(FIELDS.some((f) => f.map === m) ? { alone: true } : {}) }))));
// Prices, levels and missions. The days at the end let a test compare the choices of the day
const DAYS = [20000, 20446, 20447, 20500, 21777];
writeFileSync(resolve(OUT, 'wealth.json'), JSON.stringify({ ranks: RANKS, cases: CASES, price: CASE_PRICE, icons: ICONS, colors: COLORS, titles: TITLES, pool: POOL, mastery: MASTERY_MAX, days: DAYS.map((d) => ({ day: d, shop: shopOf(d).map((q) => q.id), missions: missionsOf(d).map((q, n) => POOL[n].indexOf(q)) })) }));
men.save('men.bytes'); writeFileSync(resolve(OUT, 'surfaces.json'), JSON.stringify(S.names)); console.log('surfaces', (S.names as string[]).length, (S.names as string[]).join(' '));
process.exit(0);
