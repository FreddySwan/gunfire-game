// Turns the two soldiers of the browser game into one figure for each class: some of the gear comes off, limbs get thicker or thinner,
// the cloth takes another shade, and new pieces are put on. Everything hangs on the same joints, so all movements stay as they are.
import * as THREE from 'three';
import { COUNT, J } from '../../src/client/motion.ts';

export interface Shell { pos: number[]; nor: number[]; uv: number[]; a: number[]; b: number[]; ix: number[]; bones: number[] }
type V = [number, number, number];
/** What a piece is made of: surface, colour, and 1 for cloth that is printed with the pattern of the side. */
interface Stuff { s: string; c: string; paint?: 1 | 2; glow?: number }
/** One joint for a stiff piece, or a rule for one that bends. */
type Hold = number | ((p: V) => [number, number, number]);

const NEUTRAL = new Set(['cloth', 'cordura', 'knit', 'leather', 'steel', 'polymer']);
const steel = (c: string): Stuff => ({ s: 'steel', c }), cord = (c: string): Stuff => ({ s: 'cordura', c }), poly = (c: string): Stuff => ({ s: 'polymer', c }), flat = (c: string, glow = 0): Stuff => ({ s: 'plain', c, glow }), skin = (c: string): Stuff => ({ s: 'leather', c }), print = (c = '#ffffff'): Stuff => ({ s: 'cloth', c, paint: 1 }), rag = (c: string): Stuff => ({ s: 'cloth', c });

/** Adds simple shapes to a figure. All places are metres on a figure at rest: up is +Y, it looks along -Z. */
export class Tailor {
  /** Corners of the figure itself. */
  private own: number;
  constructor(private m: Shell, private layer: (name: string) => number, private rough: boolean) { this.own = m.pos.length / 3; }
  private look(q: Stuff) { const c = new THREE.Color(q.c), n = NEUTRAL.has(q.s); return { a: [c.r, c.g, c.b].map((v) => Math.min(255, Math.round(v * 100))), b: [this.layer(q.s), n ? 26 : 10, q.paint ?? 0, Math.round((q.glow ?? 0) * 255)] }; }
  private corner(p: V, n: V, uv: [number, number], q: ReturnType<Tailor['look']>, hold: Hold) {
    const { m } = this, [a, b, w] = typeof hold === 'number' ? [hold, hold, 1] : hold(p); m.pos.push(...p); m.nor.push(...n); m.uv.push(...uv); m.a.push(q.a[0], q.a[1], q.a[2], 255); m.b.push(...q.b); const k = Math.round(w * 255); m.bones.push(a, b, k, 255 - k); return m.pos.length / 3 - 1;
  }
  /** The engine counts corners the other way round than three.js does. */
  private tri(a: number, b: number, c: number) { this.m.ix.push(a, c, b); }
  private geo(g: THREE.BufferGeometry, q: Stuff, hold: Hold, size = 3) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), l = this.look(q), at = this.m.pos.length / 3;
    for (let i = 0; i < p.count; i++) { const v: V = [p.getX(i), p.getY(i), p.getZ(i)], d: V = [n.getX(i), n.getY(i), n.getZ(i)], [x, y, z] = d.map(Math.abs); this.corner(v, d, x > y && x > z ? [v[2] * size, v[1] * size] : y > z ? [v[0] * size, v[2] * size] : [v[0] * size, v[1] * size], l, hold); }
    const ix = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i); for (let i = 0; i < ix.length; i += 3) this.tri(at + ix[i], at + ix[i + 1], at + ix[i + 2]);
  }
  /** A box with soft edges. */
  box([x, y, z]: V, [w, h, d]: V, q: Stuff, hold: Hold, turn: V = [0, 0, 0], soft = 0.012) {
    const l = this.look(q), r = Math.min(soft, w / 2.2, h / 2.2, d / 2.2), half = [w / 2, h / 2, d / 2], m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')).setPosition(x, y, z);
    // Every side has its own four corners, pulled in from the edge. Strips between them make the edges, one small triangle each corner.
    const place = (k: number, sign: number, a: number, b: number) => { const s: V = [0, 0, 0]; s[k] = sign; s[(k + 1) % 3] = a; s[(k + 2) % 3] = b; return s; }, sides: number[][] = [];
    for (let k = 0; k < 3; k++) for (const sign of [-1, 1]) { const row: number[] = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = place(k, sign, a, b), v = new THREE.Vector3(...s.map((c, i) => c * (half[i] - (i === k ? 0 : r))) as V), n = new THREE.Vector3(...[0, 1, 2].map((i) => (i === k ? sign : 0)) as V), uv: [number, number] = [v.getComponent((k + 1) % 3) * 3 + x, v.getComponent((k + 2) % 3) * 3 + y]; v.applyMatrix4(m); n.transformDirection(m); row.push(this.corner(v.toArray() as V, n.toArray() as V, uv, l, hold)); } sides.push(row); if (sign > 0) { this.tri(row[0], row[1], row[2]); this.tri(row[0], row[2], row[3]); } else { this.tri(row[0], row[2], row[1]); this.tri(row[0], row[3], row[2]); } }
    const on = (k: number, s: V) => { const row = sides[k * 2 + (s[k] > 0 ? 1 : 0)], a = s[(k + 1) % 3], b = s[(k + 2) % 3]; return row[a < 0 ? (b < 0 ? 0 : 3) : b < 0 ? 1 : 2]; }, face = (list: number[], out: V) => { const [a, b, c] = list.map((i) => new THREE.Vector3().fromArray(this.m.pos, i * 3)), n = b.sub(a).cross(c.sub(a)), o = new THREE.Vector3(...out).transformDirection(m); if (n.dot(o) < 0) list.reverse(); for (let i = 2; i < list.length; i++) this.tri(list[0], list[i - 1], list[i]); };
    for (let k = 0; k < 3; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = (k + 1) % 3, v = (k + 2) % 3, s = (e: number): V => { const t: V = [0, 0, 0]; t[k] = e; t[u] = a; t[v] = b; return t; }; face([on(u, s(-1)), on(u, s(1)), on(v, s(1)), on(v, s(-1))], [0, 1, 2].map((i) => (i === u ? a : i === v ? b : 0)) as V); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) face([on(0, [a, b, c]), on(1, [a, b, c]), on(2, [a, b, c])], [a, b, c]);
  }
  /** A round bar from one place to another. */
  bar(a: V, b: V, r0: number, r1: number, q: Stuff, hold: Hold, n = 12, open = false) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r1, r0, from.distanceTo(to), this.rough ? Math.max(5, n >> 1) : n, 1, open); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); this.geo(g, q, hold);
  }
  ring([x, y, z]: V, r: number, thick: number, q: Stuff, hold: Hold, turn: V = [Math.PI / 2, 0, 0], squash = 1) { this.geo(new THREE.TorusGeometry(r, thick, this.rough ? 4 : 7, this.rough ? 9 : 18).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn))).scale(1, 1, squash).translate(x, y, z), q, hold); }
  /** Part of a ball. `cut` says which corners stay, `dent` moves them. */
  dome([x, y, z]: V, [w, h, d]: V, q: Stuff, hold: Hold, cut: (n: V) => boolean, dent: (p: V) => V = (p) => p, both = false) {
    const g = new THREE.SphereGeometry(1, this.rough ? 14 : 28, this.rough ? 10 : 20), p = g.getAttribute('position'), ix = g.index!.array, keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => cut([p.getX(ix[i + k]), p.getY(ix[i + k]), p.getZ(ix[i + k])]))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    for (let i = 0; i < p.count; i++) { const v = dent([p.getX(i), p.getY(i), p.getZ(i)]); p.setXYZ(i, v[0] * w + x, v[1] * h + y, v[2] * d + z); }
    const used = [...new Set(keep)], to = new Map(used.map((v, i) => [v, i])), r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(used.flatMap((v) => [p.getX(v), p.getY(v), p.getZ(v)]), 3)); r.setIndex(keep.map((v) => to.get(v)!)); r.computeVertexNormals(); this.geo(r, q, hold);
    if (both) { r.setIndex(keep.map((_, i) => to.get(keep[i - (i % 3) + 2 - (i % 3)])!)); r.computeVertexNormals(); this.geo(r, q, hold); }
  }
  /** Cloth between rows of places, seen from both sides. */
  sheet(rows: V[][], q: Stuff, hold: Hold) {
    const w = rows[0].length, g = new THREE.BufferGeometry(), ix: number[] = []; g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < w; i++) { const a = j * w + i; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    for (const list of [ix, ix.map((_, i) => ix[i - (i % 3) + 2 - (i % 3)])]) { g.setIndex(list); g.computeVertexNormals(); this.geo(g, q, hold); }
  }
  /** Leaves and strips of cloth that stand off a sheet. */
  leaves(rows: V[][], colors: string[], hold: Hold, n: number) {
    for (let k = 0; k < (this.rough ? n / 3 : n); k++) {
      const j = Math.floor(random(k) * (rows.length - 1)), i = Math.floor(random(k + 500) * (rows[0].length - 1)), a = new THREE.Vector3(...rows[j][i]).lerp(new THREE.Vector3(...rows[j + 1][i + 1]), random(k + 900)), out = new THREE.Vector3(a.x, 0.02, a.z + 0.03).normalize(), side = new THREE.Vector3(out.z, 0, -out.x).applyAxisAngle(out, (random(k + 77) - 0.5) * 1.6), size = (0.05 + random(k + 31) * 0.05) * (this.rough ? 1.7 : 1);
      this.leaf(a.addScaledVector(out, 0.008), side, out, size, colors[k % colors.length], hold);
    }
  }
  /** Leaves in a ring around a hat. */
  crown(colors: string[], hold: Hold) { for (let k = 0; k < (this.rough ? 14 : 34); k++) { const a = random(k + 5) * Math.PI * 2, out = new THREE.Vector3(Math.sin(a), 0.5, Math.cos(a)).normalize(), side = new THREE.Vector3(out.z, 0, -out.x).applyAxisAngle(out, (random(k + 9) - 0.5) * 2); this.leaf(new THREE.Vector3(Math.sin(a) * 0.1, 1.745 + random(k + 3) * 0.02, -0.05 + Math.cos(a) * 0.12), side, out, 0.055 + random(k) * 0.03, colors[k % colors.length], hold); } }
  /** Two triangles that bend away at the tip. */
  private leaf(at: THREE.Vector3, side: THREE.Vector3, out: THREE.Vector3, size: number, color: string, hold: Hold) {
    const down = new THREE.Vector3().crossVectors(side, out).normalize(), l = this.look(rag(color)), v = (a: number, b: number, c: number) => at.clone().addScaledVector(side, a * size).addScaledVector(down, b * size).addScaledVector(out, c * size).toArray() as V, n = out.toArray() as V, ids = [v(-0.18, 0, 0), v(0.18, 0, 0), v(0.16, 0.7, 0.18), v(-0.1, 1, 0.42)].map((p, i) => this.corner(p, n, [i & 1, i >> 1], l, hold));
    this.tri(ids[0], ids[1], ids[2]); this.tri(ids[0], ids[2], ids[3]); this.tri(ids[0], ids[2], ids[1]); this.tri(ids[0], ids[3], ids[2]);
  }
  /** A band around a limb or the trunk, as wide as the cloth under it. `from` and `to` are shares of the way from `a` to `b`. */
  band(a: V, b: V, from: number, to: number, out: number, q: Stuff, hold: Hold, rows = 2, wide = 9) {
    const { m } = this, A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), long = d.length(), up = d.clone().normalize(), x = new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize(), y = new THREE.Vector3().crossVectors(up, x), N = this.rough ? 10 : 20, far = Array.from({ length: rows + 1 }, () => new Float32Array(N).fill(-1)), p = new THREE.Vector3(), n = this.own;
    for (let v = 0; v < n; v++) { if (!m.b[v * 4 + 2] || (a[0] && m.bones[v * 4] !== hold)) continue; p.fromArray(m.pos, v * 3); if (Math.abs(p.x) > wide || (a[0] && p.x * a[0] < 0)) continue; p.sub(A); const t = p.dot(up) / long, k = ((t - from) / (to - from)) * rows; if (k < -0.6 || k > rows + 0.6) continue; const u = p.dot(x), w = p.dot(y); if (a[0] && Math.hypot(u, w) > 0.13) continue; const i = Math.round((Math.atan2(w, u) / Math.PI / 2 + 1) * N) % N; for (const j of [Math.floor(k), Math.ceil(k)]) if (far[j]) far[j][i] = Math.max(far[j][i], Math.hypot(u, w)); }
    const pos: number[] = [], ix: number[] = [], ring = (j: number, more: number) => far[j].forEach((_, i) => { const at = (k: number) => far[j][(i + k + N) % N], near = [at(0), at(-1), at(1), at(-2), at(2), at(-3), at(3)].filter((v) => v > 0), r = (near.length ? (at(0) > 0 ? at(0) * 0.6 + ((near[1] ?? near[0]) + (near[2] ?? near[0])) * 0.2 : near[0]) : 0.08) + more, c = (i / N) * Math.PI * 2; p.copy(A).addScaledVector(up, (from + ((to - from) * j) / rows) * long).addScaledVector(x, Math.cos(c) * r).addScaledVector(y, Math.sin(c) * r); pos.push(p.x, p.y, p.z); });
    ring(0, -0.012); for (let j = 0; j <= rows; j++) ring(j, out); ring(rows, -0.012); for (let j = 0; j < rows + 2; j++) for (let i = 0; i < N; i++) { const k = j * N + i, l = j * N + ((i + 1) % N); ix.push(k, l, k + N, l, l + N, k + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); this.geo(g, q, hold);
  }
  /** A layer over a part of the figure, as thick as `out`, that lies close to it at its edges. */
  over(out: number, q: Stuff, take: (p: V, j: number) => boolean, edge = 0.4) {
    const { m } = this, n = m.pos.length / 3, l = this.look(q), at = (v: number): V => [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]], key = (v: number) => at(v).map((c) => Math.round(c * 2000)).join(), picked: number[] = [], paint = (v: number) => m.b[v * 4 + 2];
    for (let i = 0; i < m.ix.length; i += 3) { const t = m.ix.slice(i, i + 3); if (t.every((v) => v < n && paint(v) && take(at(v), m.bones[v * 4]))) picked.push(...t); }
    const sides = new Map<string, number>(), welds = new Map<string, V>(); for (let i = 0; i < picked.length; i += 3) for (let k = 0; k < 3; k++) { const a = key(picked[i + k]), b = key(picked[i + (k + 1) % 3]), e = a < b ? `${a}|${b}` : `${b}|${a}`; sides.set(e, (sides.get(e) ?? 0) + 1); }
    const rim = new Set<string>(); for (const [e, c] of sides) if (c < 2) for (const k of e.split('|')) rim.add(k);
    // Corners that share a place move the same way, or seams would open
    for (const v of new Set(picked)) { const k = key(v), s = welds.get(k) ?? [0, 0, 0]; for (let i = 0; i < 3; i++) s[i] += m.nor[v * 3 + i]; welds.set(k, s); }
    const to = new Map<number, number>(); for (const v of picked) { let k = to.get(v); if (k === undefined) { const p = at(v), d = new THREE.Vector3(...welds.get(key(v))!).normalize(), far = rim.has(key(v)) ? out * edge : out; k = m.pos.length / 3; m.pos.push(p[0] + d.x * far, p[1] + d.y * far, p[2] + d.z * far); m.nor.push(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]); m.uv.push(m.uv[v * 2], m.uv[v * 2 + 1]); m.a.push(l.a[0], l.a[1], l.a[2], m.a[v * 4 + 3]); m.b.push(...l.b); m.bones.push(...m.bones.slice(v * 4, v * 4 + 4)); to.set(v, k); } m.ix.push(k); }
  }
}

/** Shades of the cloth, thickness, and all pieces of the body. */
export function dress<M extends Shell>(m: M, cls: number, role: number, names: string[], rough: boolean, part: (m: M, take: (v: number) => boolean) => M): M {
  const k = KINDS[cls], { all, of } = pieces(m, names), out = k.drop ? new Set([...all].filter(([, q]) => k.drop!(q)).map(([r]) => r)) : null, q = out ? part(m, (v) => !out.has(of[v])) : m, n = q.pos.length / 3;
  const shades = k.shade?.map((c) => new THREE.Color(c)), tone = k.gear ? new THREE.Color(k.gear) : null;
  for (let v = 0; v < n; v++) { const o = v * 4, paint = q.b[o + 2], c = paint ? shades?.[paint - 1] : /^head/.test(names[q.b[o]]) ? null : tone; if (c) [c.r, c.g, c.b].forEach((x, i) => { q.a[o + i] = Math.round(q.a[o + i] * Math.sqrt(x)); }); }
  k.body?.(new Tailor(q, (s) => names.indexOf(s), rough), role); if (k.size) widen(q, k.size); return q;
}
/** What a class wears on its head on top of the standard hat. */
export function crown<M extends Shell>(m: M, cls: number, role: number, names: string[], rough: boolean) { KINDS[cls].top?.(new Tailor(m, (s) => names.indexOf(s), rough), role); return m; }
/** Skin, hat, face and the last number of the standard figure that a class is made from. */
export const lookOf = (cls: number, role: number, usual: [number, number, number, number]): [number, number, number, number] => { const k = KINDS[cls], pick = (v: number | [number, number] | undefined, or: number) => (v === undefined ? or : typeof v === 'number' ? v : v[role]); return [pick(k.head, usual[0]), pick(k.hat, usual[1]), pick(k.face, usual[2]), usual[3]]; };

/** Moves corners away from the middle of their limb, or towards it. */
function widen(m: Shell, [trunk, arms, legs]: V) {
  const at: V[] = [[-0.2, 1.43, -0.02], [-0.37, 1.24, -0.02], [-0.5, 1.11, -0.21], [-0.11, 0.96, 0], [-0.15, 0.55, -0.03], [-0.2, 0.1, -0.02]], line = (a: V, b: V, size: number) => ({ a: new THREE.Vector3(...a), d: new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), size: size - 1 }), of = new Map<number, ReturnType<typeof line>>(), flip = (v: V): V => [-v[0], v[1], v[2]];
  for (const [j, a, b, size] of [[J.LeftArm, at[0], at[1], arms], [J.LeftForeArm, at[1], at[2], 1 + (arms - 1) * 0.55], [J.LeftUpLeg, at[3], at[4], legs], [J.LeftLeg, at[4], at[5], 1 + (legs - 1) * 0.8]] as [number, V, V, number][]) { of.set(j, line(a, b, size)); of.set(j + 8, line(flip(a), flip(b), size)); }
  for (const j of [J.Hips, J.Spine, J.Spine1, J.Spine2]) of.set(j, line([0, 0, 0], [0, 2, 0], j === J.Hips ? 1 + (trunk - 1) * 0.7 : trunk)); for (const j of [J.LeftShoulder, J.RightShoulder]) of.set(j, line([0, 1.43, -0.02], [j === J.LeftShoulder ? -0.3 : 0.3, 1.43, -0.02], 1 + (trunk - 1) * 0.6));
  const p = new THREE.Vector3(), o = new THREE.Vector3(), sum = new THREE.Vector3();
  for (let v = 0; v < m.pos.length / 3; v++) { p.fromArray(m.pos, v * 3); sum.set(0, 0, 0); for (const k of [0, 1]) { const q = of.get(m.bones[v * 4 + k]), w = m.bones[v * 4 + 2 + k] / 255; if (!q || !w) continue; o.copy(p).sub(q.a); o.addScaledVector(q.d, -Math.max(0, Math.min(1, o.dot(q.d) / q.d.lengthSq()))); if (q.a.y === 0) o.y = 0; sum.addScaledVector(o, q.size * w); } p.add(sum).toArray(m.pos, v * 3); }
}

/** Pieces of a figure that hang together: what they are made of, the joint they follow, and how far they reach. */
interface Piece { s: string; paint: number; j: number; min: V; max: V }
function pieces(m: Shell, names: string[]) {
  const n = m.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = (v: number): number => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, same = new Map<string, number>();
  for (let v = 0; v < n; v++) { const k = `${m.b[v * 4]},${m.b[v * 4 + 2]},${m.a.slice(v * 4, v * 4 + 3)},${m.pos.slice(v * 3, v * 3 + 3).map((c) => Math.round(c * 5000))}`, o = same.get(k); if (o === undefined) same.set(k, v); else up[find(v)] = find(o); }
  for (let i = 0; i < m.ix.length; i += 3) { up[find(m.ix[i])] = find(m.ix[i + 1]); up[find(m.ix[i + 1])] = find(m.ix[i + 2]); }
  const all = new Map<number, Piece & { votes: number[] }>(), of = Array.from({ length: n }, (_, v) => find(v));
  of.forEach((r, v) => { let q = all.get(r); if (!q) all.set(r, (q = { s: names[m.b[v * 4]], paint: m.b[v * 4 + 2], j: 0, min: [9, 9, 9], max: [-9, -9, -9], votes: Array(COUNT + 1).fill(0) })); for (let k = 0; k < 3; k++) { const c = m.pos[v * 3 + k]; q.min[k] = Math.min(q.min[k], c); q.max[k] = Math.max(q.max[k], c); } q.votes[m.bones[v * 4]]++; });
  for (const q of all.values()) q.j = q.votes.indexOf(Math.max(...q.votes)); return { all, of };
}

// What the standard soldier wears, told by where it is
const mid = (q: Piece, k: number) => (q.min[k] + q.max[k]) / 2, gear = (q: Piece) => !q.paint && !/^head/.test(q.s);
const behind = (q: Piece) => gear(q) && q.j === J.Hips && q.min[2] > 0.03;
const pack = (q: Piece) => gear(q) && q.j === J.Spine2 && q.max[2] > 0.17 && q.min[2] > 0.08, pouches = (q: Piece) => gear(q) && (q.j === J.Spine1 || q.j === J.Spine2 || q.j === J.Spine) && q.max[2] < -0.14 && q.min[2] < -0.21, plates = (q: Piece) => gear(q) && [J.Spine, J.Spine1, J.Spine2].includes(q.j), hip = (q: Piece) => gear(q) && q.j === J.Hips && q.max[1] - q.min[1] < 0.2 && (Math.abs(mid(q, 0)) > 0.04), knees = (q: Piece) => gear(q) && [J.LeftLeg, J.LeftUpLeg, J.RightLeg, J.RightUpLeg].includes(q.j) && q.max[1] < 0.7, holster = (q: Piece) => gear(q) && q.j === J.RightUpLeg && q.min[1] > 0.7;

interface Kind {
  /** Hat and face of the standard ones, for each side. 7 is no hat, 6 a plain face. */
  hat?: number | [number, number]; face?: number | [number, number]; head?: [number, number];
  drop?: (q: Piece) => boolean;
  /** How thick the trunk, arms and legs are. */
  size?: [number, number, number];
  /** Shades of the jacket and the trousers, for each side or for both. */
  shade?: [string, string]; gear?: string;
  body?: (t: Tailor, role: number) => void; top?: (t: Tailor, role: number) => void;
}

const { Hips, Spine, Spine1, Spine2, Neck, Head } = J, both = [-1, 1];
/** The joint of one side. */
const arm = (s: number) => (s < 0 ? J.LeftArm : J.RightArm), fore = (s: number) => (s < 0 ? J.LeftForeArm : J.RightForeArm), thigh = (s: number) => (s < 0 ? J.LeftUpLeg : J.RightUpLeg), shin = (s: number) => (s < 0 ? J.LeftLeg : J.RightLeg), shoulder = (s: number) => (s < 0 ? J.LeftShoulder : J.RightShoulder);
/** Cloth that hangs from the shoulders bends with the back. */
const hang: Hold = ([, y]) => (y > 1.3 ? [Spine2, Spine1, Math.min(1, (y - 1.2) / 0.2)] : y > 1.05 ? [Spine1, Hips, Math.max(0, (y - 1.05) / 0.25)] : [Hips, Hips, 1]);
/** Bends a vest with the back. */
const trunk: Hold = ([, y]) => (y > 1.2 ? [Spine2, Spine1, Math.min(1, (y - 1.16) / 0.16)] : [Spine1, Spine, Math.min(1, Math.max(0, (y - 1.04) / 0.1))]);
const cross = (t: Tailor, [x, y, z]: V, size: number, hold: Hold, turn: V = [0, 0, 0], c = '#2f8f4e') => { t.box([x, y, z], [size, size * 0.32, 0.008], flat(c, 0.05), hold, turn, 0.002); t.box([x, y, z], [size * 0.32, size, 0.0085], flat(c, 0.05), hold, turn, 0.002); };
/** Where the limbs run, for bands around them. */
const UPPER = (s: number): [V, V] => [[s * 0.2, 1.43, -0.02], [s * 0.37, 1.24, -0.02]], LOWER = (s: number): [V, V] => [[s * 0.37, 1.24, -0.02], [s * 0.5, 1.11, -0.21]], THIGH = (s: number): [V, V] => [[s * 0.11, 0.96, 0], [s * 0.15, 0.55, -0.03]], SHIN = (s: number): [V, V] => [[s * 0.15, 0.55, -0.03], [s * 0.2, 0.1, -0.02]], TRUNK: [V, V] = [[0, 1, -0.02], [0, 1.5, -0.02]];
/** Goggles: a frame with one wide glass, and a strap around the head. */
const goggles = (t: Tailor, y: number, z: number, glass: Stuff, strap: Stuff, wide = 0.15) => { t.box([0, y, z], [wide, 0.055, 0.035], poly('#1c1e1c'), Head, [0, 0, 0], 0.014); t.box([0, y, z - 0.016], [wide - 0.022, 0.036, 0.014], glass, Head, [0, 0, 0], 0.006); t.ring([0, y, -0.055], 0.107, 0.011, strap, Head, [Math.PI / 2, 0, 0], 1.18); };
const random = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export const KINDS: Kind[] = [
  // Assault: the soldier as he always was
  {},
  // Medic: light, a large pack with a cross, white bands on both arms
  { hat: [4, 5], face: [6, 0], head: [2, 4], shade: ['#c9c6b4', '#b0ab98'], drop: (q) => pack(q) || (pouches(q) && Math.abs(mid(q, 0)) < 0.08), body: (t) => {
    t.box([0, 1.27, 0.2], [0.31, 0.4, 0.15], cord('#8e8a72'), Spine2, [0, 0, 0], 0.035); t.box([0, 1.3, 0.283], [0.21, 0.22, 0.05], cord('#e4e1d6'), Spine2, [0, 0, 0], 0.02); cross(t, [0, 1.3, 0.312], 0.145, Spine2);
    for (const s of both) { t.box([s * 0.185, 1.21, 0.19], [0.07, 0.2, 0.12], cord('#77735c'), Spine2, [0, 0, 0], 0.025); t.band(...UPPER(s), 0.36, 0.74, 0.006, rag('#eceae2'), arm(s)); cross(t, [s * 0.35, 1.382, -0.02], 0.062, arm(s), [-0.73, s * Math.PI / 2, 0]); }
    t.bar([-0.14, 1.5, 0.19], [0.14, 1.5, 0.19], 0.045, 0.045, rag('#a9a48f'), Spine2, 14); for (const x of [-0.09, 0.09]) t.bar([x - 0.012, 1.5, 0.19], [x + 0.012, 1.5, 0.19], 0.049, 0.049, skin('#3a2c1e'), Spine2, 14);
    t.box([-0.005, 1.18, -0.215], [0.14, 0.13, 0.05], cord('#e4e1d6'), Spine1, [0, 0, 0], 0.018); cross(t, [-0.005, 1.18, -0.243], 0.075, Spine1);
  } },
  // Engineer: hard hat with goggles, tools on belt and back, pads on both knees
  { hat: 7, face: [4, 6], head: [1, 3], shade: ['#d8c49a', '#9a9486'], drop: (q) => pack(q) || pouches(q) || knees(q), body: (t) => {
    t.box([0, 1.26, 0.18], [0.27, 0.34, 0.12], poly('#2e332f'), Spine2, [0, 0, 0], 0.02); for (const y of [1.17, 1.33]) t.box([0, y, 0.245], [0.2, 0.09, 0.03], steel('#6d726c'), Spine2, [0, 0, 0], 0.01); t.box([0, 1.25, 0.248], [0.22, 0.022, 0.03], flat('#c98a1e'), Spine2, [0, 0, 0], 0.004);
    t.ring([0.02, 1.2, 0.285], 0.062, 0.013, poly('#141614'), Spine2, [0, 0, 0]); t.bar([0.17, 1.02, 0.17], [0.17, 1.52, 0.17], 0.013, 0.013, steel('#8b9089'), Spine2, 8); t.box([0.17, 1.54, 0.17], [0.075, 0.055, 0.03], steel('#8b9089'), Spine2, [0, 0, 0.35], 0.008); t.box([-0.17, 1.27, 0.17], [0.05, 0.3, 0.07], poly('#b0701a'), Spine2, [0, 0, 0], 0.014); t.bar([-0.17, 1.42, 0.17], [-0.17, 1.66, 0.19], 0.004, 0.002, poly('#101210'), Spine2, 6);
    for (const s of both) { t.box([s * 0.1, 1.33, -0.17], [0.032, 0.32, 0.03], flat('#c98a1e'), Spine2, [0.05, 0, 0], 0.006); t.box([s * 0.152, 0.545, -0.125], [0.125, 0.16, 0.05], poly('#3c403a'), shin(s), [0, 0, 0], 0.024); t.box([s * 0.152, 0.55, -0.152], [0.085, 0.085, 0.014], flat('#c98a1e'), shin(s), [0, 0, 0], 0.006); for (const y of [0.485, 0.605]) t.ring([s * 0.152, y, -0.045], 0.078, 0.009, cord('#23261f'), y > 0.55 ? thigh(s) : shin(s)); t.box([s * 0.2, 0.98, -0.06], [0.06, 0.13, 0.12], skin('#7a5632'), Hips, [0, 0, 0], 0.02); }
    for (const [x, c] of [[0.185, '#b0701a'], [0.21, '#8b9089'], [-0.19, '#8b9089']] as [number, string][]) t.bar([x, 1.02, -0.09], [x, 1.13, -0.09], 0.011, 0.011, poly(c), Hips, 8);
    for (const x of [-0.07, 0.02]) t.box([x, 1.17, -0.215], [0.075, 0.11, 0.05], cord('#6b6350'), Spine1, [0, 0, 0], 0.014);
  }, top: (t) => {
    const hat = steel('#cf8f22'); t.dome([0, 1.7, -0.052], [0.112, 0.118, 0.138], hat, Head, (n) => n[1] > -0.02); t.ring([0, 1.7, -0.057], 0.122, 0.0085, hat, Head, [Math.PI / 2, 0, 0], 1.23); t.box([0, 1.702, -0.205], [0.15, 0.012, 0.07], hat, Head, [0.16, 0, 0], 0.005); t.bar([0, 1.812, -0.13], [0, 1.812, 0.03], 0.012, 0.012, hat, Head, 8); goggles(t, 1.755, -0.178, flat('#39505a', 0.02), cord('#20231e'));
  } },
  // Sniper: boonie hat, scarf, and a cape full of leaves
  { hat: 3, face: [3, 5], head: [0, 2], shade: ['#b9b48a', '#a9b091'], drop: (q) => behind(q) || pack(q) || pouches(q) || (gear(q) && q.j === J.Spine2 && q.min[2] > 0.05), body: (t, role) => {
    const rows: V[][] = [], n = 13; for (let j = 0; j < 8; j++) { const k = j / 7, y = 1.545 - k * 0.72 - (j > 6 ? 0.02 : 0), w = 0.19 + 0.1 * Math.sqrt(k) , z = 0.075 + 0.13 * Math.sin(Math.min(1, k * 1.5) * 1.35); rows.push(Array.from({ length: n }, (_, i) => { const a = ((i / (n - 1)) * 2 - 1) * (1.75 - k * 0.35); return [Math.sin(a) * (w + 0.012 * Math.cos(i * 2.6 + j)), y + (j ? 0.025 * Math.cos(i * 3.1) * k : 0) - Math.abs(Math.sin(a)) * 0.03, -0.035 + Math.cos(a) * (z + 0.012 * Math.sin(i * 2.6 + 1))]; })); }
    t.sheet(rows, print('#b7bb9a'), hang); for (const [r, y, z] of [[0.098, 1.55, -0.03], [0.112, 1.525, -0.035], [0.1, 1.505, -0.05]]) t.ring([0, y, z], r, 0.028, rag(role ? '#59634f' : '#6b6343'), Neck, [Math.PI / 2 + 0.12, 0, 0], 1.02);
    t.leaves(rows, role ? ['#4c5a3a', '#5d6b48', '#3d4a3c', '#6d7458'] : ['#6d6437', '#58602f', '#80703f', '#4b4a28'], hang, 190);
    for (const s of both) t.box([s * 0.06, 1.17, -0.2], [0.085, 0.1, 0.045], cord('#5a563c'), Spine1, [0, 0, 0], 0.014);
  }, top: (t, role) => t.crown(role ? ['#4c5a3a', '#5d6b48', '#3d4a3c'] : ['#6d6437', '#58602f', '#80703f'], Head) },
  // Heavy: broad, steel on shoulders, thighs and neck, a box of rounds on the back and a belt of them across the chest
  { hat: 2, face: [6, 1], head: [3, 1], size: [1.12, 1.2, 1.15], shade: ['#c4b8a6', '#a3a9ad'], drop: (q) => pack(q) || pouches(q) || knees(q), body: (t, role) => {
    const plate = steel(role ? '#4d565c' : '#5d574b'), dark = steel('#30332f'), brass = steel('#b98a35');
    for (const s of both) { t.box([s * 0.245, 1.445, -0.02], [0.13, 0.05, 0.17], plate, arm(s), [0, 0, -s * 0.5], 0.02); t.box([s * 0.285, 1.385, -0.02], [0.05, 0.11, 0.16], plate, arm(s), [0, 0, s * 0.45], 0.018); t.box([s * 0.315, 1.32, -0.02], [0.035, 0.08, 0.14], dark, arm(s), [0, 0, s * 0.72], 0.012); t.box([s * 0.15, 0.78, -0.105], [0.13, 0.22, 0.035], plate, thigh(s), [-0.06, s * 0.2, 0], 0.016); t.box([s * 0.155, 0.545, -0.125], [0.12, 0.14, 0.045], plate, shin(s), [0, 0, 0], 0.022); t.box([s * 0.18, 0.33, -0.095], [0.095, 0.24, 0.03], plate, shin(s), [0.06, 0, 0], 0.014); }
    t.box([0, 1.32, -0.205], [0.3, 0.27, 0.05], plate, Spine2, [0.05, 0, 0], 0.024); t.box([0, 1.14, -0.19], [0.26, 0.1, 0.045], dark, Spine1, [-0.08, 0, 0], 0.018); t.ring([0, 1.535, -0.02], 0.125, 0.026, dark, Spine2, [Math.PI / 2 + 0.16, 0, 0], 1.05);
    t.box([0, 1.25, 0.2], [0.36, 0.34, 0.17], poly('#3b4136'), Spine2, [0, 0, 0], 0.02); t.box([0, 1.43, 0.2], [0.37, 0.03, 0.18], dark, Spine2, [0, 0, 0], 0.01); for (const s of both) t.box([s * 0.11, 1.25, 0.287], [0.035, 0.34, 0.012], dark, Spine2, [0, 0, 0], 0.004); t.box([0, 1.27, 0.29], [0.12, 0.05, 0.01], flat('#c98a1e'), Spine2, [0, 0, 0], 0.003);
    for (let k = 0; k < 13; k++) { const u = k / 12, x = -0.15 + u * 0.3, y = 1.47 - u * 0.34, z = -0.238 - 0.012 * Math.sin(u * Math.PI); t.bar([x - 0.024, y - 0.03, z], [x + 0.021, y + 0.026, z], 0.0085, 0.0085, brass, Spine2, 7); }
  } },
  // Infiltrator: slim and dark, two blades on the back, glowing eyes
  { hat: 7, face: 5, head: [4, 5], size: [0.93, 0.9, 0.92], shade: ['#5b4a42', '#454f5b'], gear: '#8a8a8a', drop: (q) => pack(q) || pouches(q) || plates(q) || hip(q) || knees(q) || holster(q), body: (t, role) => {
    const band = role ? '#2f6f9e' : '#a5432a'; for (const s of both) { t.bar([s * 0.17, 1.02, 0.155 + s * 0.014], [-s * 0.17, 1.44, 0.155 + s * 0.014], 0.024, 0.027, skin('#1d1c1c'), Spine2, 8); t.bar([-s * 0.17, 1.44, 0.155 + s * 0.014], [-s * 0.185, 1.46, 0.155 + s * 0.014], 0.042, 0.042, steel('#8b9089'), Spine2, 8); t.bar([-s * 0.185, 1.46, 0.155 + s * 0.014], [-s * 0.27, 1.57, 0.155 + s * 0.014], 0.016, 0.018, cord(band), Spine2, 8); t.band(...SHIN(s), 0.2, 0.62, 0.004, skin('#2b2624'), shin(s), 4); t.band(...LOWER(s), 0.15, 0.8, 0.004, skin('#2b2624'), fore(s), 3); t.band(...UPPER(s), 0.45, 0.62, 0.005, cord(band), arm(s), 1); t.box([s * 0.155, 0.55, -0.1], [0.095, 0.11, 0.03], poly('#1b1d1f'), shin(s), [0, 0, 0], 0.014); }
    t.band(...TRUNK, 0.16, 0.74, 0.008, cord('#2a2d2e'), trunk, 5, 0.19); for (const s of both) t.box([s * 0.1, 1.42, -0.135], [0.05, 0.12, 0.02], cord('#2a2d2e'), Spine2, [-0.35, 0, s * 0.1], 0.008); t.bar([-0.14, 1.49, -0.06], [0.13, 1.12, -0.165], 0.014, 0.014, skin('#1d1c1c'), Spine2, 6); for (let k = 0; k < 3; k++) t.box([0.03 - k * 0.055, 1.24 + k * 0.075, -0.17], [0.022, 0.09, 0.016], steel('#6d7270'), Spine2, [0.05, 0, 0.62], 0.004); t.ring([0, 1.045, -0.025], 0.16, 0.013, cord(band), Hips, [Math.PI / 2, 0, 0], 0.78); t.box([0.05, 0.93, -0.145], [0.05, 0.22, 0.008], cord(band), Hips, [0.04, 0, 0.08], 0.003);
  }, top: (t, role) => {
    const eye = flat(role ? '#58c4ff' : '#ff6a3c', 0.9); t.dome([0, 1.675, -0.045], [0.104, 0.122, 0.128], print(role ? '#3a434d' : '#4c3d36'), Head, (n) => n[1] > -0.62 && (n[2] > -0.45 || n[1] > 0.52), (p) => p, true); t.box([0, 1.685, -0.165], [0.13, 0.034, 0.03], poly('#141617'), Head, [0, 0, 0], 0.01); for (const s of both) t.box([s * 0.032, 1.686, -0.182], [0.042, 0.013, 0.008], eye, Head, [0, 0, s * 0.16], 0.003); t.ring([0, 1.565, -0.04], 0.09, 0.024, rag(role ? '#39434e' : '#4d3a31'), Neck, [Math.PI / 2 + 0.15, 0, 0], 1.05);
  } },
  // Hunter: a hood over a mask with one glass, a long cloak that shimmers at its edge
  { hat: 7, face: 5, head: [5, 0], size: [0.97, 0.95, 0.96], shade: ['#7d7a66', '#6d7a80'], drop: (q) => behind(q) || pack(q) || pouches(q) || plates(q) || knees(q), body: (t, role) => {
    const line = flat(role ? '#4fb7e8' : '#e8903a', 0.7), rows: V[][] = [], n = 15; for (let j = 0; j < 9; j++) { const k = j / 8, w = 0.205 + 0.11 * k, z = 0.135 + 0.09 * k; rows.push(Array.from({ length: n }, (_, i) => { const a = ((i / (n - 1)) * 2 - 1) * (1.95 - k * 0.55), f = 0.016 * k * Math.cos(i * 1.8); return [Math.sin(a) * (w + f), 1.55 - k * 0.98 - (j > 7 ? 0.05 * random(i * 3) : 0) - Math.abs(Math.sin(a)) * 0.035 * (1 - k), -0.03 + Math.cos(a) * (z + f)]; })); }
    t.sheet(rows, print(role ? '#5c6a72' : '#6e6a52'), hang); for (const e of [0, n - 1]) for (let j = 0; j + 1 < rows.length; j++) t.bar(rows[j][e], rows[j + 1][e], 0.005, 0.005, line, hang, 5, true);
    t.band(...TRUNK, 0.16, 0.7, 0.004, cord('#33362f'), trunk, 5, 0.19); for (const s of both) t.box([s * 0.1, 1.42, -0.135], [0.06, 0.12, 0.02], cord('#33362f'), Spine2, [-0.35, 0, s * 0.1], 0.008); t.box([0, 1.36, -0.165], [0.05, 0.05, 0.03], poly('#1a1c1a'), Spine2, [0, 0, 0.78], 0.01); t.box([0, 1.36, -0.182], [0.026, 0.026, 0.008], line, Spine2, [0, 0, 0.78], 0.003); for (const s of both) { t.box([s * 0.2, 1.485, -0.02], [0.14, 0.035, 0.17], poly('#33362f'), shoulder(s), [0, 0, -s * 0.38], 0.016); t.band(...LOWER(s), 0.15, 0.8, 0.006, skin('#3b3126'), fore(s), 3); } for (let k = 0; k < 4; k++) t.bar([-0.05 + k * 0.032, 1.17, -0.165], [-0.05 + k * 0.032, 1.25, -0.17], 0.011, 0.007, steel('#a87f36'), Spine1, 8);
  }, top: (t, role) => {
    const c = print(role ? '#5c6a72' : '#6e6a52'), line = flat(role ? '#4fb7e8' : '#e8903a', 0.9); t.dome([0, 1.685, -0.035], [0.128, 0.142, 0.152], c, Head, (n) => n[1] > -0.8 && n[2] > -0.62 , (p) => [p[0] * (p[2] < -0.3 ? 0.93 : 1), p[1] + (p[1] > 0.6 ? (p[1] - 0.6) * 0.35 * (p[2] < 0 ? 1.1 : 0.7) : 0), p[2] - (p[1] > 0.5 ? 0.12 : 0)], true);
    t.dome([0, 1.665, -0.055], [0.094, 0.108, 0.118], poly('#1c1f1e'), Head, (n) => n[2] < 0.1); t.bar([0, 1.695, -0.158], [0, 1.695, -0.187], 0.03, 0.026, poly('#0f1110'), Head, 14); t.bar([0, 1.695, -0.186], [0, 1.695, -0.19], 0.02, 0.02, line, Head, 14); t.box([0, 1.61, -0.165], [0.05, 0.04, 0.03], poly('#2b2f2c'), Head, [0.2, 0, 0], 0.012);
  } },
  // Rocketeer: a pilot's helmet, a harness, and a pack with two engines
  { hat: 7, face: 6, head: [2, 3], shade: ['#e2a879', '#8fb1c9'], drop: (q) => pack(q) || pouches(q) || plates(q) || knees(q), body: (t, role) => {
    const dark = poly('#2b2f31'), metal = steel('#8d9492'), red = flat(role ? '#2f79ad' : '#b5421f');
    t.box([0, 1.27, 0.17], [0.2, 0.38, 0.09], dark, Spine2, [0, 0, 0], 0.02); t.box([0, 1.36, 0.222], [0.12, 0.06, 0.02], flat('#d99a2b', 0.1), Spine2, [0, 0, 0], 0.005);
    for (const s of both) { const x = s * 0.15; t.bar([x, 1.09, 0.215], [x, 1.42, 0.215], 0.078, 0.078, metal, Spine2, 18); t.dome([x, 1.42, 0.215], [0.078, 0.09, 0.078], red, Spine2, (n) => n[1] >= -0.01); for (const y of [1.15, 1.34]) t.bar([x, y - 0.012, 0.215], [x, y + 0.012, 0.215], 0.083, 0.083, dark, Spine2, 18); t.bar([x, 0.98, 0.225], [x, 1.09, 0.215], 0.082, 0.045, dark, Spine2, 16); t.bar([x, 0.978, 0.225], [x, 0.99, 0.224], 0.06, 0.06, flat('#ff9a3c', 0.8), Spine2, 14); t.box([s * 0.262, 1.24, 0.23], [0.1, 0.16, 0.014], red, Spine2, [0, 0, s * 0.35], 0.005); t.box([s * 0.095, 1.36, -0.13], [0.045, 0.3, 0.035], cord('#23261f'), Spine2, [0.12, 0, s * 0.1], 0.01); t.box([s * 0.1, 1.5, -0.01], [0.05, 0.03, 0.2], cord('#23261f'), Spine2, [0, 0, 0], 0.01); t.box([s * 0.152, 0.545, -0.12], [0.11, 0.14, 0.04], metal, shin(s), [0, 0, 0], 0.02); t.band(...THIGH(s), 0.38, 0.5, 0.006, cord('#23261f'), thigh(s), 1); t.band(...LOWER(s), 0.3, 0.8, 0.008, skin('#453423'), fore(s), 2); }
    t.box([0, 1.33, -0.165], [0.1, 0.1, 0.04], metal, Spine2, [0, 0, 0.78], 0.012); t.box([0, 1.33, -0.188], [0.045, 0.045, 0.012], flat('#d99a2b', 0.3), Spine2, [0, 0, 0.78], 0.004); t.band(...TRUNK, 0.24, 0.35, 0.01, cord('#23261f'), Spine1, 1, 0.19);
  }, top: (t, role) => {
    const c = steel(role ? '#d5dade' : '#ddd3c2'), red = flat(role ? '#2f79ad' : '#b5421f'); t.dome([0, 1.682, -0.05], [0.122, 0.137, 0.142], c, Head, (n) => n[1] > -0.72 && (n[2] > -0.42 || n[1] > 0.42), (p) => p, true); t.dome([0, 1.682, -0.05], [0.116, 0.128, 0.142], { s: 'plain', c: '#1d2a33' }, Head, (n) => n[2] < -0.3 && n[1] < 0.55 && n[1] > -0.3); t.box([0, 1.733, -0.187], [0.1, 0.012, 0.008], flat('#7fb4cc', 0.3), Head, [-0.35, 0, 0], 0.003); t.box([0, 1.605, -0.165], [0.085, 0.075, 0.06], poly('#26292a'), Head, [0.15, 0, 0], 0.02); t.bar([0.02, 1.59, -0.18], [0.08, 1.45, -0.15], 0.014, 0.014, poly('#1b1d1d'), Neck, 8); t.box([0, 1.81, -0.04], [0.032, 0.022, 0.2], red, Head, [0, 0, 0], 0.008); for (const s of both) t.bar([s * 0.112, 1.67, -0.04], [s * 0.136, 1.67, -0.04], 0.042, 0.036, red, Head, 14);
  } },
  // Juggernaut: a suit against bombs. Thick everywhere but on the back, because that is where to aim.
  { hat: 7, face: 6, head: [5, 4], size: [1.2, 1.3, 1.27], shade: ['#a59a86', '#8d959b'], drop: (q) => pack(q) || pouches(q) || plates(q) || hip(q) || knees(q) || holster(q), body: (t, role) => {
    const plate = steel(role ? '#39444b' : '#50483a'), dark = cord('#2c2f2a'), line = flat('#d99a2b', 0.12);
    t.over(0.01, dark, (p, j) => [thigh(-1), thigh(1), shin(-1), shin(1)].includes(j) && p[1] < 0.86, 1); t.over(0.022, dark, (p, j) => [arm(-1), arm(1), fore(-1), fore(1)].includes(j) && Math.abs(p[0]) > 0.24, 0.6);
    t.box([0, 1.34, -0.17], [0.36, 0.25, 0.09], plate, Spine2, [0.1, 0, 0], 0.032); t.box([0, 1.145, -0.155], [0.32, 0.15, 0.085], plate, Spine1, [-0.1, 0, 0], 0.03); t.box([0, 0.96, -0.15], [0.2, 0.2, 0.05], plate, Hips, [-0.12, 0, 0], 0.024); t.box([0, 1.36, -0.222], [0.22, 0.035, 0.014], line, Spine2, [0.1, 0, 0], 0.005); t.box([0, 1.475, -0.13], [0.3, 0.09, 0.08], dark, Spine2, [-0.5, 0, 0], 0.03); t.ring([0, 1.535, -0.02], 0.145, 0.035, plate, Spine2, [Math.PI / 2 + 0.2, 0, 0], 1.0);
    for (const s of both) { t.box([s * 0.18, 1.24, -0.1], [0.09, 0.3, 0.13], dark, Spine2, [0, s * 0.35, 0], 0.03); t.dome([s * 0.235, 1.425, -0.02], [0.105, 0.09, 0.115], plate, arm(s), (n) => n[1] > -0.3 && n[0] * s > -0.75, (p) => p, true); t.box([s * 0.32, 1.33, -0.02], [0.045, 0.12, 0.15], plate, arm(s), [0, 0, s * 0.72], 0.02); t.box([s * 0.305, 1.42, -0.02], [0.012, 0.03, 0.12], line, arm(s), [0, 0, s * 0.5], 0.004); t.box([s * 0.15, 0.77, -0.105], [0.14, 0.24, 0.05], plate, thigh(s), [-0.06, s * 0.2, 0], 0.026); t.box([s * 0.155, 0.55, -0.12], [0.13, 0.15, 0.065], plate, shin(s), [0, 0, 0], 0.03); t.box([s * 0.178, 0.32, -0.1], [0.12, 0.25, 0.05], plate, shin(s), [0.06, 0, 0], 0.024); }
  }, top: (t, role) => {
    const plate = steel(role ? '#39444b' : '#50483a'), dark = poly('#1b1e1e'), flatten = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
    t.dome([0, 1.69, -0.04], [0.13, 0.15, 0.15], plate, Head, () => true, (p) => [flatten(p[0]) * (0.92 - 0.1 * p[1]), flatten(p[1]) * 0.94, flatten(p[2]) * 0.96]); t.box([0, 1.702, -0.185], [0.215, 0.1, 0.05], dark, Head, [0, 0, 0], 0.02); t.box([0, 1.706, -0.206], [0.18, 0.056, 0.018], { s: 'plain', c: '#2c4450', glow: 0.03 }, Head, [0, 0, 0], 0.008); t.box([0, 1.775, -0.17], [0.235, 0.045, 0.09], plate, Head, [0.22, 0, 0], 0.016);
    t.box([0, 1.6, -0.165], [0.2, 0.105, 0.085], plate, Head, [0.24, 0, 0], 0.028); for (const x of [-0.045, -0.015, 0.015, 0.045]) t.box([x, 1.6, -0.21], [0.012, 0.05, 0.012], dark, Head, [0.24, 0, 0], 0.003); for (const s of both) { t.box([s * 0.132, 1.69, -0.03], [0.035, 0.12, 0.13], dark, Head, [0, 0, 0], 0.014); t.box([s * 0.15, 1.69, -0.03], [0.012, 0.05, 0.05], flat('#d99a2b', 0.12), Head, [0, 0, 0], 0.004); } t.box([0, 1.84, -0.04], [0.05, 0.025, 0.2], dark, Head, [0, 0, 0], 0.01);
  } },
];
