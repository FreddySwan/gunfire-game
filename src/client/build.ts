// Small helper that turns lists of coloured primitives into one mesh geometry.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { GUN, INK, STEEL } from './palette.ts';

/** Colours that stand for bare metal. */
const METAL = new Set<string | number>([GUN, INK, STEEL, '#39404f', '#8f9aa5', '#a9b4be', '#6b7482', '#4a5160', '#9aa0a2']);
export type V3 = [number, number, number];
interface Opt { r?: V3; s?: V3 }

export class Build {
  private parts: THREE.BufferGeometry[] = [];
  /** Set these to mark parts of that colour for the paint shader: 1 is the main colour, 2 the trim. */
  main = ''; trims: string[] = [];
  /** Raises everything added from now on, for props on a raised floor. */
  lift = 0;
  /** For models seen from far away: leaves out what would be smaller than a few points on the screen, and rounds less finely. */
  coarse = false;

  get empty() { return !this.parts.length; }
  /** Vertices so far. */
  get count() { return this.parts.reduce((n, g) => n + g.attributes.position.count, 0); }

  add(g: THREE.BufferGeometry, color: string | number, p: V3, o: Opt = {}) {
    if (this.coarse) { g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()), k = o.s ?? [1, 1, 1]; if (Math.max(s.x * k[0], s.y * k[1], s.z * k[2]) < 0.075) return this; }
    const q = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1] + this.lift, p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))), new THREE.Vector3(...(o.s ?? [1, 1, 1])));
    q.applyMatrix4(m);
    const c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    q.setAttribute('metal', new THREE.BufferAttribute(new Float32Array(n).fill(METAL.has(color) ? 1 : 0), 1));
    if (this.main) q.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(n).fill(color === this.main ? 1 : this.trims.includes(String(color)) ? 2 : 0), 1));
    this.parts.push(q);
    return this;
  }
  box(w: number, h: number, d: number, c: string | number, p: V3, o?: Opt) { return this.add(new THREE.BoxGeometry(w, h, d), c, p, o); }
  soft(w: number, h: number, d: number, c: string | number, p: V3, o?: Opt, r = 0.06) { return this.coarse && Math.min(w, h, d) < 0.06 ? this.box(w, h, d, c, p, o) : this.add(new RoundedBoxGeometry(w, h, d, this.coarse || Math.min(w, h, d) < 0.06 ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), c, p, o); }
  ball(r: number, c: string | number, p: V3, o?: Opt, seg = 14) { if (this.coarse) seg = Math.max(5, Math.round(seg * 0.6)); return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), c, p, o); }
  tube(r0: number, r1: number, h: number, c: string | number, p: V3, o?: Opt, seg = 14) { return this.add(new THREE.CylinderGeometry(r0, r1, h, this.coarse ? Math.max(5, Math.round(seg * 0.6)) : seg), c, p, o); }
  /** Cylinder lying along Z, for barrels and scopes. */
  pipe(r0: number, r1: number, len: number, c: string | number, p: V3, seg = 12) { return this.add(new THREE.CylinderGeometry(r0, r1, len, this.coarse ? Math.max(5, Math.round(seg * 0.6)) : seg), c, p, { r: [-Math.PI / 2, 0, 0] }); }
  ring(r: number, t: number, c: string | number, p: V3, o?: Opt) { return this.add(new THREE.TorusGeometry(r, t, this.coarse ? 4 : t < 0.02 ? 5 : 8, this.coarse ? 10 : 18), c, p, o); }
  geo() { const g = mergeGeometries(this.parts); g.computeBoundingSphere(); return g; }
}
