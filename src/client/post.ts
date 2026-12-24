// What happens to the finished picture: glow around bright things, sun rays, filmic colours, sharpening and a dark frame.
// Everything runs in one pass over the screen plus a few small ones.
import * as THREE from 'three';

const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
/** Sizes of the glow, from a quarter of the screen down. */
const STEPS = 4;

/** Filmic curve and grade, shared with the picture that is drawn without the passes. */
const FILM = /* glsl */ `
vec3 film(vec3 x){ x *= 1.18; const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
  x = A * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(B * x, 0., 1.); }`;

export class Post {
  private main: THREE.WebGLRenderTarget; private down: THREE.WebGLRenderTarget[] = []; private rays: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private bright = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 u; void main(){ vec3 c = vec3(0.); float w = 0.;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.); vec3 s = min(texture2D(t, u + o * px).rgb, vec3(24.)); float l = max(s.r, max(s.g, s.b)), k = 1. / (1. + l); c += s * max(l - 1.05, 0.) / max(l, .001) * k; w += k; }
    gl_FragColor = vec4(c / w, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  private shrink = pass('uniform sampler2D t; uniform vec2 px; varying vec2 u; void main(){ gl_FragColor = vec4((texture2D(t, u).rgb * 4. + texture2D(t, u + px).rgb + texture2D(t, u - px).rgb + texture2D(t, u + vec2(px.x, -px.y)).rgb + texture2D(t, u + vec2(-px.x, px.y)).rgb) / 8., 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
  private grow = pass('uniform sampler2D t; uniform vec2 px; varying vec2 u; void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(t, u + vec2(float(x), float(y)) * px).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(c / 16. * .85, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  // Smears what is bright around the sun away from it. Walls in front of the sun leave gaps, which become shafts.
  private beam = pass('uniform sampler2D t; uniform vec2 sun; uniform float aspect; varying vec2 u; void main(){ vec2 d = (sun - u) / 14. * .8, p = u + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5); vec3 c = vec3(0.); float w = 1.; for (int i = 0; i < 14; i++) { vec2 q = (p - sun) * vec2(aspect, 1.); c += min(texture2D(t, p).rgb, vec3(6.)) * w * smoothstep(.42, .0, length(q)); p += d; w *= .93; } gl_FragColor = vec4(c / 14., 1.); }', { t: { value: null }, sun: { value: new THREE.Vector2() }, aspect: { value: 1 } });
  private last = pass(`uniform sampler2D t; uniform sampler2D g; uniform sampler2D r; uniform vec2 px; uniform float ray; uniform float hurt; uniform float time; uniform float grey; uniform vec3 shade; uniform vec3 glare; varying vec2 u; ${FILM}
    void main(){ vec3 c = texture2D(t, u).rgb;
      // Sharpen by how much a point differs from its four neighbours, less where the contrast is high already.
      vec3 a = texture2D(t, u + vec2(px.x, 0.)).rgb, b = texture2D(t, u - vec2(px.x, 0.)).rgb, d = texture2D(t, u + vec2(0., px.y)).rgb, e = texture2D(t, u - vec2(0., px.y)).rgb;
      vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c * 4. - a - b - d - e) * .16, lo, hi);
      c += texture2D(g, u).rgb * .2 + texture2D(r, u).rgb * glare * ray;
      vec2 v = u - .5; float edge = dot(v, v); c = film(c * (1. - edge * .4));
      // Cool shadows, warm lights, a touch more colour
      float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.1); c = mix(c, c * c * (3. - 2. * c), .28); c += shade * (1. - smoothstep(0., .45, l)) * .035 + (glare - .8) * smoothstep(.45, 1., l) * .05;
      c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.94, .97, 1.), grey); c = mix(c, vec3(.42, .02, .01), hurt * smoothstep(.1, .62, edge * 1.5) * .8);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5) - .5) / 110.; }`,
    { t: { value: null }, g: { value: null }, r: { value: null }, px: { value: new THREE.Vector2() }, ray: { value: 0 }, hurt: { value: 0 }, time: { value: 0 }, grey: { value: 0 }, shade: { value: new THREE.Color('#2a4a66') }, glare: { value: new THREE.Color('#ffe2b8') } });

  /** Phones without colour buffers that hold more than white cannot use this. */
  static can(r: THREE.WebGLRenderer) { return r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'); }

  constructor(private r: THREE.WebGLRenderer, smooth = 4) {
    const rt = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, stencilBuffer: true, samples: smooth }); for (let i = 0; i < STEPS; i++) this.down.push(rt()); this.rays = rt();
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  get target() { return this.main; }
  /** Without glow, sun rays and smooth edges, for phones that are too slow. The picture still goes through here: drawing straight to the screen needs other shaders for everything, and building those during a match freezes a phone for seconds. */
  lean = false;
  simplify() { this.lean = true; const { width, height } = this.main; this.main.dispose(); this.main.samples = 0; this.main.setSize(width, height); for (const t of [this.rays, ...this.down]) { t.setSize(2, 2); this.r.setRenderTarget(t); this.r.clear(); } this.r.setRenderTarget(null); }
  size(w: number, h: number) { this.main.setSize(w, h); if (this.lean) return; this.down.forEach((d, i) => d.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))); this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); }
  tint(sun: THREE.Color) { (this.last.uniforms.glare.value as THREE.Color).copy(sun).lerp(new THREE.Color('#fff'), 0.35); }
  private run(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }

  /** `sun` is where the sun is on the screen from 0 to 1, or null when it is behind. `hurt` and `grey` go from 0 to 1. */
  finish(sun: THREE.Vector2 | null, hurt: number, grey: number, time: number) {
    const { bright, shrink, grow, beam, last, down, main } = this, d0 = down[0]; let ray = 0;
    if (!this.lean) {
    bright.uniforms.t.value = main.texture; bright.uniforms.px.value.set(1 / main.width, 1 / main.height); this.run(bright, d0);
    if (sun) { const off = Math.max(Math.abs(sun.x - 0.5), Math.abs(sun.y - 0.5)); ray = Math.max(0, Math.min(1, (0.85 - off) * 3)); if (ray > 0) { beam.uniforms.t.value = d0.texture; beam.uniforms.sun.value.copy(sun); beam.uniforms.aspect.value = main.width / main.height; this.run(beam, this.rays); } }
    for (let i = 1; i < STEPS; i++) { shrink.uniforms.t.value = down[i - 1].texture; shrink.uniforms.px.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); this.run(shrink, down[i]); }
    for (let i = STEPS - 1; i > 0; i--) { grow.uniforms.t.value = down[i].texture; grow.uniforms.px.value.set(1 / down[i].width, 1 / down[i].height); this.run(grow, down[i - 1]); }
    }
    const q = last.uniforms; q.t.value = main.texture; q.g.value = d0.texture; q.r.value = this.rays.texture; q.px.value.set(1 / main.width, 1 / main.height); q.ray.value = ray * 0.5; q.hurt.value = hurt; q.grey.value = grey; q.time.value = time % 61; this.run(last, null);
  }
  dispose() { for (const t of [this.main, this.rays, ...this.down]) t.dispose(); for (const m of [this.bright, this.shrink, this.grow, this.beam, this.last]) m.dispose(); }
}
