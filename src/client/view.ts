// Animated fighters, cameras and everything that is drawn from a snapshot.
import * as THREE from 'three';
import { MAPS, type GameMap } from '../sim/map.ts';
import { EYE, NADE_GRAVITY, TICK, WEAPONS, type Look, type Role } from '../sim/config.ts';
import type { Cover } from './cover.ts';
import { Flags } from './flags.ts';
import { Fx, LITTER } from './fx.ts';
import { THEMES, aimSun, buildLevel, reflections } from './level.ts';
import type { Props } from './props.ts';
import type { Part } from './soup.ts';
import type { Surfaces } from './kit.ts';
import { Rig, ease } from './rig.ts';
import { fly } from '../sim/world.ts';
import { CASES, ITEMS, type Gear, type Item } from '../sim/items.ts';
import { paintTime } from './paint.ts';
import { LOOK_OVER, SHOW, THROW, clamp, lookOver, path, ramp, showAt, tossAt, type P3 } from './anim.ts';
import { castThing, sentryModel } from './skills.ts';
import { headMesh, makeArms, makeFighter, type Arms } from './body.ts';
import { Gun, modelOf } from './guns.ts';
import { Sway, type Motion } from './sway.ts';
import { Sight } from './sight.ts';
import { LITE, TOUCH, SUN, lamp, shineBright } from './look.ts';
import { Air } from './smoke.ts';
import { Post } from './post.ts';
import { saveSettings, settings } from './input.ts';
import { beacon, nade, thing } from './models.ts';

export { FighterView, type Pose } from './fighter.ts';

const PUFF = new THREE.IcosahedronGeometry(1, LITE ? 2 : 4), POOL = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), FLAME = new THREE.ConeGeometry(0.3, 1, 6, 1, true).translate(0, 0.5, 0);
// Clouds are solid from both sides: nobody sees through them, not even from inside.
const SMOKE = ['#c9cdca', '#b4bab8'].map((color) => {
  const m = new THREE.MeshLambertMaterial({ color, emissive: '#3b3f3e', side: THREE.DoubleSide }); if (LITE) return m;
  // Folds that roll slowly, bright on top and dark below, and a ragged edge
  m.onBeforeCompile = (s) => {
    s.uniforms.time = roll; const N = `float grain(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float haze(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y), mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fold(vec3 p){ return haze(p) * .55 + haze(p * 2.1 + 3.7) * .28 + haze(p * 4.3 + 9.1) * .17; }\n`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec3 vAt; varying float vTop; ${N}`).replace('#include <begin_vertex>', 'vec3 at = (modelMatrix * vec4(position, 1.)).xyz; vec3 transformed = position * (.70 + .40 * fold(at * 1.3 + time * vec3(.12, -.3, .1))); vAt = at; vTop = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec3 vAt; varying float vTop; ${N}`).replace('#include <opaque_fragment>', `vec3 way = vAt * 1.5 + time * vec3(.15, -.4, .12); float deep = fold(way), sun = deep - fold(way + vec3(.22, .3, .12)); float rimd = abs(dot(normalize(vViewPosition), normal)); if (rimd < .5 * fold(vAt * 6. + time)) discard;
      outgoingLight = mix(vec3(.27, .28, .29), vec3(.56, .57, .57), clamp(.45 + vTop * .32 + (deep - .5) * .7 + sun * 1.1, 0., 1.));\n#include <opaque_fragment>`);
  }; return m;
});
const roll = { value: 0 }
const soot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 14, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.7, '#aaa'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
const SCORCH = new THREE.MeshBasicMaterial({ color: '#1d0f09', transparent: true, opacity: 0.8, depthWrite: false, alphaMap: soot(), polygonOffset: true, polygonOffsetFactor: -3 });
const FIRE = ['#ff5a1f', '#ff9a2e', '#ffd34d'].map((color) => lamp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide }), 3.2));

const blobTex = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(30,20,10,.55)'); r.addColorStop(1, 'rgba(30,20,10,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
};

/** The glow and the smoothing of edges cost phones a lot, and their pixels are tiny. */
/** Middle of the menu's picture, on the first map. */
export const STAND = { x: 67, z: 107 };
/** Made before anything else, because pictures go straight to the graphics card. */
export const makeRenderer = (canvas: HTMLCanvasElement) => new THREE.WebGLRenderer({ canvas, antialias: !LITE && !settings.fancy, stencil: true, powerPreference: 'high-performance' });
export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(70, 1, 0.08, 900); fx: Fx;
  hands = new THREE.Scene(); handCam = new THREE.PerspectiveCamera(58, 1, 0.02, 10); private handRoot = new THREE.Group(); private handKey = ''; private handGun: Gun | null = null; private arms: Arms | null = null; private sway = new Sway(); /** Counts up while a weapon is brought into view. */ private drawn = 1; private aimed = 0; private boxes: THREE.Mesh[] = [];
  blob: THREE.Material; private flags: Flags; private crates = new Map<number, THREE.Group>(); private jars = new Map<number, THREE.Mesh>(); private fog = new THREE.Fog('#cfe9dc', 60, 230);
  /** Share of a full sprint or slide, which widens the view a little. */
  rush = 0;
  private ratio = LITE && TOUCH ? 0.8 : 1; private slow = 0; private spent = 0; private frames = 0; shake = 0; private time = 0; rig = new Rig(); map: GameMap = MAPS[0]; private level: THREE.Group | null = null;

  /** Glow, sun rays and film colours. Null on simple graphics and on devices that were too slow for them. */
  private post: Post | null = null; private env: THREE.WebGLRenderTarget | null = null; private sun = new THREE.Vector3(); private sunAt = new THREE.Vector2(); private key: THREE.DirectionalLight; private fill: THREE.HemisphereLight; private lit = 1; private sunColor = new THREE.Color(); private spin = new THREE.Quaternion();
  /** How badly the player is hurt, and whether they are out, from 0 to 1. */
  hurt = 0; grey = 0; private air: Air | null;
  /** Muzzle flash on the player's own weapon. */
  private flare: THREE.PointLight | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    const lite = LITE, fancy = !lite && settings.fancy; this.renderer = renderer;
    if (fancy && Post.can(this.renderer)) this.post = new Post(this.renderer, TOUCH ? 2 : 4);
    // The same curve as in Post, for pictures drawn straight to the screen.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = lite ? 0.95 : 0.78; shineBright(!!this.post);
    this.renderer.shadowMap.enabled = !lite; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false; this.renderer.autoClear = false;
    this.scene.fog = this.fog;
    this.setMap(MAPS[0]);
    this.blob = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    this.flags = new Flags(this.scene, this.map); this.air = LITE ? null : new Air(this.scene); this.fx = new Fx(this.scene); this.fx.map = this.map;
    this.fill = new THREE.HemisphereLight('#eaf6ff', '#a08a68', lite ? 2.4 : 0.7); this.key = new THREE.DirectionalLight(this.sunColor, 3); if (!LITE) { this.flare = new THREE.PointLight('#ffb25c', 0, 3, 1.6); this.hands.add(this.flare); } this.hands.add(this.fill, this.key, this.handRoot); this.dress();
    this.resize(); addEventListener('resize', () => this.resize());
  }
  setMap(m: GameMap) {
    // Every match has its own copy of the map, which looks the same until something breaks.
    if (this.level && this.map.id === m.id) { this.map = this.fx.map = m; this.breakage(); return; }
    if (this.level) {
      this.scene.remove(this.level); this.props.dispose(); this.surfaces.dispose();
      this.level.traverse((o) => {
        const q = o as THREE.Mesh; if (q === this.props.mesh) return; q.geometry?.dispose();
        if (q.material) { const mat = q.material as THREE.MeshLambertMaterial; mat.map?.dispose(); mat.dispose(); }
        if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).dispose();
      });
    }
    const { group, fog, cover, sun, sky, details, houses, props, surfaces } = buildLevel(m); this.map = m; this.houses = houses; this.sight = LITE || TOUCH ? new Sight(m, Math.max(props.highest, ...houses.map((q) => q.box.max.y), ...details.map((q) => q.box.max.y))) : null; this.stale = true; this.props = props; this.surfaces = surfaces; this.sunLight = sun; this.sky = sky; this.details = details; this.shadowsAt(m.w, m.h, true); this.cover = cover; cover.sync(m); this.level = group; if (this.fx) { this.fx.map = m; this.fx.clean(); }
    this.boxes = m.ammoSpots.map(([x, z], i) => { const b = thing('ammo'); b.position.set(x, m.floorAt(x, z), z); b.rotation.y = i * 1.3; group.add(b); return b; }); this.scene.add(group);
    this.renderer.shadowMap.needsUpdate = true; this.cold = true; [this.fog.near, this.fog.far] = THEMES[m.id].haze; this.fog.color.set(fog); this.flags?.plant(m); this.dress();
  }
  /** Light of the map on everything that stands in it, and on the weapon in the player's hands. */
  private dress() {
    if (!this.key) return;
    const theme = THEMES[this.map.id]; aimSun(this.map.id); this.sunColor.set(theme.sun[2]); this.key.color.copy(this.sunColor); this.post?.tint(this.sunColor); this.air?.weather(theme.kind === 'snow', this.sunColor);
    if (LITE) return;
    const wear = (t: THREE.WebGLRenderTarget) => { this.env?.dispose(); this.env = t; this.scene.environment = this.hands.environment = t.texture; }, stage = this;
    this.unwatch?.(); const r = reflections(this.renderer, this.map.id, function (this: THREE.WebGLRenderTarget) { wear(this); void stage; }); this.unwatch = r.stop; wear(r.first); this.scene.environmentIntensity = 1.45; this.hands.environmentIntensity = 1.45;
  }
  private unwatch: (() => void) | null = null; private props!: Props; private surfaces!: Surfaces;
  /** Done when the pictures of the map have arrived. */
  get ready() { return this.surfaces.ready; }
  private sunLight!: THREE.DirectionalLight; private sky!: THREE.Mesh; private details: Part[] = []; private houses: Part[] = []; private sight: Sight | null = null; private stale = true;
  /** Keeps the shadows around a place. They are drawn again only after a longer way, in whole steps of the shadow map so that edges do not crawl. */
  private shadowsAt(x: number, z: number, now = false) {
    const l = this.sunLight, t = l.target.position; if (!now && Math.hypot(x - t.x, z - t.z) < 12) return;
    t.set(x, 0, z); l.position.copy(SUN).multiplyScalar(75).add(t); const c = l.shadow.camera, step = (c.right - c.left) / l.shadow.mapSize.x; l.updateMatrixWorld(); l.target.updateMatrixWorld();
    const view = new THREE.Matrix4().lookAt(l.position, t, new THREE.Vector3(0, 1, 0)), right = new THREE.Vector3().setFromMatrixColumn(view, 0), up = new THREE.Vector3().setFromMatrixColumn(view, 1), fix = new THREE.Vector3().addScaledVector(right, Math.round(t.dot(right) / step) * step - t.dot(right)).addScaledVector(up, Math.round(t.dot(up) / step) * step - t.dot(up));
    t.add(fix); l.position.add(fix); l.updateMatrixWorld(); l.target.updateMatrixWorld(); this.renderer.shadowMap.needsUpdate = true;
  }
  /** True when walls cover a figure and everything it holds, seen from the camera. */
  covered(x: number, y: number, z: number) {
    const p = this.cam.position, d = Math.hypot(x - p.x, z - p.z); if (d < 4) return false;
    const sx = (-(z - p.z) / d) * 1.1, sz = ((x - p.x) / d) * 1.1;
    return [0, 1, -1].every((k) => !this.map.canSee(p.x, p.y, p.z, x + sx * k, y + 2.2, z + sz * k));
  }
  /** Shadows, sky and small things follow the camera. */
  private follow() {
    const p = this.cam.position, reach = (LITE ? 26 : TOUCH ? 42 : 85) * (Math.tan(0.6) / Math.tan((this.cam.fov * Math.PI) / 360)); this.shadowsAt(p.x, p.z); this.sky.position.set(p.x, 0, p.z);
    // Hidden houses still throw shadows, so everything is there whenever the shadows are drawn.
    const all = !this.sight || (this.renderer.shadowMap.enabled && this.renderer.shadowMap.needsUpdate), s = all ? null : this.sight!, seen = (q: Part) => !s || s.sees(q.box.min.x, q.box.min.z, q.box.max.x, q.box.max.z, q.box.max.y), fresh = (s?.from(p.x, p.y, p.z) || this.stale) || all;
    this.stale = all; if (fresh) { this.props.look(s); for (const q of this.houses) q.show(seen(q)); }
    this.props.update(p.x, p.z, Math.tan(0.6) / Math.tan((this.cam.fov * Math.PI) / 360));
    for (const b of this.boxes) { const far = Math.hypot(b.position.x - p.x, b.position.z - p.z) > (LITE ? 6 : 12), g = modelOf('ammo', far); if (b.geometry !== g) b.geometry = g; }
    for (const q of this.details) q.show(Math.hypot(q.x - p.x, q.z - p.z) < reach + q.r && seen(q));
  }
  private cover!: Cover;
  /** Shows which crates and barrels still stand. */
  breakage() { if (!this.cover.sync(this.map)) return false; this.renderer.shadowMap.needsUpdate = true; return true; }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, LITE ? 1 : TOUCH ? 1.6 : 2) * this.ratio); this.renderer.setSize(w, h, false); const px = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post?.size(px.x, px.y);
    this.cam.aspect = this.handCam.aspect = w / h; this.handCam.fov = w < h ? 74 : 58; this.cam.updateProjectionMatrix(); this.handCam.updateProjectionMatrix();
  }
  /** Makes the picture simpler on phones that cannot hold a smooth frame rate: first a little less sharp, then without the effects, then less sharp again. */
  pace(dt: number) {
    if (++this.frames <= 0) return; if (dt > (this.half ? 1 / 26 : 1 / 48)) this.slow++; this.spent += dt;
    // A device that is far too slow shows few frames, so it is judged sooner and helped with a bigger step.
    if (this.frames < 90 && (this.spent < 2 || this.frames < 12)) return;
    const share = this.slow / this.frames, step = this.spent / this.frames > (this.half ? 1 / 20 : 1 / 28) ? 0.24 : 0.12; this.frames = this.slow = this.spent = 0; this.good = share < 0.04 ? this.good + 1 : 0;
    if (share > 0.35 && this.post && !this.post.lean && this.ratio < 0.8) {
      // Remembered, so the next visit starts at the right level.
      this.post.simplify(); settings.fancy = false; saveSettings(); this.ratio = 0.88; this.resize();
    } else if (share > 0.5 && this.ratio <= 0.5 && TOUCH && !LITE && !settings.lite) {
      // Nothing is left to leave out here. Simple graphics need a fresh page, so they start with the next match.
      settings.lite = true; saveSettings(); this.onTired();
    } else if (share > 0.35 && this.ratio > 0.5) { this.ratio = Math.max(0.5, this.ratio - step); this.tries++; this.resize(); }
    // Sharpen again after a long smooth stretch, for example once a hot phone has cooled down.
    else if (this.good > 12 * this.tries && this.ratio < 1) { this.ratio = Math.min(1, this.ratio + 0.12); this.good = 0; this.resize(); }
  }
  private good = 0; private tries = 1;
  /** The picture is meant to change only 30 times a second. */
  half = false;
  /** Called when this device turns out to be too slow for anything but simple graphics. */
  onTired = () => {};

  third(x: number, y: number, z: number, yaw: number, pitch: number, zoom: number, dt: number) {
    const back = this.rig.third(this.map, x, y, z, yaw, pitch, zoom, dt);
    this.cam.position.set(this.rig.x, this.rig.camY, this.rig.z); this.look(yaw, pitch, zoom, dt); return back;
  }
  /** Movement of the head in first person: steps, a lean into sideways runs, and a dip on landing. `side` is the speed to the right. */
  stepping(side: number, pace: number, ground: boolean, up: number, dt: number) {
    const e = ease(8, dt); this.tilt += (Math.max(-1, Math.min(1, side / 6)) * -0.014 - this.tilt) * e; this.stride += ((ground ? Math.min(1, pace / 6) : 0) - this.stride) * e; this.steps += dt * (6 + pace * 0.75);
    if (ground && this.falling < -3) this.dipV -= Math.min(2.2, -this.falling * 0.16); this.falling = ground ? 0 : up;
    this.dipV += (-190 * this.dip - 21 * this.dipV) * Math.min(dt, 0.03); this.dip += this.dipV * Math.min(dt, 0.03);
  }
  /** How far along a vault is, 0 to 1, how much of it shows, and the top of the fence. Null when nobody whose eyes are used vaults. */
  vaulting(v: { k: number; on: number; rail: THREE.Vector3 } | null, dt: number) { this.vault = v; this.vaultLean += ((v ? Math.sin(Math.PI * v.k) * v.on : 0) - this.vaultLean) * ease(22, dt); }
  private vault: { k: number; on: number; rail: THREE.Vector3 } | null = null; private vaultLean = 0;
  private roll = 0; private tilt = 0; private stride = 0; private steps = 0; private falling = 0; private dip = 0; private dipV = 0;
  first(x: number, y: number, z: number, yaw: number, pitch: number, zoom: number, dt: number) { const c = (this.stride * 0.016) / zoom; this.cam.position.set(x + Math.cos(yaw) * Math.cos(this.steps) * c * 0.6, this.rig.height(y, dt) + EYE - this.rig.drop + (Math.sin(this.steps) ** 2 - 0.5) * c + this.dip - 0.24 * this.vaultLean, z - Math.sin(yaw) * Math.cos(this.steps) * c * 0.6); this.roll = this.tilt / zoom + 0.13 * this.vaultLean; this.look(yaw, pitch, zoom, dt); }
  private look(yaw: number, pitch: number, zoom: number, dt: number) {
    // Shake is a smooth wobble rather than a random jump every frame.
    const j = Math.min(1.5, this.shake) ** 2 * 0.016, t = this.time;
    this.cam.rotation.set(pitch + (Math.sin(t * 41) + Math.sin(t * 27.3)) * j * 0.5, yaw + (Math.sin(t * 35.7 + 1) + Math.sin(t * 23.1)) * j * 0.5, this.roll + (Math.sin(t * 31.3 + 2) + Math.sin(t * 19.7)) * j * 0.4, 'YXZ'); this.roll = 0;
    const base = (this.cam.aspect < 1 ? 82 : 66) + 6 * this.rush, f = (2 * Math.atan(Math.tan((base * Math.PI) / 360) / zoom) * 180) / Math.PI;
    const n = this.cam.fov + (f - this.cam.fov) * ease(16, dt); if (Math.abs(n - this.cam.fov) > 0.01) { this.cam.fov = n; this.cam.updateProjectionMatrix(); }
  }
  /** Close view of one figure, beside or above the wardrobe panel. */
  mirror() {
    const land = this.cam.aspect > 1; this.cam.fov = land ? 38 : 44; this.cam.position.set(STAND.x, 1.5, STAND.z + (land ? 4.6 : 6.2)); this.cam.updateProjectionMatrix();
    this.cam.lookAt(STAND.x - (land ? 1.1 : 0), land ? 1.05 : 0.1, STAND.z);
  }
  orbit(t: number) {
    const a = Math.sin(t * 0.12) * 0.12, land = this.cam.aspect > 1;
    this.cam.position.set(STAND.x - 0.6 + Math.sin(a) * 5, 1.35, STAND.z + 4.2); this.cam.fov = land ? 46 : 62; this.cam.updateProjectionMatrix();
    this.cam.lookAt(STAND.x - (land ? 0.3 : 0.7), land ? 1.2 : 0.9, STAND.z - 1);
  }

  /** The weapon and both arms as their owner sees them. */
  handsUpdate(role: Role, look: Look, gear: Gear, weapon: number, skin: number, dt: number, motion: Motion, reload: number, ammo: number, zoom: number) {
    const key = `${role},${weapon},${skin},${look[3]},${gear[2]}`;
    // Another weapon: the old one goes down first.
    const other = !this.handKey.startsWith(`${role},${weapon},`), gone = other && this.handGun && this.handWeapon >= 0;
    if (!other) this.lowered = Math.max(0, this.lowered - dt / 0.11);
    if (gone && this.lowered < 1) { this.lowered = Math.min(1, this.lowered + dt / 0.11); reload = 0; ammo = this.handAmmo; if (zoom > 1) zoom = 1; }
    else if (key !== this.handKey) {
      if (other) this.drawn = 0; this.lowered = 0; this.looked = 9; this.handWeapon = weapon;
      this.handKey = key; this.handRoot.clear(); this.handGun?.dispose(); if (this.arms) { this.hands.remove(this.arms.root); this.arms.dispose(); }
      const g = this.handGun = new Gun(WEAPONS[weapon].id, skin); this.handRoot.add(g.mesh); this.arms = makeArms(role, look, gear); this.hands.add(this.arms.root);
      g.onShell = (kind) => this.fx.shell(kind, this.handWorld(g.port), new THREE.Vector3(1, 0.1, 0).applyQuaternion(this.cam.quaternion));
      g.onDrop = (clip) => { const m = new THREE.Matrix4().multiplyMatrices(this.cam.matrixWorld, g.mesh.matrixWorld); clip.applyMatrix4(m); clip.userData.size = 1; const s = this.cam.rotation.y; this.fx.drop(clip, -Math.cos(s) * 0.9, -2.2, Math.sin(s) * 0.9, LITTER); };
    }
    this.handAmmo = ammo;
    const g = this.handGun!, arms = this.arms!, narrow = this.cam.aspect < 1, r = g.update(dt, ammo, reload);
    const v = this.sway; v.update(motion, dt); this.breath += dt; this.drawn = Math.min(1, this.drawn + dt / 0.3); const kick = v.kick.v, twist = v.twist.v * this.side, away = Math.max(1 - ramp(this.drawn, 0, 1), this.lowered ** 2), blow = g.swing, way = g.blow, home: P3 = [-0.3, -0.5, -0.2];
    // Turning the weapon over stops as soon as it is needed.
    this.looked += dt; if (this.looked < LOOK_OVER - 0.3 && (reload > 0 || zoom > 1 || this.free < 1 || this.rush > 0.6)) this.looked = LOOK_OVER - 0.3; const over = lookOver(this.looked);
    this.free = Math.min(1, this.free + dt / (this.casting ? SHOW : THROW)); const act = this.free < 1 ? (this.casting ? showAt : tossAt)(this.free, home) : null, off = act?.on ?? 0, run = Math.min(1.3, this.rush);
    this.aimed += ((zoom > 1 && reload <= 0 ? 1 : 0) - this.aimed) * ease(13, dt);
    // Reloading brings the hands to the middle of the view. Aiming lines the sights up just below the crosshair.
    const a = this.aimed, busy = r.tilt; g.through = a > 0.6;
    const calm = 1 - a * 0.8, tall = g.def.exit[1] > 0 ? 1 : 0, base: P3 = [(narrow ? 0.115 : 0.185) * (1 - a), -0.19 * (1 - a) - (g.def.sight + 0.004) * a - tall * (0.045 + 0.15 * busy), -0.43 + 0.11 * a];
    const hit = g.def.melee ? blow : 0, step = 0.011 * calm * (1 + 1.6 * run);
    this.handRoot.position.set(base[0] + v.stepX * step + v.turn * 0.045 * calm - hit * way.side * (narrow ? 0.12 : 0.26) - busy * (narrow ? 0.05 : 0.12) + twist * 0.012 * calm + off * 0.05 - over.up * (narrow ? 0.02 : 0.13),
      base[1] + busy * 0.035 + r.tap * 0.03 + v.stepY * 0.014 * calm * (1 + 0.7 * run) - v.tilt * 0.03 * calm - v.lift * 0.0045 * calm - away * 0.34 + hit * (0.13 - way.down * 0.06) - run * 0.05 - off * 0.05 + over.up * 0.07 + Math.sin(this.breath * 1.9) * 0.003 * (1 - a * 0.6),
      base[2] + kick * (0.07 - 0.03 * a) - busy * 0.04 - hit * way.push + run * 0.03);
    this.handRoot.rotation.set(kick * 0.13 * (1 - a * 0.6) - v.tilt * 0.05 * calm - away * 0.7 - hit * way.down * 0.72 + busy * (0.28 - 0.2 * tall) - r.tap * 0.08 - run * 0.1 + over.up * 0.12,
      0.05 * (1 - a) - v.turn * 0.06 * calm + busy * 0.42 + run * 0.46 + twist * 0.05 * (1 - a * 0.7) + hit * way.side * 0.75 + over.yaw, busy * -0.42 + v.turn * 0.07 * calm + hit * way.roll - twist * 0.09 * (1 - a * 0.6) + run * 0.14 + v.stepX * 0.05 * run - off * 0.12 + over.roll); this.handRoot.updateMatrix();
    // Over a fence the weapon goes up to the right shoulder, out of the way of the free hand.
    const vk = this.vault?.k ?? 0, von = (this.vault?.on ?? 0) * ramp(vk, 0, 0.18) * (1 - ramp(vk, 0.72, 1)); if (von > 0) { this.handRoot.position.add(new THREE.Vector3(0.07 * von, -0.07 * von, 0.05 * von)); this.handRoot.rotation.x += 0.5 * von; this.handRoot.rotation.z -= 0.35 * von; this.handRoot.updateMatrix(); }
    const M = this.handRoot.matrix, turn = new THREE.Quaternion().setFromRotationMatrix(M), press = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, 0, 0));
    const right = new THREE.Vector3(0, -0.062, 0.03).applyMatrix4(M), qr = turn.clone(), left = new THREE.Vector3(...r.hand).applyMatrix4(M), ql = turn.clone();
    // The left hand leaves a two-handed weapon to throw or to show something. Only then is it seen without one.
    if (act) { left.lerp(new THREE.Vector3(...act.hand), off); ql.slerp(this.casting ? new THREE.Quaternion() : press, off * 0.8); }
    if (von > 0) { const grip = path(vk, [[0, home], [0.24, [-0.2, -0.17, -0.62]], [0.52, [-0.24, -0.21, -0.46]], [0.8, [-0.32, -0.45, -0.15]], [1, home]]); left.lerp(new THREE.Vector3(...grip), von); ql.slerp(press, von); }
    this.item.visible = !!act?.held; if (act?.held) { this.item.scale.setScalar(this.casting ? 1 : this.small); this.item.position.set(act.hand[0], act.hand[1] + 0.045, act.hand[2] - 0.02); this.item.rotation.set(this.casting ? -0.25 : this.free * 5, this.casting ? 0.3 : 0, 0); }
    arms.place(1, [0.36 - a * 0.16, -0.5, -0.12], right, qr, [0.8, -1, 0.3]); arms.place(-1, [-0.12 * (1 - a), -0.52, -0.3], left, ql, [-0.8, -1, 0.1]);
  }
  private breath = 0; private cold = true; private coldHands = true;
  /** Prepares everything that is in the scene by now before it is first drawn, and gives the speed check a fresh start. */
  warm() { this.cold = this.coldHands = true; this.frames = -60; this.slow = this.spent = 0; }
 
  /** The weapon that is still being put away, its ammunition, and how far down it is. */
  private handWeapon = -1; private handAmmo = 1; private lowered = 0; private side = 1; private looked = 9;
  /** What the left hand throws or shows, and how far along that is. */
  private item = new THREE.Mesh(); private free = 1; private casting = false; private small = 1;
  private take(m: THREE.Mesh, show: boolean) { this.item.geometry = m.geometry; this.item.material = m.material; this.casting = show; this.free = 0; if (!this.item.parent) this.hands.add(this.item); }
  handsToss(kind: number) { this.take(nade(kind), false); this.small = 0.5; }
  private shown = new Map<number, THREE.Mesh>();
  /** The gesture that goes with a skill. */
  handsCast(k: number) { if (k < 1 || k > 3) { this.sway.kick.shot(0.7); return; } let g = this.shown.get(k); if (!g) this.shown.set(k, (g = castThing(k))); this.take(g, k === 3); this.small = 1; }
  /** Turns the weapon over to look at it. */
  handsLook() { if (this.looked > LOOK_OVER) this.looked = 0; }
  /** Other hands from here on: nothing of the last ones is put away first. */
  handsCut() { this.handWeapon = -1; this.handKey = ''; this.lowered = 0; this.free = 1; }
  handsFire(size: number) { this.looked = Math.max(this.looked, LOOK_OVER - 0.2); this.side = Math.random() * 2 - 1; if (!this.handGun?.def.melee) { this.sway.kick.shot(size); this.sway.twist.shot(size); } this.handGun?.fire(); if (this.flare && this.handGun && !this.handGun.def.melee) { this.flare.intensity = 2.2; this.flare.position.set(0, 0.09, this.handGun.muzzle * 0.8).applyMatrix4(this.handRoot.matrix); } }
  /** A point on the first-person weapon, in the world. */
  private handWorld(p: P3) { return new THREE.Vector3(...p).applyMatrix4(this.handRoot.matrixWorld).applyQuaternion(this.cam.quaternion).add(this.cam.position); }
  handMuzzleWorld() { return this.handWorld([0, this.handGun?.def.bore ?? 0.06, this.handGun?.muzzle ?? -0.5]); }

  items(boxes: number[], crates: number[][], jars: number[][], points: number[][], dt: number) {
    this.time += dt;
    // Weak devices leave out what is too small to see from afar. The map shows it anyway.
    const c = this.cam.position; this.boxes.forEach((b, i) => { b.visible = boxes[i] !== 0 && !(LITE && Math.hypot(b.position.x - c.x, b.position.z - c.z) > 48) && (!this.sight || this.sight.sees(b.position.x - 1, b.position.z - 1, b.position.x + 1, b.position.z + 1, b.position.y + 1.2)); });
    const sync = <T extends THREE.Object3D>(map: Map<number, T>, ids: Set<number>) => { for (const [id, m] of map) if (!ids.has(id)) { this.scene.remove(m); map.delete(id); } };
    sync(this.crates, new Set(crates.map((c) => c[0]))); sync(this.jars, new Set(jars.map((c) => c[0])));
    for (const [id, x, z, y] of crates) {
      let g = this.crates.get(id);
      if (!g) { g = new THREE.Group(); g.add(thing('supply')); const chute = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 6, 0, 6.29, 0, 1.4), new THREE.MeshLambertMaterial({ color: '#5d6246', side: THREE.DoubleSide })); chute.position.y = 1.55; g.add(chute); this.crates.set(id, g); this.scene.add(g); }
      g.children[1].visible = y > 0; g.position.set(x, this.map.floorAt(x, z) + (y > 0 ? y : 0.1 + Math.sin(this.time * 2.5 + id) * 0.08), z); g.rotation.y = this.time * 0.9 + id;
    }
    for (const [id, x, y, z, kind] of jars) { let m = this.jars.get(id); if (!m) { m = nade(kind ?? 0); this.jars.set(id, m); this.scene.add(m); m.position.set(x, y, z); } m.position.lerp(new THREE.Vector3(x, y, z), ease(30, dt)); m.rotation.x += dt * 9; m.rotation.z += dt * 5; }
    this.flags.update(points, dt, this.cam.position);
  }

  private burned = 0; private spark = new THREE.Vector3(); private zones = new Map<number, THREE.Group>();
  /** Smoke and burning floor: id, kind, x, y, z, radius, seconds left. */
  patches(list: number[][], total: number[]) {
    const step = Math.min(0.1, this.time - this.burned); this.burned = roll.value = this.time;
    for (const [id, g] of this.zones) if (!list.some((z) => z[0] === id)) { this.scene.remove(g); this.zones.delete(id); }
    for (const [id, kind, x, y, z, r, left] of list) {
      if (kind > 1) continue;
      let g = this.zones.get(id);
      if (!g) {
        g = new THREE.Group(); g.position.set(x, y, z);
        if (kind === 0) for (let n = 0; n < 17; n++) { const a = n * 2.4, q = n ? Math.sqrt(n / 17) : 0, m = new THREE.Mesh(PUFF, SMOKE[n % 2]); m.position.set(Math.cos(a) * r * 0.66 * q, (n % 3) * 0.85 - 0.55, Math.sin(a) * r * 0.66 * q); m.userData.s = r * (0.44 + (n % 4) * 0.045); g.add(m); }
        else { const p = new THREE.Mesh(POOL, SCORCH); p.scale.setScalar(r); p.position.y = 0.035; g.add(p); if (LITE) for (let n = 0; n < 22; n++) { const a = n * 2.4, q = Math.sqrt((n + 0.5) / 22) * r * 0.88, m = new THREE.Mesh(FLAME, FIRE[n % 3]); m.position.set(Math.cos(a) * q, 0, Math.sin(a) * q); m.userData.s = 0.7 + (n % 5) * 0.16; g.add(m); } }
        this.zones.set(id, g); this.scene.add(g);
      }
      if (kind === 1 && !LITE && left > 0.5) for (let n = step * 130; n > Math.random(); n--) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r * 0.85, hot = Math.random() < 0.8; this.fx.puff(x + Math.cos(a) * q, y + (hot ? 0.12 : 0.7), z + Math.sin(a) * q, 0, 0.6, 0, hot ? 0.42 + Math.random() * 0.3 : 0.5, hot ? 0.75 : 1.7, '#2e2825', hot ? 1 : 0, hot ? 0.9 : 0.3, hot ? 0.35 : 1, hot ? 3.4 : 1.6); if (Math.random() < 0.05) this.fx.glint(this.spark.set(x, y + 0.8, z), 16 + Math.random() * 10, 0.16); if (Math.random() < 0.05) this.fx.spray(x + Math.cos(a) * q, y + 0.3, z + Math.sin(a) * q, 0, 1, 0, 1, 3); }
      // The solid core hides what is behind. Soft puffs around it make it look like smoke.
      if (kind === 0 && !LITE && left > 1) for (let n = step * (TOUCH ? 40 : 80) * (total[0] - left < 1 ? 2.4 : 1); n > Math.random(); n--) { const a = Math.random() * 6.28, h = Math.random(), q = r * (1.13 - 0.5 * h * h) * Math.min(1, 0.3 + (total[0] - left) * 1.2); this.fx.puff(x + Math.cos(a) * q, y + 0.25 + h * 2.7 * Math.min(1, 0.3 + (total[0] - left) * 1.2), z + Math.sin(a) * q, Math.cos(a + 1) * 0.5, 0.35, Math.sin(a + 1) * 0.5, r * 0.34, 1.9, '#a3a6a5', 0, 0.95, 0.45); }
      const age = total[kind] - left, open = Math.min(1, age / (kind ? 0.35 : 0.7)) * Math.min(1, left / 0.8), k = open * (2 - open), t = this.time;
      g.children.forEach((c, n) => {
        const s = c.userData.s as number | undefined; if (s === undefined) { c.scale.setScalar(r * k); return; }
        if (kind === 0) c.scale.setScalar(Math.max(0.01, s * k * (1 + Math.sin(t * 1.1 + n * 1.7) * 0.05))); else { const h = Math.max(0.01, s * k * (0.75 + 0.35 * Math.sin(t * 11 + n * 2.1))); c.scale.set(k * 0.9 + 0.01, h, k * 0.9 + 0.01); c.rotation.z = Math.sin(t * 7 + n) * 0.14; }
      });
    }
  }

  private arc: THREE.InstancedMesh | null = null; private spot: THREE.Mesh | null = null;
  /** Dots along the way a grenade would fly, with a ring where it ends up. Null hides them. */
  aimArc(from: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null, fuse: number, lands: boolean) {
    if (!this.arc) {
      if (!from) return;
      const mat = new THREE.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.9, fog: false });
      this.arc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), mat, 48); this.arc.frustumCulled = false; this.spot = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 28).rotateX(Math.PI / 2), mat); this.scene.add(this.arc, this.spot);
    }
    this.arc.visible = this.spot!.visible = !!from; if (!from) return;
    const j = { ...from }, m = new THREE.Matrix4(), dt = TICK; let n = 0;
    for (let t = 0; t < fuse; t += dt) { const h = fly(this.map, j, NADE_GRAVITY, dt); if (n < 48) this.arc.setMatrixAt(n++, m.makeTranslation(j.x, j.y, j.z)); if (lands && h?.ny) break; }
    this.arc.count = n; this.arc.instanceMatrix.needsUpdate = true; this.spot!.position.set(j.x, Math.max(this.map.floorAt(j.x, j.z) + 0.05, j.y), j.z);
  }

  render(withHands: boolean, dt: number) {
    this.shake = Math.max(0, this.shake - dt * 3); this.fx.update(dt);
    paintTime(this.time);
    this.air?.update(this.cam.position, dt, this.renderer.getPixelRatio()); if (this.flare) this.flare.intensity *= Math.exp(-dt * 38); if (withHands) this.lightHands(dt);
    const p = this.post; this.renderer.setRenderTarget(p?.target ?? null);
    // Everything hidden so far, such as flashes and bullet marks, is prepared up front. Otherwise the first shot would stall.
    // Shaders depend on where the picture goes, so this comes after choosing the target. The hands follow when they first show.
    if (this.cold) { this.cold = false; this.renderer.compile(this.scene, this.cam); }
    if (this.coldHands && withHands) { this.coldHands = false; this.renderer.compile(this.hands, this.handCam); }
    this.follow(); this.renderer.clear(); this.renderer.render(this.scene, this.cam);
    if (withHands) { this.renderer.clearDepth(); this.renderer.render(this.hands, this.handCam); }
    if (!p) return;
    const v = this.sun.copy(SUN).multiplyScalar(200).add(this.cam.position).project(this.cam), ahead = v.z < 1 && this.fog.far > 100;
    p.finish(ahead ? this.sunAt.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5) : null, this.hurt, this.grey, this.time);
  }
  /** Draws something else instead of the map, with the same finish. */
  show(scene: THREE.Scene, cam: THREE.Camera, dt: number) {
    this.time += dt; paintTime(this.time); const p = this.post; this.renderer.setRenderTarget(p?.target ?? null); this.renderer.clear(); this.renderer.render(scene, cam); p?.finish(null, 0, 0, this.time);
  }
  /** The weapon in view is drawn in the space of the camera, so sun and sky turn around it. Under a roof or behind a wall it loses the sun. */
  private lightHands(dt: number) {
    const c = this.cam.position, q = this.spin.copy(this.cam.quaternion).invert(); this.key.position.copy(SUN).applyQuaternion(q); this.fill.position.set(0, 1, 0).applyQuaternion(q); this.hands.environmentRotation.setFromQuaternion(q);
    const open = !this.map.raycast(c.x, c.y, c.z, SUN.x, SUN.y, SUN.z, 60); this.lit += ((open ? 1 : 0) - this.lit) * ease(9, dt); this.key.intensity = (LITE ? 0.8 : 0.35) + 2.7 * this.lit;
  }
}

/** Small pictures for cards, inventory and shop. Made on demand and kept. */
/** Light as it was drawn, turned into a picture with see-through edges. The last row comes first. */
function develop(raw: Uint16Array, out: Uint8ClampedArray, W: number, H: number) {
  const f = THREE.DataUtils.fromHalfFloat, film = (v: number) => { const c = v * 0.78, q = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return 255 * Math.min(1, Math.max(0, q)) ** (1 / 2.2); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4, a = Math.min(1, f(raw[i + 3])); if (a <= 0) continue;
    for (let k = 0; k < 3; k++) out[o + k] = film(f(raw[i + k]) / a); out[o + 3] = a * 255;
  }
}

/** Pictures of weapons and clothes for the menus. */
export class Thumbs {
  private to: THREE.WebGLRenderTarget | null = null; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 2, 0.1, 20); private done = new Map<string, string>();
  /** The stage's renderer, because the surfaces are kept on the graphics card only. */
  constructor(private r: THREE.WebGLRenderer) {
    this.scene.add(new THREE.HemisphereLight('#fff', '#c9a87a', LITE ? 2.6 : 0.9)); const l = new THREE.DirectionalLight('#fff', LITE ? 2.4 : 3); l.position.set(2, 3, 1); this.scene.add(l);
  }
  /** What the models reflect. There once the first picture was made. */
  get sky() { return this.scene.environment; }
  private shoot(key: string, make: () => THREE.Object3D, frame: (box: THREE.Box3) => void, mine = false) {
    const have = this.done.get(key); if (have) return have;
    const r = this.r, W = 280, H = 140;
    if (!this.to) { this.to = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); if (!LITE && !this.scene.environment) { const q = reflections(r, 'peak', () => {}); q.stop(); this.scene.environment = q.first.texture; } }
    const o = make(), was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), raw = new Uint16Array(W * H * 4); this.scene.add(o); o.updateMatrixWorld(true); frame(new THREE.Box3().setFromObject(o));
    r.setRenderTarget(this.to); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam); r.readRenderTargetPixels(this.to, 0, 0, W, H, raw); r.setRenderTarget(was); r.setClearColor(color, alpha); this.scene.remove(o);
    // Figures and heads are made for one picture. Weapons and other things share their shapes with the match.
    if (mine) o.traverse((q) => { if (q instanceof THREE.Mesh) q.geometry.dispose(); if (q instanceof THREE.SkinnedMesh) q.skeleton.dispose(); });
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, pic = g.createImageData(W, H); develop(raw, pic.data, W, H); g.putImageData(pic, 0, 0);
    const url = cv.toDataURL('image/png'); this.done.set(key, url); return url;
  }
  /** `skin` as in Gun. */
  gun(weapon: number, skin = 0) {
    return this.shoot(`g${weapon},${skin}`, () => new Gun(WEAPONS[weapon].id, skin).mesh, (b) => {
      const m = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), d = Math.max(z.z * 1.28, z.y * 2.6) + 0.12;
      this.cam.position.set(m.x + d * 0.98, m.y + d * 0.25, m.z - d * 0.3); this.cam.lookAt(m);
    });
  }
  item(q: Item) {
    if (q.kind === 'gun') return this.gun(q.gun, ITEMS.indexOf(q) + 1);
    return this.shoot(q.id, () => {
      const look: Look = [1, q.kind === 'hat' ? q.model! : 7, q.kind === 'face' ? q.model! : 6, 0], side: Role = q.case === 1 ? 0 : 1; if (q.kind !== 'suit') return headMesh(side, look);
      const p = makeFighter(side, look, [0, 0, ITEMS.indexOf(q) + 1]);
      return p.root;
    }, () => {
      const [y, d] = q.kind === 'suit' ? [1.12, 3.3] : q.kind === 'hat' ? [0.09, 1.05] : [0.03, 0.8];
      this.cam.position.set(d * 0.42, y + d * 0.12, -d * 0.9); this.cam.lookAt(0, y, 0);
    }, true);
  }
  /** Somebody's head, for badges. */
  face(look: Look, role: Role) {
    return this.shoot(`f${role}${look}`, () => headMesh(role, look), () => { this.cam.position.set(0.30, 0.10, -0.86); this.cam.lookAt(0, 0.045, -0.02); }, true);
  }
  box(c: number) { return this.shoot(`c${c}`, () => thing('case', CASES[c].colors), () => { this.cam.position.set(1.7, 1.55, -2.75); this.cam.lookAt(0, 0.42, 0); }); }
  nade(kind: number) { return this.shoot(`n${kind}`, () => nade(kind), () => { this.cam.position.set(0.92, 0.4, -0.66); this.cam.lookAt(0, 0.03, 0); }); }
  sentry() { return this.shoot('sentry', sentryModel, () => { this.cam.position.set(1.9, 1.3, -2.5); this.cam.lookAt(0, 0.44, -0.08); }); }
  /** Gives the graphics memory back before a match. Finished pictures stay. */
  rest() { this.to?.dispose(); this.to = null; }
}
