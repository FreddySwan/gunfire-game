// Flags over the capture points: a pole with a cloth that climbs while somebody takes the point, and a ring that shows how far the point reaches.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POINT } from '../sim/config.ts';
import type { GameMap } from '../sim/map.ts';
import { LITE, TOUCH } from './look.ts';
import { beacon } from './models.ts';
import { ease } from './rig.ts';

/** Nobody, Raiders, Wardens. */
const COLORS = ['#e6e1d0', '#c8622a', '#3f7fb4'].map((c) => new THREE.Color(c));
const TOP = 6.4, LOW = 2.6, WIDE = 2.1, TALL = 1.3, EDGE = 0.18, STEPS = 128;

interface Flag { group: THREE.Group; cloth: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; up: number }

/** The edge of a point, laid over floors and stairs. It has gaps where walls stand. */
function edge(map: GameMap, k: number) {
  const p = map.points[k], pos: number[] = [], ix: number[] = [], at = (n: number, r: number) => { const a = (n / STEPS) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, map.floorAt(x, z) + 0.04, z]; };
  for (let n = 0; n < STEPS; n++) {
    const [x, , z] = at(n + 0.5, POINT.r - 0.3); if (map.pointAt(x, z) !== k) continue;
    const q = [at(n, POINT.r), at(n + 1, POINT.r), at(n + 1, POINT.r - EDGE), at(n, POINT.r - EDGE)], i = pos.length / 3; if (Math.max(...q.map((v) => v[1])) - Math.min(...q.map((v) => v[1])) > 0.6) continue;
    pos.push(...q.flat()); ix.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}

export class Flags {
  private all: Flag[] = []; private t = 0;
  private pole = mergeGeometries([new THREE.CylinderGeometry(0.045, 0.065, TOP + 0.3, 10).translate(0, (TOP + 0.3) / 2, 0), new THREE.SphereGeometry(0.1, 12, 8).translate(0, TOP + 0.36, 0)]);
  private steel = LITE ? new THREE.MeshLambertMaterial({ color: '#8f958f' }) : new THREE.MeshStandardMaterial({ color: '#8f958f', roughness: 0.5, metalness: 0.6 });
  constructor(private scene: THREE.Scene, map: GameMap) { this.plant(map); }
  /** Puts the flags of a map up in place of the last ones. */
  plant(map: GameMap) {
    for (const f of this.all) { this.scene.remove(f.group, f.ring); f.cloth.geometry.dispose(); f.cloth.material.dispose(); f.ring.geometry.dispose(); f.ring.material.dispose(); }
    this.all = map.points.map((p, k) => {
      const group = new THREE.Group(), box = beacon(), cloth = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL, LITE ? 7 : 14, LITE ? 1 : 4).translate(WIDE / 2, 0, 0), new THREE.MeshLambertMaterial({ color: COLORS[0], side: THREE.DoubleSide }));
      const ring = new THREE.Mesh(edge(map, k), new THREE.MeshBasicMaterial({ color: COLORS[0], transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      box.position.set(0, 0, 0.42); box.scale.setScalar(0.9); group.add(new THREE.Mesh(this.pole, this.steel), cloth, box); group.position.set(p.x, map.floorAt(p.x, p.z), p.z); group.traverse((o) => { o.castShadow = o !== cloth; });
      this.scene.add(group, ring); return { group, cloth, ring, up: 0 };
    });
  }
  /** `points` as in a snapshot. Without any the flags hang low and white. */
  update(points: number[][], dt: number, eye: { x: number; z: number }) {
    this.t += dt;
    this.all.forEach((f, k) => {
      const [owner, lean, a, b] = points[k] ?? [-1, 0, 0, 0], side = lean < 0 ? 1 : lean > 0 ? 2 : 0, p = f.group.position; if (LITE) { const d = Math.hypot(p.x - eye.x, p.z - eye.z); f.group.children[2].visible = d < 35; f.ring.visible = d < 70; } f.up += (Math.abs(lean) - f.up) * ease(6, dt);
      f.cloth.position.y = LOW + (TOP - LOW - TALL / 2) * f.up; f.cloth.material.color.lerp(COLORS[side], ease(8, dt)); f.ring.material.color.copy(COLORS[owner + 1]);
      // The ring blinks while both sides stand in it.
      f.ring.material.opacity = a && b ? 0.45 + 0.4 * Math.sin(this.t * 9) : 0.75;
      const v = f.cloth.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < v.count; i++) { const x = v.getX(i) / WIDE; v.setZ(i, Math.sin(x * 7 - this.t * 5 + k) * 0.17 * x + Math.sin(x * 3 - this.t * 2.3) * 0.12 * x); }
      v.needsUpdate = true; if (!TOUCH) f.cloth.geometry.computeVertexNormals();
    });
  }
}
