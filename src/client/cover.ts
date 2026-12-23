// Crates and barrels on the map. Each can vanish by itself and leaves scraps behind.
import * as THREE from 'three';
import { TOUGH } from '../sim/config.ts';
import { CELL, type GameMap } from '../sim/map.ts';
import { Build } from './build.ts';
import { finish } from './look.ts';
import { memo } from './models.ts';
import { GUN, INK } from './palette.ts';
import { SHADES, propGeo, type Ground, type Standing } from './props.ts';

const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };
/** Boards on the floor, or a torn drum on a burnt patch. Low enough to walk over. */
const scraps = (kind: Standing, ground: Ground) => memo(`scraps${kind}${ground}`, () => {
  const b = new Build(), wood = { works: ['#8d7346', '#6f5a35', '#a08556'], fair: ['#a88b5c', '#80663f', '#b5986a'], snow: ['#8b7a5c', '#6d5f47', '#98876a'] }[ground];
  if (kind === 'barrel') {
    b.tube(0.95, 0.95, 0.012, '#26221f', [0, 0.008, 0], {}, 18); b.tube(0.6, 0.6, 0.014, INK, [0.1, 0.01, 0.05], {}, 14); b.tube(0.55, 0.62, 0.09, '#5f2c1f', [-0.1, 0.05, -0.05], { r: [0.06, 0, 0.04] }, 14); b.tube(0.52, 0.52, 0.095, INK, [-0.1, 0.055, -0.05], { r: [0.06, 0, 0.04] }, 14);
    for (let k = 0; k < 7; k++) b.box(0.16 + rnd(k) * 0.22, 0.025, 0.12, k % 2 ? '#8f3423' : GUN, [(rnd(k + 3) - 0.5) * 1.7, 0.03 + rnd(k + 8) * 0.03, (rnd(k + 5) - 0.5) * 1.7], { r: [rnd(k) * 0.3, rnd(k + 1) * 3, 0] });
  } else for (let k = 0, n = kind === 'tall' ? 19 : 13; k < n; k++) b.box(0.45 + rnd(k) * 0.75, 0.035, 0.1 + rnd(k + 2) * 0.09, wood[k % 3], [(rnd(k + 3) - 0.5) * 1.35, 0.03 + (k % 4) * 0.028, (rnd(k + 6) - 0.5) * 1.35], { r: [(rnd(k + 4) - 0.5) * 0.12, rnd(k + 1) * 3.1, (rnd(k + 9) - 0.5) * 0.12] });
  return b.geo();
});

export class Cover {
  readonly group = new THREE.Group();
  /** By number of the prop: its mesh, its scraps, and its place in both. */
  private at = new Map<number, { up: THREE.InstancedMesh; down: THREE.InstancedMesh; i: number; m: THREE.Matrix4 }>();
  private none = new THREE.Matrix4().makeScale(0, 0, 0); private seen = '';

  constructor(map: GameMap, ground: Ground) {
    const mat = finish({ rough: 0.72, metal: 0.4 }), sorts = new Map<string, number[]>(), shade = (n: number) => Math.floor(rnd(map.props[n].x * 31 + map.props[n].y) * SHADES);
    map.props.forEach((p, n) => { if (TOUGH[p.prop]) { const k = `${p.prop},${shade(n)},${Math.floor(p.x / 24)},${Math.floor(p.y / 24)}`; sorts.set(k, [...(sorts.get(k) ?? []), n]); } });
    for (const list of sorts.values()) {
      const kind = map.props[list[0]].prop as Standing, up = new THREE.InstancedMesh(propGeo(kind, ground, shade(list[0])), mat, list.length), down = new THREE.InstancedMesh(scraps(kind, ground), mat, list.length); up.castShadow = up.receiveShadow = down.receiveShadow = true;
      list.forEach((n, i) => { const p = map.props[n], m = new THREE.Matrix4().makeTranslation((p.x + 0.5) * CELL, p.base, (p.y + 0.5) * CELL); up.setMatrixAt(i, m); down.setMatrixAt(i, this.none); this.at.set(n, { up, down, i, m }); });
      up.computeBoundingSphere(); down.boundingSphere = up.boundingSphere!.clone(); this.group.add(up, down);
    }
  }
  /** Shows what stands and what is broken. True when something changed. */
  sync(map: GameMap) {
    if (map.broken === this.seen) return false;
    this.seen = map.broken;
    for (const [n, q] of this.at) { const up = map.standing(n); q.up.setMatrixAt(q.i, up ? q.m : this.none); q.down.setMatrixAt(q.i, up ? this.none : q.m); q.up.instanceMatrix.needsUpdate = q.down.instanceMatrix.needsUpdate = true; }
    return true;
  }
}
