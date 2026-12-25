// Lays armour on a body: every plate follows the shape below it, whoever wears it.
import * as THREE from 'three';
import { J } from '../../src/client/motion.ts';

export type Surface = 'plain' | 'cloth' | 'steel' | 'polymer' | 'leather' | 'cordura' | 'knit';
/** A shape that hangs on one joint, in the place where it is while the figure stands at rest. */
export interface Laid { g: THREE.BufferGeometry; joint: number; color: THREE.Color; on: Surface }
/** The body: corners, triangles and the two joints that pull at each corner with their strength. */
export interface Skin { pos: number[]; ix: ArrayLike<number>; bones: number[] }
type Name = keyof typeof J;
/** A limb or the trunk: a line inside it, where its front is, and which joints belong to it. `s` is -1 on the left and 1 on the right. */
export interface Zone { a: THREE.Vector3; b: THREE.Vector3; front: THREE.Vector3; out: THREE.Vector3; joint: Name; of: Set<number>; far: number }
export interface Plate {
  /** From where to where along the line, from 0 to 1, and around it in degrees. 0 is in front and 90 at the outer side. */
  v: [number, number]; arc: [number, number];
  /** How the left and right edge move at a height from 0 to 1: a share of the width, 0.5 would be the middle. */
  cut?: (v: number) => [number, number];
  /** Metres above what is below, and how thick it is there. */
  gap?: number; thick?: number;
  /** Nothing further away than this counts as the body below. */
  far?: number;
  /** How far it stands out in the middle, and how far its lower end flares. */
  keel?: number; flare?: number;
  color: string; on?: Surface; joint?: Name; nu?: number; nv?: number;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class Fit {
  readonly list: Laid[] = [];
  private tri: Float32Array; private of: Int16Array;
  constructor(skin: Skin, private rest: readonly (readonly number[])[], private paint: (c: string) => THREE.Color, private rough = false) {
    const n = skin.ix.length, p = (this.tri = new Float32Array(n * 3)); this.of = new Int16Array(n / 3);
    for (let i = 0; i < n; i++) { const v = skin.ix[i]; p.set([skin.pos[v * 3], skin.pos[v * 3 + 1], skin.pos[v * 3 + 2]], i * 3); if (i % 3 === 0) this.of[i / 3] = skin.bones.length ? skin.bones[v * 4 + (skin.bones[v * 4 + 2] >= 128 ? 0 : 1)] : -1; }
  }
  joint(n: Name) { return V(...(this.rest[J[n]] as [number, number, number])); }

  /** The trunk from the hips at 0.9 m to the neck at 1.55 m. */
  get trunk(): Zone { return { a: V(0, 0.9, 0.015), b: V(0, 1.55, 0.0), front: V(0, 0, -1), out: V(1, 0, 0), joint: 'Spine2', of: new Set([J.Hips, J.Spine, J.Spine1, J.Spine2, J.Neck, J.LeftShoulder, J.RightShoulder]), far: 0.3 }; }
  /** The head from the chin to the crown. */
  get head(): Zone { return { a: V(0, 1.58, -0.035), b: V(0, 1.84, -0.035), front: V(0, 0, -1), out: V(1, 0, 0), joint: 'Head', of: new Set([J.Head, J.Neck, -1]), far: 0.3 }; }
  limb(name: 'Arm' | 'ForeArm' | 'UpLeg' | 'Leg', s: number): Zone {
    const w = s < 0 ? 'Left' : 'Right', next = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }[name], a = this.joint((w + name) as Name), b = this.joint((w + next) as Name), axis = b.clone().sub(a).normalize();
    const front = V(0, 0, -1).addScaledVector(axis, axis.z).normalize(), out = front.clone().cross(axis); if (out.x * s < 0) out.negate();
    const near = { Arm: ['Shoulder', 'Arm', 'ForeArm'], ForeArm: ['Arm', 'ForeArm', 'Hand'], UpLeg: ['UpLeg', 'Leg'], Leg: ['UpLeg', 'Leg', 'Foot'] }[name];
    return { a, b, front, out, joint: (w + name) as Name, of: new Set([...near.map((k) => J[(w + k) as Name]), ...(name === 'Arm' ? [J.Spine2] : [])]), far: name === 'UpLeg' ? 0.19 : 0.15 };
  }
  /** Something bent over a shoulder, for straps. `x` is how far from the neck, 0 degrees point up and 90 to the front. */
  strap(s: number, x0: number, x1: number): Zone { return { a: V(s * x0, 1.33, 0.02), b: V(s * x1, 1.33, 0.02), front: V(0, 1, 0), out: V(0, 0, -1), joint: 'Spine2', of: new Set([J.Spine, J.Spine1, J.Spine2, J.Neck, J.LeftShoulder, J.RightShoulder, J.LeftArm, J.RightArm]), far: 0.26 }; }

  /** How far from the line the last thing is that one meets in a direction. */
  private reach(o: THREE.Vector3, d: THREE.Vector3, z: Zone) {
    const p = this.tri; let best = NaN;
    for (let t = 0, i = 0; t < this.of.length; t++, i += 9) {
      if (!z.of.has(this.of[t])) continue;
      const e1x = p[i + 3] - p[i], e1y = p[i + 4] - p[i + 1], e1z = p[i + 5] - p[i + 2], e2x = p[i + 6] - p[i], e2y = p[i + 7] - p[i + 1], e2z = p[i + 8] - p[i + 2];
      const hx = d.y * e2z - d.z * e2y, hy = d.z * e2x - d.x * e2z, hz = d.x * e2y - d.y * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue;
      const sx = o.x - p[i], sy = o.y - p[i + 1], sz = o.z - p[i + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d.x * qx + d.y * qy + d.z * qz) / det; if (v < 0 || u + v > 1) continue;
      const far = (e2x * qx + e2y * qy + e2z * qz) / det; if (far > 0.01 && far < z.far && !(far <= best)) best = far;
    }
    return best;
  }
  private way(z: Zone, deg: number) { const a = (deg * Math.PI) / 180; return z.front.clone().multiplyScalar(Math.cos(a)).addScaledVector(z.out, Math.sin(a)); }

  plate(z: Zone, p: Plate) {
    if (p.far) z = { ...z, far: p.far };
    const k = this.rough ? 0.5 : 1, nu = Math.max(3, Math.round((p.nu ?? Math.max(5, Math.ceil(Math.abs(p.arc[1] - p.arc[0]) / 13))) * k)), nv = Math.max(3, Math.round((p.nv ?? 6) * k)), gap = p.gap ?? 0.006, thick = p.thick ?? 0.01, W = nu + 1;
    let r: number[] = []; const dir: THREE.Vector3[] = [], mid: THREE.Vector3[] = [], len = z.a.distanceTo(z.b), axis = z.b.clone().sub(z.a).normalize();
    // The first and the last line lie close to the edge, so that it is round and catches the light
    const rim = (i: number, n: number) => (i === 0 ? 0 : i === n ? 1 : n < 4 ? i / n : 0.07 + ((i - 1) / (n - 2)) * 0.86);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const v = rim(j, nv), [l, h] = p.cut?.(v) ?? [0, 1], u = l + (h - l) * rim(i, nu), d = this.way(z, p.arc[0] + (p.arc[1] - p.arc[0]) * u), o = z.a.clone().lerp(z.b, p.v[0] + (p.v[1] - p.v[0]) * v); dir.push(d); mid.push(o); r.push(this.reach(o, d, z));
    }
    const at = (j: number, i: number) => (j < 0 || j > nv || i < 0 || i > nu ? NaN : r[j * W + i]);
    const around = (j: number, i: number) => { let n = 0, sum = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = at(j + a, i + b); if (!Number.isNaN(q)) { n++; sum += q; } } return n ? sum / n : NaN; };
    for (let t = 0; t < 40 && r.some(Number.isNaN); t++) r = r.map((q, n) => (Number.isNaN(q) ? around(Math.floor(n / W), n % W) : q));
    if (r.some(Number.isNaN)) throw new Error('Nothing below a plate on ' + z.joint);
    // Folds below do not show, but nothing comes through either
    const true_ = r; for (let t = 0; t < 4; t++) { const s = r.map((_, n) => around(Math.floor(n / W), n % W)); r = s.map((q, n) => Math.max(q, true_[n])); }
    const pos: number[] = [], ix: number[] = [], put = (n: number, up: number) => { const q = mid[n].clone().addScaledVector(dir[n], r[n] + up); pos.push(q.x, q.y, q.z); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const edge = j === 0 || j === nv || i === 0 || i === nu, u = (i / nu) * 2 - 1; put(j * W + i, gap + (edge ? thick * 0.45 : thick) + (p.keel ?? 0) * (1 - Math.abs(u)) + (p.flare ?? 0) * (1 - j / nv) ** 2); }
    // Which way round the triangles go depends on the side of the body
    const flip = z.front.clone().cross(z.out).dot(axis) * Math.sign(p.arc[1] - p.arc[0]) < 0, face = (a: number, b: number, c: number) => (flip ? ix.push(a, c, b) : ix.push(a, b, c));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; face(a, a + 1, a + W); face(a + 1, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.computeVertexNormals(); this.add(g, p.color, p.on ?? 'polymer', p.joint ?? z.joint);
    // Walls down to the body
    const ring: number[] = []; for (let i = 0; i < nu; i++) ring.push(i); for (let j = 0; j < nv; j++) ring.push(j * W + nu); for (let i = nu; i > 0; i--) ring.push(nv * W + i); for (let j = nv; j > 0; j--) ring.push(j * W);
    const wall: number[] = [], wi: number[] = []; ring.forEach((n, q) => { const m = ring[(q + 1) % ring.length], o = wall.length / 3; for (const [e, up] of [[n, 1], [m, 1], [n, 0], [m, 0]] as const) { const c = up ? V(pos[e * 3], pos[e * 3 + 1], pos[e * 3 + 2]) : mid[e].clone().addScaledVector(dir[e], true_[e] - 0.004); wall.push(c.x, c.y, c.z); } if (flip) wi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); else wi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); });
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wall), 3)); w.setIndex(wi); w.computeVertexNormals(); this.add(w, p.color, p.on ?? 'polymer', p.joint ?? z.joint);
    return len;
  }
  /** Puts something that was made to face along -Z, with +Y up, onto the body: how high, and in which direction. */
  stick(z: Zone, v: number, deg: number, make: { g: THREE.BufferGeometry; color: string; on: Surface }[], lift = 0, joint: Name = z.joint) {
    const o = z.a.clone().lerp(z.b, v), d = this.way(z, deg), axis = z.b.clone().sub(z.a).normalize(), up = Math.abs(axis.y) > 0.3 ? axis.multiplyScalar(Math.sign(axis.y)) : axis, x = up.clone().cross(d).negate().normalize(), y = d.clone().cross(x).normalize().multiplyScalar(1);
    let far = this.reach(o, d, z); if (Number.isNaN(far)) far = 0.1;
    const m = new THREE.Matrix4().makeBasis(x, y.dot(up) < 0 ? y.negate() : y, d.clone().negate()); if (m.determinant() < 0) m.makeBasis(x.negate(), y, d.clone().negate()); m.setPosition(o.addScaledVector(d, far + lift));
    for (const q of make) this.add(q.g.applyMatrix4(m), q.color, q.on, joint);
  }
  /** Something at its own place, in metres of the whole figure. */
  put(joint: Name, make: { g: THREE.BufferGeometry; color: string; on: Surface }[]) { for (const q of make) this.add(q.g, q.color, q.on, joint); }
  /** Many small leaves and strips that hang on a part of the body. */
  leaves(z: Zone, n: number, v: [number, number], arc: [number, number], colors: string[], size: [number, number], seed: number, on: Surface = 'cloth') {
    const some = (k: number) => { const q = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return q - Math.floor(q); }, pos = colors.map(() => [] as number[]), all = this.rough ? n / 2 : n;
    for (let k = 0; k < all; k++) {
      const h = v[0] + (v[1] - v[0]) * some(k * 7 + 1), d = this.way(z, arc[0] + (arc[1] - arc[0]) * some(k * 7 + 2)), o = z.a.clone().lerp(z.b, h), far = this.reach(o, d, z); if (Number.isNaN(far)) continue;
      const wide = size[0] * (0.7 + some(k * 7 + 3) * 0.7) * (this.rough ? 1.5 : 1), long = size[1] * (0.6 + some(k * 7 + 4) * 0.8), side = V(0, 1, 0).cross(d).normalize().multiplyScalar(wide / 2), tilt = (some(k * 7 + 5) - 0.5) * 0.9;
      const top = o.addScaledVector(d, far + 0.004), down = V(0, -1, 0).addScaledVector(side.clone().normalize(), tilt).normalize(), mid = top.clone().addScaledVector(down, long * 0.5).addScaledVector(d, 0.02 + some(k * 7 + 6) * 0.018), low = top.clone().addScaledVector(down, long).addScaledVector(d, 0.006 + some(k * 7 + 6) * 0.02);
      const a = top.clone().sub(side), b = top.clone().add(side), e = mid.clone().addScaledVector(side, -1.1), f = mid.clone().addScaledVector(side, 1.1), to = pos[k % colors.length];
      for (const t of [[a, e, b], [b, e, f], [e, low, f], [a, b, e], [b, f, e], [e, f, low]]) for (const q of t) to.push(q.x, q.y, q.z);
    }
    pos.forEach((p, k) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); this.add(g, colors[k], on, z.joint); });
  }
  private add(g: THREE.BufferGeometry, color: string, on: Surface, joint: Name) { this.list.push({ g, color: this.paint(color), on, joint: J[joint] }); }
}
