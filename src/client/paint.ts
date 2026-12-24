// One material for everything people carry: cloth, leather, skin, plastic and gun metal from the picture stack, with a pattern on whatever
// a skin may paint. Models mark those corners, and the pattern is computed from the position on the model.
import * as THREE from 'three';
import { RAIDER, type Role } from '../sim/config.ts';
import { PATTERNS, type Paint } from '../sim/items.ts';
import { stuff } from './body.ts';
import { LITE } from './look.ts';
import { BUMP, INDOORS } from './surface.ts';

const time = { value: 0 };
export const paintTime = (t: number) => { time.value = t % 1000; };

const HEAD = /* glsl */ `
flat varying float vPaint; varying vec3 vSpot;
uniform vec3 pA; uniform vec3 pB; uniform vec3 pC; uniform int pKind; uniform float pScale; uniform vec4 pAxis; uniform float pTime; uniform vec3 pD;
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
  else if (pKind == 9) {
    // Printed camouflage: soft shapes that lie over each other, broken up at the edge
    vec3 w = q * vec3(1., 1.25, 1.); float e = pNoise(w * 90.) * .16 - .08, n = pNoise(w * vec3(13., 19., 13.)) + e, m = pNoise(w * vec3(17., 25., 17.) + 31.) + e, d = pNoise(w * vec3(24., 34., 24.) + 77.) + e; vec3 c = mix(pA, pB, smoothstep(.44, .60, n)); c = mix(c, pC, smoothstep(.62, .68, m) * .85); return mix(c, pD, smoothstep(.70, .74, d) * .7);
  }
  return mix(pA, pC, k);
}`;

/** What a figure or a weapon is dyed with: main colour, trim, two more for the pattern, its size, and the way fades run. */
export interface Dye { kind: number; a: string; b: string; c: string; d: string; scale: number; axis: THREE.Vector4; cloth: boolean; bare?: boolean; shine?: boolean }
const CAMO = PATTERNS.length;
/** Cloth of both sides: the ground, two larger shapes and small flecks. */
const SUITS = [['#8f7350', '#77603f', '#544630', '#ab9470'], ['#4b545c', '#3d464d', '#2a3035', '#68737b']];
/** One colour that stands for a side, under any pattern. */
export const MAIN = ['#957048', '#485a6b'];
export function suitOf(p: Paint | undefined, role: Role, accent: string): Dye {
  const s = SUITS[role === RAIDER ? 0 : 1]; if (!p) return { kind: CAMO, a: s[0], b: accent || s[1], c: s[2], d: s[3], scale: 1, axis: new THREE.Vector4(), cloth: true };
  // A suit never hides which side somebody is on: its ground keeps the colour of the side.
  return { kind: PATTERNS.indexOf(p.p), a: MAIN[role === RAIDER ? 0 : 1], b: accent || p.c[1], c: p.c[2], d: s[3], scale: 0.62 / (p.size ?? 1), axis: new THREE.Vector4(0, -1.6, 0, 2.35), cloth: true };
}
export const dyeOf = (p: Paint): Dye => ({ kind: PATTERNS.indexOf(p.p), a: p.c[0], b: p.c[1], c: p.c[2], d: p.c[2], scale: 1 / (p.size ?? 1), axis: new THREE.Vector4(0, 0, -1.25, 0.2), cloth: false });

const made = new Map<string, THREE.Material>();
export function gearMaterial(p: Dye) {
  const key = `${p.kind}${p.a}${p.b}${p.c}${p.scale}${p.cloth}${p.bare}${p.shine}`, old = made.get(key); if (old) return old;
  // Neutral pictures are lightened, so that the colours of the models are what is seen
  const lift = new Float32Array(24).fill(1); for (const n of ['cloth', 'cordura', 'knit', 'leather', 'steel', 'polymer']) if (stuff.names.includes(n)) lift[stuff.layer(n)] = 2.63;
  // Scanned weapons are dark by themselves: a skin shows as strongly on them as on the others
  const even = lift.slice(); for (const n of ['arms0', 'arms1', 'arms2']) if (stuff.names.includes(n)) even[stuff.layer(n)] = 9;
  const own = { even: { value: even }, sa: { value: stuff.a }, sn: { value: stuff.n }, lift: { value: lift }, pA: { value: new THREE.Color(p.a) }, pB: { value: new THREE.Color(p.b) }, pC: { value: new THREE.Color(p.c) }, pD: { value: new THREE.Color(p.d) }, pKind: { value: p.kind }, pScale: { value: p.scale }, pTime: time, pAxis: { value: p.axis } };
  const m = LITE ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 mat; attribute vec4 tint; varying vec2 vSt; flat varying float vLay; varying vec4 vMat; varying vec3 vTint; flat varying float vPaint; varying vec3 vSpot;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vSt = uv; vLay = mat.x; vMat = vec4(0., mat.yzw / 255.); vTint = tint.rgb / 100.; vPaint = tint.a;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray sa; uniform sampler2DArray sn; uniform float lift[24]; uniform float even[24]; varying vec2 vSt; flat varying float vLay; varying vec4 vMat; varying vec3 vTint; ${HEAD}`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${LITE ? '' : BUMP}`)
      .replace('#include <map_fragment>', `vec3 seen = texture(sa, vec3(vSt, vLay)).rgb * lift[int(vLay + .5)]; float pLight = 0.; vec3 pCol = vec3(0.);
      ${p.cloth ? `if (vPaint > .5) { pCol = pPattern(vSpot, pLight); ${p.kind === CAMO ? 'if (vPaint > 1.5) pCol *= .84;' : 'if (vPaint > 1.5) { pCol = pB * (.85 + .3 * pNoise(vSpot * 9.)); pLight = 0.; }'} diffuseColor.rgb = pCol * seen; } else diffuseColor.rgb = vTint * seen;`
        : p.bare ? 'diffuseColor.rgb = vTint * seen;' : 'if (vPaint > .5) { vec3 own = texture(sa, vec3(vSt, vLay)).rgb; seen = vec3(min(1.6, dot(own, vec3(.33)) * even[int(vLay + .5)])); }\n if (vPaint > 1.5) diffuseColor.rgb = pB * seen * vTint; else if (vPaint > .5) { pCol = pPattern(vSpot, pLight); diffuseColor.rgb = pCol * seen * vTint; } else diffuseColor.rgb = vTint * seen;'}
      // Dust gathers low down on people, and deep folds stay dark
      ${p.cloth ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .125, .09), smoothstep(.40, .02, vSpot.y) * .22 * (.4 + .9 * pNoise(vSpot * 14.)) * step(.02, vSpot.y));' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'vec3 bumps = texture(sn, vec3(vSt, vLay)).rgb; float roughnessFactor = clamp(bumps.b, .06, 1.);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.y;${p.shine ? 'if (vPaint > .5) { metalnessFactor = 1.; roughnessFactor = .16 + roughnessFactor * .3; }' : ''}`)
      .replace('#include <normal_fragment_maps>', LITE ? '' : '#include <normal_fragment_maps>\n normal = bump(normal, vSt, (bumps.rg * 2. - 1.) * .9);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vTint * vMat.w * 9. + pCol * pLight;')
      .replace('#include <aomap_fragment>', LITE ? 'reflectedLight.indirectDiffuse *= .35 + .65 * vMat.z; reflectedLight.directDiffuse *= .5 + .5 * vMat.z;' : `reflectedLight.directDiffuse *= .35 + .65 * smoothstep(0., .6, vMat.z);${INDOORS.replace('AO', 'vMat.z')}`);
  };
  m.customProgramCacheKey = () => `gear${p.cloth}${p.kind === CAMO}${p.bare}${p.shine}`; made.set(key, m); return m;
}
