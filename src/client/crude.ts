// Coarse copies of models for weak devices, made on the spot. Corners that are close together become one.
import type { Shape } from './kit.ts';

/** The same shape with at most about `most` triangles, or the shape itself if it has no more than that. */
export function crude(s: Shape, most: number): Shape {
  if (s.index.length / 3 <= most) return s;
  for (let size = 0.05; ; size *= 1.3) { const q = weld(s, size); if (q.index.length / 3 <= most || size > 1) return q; }
}
function weld(s: Shape, size: number): Shape {
  const n = s.position.length / 3, spot = new Int32Array(n), to = new Int32Array(n), spots = new Map<string, number>(), kept = new Map<string, number>(), from: number[] = [], sum: number[] = [];
  for (let i = 0; i < n; i++) {
    const at = [0, 1, 2].map((k) => Math.round(s.position[i * 3 + k] / size)).join(); let p = spots.get(at); if (p === undefined) { p = spots.size; spots.set(at, p); sum.push(0, 0, 0, 0); } spot[i] = p; for (let k = 0; k < 3; k++) sum[p * 4 + k] += s.position[i * 3 + k]; sum[p * 4 + 3]++;
    // Sides that face different ways, or are made of something else, keep corners of their own. Otherwise edges would look round.
    const x = s.normal[i * 4], y = s.normal[i * 4 + 1], z = s.normal[i * 4 + 2], a = Math.abs(x), b = Math.abs(y), c = Math.abs(z), way = a > b && a > c ? (x > 0 ? 0 : 1) : b > c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5, key = `${p},${way},${s.mat[i * 4]}`;
    let v = kept.get(key); if (v === undefined) { v = from.length; kept.set(key, v); from.push(i); } to[i] = v;
  }
  const index: number[] = []; for (let i = 0; i < s.index.length; i += 3) { const a = s.index[i], b = s.index[i + 1], c = s.index[i + 2]; if (spot[a] !== spot[b] && spot[b] !== spot[c] && spot[a] !== spot[c]) index.push(to[a], to[b], to[c]); }
  const pick = <T extends Float32Array | Int8Array | Uint8Array>(a: T, w: number) => { const o = new (a.constructor as new (n: number) => T)(from.length * w); from.forEach((i, v) => { for (let k = 0; k < w; k++) o[v * w + k] = a[i * w + k]; }); return o; };
  const position = new Float32Array(from.length * 3); from.forEach((i, v) => { const p = spot[i] * 4; for (let k = 0; k < 3; k++) position[v * 3 + k] = sum[p + k] / sum[p + 3]; });
  return { position, normal: pick(s.normal, 4), uv: pick(s.uv, 2), mat: pick(s.mat, 4), tint: pick(s.tint, 4), index: new Uint16Array(index) };
}
