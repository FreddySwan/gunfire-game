// Everything ready-made that stands on a map, drawn in one go. Far copies use fewer triangles.
import * as THREE from 'three';
import { CELL, type GameMap, type Prop } from '../sim/map.ts';
import type { Pack, Surfaces } from './kit.ts';
import { crude } from './crude.ts';
import { LITE, TOUCH } from './look.ts';
import type { Sight } from './sight.ts';
import { sent } from './soup.ts';
import { rnd, type Thing } from './town.ts';

export type Ground = 'works' | 'fair' | 'snow';
export type Standing = Exclude<Prop, 'ride'>;
interface Item { id: number; x: number; z: number; r: number; model: string; /** 0 close up, 1 further away, 2 a rough copy that only weak devices use. */ level: number; small: boolean; /** Highest point of any model it can turn into. */ top: number; covered: boolean }

/** Triangles of a rough copy. Models with less than FINE have thin parts that would fall apart, and gain little. */
const ROUGH = LITE ? 260 : 400, FINE = 800;

export class Props {
  readonly mesh: THREE.BatchedMesh; private geo = new Map<string, number[]>(); private items: Item[] = [];
  /** By number of the prop on the map. */
  readonly standing = new Map<number, { item: Item; whole: string; broken: string }>();

  constructor(private kit: Pack, s: Surfaces, mat: THREE.Material, map: GameMap, ground: Ground, things: Thing[]) {
    const list: { model: string; x: number; y: number; z: number; turn: number; size?: Thing['size']; prop?: number; broken?: string }[] = [...things];
    map.props.forEach((p, n) => {
      if (p.prop === 'ride') return; const r = rnd(p.x * 31 + p.y), turn = Math.floor(rnd(p.x * 7 + p.y * 3) * 4) * (Math.PI / 2), v = Math.floor(r * 3);
      const model = p.prop === 'counter' && ground !== 'fair' && v === 2 ? 'block' : `${p.prop}${v}`; list.push({ model, x: (p.x + 0.5) * CELL, y: p.base, z: (p.y + 0.5) * CELL, turn, prop: n, broken: p.prop === 'barrel' ? 'torn' : 'wood' });
    });
    const rides = map.props.filter((p) => p.prop === 'ride'); if (rides.length) list.push({ model: 'bunker', x: (Math.min(...rides.map((p) => p.x)) + Math.max(...rides.map((p) => p.x)) + 1) * CELL / 2, y: 0, z: (Math.min(...rides.map((p) => p.y)) + Math.max(...rides.map((p) => p.y)) + 1) * CELL / 2, turn: 0 });
    const names = [...new Set([...list.map((q) => q.model), 'wood', 'torn'])], shapes = new Map(names.map((n) => { const [a, b] = kit.models[n]; return [n, TOUCH || LITE ? [a, b, b.index.length / 3 > FINE ? crude(b, ROUGH) : b] : [a, b]]; })); let v = 0, i = 0; for (const n of names) for (const l of shapes.get(n)!) { v += l.position.length / 3; i += l.index.length; }
    this.mesh = new THREE.BatchedMesh(list.length, v, i, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.sortObjects = false; this.mesh.frustumCulled = false; const layer = kit.surfaces.map((n) => s.layer(n));
    for (const n of names) this.geo.set(n, shapes.get(n)!.map((l) => {
      const g = new THREE.BufferGeometry(), m = l.mat.slice(); for (let k = 0; k < m.length; k += 4) m[k] = layer[m[k]];
      g.setAttribute('position', new THREE.BufferAttribute(l.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(l.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(l.uv, 2)); g.setAttribute('mat', new THREE.BufferAttribute(m, 4)); g.setAttribute('tint', new THREE.BufferAttribute(l.tint, 4)); g.setIndex(new THREE.BufferAttribute(l.index, 1)); return this.mesh.addGeometry(g);
    }));
    const tops = new Map<string, number>(); for (const n of names) { let t = 0; const a = kit.models[n][0].position; for (let k = 1; k < a.length; k += 3) t = Math.max(t, a[k]); tops.set(n, t); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const t of list) {
      const id = this.mesh.addInstance(this.geo.get(t.model)![1]), k = t.size ?? 1; this.mesh.setMatrixAt(id, m4.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.turn), typeof k === 'number' ? new THREE.Vector3(k, k, k) : new THREE.Vector3(...k)));
      const item: Item = { id, x: t.x, z: t.z, r: t.model === 'bunker' ? 4 : 1, model: t.model, level: 1, small: t.prop === undefined && t.model !== 'bunker' && t.model !== 'barrier', covered: false, top: t.y + Math.max(tops.get(t.model)!, t.broken ? tops.get(t.broken)! : 0) * (typeof k === 'number' ? k : k[1]) }; this.items.push(item); if (t.prop !== undefined) this.standing.set(t.prop, { item, whole: t.model, broken: t.broken! });
    }
    // Sizes of all models are measured now, because their corners are gone once the graphics card has them.
    const box = new THREE.Box3(), ball = new THREE.Sphere(); for (const ids of this.geo.values()) for (const id of ids) { this.mesh.getBoundingBoxAt(id, box); this.mesh.getBoundingSphereAt(id, ball); }
    this.mesh.computeBoundingSphere(); sent(this.mesh.geometry);
  }
  get highest() { return this.items.reduce((m, q) => Math.max(m, q.top), 0); }
  /** Notes what houses hide. Without `sight` nothing counts as hidden. */
  look(sight: Sight | null) { for (const q of this.items) q.covered = !!sight && !sight.sees(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r, q.top); }
  /** Finer models near the camera, none of the small things far away. `zoom` is how much closer a scope brings them. */
  update(x: number, z: number, zoom: number) {
    const near = (TOUCH ? 9 : 17) * zoom, mid = (LITE ? 20 : TOUCH ? 28 : Infinity) * zoom, out = (LITE ? 32 : TOUCH ? 45 : 90) * zoom;
    for (const q of this.items) { const d = Math.hypot(q.x - x, q.z - z) - q.r, level = d > mid * (q.level > 1 ? 1 : 1.1) ? 2 : d > near * (q.level > 0 ? 1 : 1.15) ? 1 : 0; if (level !== q.level) { q.level = level; this.mesh.setGeometryIdAt(q.id, this.geo.get(q.model)![level]); } const v = !q.covered && (!q.small || d < out); if (this.mesh.getVisibleAt(q.id) !== v) this.mesh.setVisibleAt(q.id, v); }
  }
  /** Another model in the place of one. */
  swap(n: number, broken: boolean) { const s = this.standing.get(n); if (!s) return; s.item.model = broken ? s.broken : s.whole; this.mesh.setGeometryIdAt(s.item.id, this.geo.get(s.item.model)![s.item.level]); }
  dispose() { this.mesh.dispose(); void this.kit; }
}
