// Models of the vehicles, made of plates. They look towards -z, stand on y = 0 and are as large as the rules in Cars.cs say.
// Each has a body, and some a turret, a gun and a machine gun on the roof that turn around their own middle.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Soup, type Look, type P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';
import { autocannonTrim, boxesTrim, cannonTrim, carrierTrim, carrierTurretTrim, chinTrim, heliTrim, jeepTrim, lorryTrim, machineTrim, ringTrim, rotorTrim, tankTrim, tankTurretTrim, wheelTrim } from './trim.ts';

/** Paint of the Raiders, of the Wardens, and of those that belong to nobody. */
const PAINTS: Look[] = [{ s: 'print0', size: 4.2, c: [1.25, 1.22, 1.15] }, { s: 'print1', size: 4.2, c: [1.2, 1.22, 1.25] }, { s: 'green_metal_rust', size: 2.4, c: [2.1, 1.9, 1.7] }];
export const dark = (q: Look, k: number): Look => ({ ...q, c: q.c!.map((v) => v * k) as P3 });
export const BLACK: Look = { s: 'plain', c: [0.045, 0.045, 0.045] }, RUBBER: Look = { s: 'cloth', size: 0.5, c: [0.11, 0.11, 0.11] }, GLASS: Look = { s: 'plain', c: [0.05, 0.075, 0.09] }, IRON: Look = { s: 'steel', size: 1, c: [0.2, 0.2, 0.21] }, LAMP: Look = { s: 'plain', c: [2.2, 2.1, 1.8], glow: 0.35 }, RED: Look = { s: 'plain', c: [1.1, 0.08, 0.05] }, CANVAS: Look = { s: 'cloth', size: 0.6, c: [0.72, 0.66, 0.48] }, TREAD: Look = { s: 'steel', size: 0.8, c: [0.24, 0.225, 0.2] };

/** Everything here is built with x to the right, y up and f ahead. */
export class Plates {
  constructor(readonly s: Soup, readonly fine: boolean, readonly near = false) {}
  /** A flat polygon seen against the clock from outside. */
  face(p: P3[], look: Look, dirt = false) {
    const q = p.map(([x, y, f]): P3 => [x, y, -f]), a = new THREE.Vector3(...q[0]), n = new THREE.Vector3(); for (let i = 1; i + 1 < q.length; i++) n.add(new THREE.Vector3(...q[i]).sub(a).cross(new THREE.Vector3(...q[i + 1]).sub(a))); n.normalize();
    const u = new THREE.Vector3(Math.abs(n.y) > 0.85 ? 1 : 0, Math.abs(n.y) > 0.85 ? 0 : 1, 0).cross(n).normalize(), v = n.clone().cross(u), st = q.map((c): [number, number] => { const w = new THREE.Vector3(...c); return [w.dot(u), -w.dot(v)]; });
    if (q.length === 4 && dirt) { this.s.quad(q, n.toArray() as P3, st, look, [1, 1, 1, 1], q.map((c) => Math.max(0, 0.55 - c[1] * 0.45))); return; }
    const flat = st.map(([x, y]) => new THREE.Vector2(x, -y)), light = n.y < -0.5 ? 0.5 : 0.9 + 0.1 * n.y; for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) { const [i, j, k] = this.up(q, t, n); this.s.tris([...q[i], ...q[j], ...q[k]], [0, 1, 2].flatMap(() => n.toArray()), [i, j, k].flatMap((e) => st[e]), look, light); }
  }
  private up(q: P3[], t: number[], n: THREE.Vector3) { const [a, b, c] = t.map((i) => new THREE.Vector3(...q[i])); return b.sub(a).cross(c.sub(a)).dot(n) < 0 ? [t[0], t[2], t[1]] : t; }
  /** Glass or a seam, which looks `out` whichever way its corners run. */
  pane(p: P3[], out: P3, look: Look) { const n = this.normal(p); this.face(n.x * out[0] + n.y * out[1] - n.z * out[2] < 0 ? [...p].reverse() : p, look); }
  /** A side view (f, y) against the clock with the front to the right, pulled across. `half` says how wide it is at a height. */
  hull(side: [number, number][], half: (y: number) => number, look: Look, x = 0, cap: Look = look) {
    const R = side.map(([f, y]): P3 => [x + half(y), y, f]), L = side.map(([f, y]): P3 => [x - half(y), y, f]); this.face(R, cap); this.face([...L].reverse(), cap);
    side.forEach((_, i) => { const j = (i + 1) % side.length; this.face([R[j], R[i], L[i], L[j]], look, true); });
  }
  /** Seen from above (x, f) with the clock, from one height to another, and smaller by `less` at the top. */
  tower(top: [number, number][], y0: number, y1: number, less: number, look: Look) {
    const mid = top.reduce((a, p) => [a[0] + p[0] / top.length, a[1] + p[1] / top.length], [0, 0]), low = top.map(([x, f]): P3 => [x, y0, f]), high = top.map(([x, f]): P3 => [mid[0] + (x - mid[0]) * (1 - less), y1, mid[1] + (f - mid[1]) * (1 - less)]);
    this.face([...high].reverse(), look); top.forEach((_, i) => { const j = (i + 1) % top.length; this.face([low[j], low[i], high[i], high[j]], look, true); });
  }
  /** Rings with cut corners along the way ahead, each with its middle at x, half a width, and a lower and an upper end, joined by plates. */
  loft(rings: [f: number, half: number, y0: number, y1: number][], look: Look, x = 0, ends: Look = look) {
    const all = rings.map(([f, w, a, b]) => { const c = Math.min(w, (b - a) / 2) * 0.55; return ([[w, a + c], [w, b - c], [w - c, b], [c - w, b], [-w, b - c], [-w, a + c], [c - w, a], [w - c, a]] as [number, number][]).map(([u, y]): P3 => [x + u, y, f]); });
    for (let k = 0; k + 1 < all.length; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, a = all[k][i], b = all[k][j], c = all[k + 1][j], d = all[k + 1][i], out: P3 = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - (rings[k][2] + rings[k][3]) / 2, 0]; this.pane([a, b, c], out, look); this.pane([a, c, d], out, look); }
    this.pane(all[0], [0, 0, Math.sign(rings[0][0] - rings[1][0])], ends); this.pane(all[all.length - 1], [0, 0, Math.sign(rings[1][0] - rings[0][0])], ends);
  }
  /** A block around its middle at x and f, from y up, turned by `turn`. */
  block(x: number, y: number, f: number, w: number, h: number, d: number, look: Look, turn = 0, open = '') { this.s.box([x, y, -f], w, h, d, turn, look, { dirt: y < 1 ? 0.25 : 0.06, open }); }
  bar(a: P3, b: P3, r: number, look: Look, seg = 10) { this.s.bar([a[0], a[1], -a[2]], [b[0], b[1], -b[2]], r, look, this.fine ? seg : Math.max(4, seg >> 1)); }
  /** A round end that closes a bar. */
  disc(at: P3, way: P3, r: number, look: Look, seg = 12) { const n = new THREE.Vector3(way[0], way[1], way[2]).normalize(), u = new THREE.Vector3(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize(), v = n.clone().cross(u), m = this.fine ? seg : 6; const ring = Array.from({ length: m }, (_, i): P3 => { const a = (i / m) * Math.PI * 2, p = new THREE.Vector3(...at).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r); return p.toArray() as P3; }), t = this.normal(ring).dot(new THREE.Vector3(n.x, n.y, -n.z)); this.face(t < 0 ? ring.reverse() : ring, look); }
  private normal(p: P3[]) { const q = p.map(([x, y, f]) => new THREE.Vector3(x, y, -f)); return q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])); }
  can(a: P3, b: P3, r: number, look: Look, seg = 12) { this.bar(a, b, r, look, seg); const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; this.disc(b, d, r, look, seg); this.disc(a, d.map((v) => -v) as P3, r, look, seg); }
}

const jeep = (p: Plates, paint: Look, gun: boolean) => {
  const soft = dark(paint, 0.82), half = (y: number) => (y < 1.28 ? 1.06 : 1.06 - (y - 1.28) * 0.3), side = (y: number) => half(y) + 0.006;
  p.hull([[-2.3, 0.72], [-2.02, 0.72], [-1.96, 1.02], [-0.98, 1.02], [-0.9, 0.56], [0.9, 0.56], [0.98, 1.02], [1.96, 1.02], [2.04, 0.78], [2.32, 0.78], [2.32, 1.02], [2.2, 1.14], [0.95, 1.27], [0.42, 1.84], [-1.5, 1.84], [-2.3, 1.3]], half, paint);
  p.block(0, 0.42, 0, 1.24, 0.62, 4.3, BLACK, 0, 'u');
  // Windows: two in front, two at each side, one behind
  const front = (x0: number, x1: number): P3[] => [[x0, 1.34, 0.9], [x1, 1.34, 0.9], [x1 * 0.93, 1.76, 0.51], [x0 * 0.93, 1.76, 0.51]].map(([x, y, f]): P3 => [x, y + 0.008, f + 0.012]); for (const [a, b] of [[-0.92, -0.05], [0.05, 0.92]]) p.pane(front(a, b), [0, 1, 1], GLASS);
  for (const s of [-1, 1]) for (const [a, b, c, d] of [[0.72, -0.18, 0.38, -0.18], [-0.32, -1.1, -0.32, -1.1]]) { const q: P3[] = [[s * side(1.36), 1.36, a], [s * side(1.36), 1.36, b], [s * side(1.74), 1.74, d], [s * side(1.74), 1.74, c]]; p.pane(q, [s, 0, 0], GLASS); }
  p.pane([[0.8, 1.44, -2.12], [-0.8, 1.44, -2.12], [-0.74, 1.74, -1.67], [0.74, 1.74, -1.67]].map(([x, y, f]): P3 => [-x, y + 0.012, f - 0.012]), [0, 1, -1], GLASS);
  p.hull([[2.18, 0.42], [2.44, 0.42], [2.44, 0.66], [2.18, 0.66]], () => 0.98, dark(paint, 0.6)); p.hull([[-2.42, 0.5], [-2.25, 0.5], [-2.25, 0.7], [-2.42, 0.7]], () => 0.98, dark(paint, 0.6));
  p.face([[-0.5, 0.82, 2.326], [0.5, 0.82, 2.326], [0.5, 1.0, 2.326], [-0.5, 1.0, 2.326]].reverse() as P3[], BLACK);
  for (const s of [-1, 1]) { p.can([s * 0.76, 0.91, 2.28], [s * 0.76, 0.91, 2.345], 0.095, LAMP); p.block(s * 0.8, 0.86, -2.31, 0.24, 0.1, 0.03, RED); }
  // Arches over the wheels
  for (const s of [-1, 1]) for (const f of [-1.47, 1.47]) p.hull([[f - 0.6, 0.86], [f - 0.5, 1.0], [f + 0.5, 1.0], [f + 0.6, 0.86], [f + 0.56, 1.03], [f - 0.56, 1.03]].reverse() as [number, number][], () => 0.05, soft, s * 1.09);
  if (!p.fine) return;
  for (let k = -4; k < 5; k++) p.block(k * 0.11, 0.82, 2.335, 0.035, 0.18, 0.025, paint);
  for (const s of [-1, 1]) {
    for (const f of [0.74, -0.25, -1.16]) p.pane((s > 0 ? [[f, 0.6], [f - 0.022, 0.6], [f - 0.022, 1.3], [f, 1.3]] : [[f - 0.022, 0.6], [f, 0.6], [f, 1.3], [f - 0.022, 1.3]]).map(([q, y]): P3 => [s * 1.066, y, q]), [s, 0, 0], BLACK);
    for (const f of [-0.06, -0.98]) p.block(s * 1.08, 1.13, f, 0.03, 0.04, 0.16, IRON);
    p.bar([s * 1.0, 1.34, 0.72], [s * 1.24, 1.44, 0.78], 0.015, IRON, 6); p.block(s * 1.27, 1.32, 0.78, 0.05, 0.26, 0.18, soft); p.block(s * 1.12, 0.46, 0, 0.16, 0.05, 1.7, IRON);
    p.block(s * 0.55, 1.2, 1.62, 0.3, 0.03, 0.42, dark(paint, 0.55)); p.bar([s * 0.8, 0.46, 2.44], [s * 0.8, 0.46, 2.54], 0.04, IRON, 6); p.bar([s * 0.97, 1.78, -1.4], [s * 0.93, 1.87, 0.36], 0.018, IRON, 6);
  }
  // Spare wheel, cans and an aerial
  p.can([0.35, 1.12, -2.3], [0.35, 1.12, -2.56], 0.42, RUBBER, 16); p.can([0.35, 1.12, -2.3], [0.35, 1.12, -2.575], 0.2, soft, 10); p.block(-0.42, 0.86, -2.42, 0.36, 0.48, 0.18, dark(paint, 0.7)); p.block(-0.82, 0.86, -2.42, 0.3, 0.48, 0.18, dark(paint, 0.62)); p.bar([-0.88, 1.7, -1.6], [-0.95, 3.0, -1.75], 0.011, BLACK, 5);
  if (!gun) { for (const [x, f, w, d, l] of [[0.3, -0.9, 0.8, 0.5, CANVAS], [-0.42, -0.85, 0.5, 0.62, dark(CANVAS, 0.75)], [0.1, -0.25, 1.1, 0.4, dark(CANVAS, 0.88)]] as [number, number, number, number, Look][]) p.block(x, 1.84, f, w, 0.2, d, l, 0.06); for (const f of [-1.2, -0.62, -0.02]) p.bar([-0.82, 2.05, f], [0.82, 2.05, f], 0.014, IRON, 5); }
};
/** Belt-fed machine gun. The middle is where it turns, the barrel ends `long` ahead. */
const machine = (p: Plates, long: number) => { p.block(0, -0.07, -0.05, 0.11, 0.14, 0.62, IRON); p.can([0, 0.01, 0.2], [0, 0.01, long], 0.022, IRON, 8); p.can([0, 0.01, 0.26], [0, 0.01, 0.55], 0.04, BLACK, 8); p.can([0, 0.01, long - 0.12], [0, 0.01, long], 0.034, BLACK, 8); p.block(-0.19, -0.13, 0, 0.2, 0.2, 0.3, { s: 'green_metal_rust', size: 1.5, c: [2, 1.8, 1.5] }); if (p.fine) { for (const s of [-1, 1]) p.bar([s * 0.06, -0.02, -0.36], [s * 0.06, 0.08, -0.46], 0.016, BLACK, 5); p.block(0, 0.07, -0.02, 0.05, 0.03, 0.4, BLACK); } };
const ring = (p: Plates, paint: Look) => {
  // The mount on the roof: ring, shield in front of the gunner, posts for the gun. y = 0 is the ground
  p.can([0, 1.84, 0], [0, 1.9, 0], 0.62, dark(paint, 0.75), 18); p.disc([0, 1.905, 0], [0, 1, 0], 0.5, BLACK, 16);
  const y = 1.9, soft = dark(paint, 0.8), at = (deg: number, r: number, h: number): P3 => [Math.sin((deg * Math.PI) / 180) * r, h, Math.cos((deg * Math.PI) / 180) * r];
  // Armour plates in a ring around the gunner, those in front and at the sides with thick glass. The back stays open
  for (const [a0, a1, glass] of [[9, 46, 1], [46, 86, 1], [86, 126, 0]] as [number, number, number][]) for (const s of [-1, 1]) {
    const q = [at(s * a0, 0.86, y), at(s * a1, 0.86, y), at(s * a1, 0.8, y + 0.6), at(s * a0, 0.8, y + 0.6)], mid: P3 = [q[0][0] + q[1][0], 0.2, q[0][2] + q[1][2]], back: P3 = [-mid[0], -0.2, -mid[2]]; p.pane(q, mid, paint); p.pane(q.map(([u, h, f]): P3 => [u * 0.95, h, f * 0.95]), back, soft); for (const [i, j] of [[0, 3], [1, 2], [3, 2]]) p.bar(q[i], q[j], 0.028, soft, 6);
    if (glass) { const w = (k: number, h: number, r: number): P3 => at(s * (a0 + (a1 - a0) * k), r, y + h), g = (r: number) => [w(0.16, 0.24, r), w(0.84, 0.24, r), w(0.84, 0.53, r * 0.965), w(0.16, 0.53, r * 0.965)]; p.pane(g(0.848), mid, GLASS); p.pane(g(0.77), back, GLASS); }
  }
  p.bar([0, 1.9, 0.42], [0, 2.18, 0.2], 0.035, IRON, 6);
};
/** The belt of a track with its wheels, at x. */
const track = (p: Plates, x: number, wide: number, line: [number, number][], paint: Look, wheels: number[], r: number) => {
  p.hull(line, () => wide / 2, TREAD, x, BLACK); const s = Math.sign(x), out = x + (s * wide) / 2;
  for (const f of wheels) { p.can([out - s * 0.05, r + 0.05, f], [out + s * 0.045, r + 0.05, f], r, RUBBER, 14); p.can([out, r + 0.05, f], [out + s * 0.07, r + 0.05, f], r * 0.68, dark(paint, 0.72), 12); if (p.fine) p.can([out, r + 0.05, f], [out + s * 0.12, r + 0.05, f], r * 0.2, IRON, 8); }
  if (!p.fine) return; let left = 0; line.forEach(([f0, y0], i) => { const [f1, y1] = line[(i + 1) % line.length], l = Math.hypot(f1 - f0, y1 - y0), n: [number, number] = [(y1 - y0) / l, -(f1 - f0) / l]; for (; left < l; left += 0.19) { const a: [number, number] = [f0 + ((f1 - f0) * left) / l, y0 + ((y1 - y0) * left) / l], u = [(f1 - f0) / l, (y1 - y0) / l], w = 0.045, h = 0.035, q = [[-w, 0], [w, 0], [w, h], [-w, h]].map(([e, o]): [number, number] => [a[0] + u[0] * e + n[0] * o, a[1] + u[1] * e + n[1] * o]); p.face([[x - wide / 2, q[3][1], q[3][0]], [x + wide / 2, q[3][1], q[3][0]], [x + wide / 2, q[2][1], q[2][0]], [x - wide / 2, q[2][1], q[2][0]]], IRON); for (const e of [-1, 1]) { const c = q.map(([f, y]): P3 => [x + (e * wide) / 2, y, f]); p.face(e > 0 ? c : c.reverse(), IRON); } } left -= l; });
};
const smoke = (p: Plates, x: number, y: number, f: number, s: number) => { for (let k = 0; k < 4; k++) p.can([x + s * k * 0.02, y + (k % 2) * 0.12, f - (k >> 1) * 0.13], [x + s * (0.13 + k * 0.02), y + 0.09 + (k % 2) * 0.12, f + 0.12 - (k >> 1) * 0.13], 0.045, IRON, 7); };

const carrier = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.8); p.hull([[-3.15, 0.95], [2.75, 0.95], [3.2, 1.05], [1.55, 1.72], [-3.15, 1.72], [-3.25, 1.6]], (y) => (y < 1.1 ? 1.47 : 1.47 - (y - 1.1) * 0.2), paint); p.hull([[-3.1, 0.42], [2.5, 0.42], [3.25, 0.92], [3.2, 1.06], [-3.15, 1.06]], () => 0.98, soft);
  for (const s of [-1, 1]) { track(p, s * 1.24, 0.42, [[-2.65, 0.04], [2.35, 0.04], [3.0, 0.62], [2.95, 0.88], [2.6, 0.98], [-2.85, 0.98], [-3.1, 0.75]], paint, [-2.35, -1.45, -0.55, 0.35, 1.25, 2.1], 0.31); const n = p.fine ? 6 : 1; for (let k = 0; k < n; k++) { const a = -3.05 + (k * 5.5) / n, w = 5.5 / n - (p.fine ? 0.04 : 0); p.block(s * 1.5, 0.72, a + w / 2, 0.05, 0.62, w, paint); } }
  p.block(0.55, 1.72, 1.05, 0.62, 0.07, 0.6, soft); p.block(-0.6, 1.72, 1.0, 0.62, 0.07, 0.6, soft); p.block(0, 0.7, -3.27, 1.5, 0.9, 0.08, soft); for (const s of [-1, 1]) { p.can([s * 1.12, 1.22, 2.72], [s * 1.12, 1.22, 2.82], 0.1, LAMP); p.block(s * 1.24, 1.15, -3.2, 0.2, 0.12, 0.08, RED); }
  if (!p.fine) return; for (const s of [-1, 1]) { p.block(s * 1.15, 1.7, -2.3, 0.4, 0.3, 1.3, s > 0 ? CANVAS : dark(paint, 0.7)); p.bar([s * 0.7, 0.6, 3.05], [s * 0.7, 0.6, 3.3], 0.05, IRON, 6); p.block(s * 0.42, 1.79, 1.42, 0.2, 0.09, 0.06, GLASS); } p.block(0, 1.72, -2.1, 1.3, 0.05, 1.1, soft); p.block(0.8, 1.72, 0.25, 0.7, 0.04, 0.6, dark(paint, 0.5)); for (let k = 0; k < 5; k++) p.block(0.8, 1.76, 0.05 + k * 0.11, 0.66, 0.02, 0.04, IRON); p.bar([-1.35, 1.7, -3.0], [-1.45, 3.4, -3.15], 0.013, BLACK, 5);
};
const carrierTurret = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.82); p.can([0, 1.68, 0], [0, 1.78, 0], 0.98, soft, 20); p.tower([[0.42, 1.12], [0.98, 0.35], [0.98, -0.75], [0.62, -1.15], [-0.62, -1.15], [-0.98, -0.75], [-0.98, 0.35], [-0.42, 1.12]], 1.78, 2.4, 0.16, paint); p.block(0, 1.96, 1.02, 0.52, 0.34, 0.36, soft);
  p.can([-0.38, 2.38, -0.35], [-0.38, 2.47, -0.35], 0.3, soft, 14); p.can([0.42, 2.38, -0.42], [0.42, 2.45, -0.42], 0.27, soft, 14); p.block(0.48, 2.36, 0.34, 0.3, 0.26, 0.28, soft); p.face([[0.37, 2.42, 0.485], [0.59, 2.42, 0.485], [0.59, 2.57, 0.485], [0.37, 2.57, 0.485]].reverse() as P3[], GLASS); p.block(-1.08, 1.96, -0.1, 0.3, 0.36, 1.15, soft);
  if (!p.fine) return; for (const s of [-1, 1]) smoke(p, s * 0.72, 2.0, 0.72, s); for (const y of [2.04, 2.2]) p.disc([-1.08, y, 0.485], [0, 0, 1], 0.07, BLACK, 10); p.block(0, 1.86, -1.24, 1.1, 0.34, 0.3, CANVAS); p.bar([0.7, 2.35, -0.9], [0.74, 3.7, -1.0], 0.012, BLACK, 5);
};
const autocannon = (p: Plates, paint: Look) => { p.block(0, -0.12, 0.98, 0.3, 0.26, 0.4, dark(paint, 0.7)); p.can([0, 0, 1.1], [0, 0, 2.2], 0.05, IRON, 10); p.can([0, 0, 1.15], [0, 0, 1.55], 0.075, dark(paint, 0.6), 10); p.can([0, 0, 2.15], [0, 0, 2.35], 0.075, BLACK, 10); p.can([-0.17, 0.02, 1.1], [-0.17, 0.02, 1.45], 0.025, BLACK, 6); };

const tank = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.8); p.hull([[-3.35, 0.62], [-3.1, 0.42], [2.6, 0.42], [3.35, 0.82], [3.3, 0.98], [1.7, 1.38], [-3.3, 1.38], [-3.42, 1.25]], () => 1.12, paint); p.hull([[-3.35, 1.06], [3.1, 1.02], [3.2, 1.08], [1.75, 1.37], [-3.3, 1.37]], () => 1.7, paint);
  for (const s of [-1, 1]) { track(p, s * 1.4, 0.56, [[-2.75, 0.04], [2.45, 0.04], [3.2, 0.6], [3.2, 0.86], [2.9, 1.02], [-3.0, 1.02], [-3.3, 0.8], [-3.25, 0.55]], paint, [-2.45, -1.65, -0.85, -0.05, 0.75, 1.55, 2.3], 0.34); const n = p.fine ? 7 : 1; for (let k = 0; k < n; k++) { const a = -3.2 + (k * 5.9) / n, w = 5.9 / n - (p.fine ? 0.035 : 0); p.block(s * 1.71, 0.62, a + w / 2, 0.07, 0.74, w, k > 3 ? paint : soft); } p.can([s * 1.25, 1.08, 2.88], [s * 1.25, 1.12, 3.0], 0.1, LAMP); p.block(s * 1.4, 1.05, -3.42, 0.24, 0.12, 0.06, RED); }
  p.block(0.35, 1.375, 1.45, 0.62, 0.05, 0.42, soft); p.block(0, 1.375, -2.35, 2, 0.05, 1.6, soft);
  if (!p.fine) return; for (let k = 0; k < 9; k++) p.block(0, 1.42, -3.05 + k * 0.17, 1.8, 0.025, 0.07, IRON); for (const s of [-1, 1]) { p.bar([s * 0.75, 0.62, 2.95], [s * 0.75, 0.62, 3.2], 0.06, IRON, 6); p.can([s * 0.9, 1.0, -3.42], [s * 0.9, 1.0, -3.58], 0.1, IRON, 8); p.block(s * 1.45, 1.37, -1.1, 0.4, 0.16, 1.4, dark(paint, 0.7)); for (let k = 0; k < 6; k++) p.block(s * 0.45, 0.92 + k * 0.001, 3.2 - k * 0.25, 0.6, 0.1 + k * 0.066, 0.2, soft); } p.bar([-1.1, 1.42, 0.4], [-1.1, 1.42, 2.0], 0.03, IRON, 6);
};
const tankTurret = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.82); p.can([0, 1.36, 0], [0, 1.46, 0], 1.12, soft, 20); p.tower([[0.46, 2.2], [1.42, 1.15], [1.55, -0.5], [1.38, -2.15], [-1.38, -2.15], [-1.55, -0.5], [-1.42, 1.15], [-0.46, 2.2]], 1.46, 2.18, 0.1, paint); p.block(0, 1.64, 1.95, 0.72, 0.48, 0.5, soft); for (const s of [-1, 1]) for (const y of p.fine ? [1.6, 1.8, 2.0] : [1.8]) { p.bar([s * 1.62, y, -0.6], [s * 1.5, y, -2.5], 0.022, soft, 5); p.bar([s * 1.5, y, -2.5], [0, y, -2.62], 0.022, soft, 5); }
  p.can([-0.35, 2.16, -0.35], [-0.35, 2.3, -0.35], 0.36, soft, 16); p.can([0.48, 2.16, -0.4], [0.48, 2.24, -0.4], 0.3, soft, 16); p.block(0.62, 2.14, 0.55, 0.34, 0.28, 0.36, soft); p.face([[0.49, 2.2, 0.735], [0.75, 2.2, 0.735], [0.75, 2.37, 0.735], [0.49, 2.37, 0.735]].reverse() as P3[], GLASS); p.block(0, 1.52, -2.36, 2.3, 0.42, 0.42, dark(paint, 0.66));
  if (!p.fine) return; for (const s of [-1, 1]) { smoke(p, s * 1.24, 1.8, 0.35, s); for (let k = 0; k < 3; k++) p.block(s * (0.82 + k * 0.2), 1.6, 1.42 - k * 0.32, 0.3, 0.44, 0.24, soft, s * 0.86); } p.block(-0.5, 1.98, -2.0, 0.9, 0.18, 0.5, CANVAS, 0.05); p.block(0.55, 1.98, -2.02, 0.7, 0.15, 0.42, dark(CANVAS, 0.75), -0.04); for (const s of [-1, 1]) p.bar([s * 0.9, 2.15, -1.6], [s * 0.96, 3.9, -1.75], 0.012, BLACK, 5); p.can([-0.05, 2.14, -1.2], [-0.05, 2.38, -1.2], 0.05, IRON, 8);
};
const cannon = (p: Plates, paint: Look) => { p.can([0, 0, 1.7], [0, 0, 4.55], 0.085, dark(paint, 0.85), 14); p.can([0, 0, 1.6], [0, 0, 2.15], 0.14, dark(paint, 0.7), 14); p.can([0, 0, 2.95], [0, 0, 3.5], 0.125, dark(paint, 0.8), 14); p.can([0, 0, 4.42], [0, 0, 4.6], 0.1, IRON, 14); p.disc([0, 0, 4.605], [0, 0, 1], 0.062, BLACK, 12); p.can([0.24, 0.02, 1.8], [0.24, 0.02, 2.2], 0.025, BLACK, 6); };
const heli = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.72), dim = dark(paint, 0.5);
  p.loft([[4.5, 0.17, 1.2, 1.5], [4.2, 0.36, 1.0, 1.66], [3.6, 0.48, 0.82, 1.8], [2.6, 0.55, 0.72, 1.95], [1, 0.6, 0.72, 2.08], [-1, 0.6, 0.78, 2.2], [-2.6, 0.42, 1.1, 2.1], [-3.5, 0.27, 1.42, 2.02], [-6.7, 0.14, 1.72, 2.02]], paint);
  // Cheeks along the sides, the glass over two seats, one above the other, and the deck behind it
  for (const s of [-1, 1]) p.loft([[3.2, 0.1, 0.86, 1.2], [2.4, 0.22, 0.78, 1.42], [0.2, 0.24, 0.78, 1.45], [-0.9, 0.12, 0.86, 1.3]], soft, s * 0.62);
  p.loft([[3.62, 0.26, 1.7, 1.82], [3.1, 0.38, 1.75, 2.24], [2.35, 0.41, 1.85, 2.36], [2.2, 0.42, 1.85, 2.42], [1.62, 0.43, 1.9, 2.8], [0.85, 0.4, 1.95, 2.86]], GLASS); p.loft([[1.0, 0.44, 1.95, 2.7], [0.3, 0.52, 2.0, 2.95], [-1.1, 0.48, 2.0, 2.85], [-2.5, 0.2, 1.95, 2.2]], paint);
  for (const [f, w, y] of [[3.1, 0.385, 2.24], [2.28, 0.415, 2.4], [1.62, 0.435, 2.8]]) { p.bar([-w * 0.5, y + 0.005, f], [w * 0.5, y + 0.005, f], 0.026, soft, 5); for (const s of [-1, 1]) { p.bar([s * w * 0.62, y - 0.01, f], [s * w, y - 0.16, f], 0.026, soft, 5); p.bar([s * w, y - 0.16, f], [s * (w + 0.02), 1.88, f], 0.026, soft, 5); } }
  for (const s of [-1, 1]) p.bar([s * 0.2, 2.25, 3.08], [s * 0.21, 2.41, 2.25], 0.02, soft, 5);
  for (const s of [-1, 1]) {
    // Engines with their mouths in front, and pipes that point out behind
    p.loft([[0.75, 0.27, 2.02, 2.56], [0.45, 0.36, 1.92, 2.66], [-0.9, 0.36, 1.92, 2.64], [-1.6, 0.24, 2.04, 2.48]], paint, s * 0.95, BLACK); p.disc([s * 0.95, 2.29, 0.765], [0, 0, 1], 0.15, IRON, 10); p.can([s * 1.0, 2.26, -1.5], [s * 1.14, 2.3, -1.95], 0.17, BLACK, 10);
    // Wings with pods for rockets and rails for missiles
    p.block(s * 1.55, 1.4, 0.15, 1.95, 0.13, 0.95, paint); p.can([s * 2.56, 1.46, -0.35], [s * 2.56, 1.46, 0.75], 0.11, soft, 8); p.block(s * 2.1, 1.2, 0.15, 0.1, 0.22, 0.6, soft); p.can([s * 2.1, 1.0, -0.6], [s * 2.1, 1.0, 1.05], 0.235, soft, 14); p.disc([s * 2.1, 1.0, 1.056], [0, 0, 1], 0.21, BLACK, 14);
    p.block(s * 1.42, 1.16, 0.15, 0.1, 0.26, 0.5, soft); for (const e of [-1, 1]) for (const y of p.fine ? [0.92, 1.14] : [1.03]) { p.can([s * 1.42 + e * 0.16, y, -0.5], [s * 1.42 + e * 0.16, y, 0.78], 0.075, dim, 8); p.can([s * 1.42 + e * 0.16, y, 0.78], [s * 1.42 + e * 0.16, y, 0.9], 0.05, BLACK, 8); }
    // Legs with wheels
    p.bar([s * 0.55, 1.0, 1.75], [s * 0.98, 0.4, 1.95], 0.07, soft, 7); p.bar([s * 0.6, 1.1, 2.3], [s * 0.96, 0.62, 1.98], 0.045, IRON, 6); p.can([s * 0.92, 0.34, 1.95], [s * 1.14, 0.34, 1.95], 0.34, RUBBER, 14); p.can([s * 1.12, 0.34, 1.95], [s * 1.16, 0.34, 1.95], 0.15, soft, 8);
    if (p.fine) { for (let k = 0; k < 7; k++) { const a = k * 1.047, r = k ? 0.135 : 0; p.disc([s * 2.1 + Math.cos(a) * r, 1.0 + Math.sin(a) * r, 1.062], [0, 0, 1], 0.045, IRON, 6); } p.bar([s * 0.62, 2.5, 0.2], [s * 1.05, 2.72, 0.35], 0.02, IRON, 5); p.disc([s * 0.605, 1.65, -0.35], [s, 0, 0], 0.13, dim, 10); p.block(s * 0.61, 1.35, 0.9, 0.02, 0.4, 0.55, dim); }
  }
  // Tail: fin, stabilizer and a small wheel
  p.hull([[-7.1, 1.75], [-5.7, 1.8], [-6.55, 3.55], [-7.15, 3.55]], () => 0.075, paint); p.block(0, 1.82, -6.35, 2.7, 0.07, 0.62, soft); p.bar([0, 1.8, -6.0], [0, 0.95, -6.35], 0.045, IRON, 6); p.can([-0.07, 0.88, -6.38], [0.07, 0.88, -6.38], 0.19, RUBBER, 10); p.can([0, 3.2, -6.8], [-0.24, 3.2, -6.8], 0.08, IRON, 8);
  // Eyes in the nose, and the mast
  p.can([0, 1.05, 4.3], [0, 1.42, 4.3], 0.23, IRON, 12); p.disc([0, 1.26, 4.545], [0, 0, 1], 0.12, GLASS, 10); p.can([0, 2.8, 0.1], [0, 3.6, 0.1], 0.12, IRON, 10); p.can([0, 2.85, 0.1], [0, 3.1, 0.1], 0.3, soft, 10); p.can([0, 3.62, 0.1], [0, 3.95, 0.1], 0.09, IRON, 8); p.can([0, 3.9, 0.1], [0, 4.02, 0.1], 0.2, soft, 12);
};
const rotor = (p: Plates) => { p.can([0, -0.09, 0], [0, 0.09, 0], 0.28, IRON, 12); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a); p.bar([s * 0.2, 0, c * 0.2], [s * 1.0, 0.02, c * 1.0], 0.07, IRON, 6); p.block(s * 3.5, 0, c * 3.5, 0.34, 0.035, 5.2, BLACK, -a); p.block(s * 6.0, 0, c * 6.0, 0.36, 0.037, 0.28, dark(CANVAS, 0.8), -a); } };
const fan = (p: Plates) => { p.can([-0.07, 0, 0], [0.05, 0, 0], 0.09, IRON, 8); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.4; p.hull([[0.1, -0.09], [1.05, -0.09], [1.05, 0.09], [0.1, 0.09]].map(([f, y]): [number, number] => [f * Math.cos(a) - y * Math.sin(a), f * Math.sin(a) + y * Math.cos(a)]), () => 0.015, BLACK); } };
const chinRing = (p: Plates, paint: Look) => { p.can([0, 0.5, 0], [0, 0.78, 0], 0.24, dark(paint, 0.7), 12); };
const chin = (p: Plates) => { p.block(0, -0.12, 0, 0.26, 0.24, 0.55, IRON); p.can([0, 0, 0.2], [0, 0, 1.5], 0.035, BLACK, 8); p.can([0, 0, 0.25], [0, 0, 0.75], 0.06, IRON, 8); p.can([0, 0, 1.36], [0, 0, 1.52], 0.055, BLACK, 8); p.can([0.16, -0.02, -0.1], [0.16, 0.24, -0.2], 0.05, IRON, 6); };

/** The truck of the artillery: four axles, a cabin in front, and room behind it for the launcher. */
const lorry = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.72), dim = dark(paint, 0.5), WHITE: Look = { s: 'plain', c: [1.3, 1.25, 1.15] };
  p.hull([[2.8, 1.0], [4.28, 1.0], [4.42, 1.25], [4.36, 1.72], [4.02, 2.62], [2.86, 2.62], [2.8, 2.5]], (y) => (y < 1.75 ? 1.25 : 1.25 - (y - 1.75) * 0.12), paint); p.hull([[4.1, 0.62], [4.55, 0.66], [4.55, 1.02], [4.1, 1.02]], () => 1.24, soft);
  for (const s of [-1, 1]) { p.pane([[s * 0.06, 1.8, 4.345], [s * 1.12, 1.8, 4.345], [s * 1.08, 2.48, 4.085], [s * 0.06, 2.48, 4.085]], [0, 0.3, 1], GLASS); p.pane([[s * 1.254, 1.8, 4.1], [s * 1.254, 1.8, 3.2], [s * 1.19, 2.42, 3.2], [s * 1.19, 2.42, 3.9]], [s, 0, 0], GLASS); p.can([s * 0.95, 0.86, 4.54], [s * 0.95, 0.86, 4.58], 0.1, LAMP, 10); p.block(s * 1.05, 0.95, -4.33, 0.22, 0.12, 0.04, RED); p.bar([s * 1.2, 2.3, 4.05], [s * 1.5, 2.25, 4.2], 0.02, IRON, 5); p.block(s * 1.52, 1.85, 4.22, 0.05, 0.42, 0.24, soft); }
  p.block(0, 0.72, -0.1, 1.05, 0.36, 8.3, BLACK); p.block(0, 1.08, -0.85, 2.45, 0.14, 6.9, soft); p.block(0, 1.22, 2.1, 2.3, 1.0, 1.0, paint); p.block(-0.72, 1.22, 1.15, 0.8, 0.7, 0.7, dim); p.can([0.35, 1.72, 1.2], [0.72, 1.72, 1.2], 0.5, RUBBER, 16); p.can([0.72, 1.72, 1.2], [0.76, 1.72, 1.2], 0.24, soft, 10);
  for (const s of [-1, 1]) { for (const f of [-3.25, -1.95, 1.8]) p.hull([[f - 0.68, 1.08], [f - 0.55, 1.22], [f + 0.55, 1.22], [f + 0.68, 1.08], [f + 0.66, 1.26], [f - 0.66, 1.26]].reverse() as [number, number][], () => 0.22, soft, s * 1.06); p.block(s * 1.02, 0.62, -0.05, 0.36, 0.44, 1.7, dim); }
  p.can([0, 1.2, -2.9], [0, 1.42, -2.9], 0.72, dim, 16);
  if (!p.fine) return;
  for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) p.pane([[s * (0.72 + k * 0.13), 0.68, 4.557], [s * (0.8 + k * 0.13), 0.68, 4.557], [s * (0.86 + k * 0.13), 0.76, 4.557], [s * (0.78 + k * 0.13), 0.76, 4.557]], [0, 0, 1], k % 2 ? WHITE : RED); for (const f of [0.75, -0.2, -1.2]) p.bar([s * 1.18, 1.22, f], [s * 1.18, 1.95, f], 0.022, IRON, 5); p.bar([s * 1.18, 1.95, 0.75], [s * 1.18, 1.95, -1.2], 0.022, IRON, 5); p.bar([s * 1.18, 1.6, 0.75], [s * 1.18, 1.6, -1.2], 0.018, IRON, 5); p.bar([s * 0.8, 2.62, 3.0], [s * 0.8, 2.78, 3.0], 0.02, IRON, 5); p.bar([s * 0.8, 2.78, 3.0], [s * 0.8, 2.78, 3.9], 0.02, IRON, 5); p.pane([[s * 1.258, 1.05, 3.92], [s * 1.258, 1.05, 3.88], [s * 1.258, 1.75, 3.88], [s * 1.258, 1.75, 3.92]], [s, 0, 0], BLACK); }
  for (let k = 0; k < 6; k++) p.block(0, 1.16 + k * 0.075, 4.4 - Math.max(0, k - 2) * 0.012, 0.9, 0.03, 0.04, BLACK); p.bar([-1.05, 2.6, 2.9], [-1.1, 4.3, 2.75], 0.013, BLACK, 5);
};
/** Outriggers, let down while it stands. */
const legs = (p: Plates, paint: Look) => { for (const s of [-1, 1]) for (const f of [0.75, -4.0]) { p.block(s * 1.4, 1.05, f, 0.95, 0.16, 0.2, dark(paint, 0.8)); p.can([s * 1.82, 0.08, f], [s * 1.82, 1.35, f], 0.09, dark(paint, 0.6), 8); p.block(s * 1.82, 0, f, 0.5, 0.08, 0.5, IRON); } };
const mast = (p: Plates, paint: Look) => { const soft = dark(paint, 0.7); p.can([0, 1.42, 0], [0, 1.56, 0], 0.66, soft, 16); for (const s of [-1, 1]) p.hull([[-0.45, 1.5], [0.45, 1.5], [0.14, 2.0], [-0.14, 2.0]], () => 0.06, soft, s * 0.72); };
/** Four boxes on a frame. They lie flat on the way and are raised before they fire. */
const boxes = (p: Plates, paint: Look) => {
  const soft = dark(paint, 0.6); for (const s of [-1, 1]) { p.block(s * 0.4, -0.12, 1.35, 0.12, 0.16, 4.9, soft); p.can([s * 0.4, 0, 0], [s * 0.74, 0, 0], 0.09, IRON, 8); } for (const f of [-0.8, 0.9, 2.6, 3.6]) p.block(0, -0.1, f, 1.6, 0.1, 0.12, soft);
  for (const s of [-1, 1]) for (const y of [0.06, 0.76]) { const x = s * 0.44; p.block(x, y, 1.4, 0.78, 0.64, 4.7, paint); for (const [f, w] of [[-0.9, 0.12], [0.6, 0.08], [2.2, 0.08], [3.7, 0.12]]) p.block(x, y - 0.02, f, 0.83, 0.68, w, soft); p.pane([[x - 0.32, y + 0.07, 3.757], [x + 0.32, y + 0.07, 3.757], [x + 0.32, y + 0.57, 3.757], [x - 0.32, y + 0.57, 3.757]], [0, 0, 1], BLACK); if (p.fine) for (let k = 0; k < 6; k++) p.disc([x - 0.2 + (k % 3) * 0.2, y + 0.2 + (k > 2 ? 0.24 : 0), 3.764], [0, 0, 1], 0.082, { s: 'plain', c: [0.75, 0.32, 0.12] }, 10); }
};
const wheel = (p: Plates) => { p.can([-0.16, 0, 0], [0.16, 0, 0], 0.47, RUBBER, 18); for (const s of [-1, 1]) { p.can([0, 0, 0], [s * 0.17, 0, 0], 0.27, { s: 'steel', size: 1, c: [0.42, 0.4, 0.33] }, 12); p.can([0, 0, 0], [s * 0.2, 0, 0], 0.08, IRON, 8); if (p.fine) for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; p.can([s * 0.165, Math.sin(a) * 0.17, Math.cos(a) * 0.17], [s * 0.19, Math.sin(a) * 0.17, Math.cos(a) * 0.17], 0.022, BLACK, 5); } } if (p.fine) for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.283, c = Math.cos(a), s = Math.sin(a), e = k % 2 ? 0.02 : -0.02; p.bar([-0.15 + e, s * 0.472, c * 0.472], [0.15 + e, s * 0.472, c * 0.472], 0.02, RUBBER, 4); } };

const rack = (p: Plates) => { const wood: Look = { s: 'weathered_planks', size: 1.4, c: [0.75, 0.8, 0.55] }; p.block(0, 0, 0, 1.5, 0.12, 0.8, wood); for (const f of [-0.3, 0.3]) { for (const x of [-0.66, 0.66]) p.block(x, 0.12, f, 0.07, 0.9, 0.07, wood); p.block(0, 0.92, f, 1.42, 0.08, 0.07, wood); p.block(0, 0.45, f, 1.42, 0.07, 0.07, wood); } };
/** The launchers on it, from below upwards. Each is a part of its own, because people take them one by one. */
const TUBES = [[0.62, -0.18], [0.62, 0.14], [1.1, -0.14], [1.1, 0.2]], tube = ([y, f]: number[]) => (p: Plates) => { const look: Look = { s: 'green_metal_rust', size: 1.4, c: [1.9, 1.75, 1.4] }; p.can([-0.85, y, f], [0.85, y, f], 0.095, look, 12); for (const s of [-1, 1]) p.can([s * 0.85, y, f], [s * 0.93, y, f], 0.115, BLACK, 12); p.can([-0.2, y, f], [-0.05, y, f], 0.105, { s: 'plain', c: [1.3, 0.85, 0.1] }, 12); };

export interface Car { id: string; wheels: P3[]; parts: Record<string, THREE.BufferGeometry[]> }
/** Parts that a side paints carry its number: 0 Raiders, 1 Wardens, 2 nobody. */
export function cars(all: Surfaces): Car[] {
  // The cloth of both sides lies behind the surfaces, see surfaces() in pack.py
  const S: Surfaces = Object.create(all, { layer: { value: (name: string) => (name.startsWith('print') ? all.names.length + +name[5] : all.layer(name)) } });
  // From close by, from further away, and from afar
  const both = (f: (p: Plates) => void) => [2, 1, 0].map((k) => { const s = new Soup(S); f(new Plates(s, k > 0, k > 1)); return mergeVertices(s.raw()); }), W: P3[] = [[-0.93, 0.47, 1.47], [0.93, 0.47, 1.47], [-0.93, 0.47, -1.47], [0.93, 0.47, -1.47]];
  const painted = (n: number, all: Record<string, (p: Plates, q: Look) => void>) => Object.fromEntries(Object.entries(all).flatMap(([id, f]) => PAINTS.slice(0, n).map((q, k) => [id + k, both((p) => f(p, q))])));
  return [
    { id: 'truck', wheels: W, parts: { ...painted(3, { body: (p, q) => { jeep(p, q, false); jeepTrim(p, q, false); } }), wheel: both((p) => { wheel(p); wheelTrim(p); }) } },
    { id: 'gunner', wheels: W, parts: { ...painted(3, { body: (p, q) => { jeep(p, q, true); jeepTrim(p, q, true); }, turret: (p, q) => { ring(p, q); ringTrim(p, q); } }), gun: both((p) => { machine(p, 1.15); machineTrim(p, 1.15); }), wheel: both((p) => { wheel(p); wheelTrim(p); }) } },
    { id: 'ifv', wheels: [], parts: painted(2, { body: (p, q) => { carrier(p, q); carrierTrim(p, q); }, turret: (p, q) => { carrierTurret(p, q); carrierTurretTrim(p, q); }, gun: (p, q) => { autocannon(p, q); autocannonTrim(p); } }) },
    { id: 'tank', wheels: [], parts: { ...painted(2, { body: (p, q) => { tank(p, q); tankTrim(p, q); }, turret: (p, q) => { tankTurret(p, q); tankTurretTrim(p, q); }, gun: (p, q) => { cannon(p, q); cannonTrim(p, q); } }), roof: both((p) => { machine(p, 1.05); p.can([0, -0.56, 0], [0, -0.05, 0], 0.035, IRON, 8); p.block(0, -0.12, 0, 0.16, 0.06, 0.3, IRON); machineTrim(p, 1.05); }) } },
    { id: 'heli', wheels: [], parts: { ...painted(2, { body: (p, q) => { heli(p, q); heliTrim(p, q); }, turret: chinRing }), gun: both((p) => { chin(p); chinTrim(p); }), rotor: both((p) => { rotor(p); rotorTrim(p); }), fan: both(fan) } },
    { id: 'battery', wheels: [3.35, 1.8, -1.95, -3.25].flatMap((f): P3[] => [[-1.05, 0.55, f], [1.05, 0.55, f]]), parts: { ...painted(2, { body: (p, q) => { lorry(p, q); lorryTrim(p, q); }, turret: mast, gun: (p, q) => { boxes(p, q); boxesTrim(p, q); }, legs }), wheel: both((p) => { wheel(p); wheelTrim(p); }).map((g) => g.scale(1.25, 1.17, 1.17)) } },
    { id: 'rack', wheels: [], parts: { body: both(rack), ...Object.fromEntries(TUBES.map((at, k) => ['tube' + k, both(tube(at))])) } },
  ];
}
