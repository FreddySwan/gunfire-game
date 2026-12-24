// What the classes for points wear on top of their clothes, so that everybody can tell from afar who is coming.
// A few plain shapes in one mesh per class, shared by all figures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLASSES } from '../sim/config.ts';

const material = new THREE.MeshLambertMaterial({ vertexColors: true }), made = new Map<string, THREE.BufferGeometry>();
const paint = (g: THREE.BufferGeometry, color: string) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, tip = 0, roll = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(tip).rotateZ(roll).translate(x, y, z), color);
const tube = (top: number, low: number, h: number, x: number, y: number, z: number, color: string) => paint(new THREE.CylinderGeometry(top, low, h, 12).translate(x, y, z), color);

const STEEL = '#5b6260', DARK = '#2b2f31', AMBER = '#d99a2b';
/** Around the upper joint of the back. +Y up, facing -Z, metres. */
const SHAPES: Record<string, () => THREE.BufferGeometry[]> = {
  // Two scabbards across the back
  commando: () => [1, -1].flatMap((s) => [box(0.055, 0.5, 0.025, 0, 0.02, 0.2 + s * 0.016, DARK, 0, s * 0.7), box(0.03, 0.13, 0.03, -s * 0.2, 0.26, 0.2 + s * 0.016, '#8f2a22', 0, s * 0.7)]),
  // Two tanks with nozzles, and a frame between them
  rocketeer: () => [box(0.2, 0.34, 0.1, 0, 0, 0.27, DARK), box(0.1, 0.05, 0.02, 0, 0.1, 0.33, AMBER), ...[1, -1].flatMap((s) => [tube(0.075, 0.075, 0.36, s * 0.15, 0.03, 0.3, STEEL), tube(0.02, 0.075, 0.08, s * 0.15, 0.25, 0.3, AMBER), tube(0.045, 0.075, 0.12, s * 0.15, -0.21, 0.3, DARK)])],
  // Thick plates in front and on the shoulders. The bare back glows, because that is where to aim.
  juggernaut: () => [box(0.5, 0.3, 0.09, 0, 0.0, -0.21, STEEL, -0.12), box(0.42, 0.2, 0.09, 0, -0.24, -0.19, STEEL, 0.14), box(0.3, 0.05, 0.03, 0, 0.05, -0.27, AMBER, -0.12), box(0.34, 0.12, 0.07, 0, 0.2, -0.17, DARK, -0.5), ...[1, -1].flatMap((s) => [box(0.17, 0.09, 0.26, s * 0.27, 0.16, -0.02, STEEL, 0, -s * 0.35), box(0.17, 0.025, 0.27, s * 0.28, 0.12, -0.02, DARK, 0, -s * 0.35)])],
};

/** The mesh for a class, or null when it wears nothing special. */
export function outfit(cls: number) {
  const id = CLASSES[cls]?.id ?? ''; if (!SHAPES[id]) return null; let g = made.get(id); if (!g) made.set(id, (g = mergeGeometries(SHAPES[id]())));
  const m = new THREE.Mesh(g, material); m.castShadow = true; return m;
}
