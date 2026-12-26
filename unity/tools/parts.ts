// Doors, windows, cornices and furniture that pieces.mjs took out of Poly Haven models (CC0), in the shape the maps want.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import type { P3 } from '../../src/client/soup.ts';
import type { Surfaces } from '../../src/client/kit.ts';

interface Entry { size: P3; front: number; lods: { at: number; n: number; t: number }[] }
const raw = gunzipSync(readFileSync(resolve(process.cwd(), 'unity/tools/house/pieces.gz'))), long = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + long).toString()) as { layers: string[]; pieces: Record<string, Entry> };
export const PIECES = head.pieces, LAYERS = head.layers;
/** How a piece is shown: its colour, how much light gets there, and whether a lamp burns behind the glass. `open` has no glass at all. */
export interface Tone { c?: P3; light?: number; lit?: boolean; open?: boolean; dirt?: number }
const known = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();
/** The piece close by and from far away. Facades have the wall at z = 0 and look towards +z, furniture stands in the middle. */
export function part(S: Surfaces, name: string, o: Tone = {}): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const key = JSON.stringify([name, o]), had = known.get(key); if (had) return had; const q = head.pieces[name], c = o.c ?? [1, 1, 1], light = Math.round((o.light ?? 1) * 255);
  const made = q.lods.map((l) => {
    const from = raw.byteOffset + 4 + long + l.at, b = raw.buffer.slice(from, from + l.n * 36 + l.t * 12) as ArrayBuffer, mark = new Float32Array(b, l.n * 32, l.n), g = new THREE.BufferGeometry(), mat = new Uint8Array(l.n * 4), tint = new Uint8Array(l.n * 4); let ix = new Uint32Array(b, l.n * 36, l.t * 3);
    for (let i = 0; i < l.n; i++) { const glass = mark[i] < 0, k = glass ? (o.lit ? [1, 0.72, 0.38] : [0.05, 0.06, 0.07]) : c; mat.set([glass ? 0 : S.layer(LAYERS[mark[i]]), 0, light, glass && o.lit ? 33 : 0], i * 4); tint.set([...k.map((v) => Math.min(255, Math.round(v * 100))), glass ? 0 : Math.round((o.dirt ?? 0) * 255)], i * 4); }
    if (o.open) ix = ix.filter((_, i) => mark[ix[i - (i % 3)]] >= 0);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, 0, l.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b, l.n * 12, l.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, l.n * 24, l.n * 2), 2)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry]; known.set(key, made); return made;
}
/** The name of a thing on a map that is one of these pieces. */
export const named = (name: string, o: Tone = {}) => `piece:${JSON.stringify([name, o])}`;
export const byName = (S: Surfaces, id: string) => { const [n, o] = JSON.parse(id.slice(6)) as [string, Tone]; return part(S, n, o); };
