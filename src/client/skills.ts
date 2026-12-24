// What the skills of the classes look like in the world: sentry guns, healing zones, shields and the recon pulse.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SQUAD_SIZE, SCAN_RANGE, SENTRY, SKILLS, ENGINEER, MEDIC } from '../sim/config.ts';
import { FLAG, type FighterRow, type Snap } from '../sim/protocol.ts';
import { angDiff } from '../sim/world.ts';
import { ramp } from './anim.ts';
import type { Fx } from './fx.ts';
import { lamp as shine } from './look.ts';
import { thing } from './models.ts';

const H = Math.PI / 2, OWN = '#6fe08a', FOE = '#ff4a2e', BLUE = '#7fd0ff';

/** A light on the head that tells whose sentry it is. */
const lampShape = () => mergeGeometries([new THREE.SphereGeometry(0.022, 12, 8).translate(0, 0.175, 0.06), new THREE.BoxGeometry(0.1, 0.014, 0.004).translate(0, 0.118, -0.117)]);

interface Post { g: THREE.Group; head: THREE.Group; guns: THREE.Mesh; yaw: number; age: number; kick: number; hp: number; smoke: number }
interface Pulse { g: THREE.Group; t: number; ring: THREE.MeshBasicMaterial; wall: THREE.MeshBasicMaterial }

const SHIELD_V = /* glsl */ `varying vec3 vN, vE, vP; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`;
/** Bright towards the outline, with a pattern of plates that a wave of light runs over. */
const SHIELD_F = /* glsl */ `varying vec3 vN, vE, vP; uniform float t, k; uniform vec3 c;
float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.) * .5; p = abs(mod(p, 1.) - .5); return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.); }
void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.2), a = atan(vP.z, vP.x) * 2.55; float h = smoothstep(.16, .02, hex(vec2(a, vP.y * 3.2))); float w = smoothstep(.35, 0., abs(fract(t * .7) * 3.4 - 1.2 - vP.y));
  gl_FragColor = vec4(c + f * .35, (f * .75 + h * (.1 + .5 * w) + .035) * k); }`;

export class Gadgets {
  private posts = new Map<number, Post>(); private zones = new Map<number, THREE.Group>(); private shells: (THREE.Mesh | null)[] = Array(SQUAD_SIZE * 2).fill(null); private strong = Array(SQUAD_SIZE * 2).fill(0); private pulses: Pulse[] = [];
  private lamp = lampShape(); private lit = [OWN, FOE].map((color) => shine(new THREE.MeshBasicMaterial({ color }), 2.6)); private t = 0;
  private shape = new THREE.SphereGeometry(1, 28, 20).scale(0.72, 1.08, 0.72);
  private disc = new THREE.CircleGeometry(1, 40).rotateX(-H); private edge = new THREE.RingGeometry(0.93, 1, 48).rotateX(-H); private cross: THREE.BufferGeometry;
  private mats = [OWN, FOE].map((color) => ({ disc: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), edge: shine(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 2), cross: shine(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }), 2) }));

  constructor(private scene: THREE.Scene, private fx: Fx) {
    this.cross = mergeGeometries([new THREE.BoxGeometry(0.035, 0.12, 0.012), new THREE.BoxGeometry(0.12, 0.035, 0.012)]);
    for (let i = 0; i < 2; i++) {
      const mat = (opacity: number) => new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), ring = mat(0.8), wall = mat(0.25), g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 72).rotateX(-H), ring), new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), wall)); g.visible = false; scene.add(g); this.pulses.push({ g, t: 9, ring, wall });
    }
    // One shield up front, so that its shader is ready before a match.
    this.shield(0).visible = false;
  }
  private shield(i: number) {
    const m = this.shells[i] ??= new THREE.Mesh(this.shape, new THREE.ShaderMaterial({ vertexShader: SHIELD_V, fragmentShader: SHIELD_F, uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color(BLUE) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    if (!m.parent) this.scene.add(m); return m;
  }

  /** Wave of light that runs out over the ground. */
  pulse(x: number, y: number, z: number, own: boolean) { const p = this.pulses.find((q) => q.t > 1) ?? this.pulses[0]; p.t = 0; p.g.position.set(x, y + 0.1, z); p.g.visible = true; p.ring.color.set(own ? BLUE : FOE); p.wall.color.copy(p.ring.color); }
  /** A sentry gun fired. Returns the muzzle. */
  fired(id: number) { const p = this.posts.get(id); if (!p) return null; p.kick = 1; p.head.updateWorldMatrix(true, false); return new THREE.Vector3((this.t * 7) % 2 < 1 ? 0.042 : -0.042, 0.05, -0.52).applyMatrix4(p.head.matrixWorld); }

  /** The player's `own` shield is fainter, so that it does not cover the view. `hidden` is somebody whose shield is not drawn, because the camera is inside it. */
  update(s: Snap, rows: FighterRow[], dt: number, squad: number, own: number, hidden: number) {
    this.t += dt; const seen = new Set(s.tu.map((q) => q[0]));
    for (const [id, p] of this.posts) if (!seen.has(id)) { this.scene.remove(p.g); this.posts.delete(id); }
    for (const [id, by, x, y, z, yaw, hp] of s.tu) {
      let p = this.posts.get(id); const own = (by < SQUAD_SIZE ? 0 : 1) === squad;
      if (!p) { const g = new THREE.Group(), h = new THREE.Group(), gun = thing('sentryguns'); h.position.y = SENTRY.eye - 0.05; h.add(thing('sentryhead'), gun, new THREE.Mesh(this.lamp, this.lit[own ? 0 : 1])); g.add(thing('sentrylegs'), h); g.traverse((o) => { o.castShadow = true; }); g.position.set(x, y, z); this.scene.add(g); p = { g, head: h, guns: gun, yaw, age: 0, kick: 0, hp, smoke: 0 }; this.posts.set(id, p); }
      // Unfolds from the ground: the legs first, then the head.
      p.age += dt; p.kick *= Math.exp(-dt * 16); p.yaw += angDiff(yaw, p.yaw) * (1 - Math.exp(-dt * 14)); p.hp = hp; const up = ramp(p.age, 0, 0.28), out = ramp(p.age, 0.22, 0.6);
      p.g.scale.set(0.5 + 0.5 * up, 0.15 + 0.85 * up, 0.5 + 0.5 * up); p.head.scale.setScalar(0.25 + 0.75 * out); p.head.rotation.set(0.7 * (1 - out) + p.kick * 0.03, p.yaw + (1 - out) * 3 + Math.sin(this.t * 1.3 + id) * 0.02, 0); p.guns.position.z = 0.24 * (1 - out) + p.kick * 0.05;
      if (hp < SENTRY.hp * 0.45 && (p.smoke -= dt) < 0) { p.smoke = 0.16; this.fx.puff(x, y + 0.95, z, 0.1, 0.9, 0.1, 0.12, 0.8, hp < SENTRY.hp * 0.2 ? '#3a3431' : '#8a8580'); }
    }
    this.heal(s, squad); this.jets(rows, dt, hidden);
    rows.forEach((r, i) => {
      const veil = (r[8] & FLAG.cloak) !== 0, on = ((r[8] & FLAG.guard) !== 0 || veil) && (r[8] & FLAG.alive) !== 0; this.strong[i] += ((on ? 1 : 0) - this.strong[i]) * (1 - Math.exp(-dt * (on ? 12 : 7))); const k = this.strong[i];
      if (k < 0.02 || i === hidden) { if (this.shells[i]) this.shells[i]!.visible = false; return; }
      const m = this.shield(i), u = (m.material as THREE.ShaderMaterial).uniforms; m.visible = true; m.position.set(r[1], r[2] + 0.98, r[3]); m.scale.setScalar(0.8 + 0.2 * k); u.t.value = this.t; // A cloaked enemy is no more than a shimmer in the air.
      const ours = (i < SQUAD_SIZE ? 0 : 1) === squad; u.k.value = k * (i === own ? 0.4 : 1) * (veil ? (ours ? 0.45 : 0.1) : 1); u.c.value.set(veil ? '#cfe6e0' : ours ? BLUE : '#ff9a5c');
    });
    for (const p of this.pulses) { if (p.t > 1) { p.g.visible = false; continue; } p.t += dt / 0.95; const k = Math.min(1, p.t), r = SCAN_RANGE * (1 - (1 - k) ** 2); p.g.scale.set(Math.max(0.1, r), 2.6 * (1 - k * 0.5), Math.max(0.1, r)); p.ring.opacity = 0.85 * (1 - k); p.wall.opacity = 0.2 * (1 - k); }
  }

  private puffT = 0;
  /** Flames under everybody who flies. */
  private jets(rows: FighterRow[], dt: number, hidden: number) {
    if ((this.puffT -= dt) > 0) return; this.puffT = 0.05;
    for (const r of rows) if (r[8] & FLAG.lift && r[8] & FLAG.alive && r[0] !== hidden) { const s = Math.sin(r[4]), c = Math.cos(r[4]); for (const k of [-0.15, 0.15]) this.fx.puff(r[1] + s * 0.3 + c * k, r[2] + 0.95, r[3] + c * 0.3 - s * k, 0, -3.5, 0, 0.09, 0.28, '#ffb04a', 1); }
  }

  /** Healing zones: a circle on the ground, a medical kit in the middle and crosses that rise. */
  private heal(s: Snap, squad: number) {
    const list = s.z.filter((z) => z[1] === 2);
    for (const [id, g] of this.zones) if (!list.some((z) => z[0] === id)) { this.scene.remove(g); this.zones.delete(id); }
    for (const [id, , x, y, z, r, left, by] of list) {
      let g = this.zones.get(id);
      if (!g) { const m = this.mats[(by < SQUAD_SIZE ? 0 : 1) === squad ? 0 : 1]; g = new THREE.Group(); g.position.set(x, y + 0.03, z); g.add(new THREE.Mesh(this.disc, m.disc), new THREE.Mesh(this.edge, m.edge), new THREE.Mesh(this.edge, m.edge), thing('medkit')); for (let n = 0; n < 9; n++) g.add(new THREE.Mesh(this.cross, m.cross)); this.zones.set(id, g); this.scene.add(g); }
      const age = SKILLS[MEDIC].time - left, k = ramp(age, 0, 0.35) * ramp(left, 0, 0.4), beat = (this.t * 0.7) % 1;
      g.children[0].scale.setScalar(r * k); g.children[1].scale.setScalar(r * k); g.children[2].scale.setScalar(Math.max(0.01, r * k * beat)); g.children[2].position.y = 0.004; g.children[3].scale.setScalar(k * 1.1);
      for (let n = 0; n < 9; n++) { const c = g.children[4 + n], q = (this.t * 0.45 + n * 0.37) % 1, a = n * 2.4, d = r * (0.25 + 0.65 * ((n * 0.37) % 1)); c.position.set(Math.cos(a) * d, 0.2 + q * 1.9, Math.sin(a) * d); c.rotation.y = this.t * 1.4 + n; c.scale.setScalar(Math.max(0.01, k * Math.sin(q * Math.PI) * 0.85)); }
    }
  }
  clean() { for (const p of this.posts.values()) this.scene.remove(p.g); for (const g of this.zones.values()) this.scene.remove(g); this.posts.clear(); this.zones.clear(); for (const m of this.shells) if (m) m.visible = false; this.strong.fill(0); for (const p of this.pulses) { p.t = 9; p.g.visible = false; } }
}

export const sentryModel = () => { const g = new THREE.Group(), h = new THREE.Group(); h.position.y = SENTRY.eye - 0.05; h.add(thing('sentryhead'), thing('sentryguns'), new THREE.Mesh(lampShape(), new THREE.MeshBasicMaterial({ color: OWN }))); g.add(thing('sentrylegs'), h); return g; };
/** What the left hand holds in first person while a skill starts, by class. */
export const castThing = (k: number) => {
  if (k === MEDIC) { const m = thing('medkit'); m.geometry = m.geometry.clone().scale(0.55, 0.55, 0.55).translate(0, -0.03, 0); return m; }
  return thing(k === ENGINEER ? 'sentrybox' : 'tablet');
};
