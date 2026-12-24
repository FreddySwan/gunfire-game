// Models and pictures that come as files: loads them, unpacks them and puts the surfaces of a map into two picture stacks.
import * as THREE from 'three';
import { TOUCH } from './look.ts';
import { settings } from './input.ts';

type Links = Record<string, string>;
const short = (m: Links): Links => Object.fromEntries(Object.entries(m).map(([k, v]) => [k.split('/').pop()!.replace('.webp', ''), v]));
// The page for one file only knows the small pictures, see vite.config.ts.
const SURF_LO = short(import.meta.glob('./assets/surf/lo/*.webp', { eager: true, query: '?url', import: 'default' })), SKY_LO = short(import.meta.glob('./assets/sky/lo/*.webp', { eager: true, query: '?url', import: 'default' }));
const SURF_HI = short(import.meta.glob('#hi/surf/*.webp', { eager: true, query: '?url', import: 'default' })), SKY_HI = short(import.meta.glob('#hi/sky/*.webp', { eager: true, query: '?url', import: 'default' }));
/** Phones and simple graphics use pictures of half the size. */
const SMALL = TOUCH || settings.lite || __SOLO__;

/** How much of the files that are on their way has arrived, from 0 to 1. */
let onShare: ((share: number) => void) | null = null; const tally = { got: 0, all: 0 };
export const watchLoading = (f: (share: number) => void) => { onShare = f; };
/** Unpacks a gzipped file. */
export async function unpack(url: string) {
  // The offline page carries its files inside itself, and pages that embed it may not allow fetching those
  if (url.startsWith('data:')) return open(Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)));
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  const parts: Uint8Array<ArrayBuffer>[] = [], from = r.body.getReader(); tally.all += +(r.headers.get('content-length') ?? 0);
  for (let q = await from.read(); !q.done; q = await from.read()) { parts.push(q.value); tally.got += q.value.length; if (tally.all) onShare?.(Math.min(1, tally.got / tally.all)); }
  return open(new Uint8Array(await new Blob(parts).arrayBuffer()));
}
/** Some servers unpack such files on the way already. */
const open = (b: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> | ArrayBuffer => (b[0] !== 0x1f || b[1] !== 0x8b ? b.buffer : new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/** Corners of one model: place in metres, normal, picture position, and `mat`: surface, metal, light that reaches it, glow. `tint` is a colour times 100 and dirt. */
export interface Shape { position: Float32Array; normal: Int8Array; uv: Float32Array; mat: Uint8Array; tint: Uint8Array; index: Uint16Array | Uint32Array;
  /** Figures only: four joints per corner and how much each moves it. */
  joints?: Uint8Array; shares?: Uint8Array }
export interface Pack { surfaces: string[]; models: Record<string, Shape[]> }
/** Reads a file written by tools/art/mesh.py. */
export async function readPack<T = object>(url: string): Promise<Pack & T> {
  const buf = await unpack(url), dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { surfaces: string[]; stride?: number; models: Record<string, number[][]> } & T, at = 4 + n, models: Pack['models'] = {};
  const all = new Uint8Array(buf);
  for (const [name, lods] of Object.entries(head.models)) models[name] = lods.map(([from, count, corners]) => {
    // Every property is a column of its own and holds differences to the row before, see squeeze() in mesh.py.
    const S = head.stride ?? 24, position = new Float32Array(count * 3), normal = new Int8Array(count * 4), uv = new Float32Array(count * 2), mat = new Uint8Array(count * 4), tint = new Uint8Array(count * 4), joints = S > 24 ? new Uint8Array(count * 4) : undefined, shares = S > 24 ? new Uint8Array(count * 4) : undefined, index = new Uint16Array(corners);
    let o = at + from; for (let i = 0, next = 0; i < corners; i++) { const v = next - (all[o + i] | (all[o + corners + i] << 8)); index[i] = v; if (v === next) next++; } o += corners * 2;
    const wide = (to: Float32Array, step: number, k: number, by: number) => { for (let i = 0, v = 0; i < count; i++) { const e = all[o + i] | (all[o + count + i] << 8); v = ((v + (e & 1 ? -((e + 1) >> 1) : e >> 1)) << 16) >> 16; to[i * step + k] = v / by; } o += count * 2; };
    for (let k = 0; k < 3; k++) wide(position, 3, k, 2000); for (let k = 0; k < 2; k++) wide(uv, 2, k, 2048);
    const thin = (to?: Uint8Array | Int8Array, k = 0) => { for (let i = 0, v = 0; i < count; i++) { v = (v + all[o + i]) & 255; if (to) to[i * 4 + k] = v; } o += count; };
    for (let k = 0; k < 3; k++) thin(normal, k); for (let k = 0; k < 4; k++) thin(mat, k); thin(); for (let k = 0; k < 4; k++) thin(tint, k); thin(); thin();
    if (joints) { for (let k = 0; k < 4; k++) thin(joints, k); for (let k = 0; k < 4; k++) thin(shares, k); }
    return { position, normal, uv, mat, tint, joints, shares, index };
  });
  return { ...head, models };
}

/** Surfaces of a map in one stack each for colour and for bumps with roughness. Grey until the pictures arrive. */
export class Surfaces {
  readonly a: THREE.DataArrayTexture; readonly n: THREE.DataArrayTexture; readonly names: string[]; private gone = false; readonly ready: Promise<void>;
  constructor(names: string[], renderer?: THREE.WebGLRenderer) {
    // The first layer is plain: white and even, for glass, lamps and paint.
    this.names = ['plain', ...new Set(names.filter((n) => n !== 'plain'))]; const s = SMALL ? 512 : 1024, L = this.names.length;
    const make = (tone: number[], srgb: boolean) => { const d = new Uint8Array(4 * L * 16); for (let i = 0; i < d.length; i += 4) d.set(tone, i); return this.setup(new THREE.DataArrayTexture(d, 4, 4, L), srgb, renderer); };
    this.a = make([120, 116, 108, 255], true); this.n = make([128, 128, 215, 255], false); this.ready = this.fill(s, L);
  }
  private setup(t: THREE.DataArrayTexture, srgb: boolean, r?: THREE.WebGLRenderer) {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(r?.capabilities.getMaxAnisotropy() ?? 4, TOUCH ? 3 : 8); t.needsUpdate = true; return t;
  }
  layer(name: string) { const k = this.names.indexOf(name); if (k < 0) throw new Error(`No surface ${name}`); return k; }
  private async fill(s: number, L: number) {
    const A = new Uint8Array(s * s * 4 * L), N = new Uint8Array(s * s * 4 * L), c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', { willReadFrequently: true })!;
    A.fill(255, 0, s * s * 4); for (let i = 0; i < s * s * 4; i += 4) { N[i] = N[i + 1] = 128; N[i + 2] = 70; N[i + 3] = 255; }
    const links = SMALL ? SURF_LO : SURF_HI;
    await Promise.all(this.names.flatMap((name, k) => (k ? [['a', A], ['n', N]] as const : []).map(async ([tag, to]) => {
      const p = new Image(); p.src = links[`${name}_${tag}`]; await p.decode(); if (this.gone) return; g.drawImage(p, 0, 0, s, s); to.set(g.getImageData(0, 0, s, s).data, k * s * s * 4);
    })));
    if (this.gone) return;
    for (const [t, d] of [[this.a, A], [this.n, N]] as const) {
      // Another size needs a new place on the graphics card
      t.dispose(); (t as { image: unknown }).image = { data: d, width: s, height: s, depth: L }; t.needsUpdate = true; t.onUpdate = () => { if ((t.image as { data: Uint8Array | null }).data === d) { (t.image as { data: Uint8Array | null }).data = null; t.onUpdate = null; } };
    }
  }
  dispose() { this.gone = true; this.a.dispose(); this.n.dispose(); }
}
/** The sky above a map, squeezed into eight bits: c = v / (1 - v) with v = picture ^ 2.2. */
export function skyPicture(id: string) {
  const t = new THREE.TextureLoader().load((SMALL ? SKY_LO : SKY_HI)[id]); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
