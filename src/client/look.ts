// Materials shared by all models. A soft reflection of the sky gives plastic, paint and metal a shape without real reflections.
import * as THREE from 'three';

const SKY = 'normalize(vViewPosition)';
/** Adds the reflection and a light edge to a Phong shader. `amount` is GLSL. */
export function shine(s: { fragmentShader: string }, amount = '1.') {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
  { vec3 ey = ${SKY}, rf = reflect(-ey, normal); float up = (viewMatrix * vec4(0., 1., 0., 0.)).x * rf.x + (viewMatrix * vec4(0., 1., 0., 0.)).y * rf.y + (viewMatrix * vec4(0., 1., 0., 0.)).z * rf.z;
    float edge = pow(1. - max(dot(ey, normal), 0.), 3.), band = smoothstep(.05, .55, up) * .75 + smoothstep(.6, .72, up) * .25;
    outgoingLight += (vec3(.86, .94, 1.) * band * (.05 + .3 * edge) + vec3(1., .86, .7) * edge * .06) * (${amount}); }
  #include <opaque_fragment>`);
}
export const vinyl = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 42, specular: 0x3a3a3a });
vinyl.onBeforeCompile = (s) => shine(s); vinyl.customProgramCacheKey = () => 'vinyl';
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
