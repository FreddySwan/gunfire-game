// Soft puffs that always face the camera: dust, smoke and fire. All of them are one draw call.
// Also the air itself: snow or motes that drift past the player.
import * as THREE from 'three';
import { LITE } from './look.ts';

const MAX = LITE ? 110 : 300;
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const cloud = (x: number, y: number) => { let n = 0, w = 0.5; for (let k = 0; k < 5; k++) { n += w * noise(x, y); x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; w *= 0.5; } return n; };
/** Four different puffs in a square. Red is the light on them, alpha how dense they are. */
function puffs() {
  const S = 64, N = S * 2, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = (x >= S ? 1 : 0) + (y >= S ? 2 : 0), u = ((x % S) + 0.5) / S * 2 - 1, v = ((y % S) + 0.5) / S * 2 - 1, r = Math.hypot(u, v), n = cloud(u * 2 + c * 17 + 40, v * 2 + c * 9 + 40), dense = Math.max(0, Math.min(1, (1 - r) * 1.7 - (1 - n) * 0.95 + 0.25)) * Math.max(0, Math.min(1, (1 - r) * 5)), i = (y * N + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255 * Math.max(0, Math.min(1, 0.62 + (n - cloud(u * 2 + c * 17 + 40.16, v * 2 + c * 9 + 40.22)) * 2.6 + v * 0.16)); d[i + 3] = 255 * dense;
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; t: number; life: number; heat: number; dark: number; spin: number; turn: number; cell: number; low: number; c: THREE.Color; grow: number; rise: number }
export class Smoke {
  readonly mesh: THREE.Mesh; private list: Puff[] = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, t: 1, life: 1, heat: 0, dark: 1, spin: 0, turn: 0, cell: 0, low: 0, c: new THREE.Color(), grow: 1, rise: 0 })); private n = 0; private hazy = 0;
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private low: THREE.InstancedBufferAttribute; private g = new THREE.InstancedBufferGeometry();
  /** `floor` gives the height of the ground, where puffs fade instead of being cut. */
  constructor(scene: THREE.Scene, private floor: (x: number, y: number, z: number) => number) {
    const q = new THREE.PlaneGeometry(2, 2), own = () => new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.g.index = q.index; this.g.setAttribute('position', q.attributes.position); this.g.setAttribute('uv', q.attributes.uv); this.g.setAttribute('a', this.a = own()); this.g.setAttribute('b', this.b = own()); this.g.setAttribute('c', this.c = own()); this.g.setAttribute('low', this.low = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      uniforms: { map: { value: puffs() }, fogNear: { value: 0 }, fogFar: { value: 1 }, fogColor: { value: new THREE.Color() } }, fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a; attribute vec4 b; attribute vec4 c; attribute float low; varying float up; varying vec2 u; varying vec4 col; varying vec2 k; varying float far;
        void main(){ vec4 p = modelViewMatrix * vec4(a.xyz, 1.); float s = sin(c.x), o = cos(c.x); vec2 w = mat2(o, s, -s, o) * position.xy * a.w; p.xy += w; up = (a.y + dot(viewMatrix[1].xy, w) - low) / (.12 + .45 * a.w); far = -p.z; gl_Position = projectionMatrix * p;
        u = (uv * .97 + .015 + vec2(mod(c.y, 2.), floor(c.y / 2.))) * .5; col = b; k = c.zw; }`,
      fragmentShader: `uniform sampler2D map; uniform float fogNear; uniform float fogFar; varying vec2 u; varying vec4 col; varying vec2 k; varying float far; varying float up;
        void main(){ vec4 t = texture2D(map, u); float worn = 1. - col.a, d = smoothstep(worn * .75, worn * .75 + .35, t.a) * min(1., col.a * 2.); if (d < .004) discard;
          // Hot parts go from white over yellow and orange to dark red while they cool.
          float h = k.x * (.45 + .75 * t.a); vec3 fire = vec3(1., .42, .09) * smoothstep(.08, .5, h) * 3.2 + vec3(.9, .8, .35) * smoothstep(.55, 1.1, h) * 6.;
          float seen = exp(-3. * max(0., far - fogNear) / (fogFar - fogNear)) * smoothstep(.12, .7, far) * smoothstep(0., 1., up); gl_FragColor = vec4(col.rgb * (.45 + .9 * t.r) * (1. - k.x * .8) + fire * t.a, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float al = d * k.y * seen; gl_FragColor = vec4(gl_FragColor.rgb * al, al * (1. - .75 * k.x)); }`,
    })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  /** `heat` from 0 to 1 makes it burn first. `dense` is how much it hides, `grow` how far it spreads, `rise` how it goes up. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, life: number, c: string, heat = 0, dense = 0.6, grow = 1, rise = 0) {
    const q = this.list[this.n++ % MAX]; Object.assign(q, { x, y, z, vx, vy, vz, r, life, t: 0, heat, dark: dense, spin: Math.random() * 6.28, turn: (Math.random() - 0.5) * 1.4, cell: Math.floor(Math.random() * 4), low: this.floor(x, y, z), grow, rise }); q.c.set(c); this.hazy = Math.max(this.hazy, life + 0.05);
  }
  update(dt: number) {
    this.hazy -= dt; this.mesh.visible = this.hazy > 0; if (!this.mesh.visible) return;
    const A = this.a.array, B = this.b.array, C = this.c.array, slow = Math.exp(-dt * 3.2); let n = 0;
    for (const q of this.list) {
      if (q.t >= q.life) continue; q.t += dt; if (q.t >= q.life) continue;
      const k = q.t / q.life; q.vx *= slow; q.vz *= slow; q.vy = q.vy * slow + q.rise * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.spin += q.turn * dt * (1 - k * 0.6);
      const i = n++ * 4, hot = q.heat * Math.max(0, 1 - k * 1.5); A[i] = q.x; A[i + 1] = q.y; A[i + 2] = q.z; A[i + 3] = q.r * (0.7 + 1.5 * q.grow * Math.sqrt(k)); B[i] = q.c.r; B[i + 1] = q.c.g; B[i + 2] = q.c.b; B[i + 3] = Math.min(1, k * 14) * (1 - k) ** 0.8; C[i] = q.spin; C[i + 1] = q.cell; C[i + 2] = hot; C[i + 3] = q.dark; this.low.array[n - 1] = q.low;
    }
    this.g.instanceCount = n; for (const v of [this.a, this.b, this.c]) { v.clearUpdateRanges(); v.addUpdateRange(0, n * 4); v.needsUpdate = true; } this.low.needsUpdate = true;
  }
  clean() { for (const q of this.list) q.t = q.life; }
}

/** Snow, or dust in the light. It wraps around the camera, so a few hundred specks fill the whole map. */
export class Air {
  private pts: THREE.Points; private u = { cam: { value: new THREE.Vector3() }, time: { value: 0 }, snow: { value: 0 }, tint: { value: new THREE.Color() }, px: { value: 1 } };
  constructor(scene: THREE.Scene) {
    const n = 420, p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `uniform vec3 cam; uniform float time; uniform float snow; uniform float px; varying float a; const vec3 BOX = vec3(26., 13., 26.);
        void main(){ float id = position.x * 91.7 + position.z * 37.3; vec3 v = snow > .5 ? vec3(.5, -1.35 - .7 * position.y, .3) : vec3(.22, -.03, .14);
          vec3 p = position * BOX + v * time + vec3(sin(time * .9 + id), sin(time * .5 + id * 2.) * .5, cos(time * .7 + id)) * (snow > .5 ? .35 : .5);
          p = mod(p - cam + BOX * .5, BOX) - BOX * .5; float d = length(p.xz); vec4 q = viewMatrix * vec4(p + cam, 1.); gl_Position = projectionMatrix * q;
          a = smoothstep(13., 8., d) * smoothstep(.6, 2.2, -q.z) * (snow > .5 ? .85 : .26 + .22 * sin(time * 1.3 + id * 3.)); gl_PointSize = max(1.2 * px, (snow > .5 ? .034 + .03 * fract(id) : .017) * projectionMatrix[1][1] * px * 400. / max(.5, -q.z)); }`,
      fragmentShader: `uniform vec3 tint; varying float a; void main(){ float d = length(gl_PointCoord - .5); float k = a * smoothstep(.5, .15, d); if (k < .01) discard; gl_FragColor = vec4(tint, k);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
  }
  weather(snow: boolean, sun: THREE.Color) { this.u.snow.value = snow ? 1 : 0; this.u.tint.value.copy(sun).lerp(new THREE.Color('#fff'), snow ? 0.8 : 0.3).multiplyScalar(snow ? 1.3 : 1.8); }
  update(cam: THREE.Vector3, dt: number, px: number) { this.u.cam.value.copy(cam); this.u.time.value += dt; this.u.px.value = px; }
}
