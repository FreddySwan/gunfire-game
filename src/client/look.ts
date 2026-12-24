// How surfaces take light. The full look uses physically based materials that reflect the sky of the map.
// Simple graphics keep the cheap ones.
import * as THREE from 'three';
import { settings } from './input.ts';
import './rescue.ts';

/** Simple graphics. Materials are made once, so a change needs a fresh page. */
export const LITE = settings.lite;
/** Phones and tablets. Glow, smooth edges and wide shadows cost them a lot, and their pixels are tiny. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
/** Where the sun stands, for light, shadows, sky and haze. */
export const SUN = new THREE.Vector3(34, 52, 22).normalize();

// Haze that thickens softly and glows towards the sun. It replaces the straight fade of the library in every material.
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  { float hz = max(vFogDepth - fogNear, 0.) / (fogFar - fogNear), fogFactor = 1. - exp(-3. * pow(hz, 1.25)); vec3 hazeColor = fogColor;
  #if ${LITE ? 0 : 1} && NUM_DIR_LIGHTS > 0 && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) )
    float toSun = max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.); vec3 sunTint = directionalLights[0].color / max(.001, max(directionalLights[0].color.r, directionalLights[0].color.b));
    hazeColor += sunTint * (pow(toSun, 6.) * .16 + pow(toSun, 40.) * .2);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, fogFactor); }
#endif
`;

/** Materials that shine by themselves, with how much brighter than white they get when the picture can hold it. */
type Bulb = THREE.Material & { color: THREE.Color };
const lamps: { m: Bulb; base: THREE.Color; by: number }[] = [];
let shining = false;
export function lamp<T extends Bulb>(m: T, by: number): T { m.toneMapped = false; const l = { m, base: m.color.clone(), by }; lamps.push(l); if (shining) m.color.multiplyScalar(by); return m; }
export function shineBright(on: boolean) { shining = on; for (const l of lamps) l.m.color.copy(l.base).multiplyScalar(on ? l.by : 1); }
