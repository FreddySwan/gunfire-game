// What the player sees while aiming: sights with a clear middle, and how each weapon is held to look through them.
import * as THREE from 'three';
import { of, type Shape } from './outfits.ts';

/** `dot` is a light in the glass, `ladder` the same with marks below for rounds that fall, `post` only the metal on the barrel, `ring` shows where all the pellets go, `scope` fills the picture. */
type Mark = 'dot' | 'ladder' | 'post' | 'ring' | 'scope';
/** `at` is where the sight sits along the weapon and `far` how far in front of the eye it is held. `clear` takes away older sights that stand in the way: above a height, between two places along the weapon. */
export interface Aim { mark: Mark; at: number; far: number; sight?: number; new?: 'round' | 'window'; foot?: number; clear?: [number, number, number] }

const reflex = (at: number, far = 0.25): Aim => ({ mark: 'dot', at, far });
const AIMS: Record<string, Aim> = {
  popper: { mark: 'post', at: 0.027, far: 0.32 }, rattler: reflex(-0.08), chugger: { ...reflex(-0.075), clear: [0.105, 0, 0.09] }, spearhead: { ...reflex(-0.08), clear: [0.11, 0, 0.09] }, lifeline: reflex(-0.148), bastion: reflex(-0.068), calmer: { ...reflex(-0.032, 0.3), sight: 0.099, new: 'window', foot: 0.0685 }, honker: { ...reflex(-0.05, 0.27), sight: 0.185, new: 'window', foot: 0.09, clear: [0.092, -0.13, 0.02] },
  lobber: { mark: 'ladder', at: -0.128, far: 0.25 },
  labeler: { ...reflex(0.03, 0.2), sight: 0.15, new: 'round', foot: 0.095, clear: [0.1, -0.15, 0.12] }, washer: { ...reflex(0.03, 0.2), sight: 0.146, new: 'round', foot: 0.095, clear: [0.1, -0.15, 0.12] }, organ: { ...reflex(0.03, 0.2), new: 'round', foot: 0.12, clear: [0.127, -0.14, 0.12] },
  rocket: { mark: 'ladder', at: -0.21, far: 0.28, new: 'window', foot: 0.17, clear: [0.173, -0.3, 0.02] },
  popcorn: { ...reflex(0.02, 0.27), sight: 0.17, new: 'window', foot: 0.125 },
  // The tank lies on top of these two, so the sight stands on the tank
  hose: { ...reflex(0.03, 0.27), sight: 0.212, new: 'window', foot: 0.165 }, torch: { ...reflex(0.03, 0.27), sight: 0.212, new: 'window', foot: 0.165 },
  knocker: { mark: 'ring', at: 0.02, far: 0.24 }, sapper: { mark: 'ring', at: 0.06, far: 0.24 }, stub: { mark: 'ring', at: 0.06, far: 0.34 },
  whisper: { mark: 'post', at: 0.029, far: 0.31 }, javelin: { mark: 'ladder', at: -0.21, far: 0.28, sight: 0.235 },
  volt: { ...reflex(-0.13, 0.24), sight: 0.152, new: 'window', foot: 0.115 }, girder: { ...reflex(-0.02, 0.23), sight: 0.142, new: 'round', foot: 0.1 }, riveter: { ...reflex(0.03, 0.24), sight: 0.158, new: 'window', foot: 0.122 },
  spike: { mark: 'ladder', at: -0.12, far: 0.28, sight: 0.176, new: 'window', foot: 0.13 },
  corker: { mark: 'post', at: 0.02, far: 0.32 }, judge: { mark: 'post', at: 0.012, far: 0.34 }, eagle: { mark: 'post', at: 0.03, far: 0.33 }, flare: { mark: 'post', at: -0.006, far: 0.34 },
  postcard: { mark: 'scope', at: 0.07, far: 0.2 }, woofer: { mark: 'scope', at: 0.1, far: 0.2 }, ghost: { mark: 'scope', at: 0.13, far: 0.2 },
};
/** Some weapons are built on the model of another one. */
export const aimOf = (id: string, model: string): Aim => AIMS[id] ?? AIMS[model] ?? { mark: 'post', at: 0, far: 0.32 };

const METAL = '#26292c', EDGE = '#33373a';
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = METAL) => of(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, 'steel');
/** The new sight of a weapon, with its middle at the height `y`. */
export function sightParts({ at: z, new: kind, foot = 0 }: Aim, y: number): Shape[] {
  if (kind === 'round') {
    const long = 0.062, r = 0.0225, wall = 0.0026, line = [[r - wall, 0], [r, 0.002], [r, 0.014], [r - 0.001, 0.016], [r - 0.001, long - 0.016], [r, long - 0.014], [r, long - 0.002], [r - wall, long], [r - wall, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    const tube = new THREE.LatheGeometry(line, 36).rotateX(-Math.PI / 2).translate(0, y, z), low = y - r + 0.002;
    return [of(tube, METAL, 'steel'), block(0.018, low - foot, 0.036, 0, (low + foot) / 2, z - 0.031), block(0.03, 0.007, 0.042, 0, foot + 0.003, z - 0.031, EDGE),
      of(new THREE.CylinderGeometry(0.0075, 0.0075, 0.012, 14).rotateZ(Math.PI / 2).translate(r + 0.004, y, z - 0.03), EDGE, 'steel'), of(new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 14).translate(0, y + r + 0.002, z - 0.03), EDGE, 'steel')];
  }
  const w = 0.05, h = 0.038, t = 0.0032, d = 0.014, low = y - h / 2 - t;
  return [block(w + t * 2, t, d, 0, y + h / 2 + t / 2, z), block(w + t * 2, t, d, 0, y - h / 2 - t / 2, z), block(t, h, d, -w / 2 - t / 2, y, z), block(t, h, d, w / 2 + t / 2, y, z),
    block(0.034, low - foot, 0.04, 0, (low + foot) / 2, z - 0.012), block(0.01, 0.01, 0.02, w / 2 + 0.004, low - 0.004, z - 0.01, EDGE)];
}
/** The same shape without what `clear` takes away. */
export function cleared(g: THREE.BufferGeometry, clear: Aim['clear']) {
  if (!clear) return g;
  const [y, from, to] = clear, p = g.getAttribute('position'), out = (v: number) => p.getY(v) > y && p.getZ(v) > from && p.getZ(v) < to, ix = g.index!.array, left: number[] = [], r = g.clone();
  for (let i = 0; i < ix.length; i += 3) if (!(out(ix[i]) && out(ix[i + 1]) && out(ix[i + 2]))) left.push(ix[i], ix[i + 1], ix[i + 2]);
  return r.setIndex(left);
}
