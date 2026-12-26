// Takes doors, windows, cornices and furniture out of Poly Haven models (CC0), with fewer triangles, for the houses of the Unity game.
//   node unity/tools/pieces.mjs <folder with downloads: model/<id>/m.gltf>      writes unity/tools/house/pieces.gz. Pictures: pieces.py
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { ATLAS, FACADE, GOODS } from './house/list.mjs';

const SRC = process.argv[2], OUT = resolve(dirname(fileURLToPath(import.meta.url)), 'house'); mkdirSync(OUT, { recursive: true }); await MeshoptSimplifier.ready;
const place = Object.fromEntries(Object.entries(ATLAS).flatMap(([layer, list]) => list.map((m, k) => [m, { layer, k, all: list.length }])));

/** Every corner of the nodes that `take` picks, by material. */
function read(id, take) {
  const dir = `${SRC}/model/${id}`, d = JSON.parse(readFileSync(`${dir}/m.gltf`)), bins = d.buffers.map((b) => readFileSync(`${dir}/${b.uri}`)), parts = [];
  const get = (n) => { const a = d.accessors[n], v = d.bufferViews[a.bufferView], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], out = new T(a.count * w), b = bins[v.buffer], s = T.BYTES_PER_ELEMENT, step = v.byteStride ?? w * s; let o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); const one = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE', 5121: 'readUInt8' }[a.componentType]; for (let i = 0; i < a.count; i++, o += step) for (let k = 0; k < w; k++) out[i * w + k] = b[one](o + k * s); return out; };
  const walk = (n, up) => {
    const q = d.nodes[n], m = new THREE.Matrix4(); if (q.matrix) m.fromArray(q.matrix); else m.compose(new THREE.Vector3(...(q.translation ?? [0, 0, 0])), new THREE.Quaternion(...(q.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(q.scale ?? [1, 1, 1]))); m.premultiply(up);
    if (q.mesh !== undefined && take(q.name)) for (const p of d.meshes[q.mesh].primitives) parts.push({ mat: d.materials[p.material].name, pos: get(p.attributes.POSITION), nor: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), ix: get(p.indices), m });
    for (const c of q.children ?? []) walk(c, m);
  };
  for (const n of d.scenes[0].nodes) walk(n, new THREE.Matrix4()); if (!parts.length) throw new Error(`${id}: nothing found`); return parts;
}
/** One shape out of all of them. `mark` is the layer in LAYERS, or -1 for glass. */
const LAYERS = Object.keys(ATLAS);
function joined(id, parts) {
  const pos = [], nor = [], uv = [], mark = [], ix = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const p of parts) {
    const glass = /glass/.test(p.mat), at = place[p.mat]; if (!glass && !at) { console.log('  no picture for', id, p.mat); continue; } const from = pos.length / 3, flip = p.m.determinant() < 0; nm.getNormalMatrix(p.m);
    for (let i = 0; i < p.pos.length / 3; i++) {
      v.fromArray(p.pos, i * 3).applyMatrix4(p.m); pos.push(v.x, v.y, v.z); v.fromArray(p.nor, i * 3).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      let a = Math.max(0.004, Math.min(0.996, p.uv[i * 2])), b = Math.max(0.004, Math.min(0.996, p.uv[i * 2 + 1])); if (glass) a = b = 0; else if (at.all > 1) { a = (a + (at.k % 2)) / 2; b = (b + (at.k >> 1)) / 2; } uv.push(a, b); mark.push(glass ? -1 : LAYERS.indexOf(at.layer));
    }
    for (let i = 0; i < p.ix.length; i += 3) ix.push(from + p.ix[i], from + p.ix[i + (flip ? 2 : 1)], from + p.ix[i + (flip ? 1 : 2)]);
  }
  return { pos, nor, uv, mark, ix };
}
function fewer(q, want, off) {
  const n = q.pos.length / 3, more = new Float32Array(n * 5); for (let i = 0; i < n; i++) more.set([q.nor[i * 3], q.nor[i * 3 + 1], q.nor[i * 3 + 2], q.uv[i * 2], q.uv[i * 2 + 1]], i * 5);
  const lock = null, ix = q.ix.length / 3 <= want ? new Uint32Array(q.ix) : MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(q.ix), new Float32Array(q.pos), 3, more, 5, [0.15, 0.15, 0.15, 0.5, 0.5], lock, want * 3, off, ['Permissive', 'Prune'])[0];
  const to = new Map(), out = { pos: [], nor: [], uv: [], mark: [], ix: [] }; for (const v of ix) { let k = to.get(v); if (k === undefined) { to.set(v, (k = to.size)); out.pos.push(...q.pos.slice(v * 3, v * 3 + 3)); out.nor.push(...q.nor.slice(v * 3, v * 3 + 3)); out.uv.push(...q.uv.slice(v * 2, v * 2 + 2)); out.mark.push(q.mark[v]); } out.ix.push(k); } return out;
}
const head = {}, blobs = []; let at = 0;
function keep(name, q, want, facade, deep = 0) {
  const box = new THREE.Box3().setFromArray(q.pos), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()); for (let i = 0; i < q.pos.length; i += 3) { q.pos[i] -= c.x; q.pos[i + 1] -= box.min.y; q.pos[i + 2] -= facade ? deep : c.z; }
  const lods = [want, Math.max(24, Math.round(want * 0.16))].map((t, k) => { const r = fewer(q, t, k ? 0.12 : 0.03), n = r.pos.length / 3, raw = Buffer.concat([new Float32Array(r.pos), new Float32Array(r.nor), new Float32Array(r.uv), Float32Array.from(r.mark), Uint32Array.from(r.ix)].map((a) => Buffer.from(a.buffer))); const o = at; blobs.push(raw); at += raw.length; return { at: o, n, t: r.ix.length / 3 }; });
  head[name] = { size: s.toArray().map((v) => +v.toFixed(3)), front: +(box.max.z - (facade ? deep : 0)).toFixed(3), lods }; console.log(name, head[name].size.join(' '), 'triangles', q.ix.length / 3, lods.map((l) => l.t).join(' '));
}
for (const [id, list] of Object.entries(FACADE)) for (const [name, [node, want, deep]] of Object.entries(list)) keep(name, joined(id, read(id, (n) => n === node)), want, true, deep ?? 0);
for (const [name, [id, want, only]] of Object.entries(GOODS)) keep(name, joined(id, read(id, (n) => !only || only.test(n))), want, false);
const h = Buffer.from(JSON.stringify({ layers: LAYERS, pieces: head })), pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length); const zip = gzipSync(Buffer.concat([n, h, pad, ...blobs]), { level: 9 }); writeFileSync(`${OUT}/pieces.gz`, zip); console.log('pieces', Object.keys(head).length, (zip.length / 1e6).toFixed(2), 'MB');
