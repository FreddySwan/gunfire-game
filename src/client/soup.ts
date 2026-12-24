// Collects flat pieces of walls, roofs and small things, and turns them into meshes for the surface material.
import * as THREE from 'three';
import type { Surfaces } from './kit.ts';

export type P3 = [number, number, number];
/** A surface: name, metres until it repeats, shade, metal, glow. */
export interface Look { s: string; size?: number; c?: P3; metal?: number; glow?: number }

/** Numbers in a row that take as little memory as they will on the graphics card. Plain arrays need several times more, and a large map has millions of them. */
class Row<T extends Float32Array | Int8Array | Uint8Array | Uint32Array> {
  length = 0;
  constructor(private a: T) {}
  push(...v: number[]) {
    const n = this.length + v.length; if (n > this.a.length) { const b = new (this.a.constructor as new (n: number) => T)(Math.max(n, this.a.length * 2)); b.set(this.a); this.a = b; }
    for (let i = 0; i < v.length; i++) this.a[this.length + i] = v[i]; this.length = n;
  }
  /** Exactly what was put in. The row is empty afterwards. */
  take(): T { const q = this.a.slice(0, this.length) as T; this.a = this.a.slice(0, 0) as T; this.length = 0; return q; }
}
/** Forgets the numbers of a shape once the graphics card has them. For shapes that never change and are never measured again. */
export function sent(g: THREE.BufferGeometry) {
  g.boundingSphere ?? g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) if (a) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = new (this.array.constructor as new (n: number) => THREE.TypedArray)(0); }); return g;
}

export class Soup {
  private pos = new Row(new Float32Array(192)); private nor = new Row(new Int8Array(256)); private uv = new Row(new Float32Array(128)); private mat = new Row(new Uint8Array(256)); private tint = new Row(new Uint8Array(256)); private ix = new Row(new Uint32Array(96));
  constructor(private s: Surfaces) {}
  get empty() { return !this.ix.length; }
  /** Four corners against the clock as seen from outside, their places in the picture in metres, light 0..1 and dirt 0..1. */
  quad(p: P3[], n: P3, st: [number, number][], look: Look, ao: number[] = [1, 1, 1, 1], dirt: number[] = [0, 0, 0, 0]) {
    const at = this.pos.length / 3, k = 1 / (look.size ?? 2), c = look.c ?? [1, 1, 1], lay = this.s.layer(look.s);
    for (let i = 0; i < 4; i++) {
      this.pos.push(...p[i]); this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); this.uv.push(st[i][0] * k, st[i][1] * k); this.mat.push(lay, Math.round((look.metal ?? 0) * 255), Math.round(ao[i] * 255), Math.round((look.glow ?? 0) * 255));
      this.tint.push(Math.round(Math.min(255, c[0] * 100)), Math.round(Math.min(255, c[1] * 100)), Math.round(Math.min(255, c[2] * 100)), Math.round(dirt[i] * 255));
    }
    if (ao[0] + ao[2] > ao[1] + ao[3]) this.ix.push(at, at + 1, at + 2, at, at + 2, at + 3); else this.ix.push(at + 1, at + 2, at + 3, at + 1, at + 3, at);
  }
  /** A box whose length runs along `a` (a turn around the vertical). `at` is the middle of its foot. Sides against a wall can be left out. */
  box(at: P3, w: number, h: number, d: number, turn: number, look: Look, o: { ao?: number; dirt?: number; open?: string; shift?: number } = {}) {
    const c = Math.cos(turn), s = Math.sin(turn), P = (x: number, y: number, z: number): P3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], N = (x: number, z: number): P3 => [x * c + z * s, 0, -x * s + z * c], W = w / 2, D = d / 2, ao = o.ao ?? 1, q = o.dirt ?? 0, skip = o.open ?? 'd', e = o.shift ?? (at[0] * 0.37 + at[2] * 0.71) % 3, y = at[1];
    const side = (x0: number, z0: number, x1: number, z1: number, n: P3, l: number) => this.quad([P(x0, 0, z0), P(x1, 0, z1), P(x1, h, z1), P(x0, h, z0)], n, [[e, -y], [e + l, -y], [e + l, -y - h], [e, -y - h]], look, [ao * 0.86, ao * 0.86, ao, ao], [q, q, q * 0.4, q * 0.4]);
    if (!skip.includes('f')) side(-W, D, W, D, N(0, 1), w); if (!skip.includes('b')) side(W, -D, -W, -D, N(0, -1), w); if (!skip.includes('r')) side(W, D, W, -D, N(1, 0), d); if (!skip.includes('l')) side(-W, -D, -W, D, N(-1, 0), d);
    if (!skip.includes('u')) this.quad([P(-W, h, D), P(W, h, D), P(W, h, -D), P(-W, h, -D)], [0, 1, 0], [[e, 0], [e + w, 0], [e + w, -d], [e, -d]], look, [ao, ao, ao, ao], [q, q, q, q]);
    if (!skip.includes('d')) this.quad([P(-W, 0, -D), P(W, 0, -D), P(W, 0, D), P(-W, 0, D)], [0, -1, 0], [[e, 0], [e + w, 0], [e + w, -d], [e, -d]], look, [ao * 0.6, ao * 0.6, ao * 0.6, ao * 0.6]);
  }
  /** A round bar between two points. */
  bar(a: P3, b: P3, r: number, look: Look, seg = 6, ao = 1) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); d.normalize(); const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), at = this.pos.length / 3, k = 1 / (look.size ?? 2), c = look.c ?? [1, 1, 1], lay = this.s.layer(look.s);
    for (let i = 0; i <= seg; i++) for (const e of [0, 1]) {
      const t = (i / seg) * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); this.pos.push(A.x + d.x * l * e + n.x * r, A.y + d.y * l * e + n.y * r, A.z + d.z * l * e + n.z * r); this.nor.push(n.x * 127, n.y * 127, n.z * 127, 0);
      this.uv.push((i / seg) * 6.283 * r * k, -l * e * k); this.mat.push(lay, Math.round((look.metal ?? 0) * 255), Math.round(ao * 255), Math.round((look.glow ?? 0) * 255)); this.tint.push(Math.round(c[0] * 100), Math.round(c[1] * 100), Math.round(c[2] * 100), 0);
    }
    for (let i = 0; i < seg; i++) { const q = at + i * 2; this.ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  /** Any triangles: corners as x, y, z. */
  tris(pos: number[], nor: number[], uv: number[], look: Look, ao = 1) {
    const at = this.pos.length / 3, n = pos.length / 3, c = look.c ?? [1, 1, 1], lay = this.s.layer(look.s), k = 1 / (look.size ?? 2);
    for (let i = 0; i < n; i++) { this.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); this.nor.push(nor[i * 3] * 127, nor[i * 3 + 1] * 127, nor[i * 3 + 2] * 127, 0); this.uv.push(uv[i * 2] * k, uv[i * 2 + 1] * k); this.mat.push(lay, Math.round((look.metal ?? 0) * 255), Math.round(ao * 255), 0); this.tint.push(Math.round(c[0] * 100), Math.round(c[1] * 100), Math.round(c[2] * 100), 0); this.ix.push(at + i); }
  }
  /** The shape, still with all its numbers. */
  raw() {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3; g.setAttribute('position', new THREE.BufferAttribute(this.pos.take(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.take(), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv.take(), 2));
    const ix = this.ix.take(); g.setAttribute('mat', new THREE.BufferAttribute(this.mat.take(), 4)); g.setAttribute('tint', new THREE.BufferAttribute(this.tint.take(), 4)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? ix : new Uint16Array(ix), 1)); return g;
  }
}
/** Part of a map that can be left out: its middle, how far it reaches, the space it fills, and a switch. */
export interface Part { x: number; z: number; r: number; box: THREE.Box3; show(on: boolean): void }
/** One soup per square of the map, so that whatever is behind the camera is not drawn. */
export class Grid {
  private cells = new Map<string, Soup>();
  constructor(private s: Surfaces, private step: number) {}
  at(x: number, z: number) { const k = `${Math.floor(x / this.step)},${Math.floor(z / this.step)}`; let q = this.cells.get(k); if (!q) this.cells.set(k, (q = new Soup(this.s))); return q; }
/** All squares in one mesh. The graphics card gets them with a single command, because every command costs a slow processor a lot. */
  mesh(mat: THREE.Material, cast = true): { mesh: THREE.BatchedMesh; parts: Part[] } {
    const all = [...this.cells.values()].filter((q) => !q.empty).map((q) => q.raw()), sum = (f: (g: THREE.BufferGeometry) => number) => all.reduce((n, g) => n + f(g), 0), m = new THREE.BatchedMesh(Math.max(1, all.length), Math.max(1, sum((g) => g.attributes.position.count)), Math.max(1, sum((g) => g.index!.count)), mat);
    m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.sortObjects = false; m.frustumCulled = false; const still = new THREE.Matrix4(), ball = new THREE.Sphere();
    const parts = all.map((g): Part => { const k = m.addGeometry(g), id = m.addInstance(k); m.setMatrixAt(id, still); const box = m.getBoundingBoxAt(k, new THREE.Box3())!; m.getBoundingSphereAt(k, ball); let on = true; return { x: ball.center.x, z: ball.center.z, r: ball.radius, box, show: (v) => { if (v !== on) m.setVisibleAt(id, on = v); } }; });
    m.computeBoundingSphere(); if (all.length) sent(m.geometry); return { mesh: m, parts };
  }
}
