// How surfaces take light. The full look uses physically based materials that reflect the sky of the map.
// Simple graphics keep the cheap ones, with a painted-on reflection instead.
import * as THREE from 'three';
import { settings } from './input.ts';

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

/** Adds a painted reflection and a light edge to a Phong shader. `amount` is GLSL. */
function shine(s: { fragmentShader: string }, amount: string) {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
  { vec3 ey = normalize(vViewPosition), rf = reflect(-ey, normal); float up = dot((viewMatrix * vec4(0., 1., 0., 0.)).xyz, rf);
    float edge = pow(1. - max(dot(ey, normal), 0.), 3.), band = smoothstep(.05, .55, up) * .75 + smoothstep(.6, .72, up) * .25;
    outgoingLight += (vec3(.86, .94, 1.) * band * (.05 + .3 * edge) + vec3(1., .86, .7) * edge * .06) * (${amount}); }
  #include <opaque_fragment>`);
}

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
interface Finish {
  /** Roughness of paint, cloth or plastic, and of bare metal. */
  rough?: number; metal?: number;
  /** Strength of the thin line of sky light around figures and weapons. */
  rim?: number;
  /** More changes to the shader, and a name that tells it apart. */
  also?: (s: Shader) => void; key?: string;
}
/** A material for models made with Build. Their metal parts are marked, see Build.add. */
export function finish(o: Finish = {}): THREE.MeshStandardMaterial | THREE.MeshPhongMaterial {
  const { rough = 0.62, metal = 0.34, rim = 0 } = o;
  const m = LITE ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 12 + 60 * (1 - rough), specular: new THREE.Color().setScalar(0.12 * (1.4 - rough)) }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 });
  m.onBeforeCompile = (s) => {
    if (LITE) shine(s, (1.5 * (1.1 - rough)).toFixed(2)); else {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMetal;')
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${rough.toFixed(3)}, ${metal.toFixed(3)}, vMetal);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal * .75; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .035, vMetal);');
      if (rim) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 ey = normalize(vViewPosition); float edge = pow(1. - max(dot(ey, normal), 0.), 3.5), up = dot((viewMatrix * vec4(0., 1., 0., 0.)).xyz, normal) * .5 + .5; outgoingLight += vec3(.8, .9, 1.) * edge * up * ${rim.toFixed(2)}; }\n#include <opaque_fragment>`);
    }
    o.also?.(s);
  };
  m.customProgramCacheKey = () => `finish${rough},${metal},${rim},${o.key ?? ''}`; return m;
}
/** Models: weapons parts, heads, boxes. */
export const vinyl = finish({ rough: 0.56, metal: 0.32, rim: 0.32 });

/** Materials that shine by themselves, with how much brighter than white they get when the picture can hold it. */
type Bulb = THREE.Material & { color: THREE.Color };
const lamps: { m: Bulb; base: THREE.Color; by: number }[] = [];
let shining = false;
export function lamp<T extends Bulb>(m: T, by: number): T { m.toneMapped = false; const l = { m, base: m.color.clone(), by }; lamps.push(l); if (shining) m.color.multiplyScalar(by); return m; }
export function shineBright(on: boolean) { shining = on; for (const l of lamps) l.m.color.copy(l.base).multiplyScalar(on ? l.by : 1); }
export const glow = lamp(new THREE.MeshBasicMaterial({ vertexColors: true }), 2.6);
