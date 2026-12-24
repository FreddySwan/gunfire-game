// One material for everything that stands on a map. Photos of real surfaces lie in two stacks; every corner says which one it shows.
import * as THREE from 'three';
import { LITE, TOUCH } from './look.ts';
import type { Surfaces } from './kit.ts';

export const NOISE = /* glsl */ `
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y); }`;
/** Turns the bump of a picture into a direction in space, without stored tangents. */
export const BUMP = /* glsl */ `
vec3 bump(vec3 N, vec2 st, vec2 b){ vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); vec2 u = dFdx(st), v = dFdy(st); vec3 X = cross(dy, N), Y = cross(N, dx), T = X * u.x + Y * v.x, B = X * u.y + Y * v.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return normalize(N * sqrt(max(.05, 1. - min(.95, dot(b, b)))) + (T * b.x - B * b.y) * k); }`;

/** Light from all around reaches corners less. */
export const INDOORS = /* glsl */ `
  { float open_ = AO; reflectedLight.indirectDiffuse *= open_;
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + open_, exp2(-16. * material.roughness - 1.)) - 1. + open_);
  #endif
  }`;

interface More { /** Snow on whatever faces up. */ snow?: number }
export function surfaceMaterial(s: Surfaces, o: More = {}) {
  const m = LITE ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { sa: { value: s.a }, sn: { value: s.n } });
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 mat; attribute vec4 tint; varying vec2 vSt; flat varying float vLay; varying vec4 vMat; varying vec4 vTint; varying vec3 vAt;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vSt = uv; vLay = mat.x; vMat = vec4(0., mat.yzw / 255.); vTint = vec4(tint.rgb / 100., tint.a / 255.); vec4 at_ = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        at_ = batchingMatrix * at_;
      #endif
      #ifdef USE_INSTANCING
        at_ = instanceMatrix * at_;
      #endif
      vAt = (modelMatrix * at_).xyz;`);
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray sa; uniform sampler2DArray sn; varying vec2 vSt; flat varying float vLay; varying vec4 vMat; varying vec4 vTint; varying vec3 vAt; ${NOISE}`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${LITE ? '' : BUMP}`)
      .replace('#include <map_fragment>', `vec3 seen = texture(sa, vec3(vSt, vLay)).rgb; diffuseColor.rgb *= seen * vTint.rgb;
      { float broad = noise2(vAt.xz * .31 + vAt.y * .27); diffuseColor.rgb *= .86 + .28 * broad;
        // Dirt climbs up from the floor and runs down from ledges
        float g = vTint.a; if (g > .004) { float run = ${LITE ? 'broad' : 'noise2(vec2((vAt.x + vAt.z) * 5.3, vAt.y * .55)) * .6 + noise2(vAt.xz * 1.7 + vAt.y * 2.3) * .4'}; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.40, .36, .31), smoothstep(.25, .95, g + run * .65 - .2) * .8); } }
      float cap = 0.; ${o.snow ? `{ vec3 up = normalize(cross(dFdx(vAt), dFdy(vAt))); cap = smoothstep(.62, .86, abs(up.y) + (noise2(vAt.xz * 3.1) - .5) * .3) * ${o.snow.toFixed(2)} * step(.5, vMat.z + .2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .84, .90) * (.93 + .1 * noise2(vAt.xz * 9.)), cap); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'vec3 bumps = texture(sn, vec3(vSt, vLay)).rgb; float roughnessFactor = mix(clamp(bumps.b, .16, 1.), .82, cap);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y * (1. - cap);')
      .replace('#include <normal_fragment_maps>', LITE ? '' : '#include <normal_fragment_maps>\n normal = bump(normal, vSt, (bumps.rg * 2. - 1.) * 1.15 * (1. - cap * .8));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vTint.rgb * vMat.w * 9.;')
      .replace('#include <aomap_fragment>', LITE ? 'reflectedLight.indirectDiffuse *= .35 + .65 * vMat.z;' : INDOORS.replace('AO', 'vMat.z'));
  };
  m.customProgramCacheKey = () => `surface${o.snow ?? 0}`; return m;
}

export interface Floor { /** Main surface, what gathers along walls, and slabs beside houses and on the sites: name, size in metres and shade. */ base: [string, number, number]; dirt: [string, number, number]; slab: [string, number, number]; wet: number; snow?: boolean }
/** Simple graphics work out less noise for every point, because that is what weak graphics chips are slowest at. The ground: three surfaces that wear into each other, with puddles. `plan` holds dirt, slabs, wetness and the light that reaches the floor. */
export function groundMaterial(s: Surfaces, f: Floor, plan: THREE.Texture, size: THREE.Vector2) {
  const m = LITE ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), part = (n: string, [name, sz, k]: [string, number, number]) => `vec2 st${n} = vAt.xz / ${sz.toFixed(2)}; vec3 c${n} = texture(sa, vec3(st${n}, ${s.layer(name).toFixed(1)})).rgb * ${k.toFixed(2)};`, look = (n: string, name: string) => `texture(sn, vec3(st${n}, ${s.layer(name).toFixed(1)})).rgb`;
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { sa: { value: s.a }, sn: { value: s.n }, plan: { value: plan }, size: { value: size } });
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray sa; uniform sampler2DArray sn; uniform sampler2D plan; uniform vec2 size; varying vec3 vAt; ${NOISE}`)
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${LITE ? '' : BUMP}`)
      .replace('#include <map_fragment>', `vec4 here = texture2D(plan, vAt.xz / size); float n0 = noise2(vAt.xz * .21 + 3.7), n1 = noise2(vAt.xz * 1.3), n2 = ${LITE ? '.5' : 'noise2(vAt.xz * 6.)'};
      ${part('a', f.base)} ${part('b', f.dirt)} ${part('c', f.slab)}
      // Loose dirt fills the low places first, so its edge follows the stones
      float slab = smoothstep(.46, .54, here.g), dirt = smoothstep(.42, .62, here.r * .9 + (n0 - .5) * .75 + (n1 - .5) * .35 + (n2 - .5) * .16 + (dot(cb, vec3(.4)) - dot(mix(ca, cc, slab), vec3(.4))) * .35 - slab * .16);
      diffuseColor.rgb = mix(mix(ca, cc, slab), cb, dirt); diffuseColor.rgb *= .82 + .34 * ${LITE ? 'n0' : 'noise2(vAt.xz * .09 + 9.)'} + .1 * (n1 - .5); diffuseColor.rgb *= 1. - .5 * smoothstep(.10, .0, abs(here.g - .5)) * step(.02, here.g) * (1. - dirt);
      float pool = 0., damp = 0.; ${f.wet ? `{ float w = n0 * .72 + ${LITE ? 'n1' : 'noise2(vAt.xz * .8 + 1.3)'} * .22 + n2 * .06 + here.b * .3 - dirt * .1; pool = smoothstep(${(1 - f.wet).toFixed(2)}, ${(1.045 - f.wet).toFixed(2)}, w); damp = smoothstep(${(0.8 - f.wet).toFixed(2)}, ${(1 - f.wet).toFixed(2)}, w); diffuseColor.rgb *= 1. - .5 * damp; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `vec3 bumps = mix(mix(${look('a', f.base[0])}, ${look('c', f.slab[0])}, slab), ${look('b', f.dirt[0])}, dirt); float roughnessFactor = mix(mix(clamp(bumps.b, .3, 1.), .42, damp * .7), .07, pool);`)
      .replace('#include <normal_fragment_maps>', LITE ? '' : '#include <normal_fragment_maps>\n normal = normalize(mix(bump(normal, sta, (bumps.rg * 2. - 1.) * 1.3), normal, pool * .985));')
      .replace('#include <aomap_fragment>', LITE ? 'reflectedLight.indirectDiffuse *= .3 + .7 * here.a;' : `${INDOORS.replace('AO', 'here.a')}\n reflectedLight.indirectSpecular *= 1. - .5 * pool;`);
  };
  m.customProgramCacheKey = () => `ground${JSON.stringify(f)}${s.names.join()}`; return m;
}
export const FINE = !LITE && !TOUCH;
