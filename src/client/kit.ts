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

/** Unpacks a gzipped file. */
export async function unpack(url: string) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  const raw = await r.arrayBuffer(), b = new Uint8Array(raw); if (b[0] !== 0x1f || b[1] !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Corners of one model: place in metres, normal, picture position, and `mat`: surface, metal, light that reaches it, glow. `tint` is a colour times 100 and dirt. */
export interface Shape { position: Float32Array; normal: Int8Array; uv: Float32Array; mat: Uint8Array; tint: Uint8Array; index: Uint16Array | Uint32Array;
  /** Figures only: four joints per corner and how much each moves it. */
  joints?: Uint8Array; shares?: Uint8Array }
export interface Pack { surfaces: string[]; models: Record<string, Shape[]> }
/** Reads a file written by tools/art/mesh.py. */
export async function readPack<T = object>(url: string): Promise<Pack & T> {
  const buf = await unpack(url), dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { surfaces: string[]; stride?: number; models: Record<string, number[][]> } & T, at = 4 + n, models: Pack['models'] = {};
  for (const [name, lods] of Object.entries(head.models)) models[name] = lods.map(([v, count, ix, corners]) => {
    const S = head.stride ?? 24, position = new Float32Array(count * 3), normal = new Int8Array(count * 4), uv = new Float32Array(count * 2), mat = new Uint8Array(count * 4), tint = new Uint8Array(count * 4), joints = S > 24 ? new Uint8Array(count * 4) : undefined, shares = S > 24 ? new Uint8Array(count * 4) : undefined, i16 = new Int16Array(buf.slice(at + v, at + v + count * S)), u8 = new Uint8Array(i16.buffer), i8 = new Int8Array(i16.buffer);
    for (let i = 0; i < count; i++) {
      const a = i * S, h = a >> 1; for (let k = 0; k < 3; k++) { position[i * 3 + k] = i16[h + k] / 2000; normal[i * 4 + k] = i8[a + 6 + k]; tint[i * 4 + k] = u8[a + 18 + k]; }
      mat[i * 4] = u8[a + 9]; uv[i * 2] = i16[h + 5] / 2048; uv[i * 2 + 1] = i16[h + 6] / 2048; mat[i * 4 + 1] = u8[a + 14]; mat[i * 4 + 2] = u8[a + 15]; mat[i * 4 + 3] = u8[a + 16]; tint[i * 4 + 3] = u8[a + 21];
      if (joints && shares) for (let k = 0; k < 4; k++) { joints[i * 4 + k] = u8[a + 24 + k]; shares[i * 4 + k] = u8[a + 28 + k]; }
    }
    return { position, normal, uv, mat, tint, joints, shares, index: new Uint16Array(buf.slice(at + ix, at + ix + corners * 2)) };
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
