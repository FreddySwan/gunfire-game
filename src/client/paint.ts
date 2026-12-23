// One shader for every skin. Models mark which vertices take the main colour and
// which take the trim, and the pattern is computed from the position on the model.
import * as THREE from 'three';
import { PATTERNS, type Paint } from '../sim/items.ts';
import { shine } from './look.ts';

const time = { value: 0 };
export const paintTime = (t: number) => { time.value = t % 1000; };

const HEAD = /* glsl */ `
varying float vPaint; varying vec3 vSpot;
uniform vec3 pA; uniform vec3 pB; uniform vec3 pC; uniform int pKind; uniform float pScale; uniform vec4 pAxis; uniform float pTime;
float pHash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float pNoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 pPattern(vec3 s, out float light){
  light = 0.; vec3 q = s * pScale + .0131; float k = 0.;
  if (pKind == 1) k = step(.5, fract((q.z + q.y) * 7. + q.x * 2.));
  else if (pKind == 2) { vec2 u = vec2(q.z, q.y + q.x) * 13.; u.x += .5 * mod(floor(u.y), 2.); k = 1. - smoothstep(.27, .33, length(fract(u) - .5)); }
  else if (pKind == 3) { float n = pNoise(q * 13.), m = pNoise(q * 17. + 40.); return n > .58 ? pC : m > .6 ? mix(pA, pC, .5) * .6 : pA; }
  else if (pKind == 4) { float t = clamp(dot(s, pAxis.xyz) + pAxis.w, 0., 1.) * 2.; return t < 1. ? mix(pA, pC, t) : mix(pC, pB, t - 1.); }
  else if (pKind == 5) k = step(.5, fract(q.y * 9. + abs(fract(q.z * 7.) - .5) * 1.5));
  else if (pKind == 6) k = mod(floor(q.z * 11.) + floor(q.y * 11.) + floor(q.x * 11.), 2.);
  else if (pKind == 7) {
    float n = pNoise(q * 7. + vec3(0., pTime * .05, 0.)), star = pHash(floor(s * 52.)); vec3 c = mix(pA, mix(pC, pB, pNoise(q * 5. + 9.)), smoothstep(.45, .95, n) * .7);
    float on = step(.955, star) * (.55 + .45 * sin(pTime * 3. + star * 900.)); light = on; return mix(c, vec3(1.), on);
  }
  else if (pKind == 8) { float n = pNoise(q * 8. + vec3(0., -pTime * .35, pTime * .12)); k = 1. - smoothstep(.02, .13, abs(n - .5)); light = k * (.55 + .2 * sin(pTime * 2. + q.z * 9.)); }
  return mix(pA, pC, k);
}`;

const made = new Map<string, THREE.MeshPhongMaterial>();
/** `plain` keeps the colours of the model and only adds the look of cloth. `side` replaces the main colour, so a suit never hides which side somebody is on. */
export function paintMaterial(p: Paint, side?: string, plain = false) {
  const key = `${p.p}${p.c}${p.size}${side}${plain}`; let m = made.get(key);
  if (m) return m;
  m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: side ? 14 : 60, specular: side ? 0x1c1c1c : 0x555555 });
  const own = {
    pA: { value: new THREE.Color(side ?? p.c[0]) }, pB: { value: new THREE.Color(p.c[1]) }, pC: { value: new THREE.Color(p.c[2]) }, pKind: { value: plain ? -1 : PATTERNS.indexOf(p.p) },
    pScale: { value: (side ? 0.55 : 1) / (p.size ?? 1) }, pTime: time,
    // Fades run along the barrel of a weapon, and from the shoulders down on a jacket.
    pAxis: { value: side ? new THREE.Vector4(0, -0.95, 0, 0.72) : new THREE.Vector4(0, 0, -1.25, 0.2) },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float paint; varying float vPaint; varying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint; vSpot = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat pLight = 0.; vec3 pCol = vec3(0.); if (pKind < 0) {} else if (vPaint > 1.5) diffuseColor.rgb = pB; else if (vPaint > .5) { pCol = pPattern(vSpot, pLight); diffuseColor.rgb = pCol; }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pCol * pLight;');
    // Cloth has a weave and barely reflects. Painted metal is glossy.
    if (side) s.fragmentShader = s.fragmentShader.replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\ndiffuseColor.rgb *= .93 + .1 * pNoise(vSpot * 95.) + .04 * sin(vSpot.y * 420.);');
    shine(s, side ? '.45' : '1.25');
  };
  m.customProgramCacheKey = () => (side ? 'cloth' : 'paint');
  made.set(key, m); return m;
}
