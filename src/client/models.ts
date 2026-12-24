// Things that are carried, thrown or set down. The models come from tools/art/gadgets.py. +Y up, facing -Z, metres.
import * as THREE from 'three';
import { modelOf } from './guns.ts';
import { dyeOf, gearMaterial } from './paint.ts';

/** One of the models, in the finish it was made with or dyed in two colours. */
export function thing(name: string, colors?: readonly string[]) {
  const dye = dyeOf({ p: 'solid', c: colors ? [colors[0], colors[1], colors[0]] : ['#ffffff', '#ffffff', '#ffffff'] }); dye.bare = !colors;
  const m = new THREE.Mesh(modelOf(name), gearMaterial(dye)); m.receiveShadow = true; return m;
}
/** The radio set at the foot of every flag: a rugged case with a screen, keys, two lamps and an aerial. */
export const beacon = () => thing('beacon');
/** Grenades by kind: frag, smoke, flash, incendiary. */
export const nade = (kind: number) => thing(`nade${kind}`);
