// Moves one fighter: recorded steps, falls and turns for the body, hands that reach for the weapon, and everything they do with them.
import * as THREE from 'three';
import { RAIDER, VAULT, WEAPONS, type Look, type Role } from '../sim/config.ts';
import type { Gear } from '../sim/items.ts';
import { clamp, over, plantAt, ramp, disarmAt, type P3 } from './anim.ts';
import { bonesOf, clips, gripAt, legFor, limb, makeFighter, reachFor, type Limb, type Rigged } from './body.ts';
import { LITTER, type Fx } from './fx.ts';
import { GOLDEN, Gun } from './guns.ts';
import { dutyOf, footAt, hipsAt, kneeSide, strideOf } from './gait.ts';
import { beacon } from './models.ts';
import { COUNT, J, Mix, UP } from './motion.ts';
import { SUN } from './look.ts';
import { ease } from './rig.ts';
import { Kick } from './sway.ts';

export interface Pose {
  /** The place is smooth already, steps included. */ even?: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number; alive: boolean; ground: boolean; using: boolean; gold: boolean; carrier: boolean; weapon: number; reloading?: boolean; slide?: boolean; sprint?: boolean; blind?: boolean; guard?: boolean; dash?: boolean; crouch?: boolean; vault?: boolean;
  /** Top of the fence next to somebody who vaults it. */
  rail?: P3;
  /** Standing around with the weapon lowered, as in the menu. */
  calm?: boolean;
  /** Seconds that a reload takes. */
  load?: number;
  /** Share of the magazine that is left, and how far along planting or disarming is. */
  ammo?: number; work?: number;
  /** The planted beacon, for whoever kneels next to it, and the floor below. */
  bomb?: P3; floor?: number;
}

const SHADOW = /* glsl */ `#include <common>
#include <skinning_pars_vertex>
uniform float low; uniform vec2 lean;
void main(){ vec3 transformed = position;
#include <skinbase_vertex>
#include <skinning_vertex>
vec4 w = modelMatrix * vec4(transformed, 1.); float h = max(0., w.y - low); w.xz -= lean * h; w.y = low + .025; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** The figure pressed flat onto the floor, away from the sun. The stencil keeps overlapping parts from getting darker. */
const shadowMat = new THREE.ShaderMaterial({
  uniforms: { low: { value: 0 }, lean: { value: new THREE.Vector2(0.65, 0.42) } }, vertexShader: SHADOW, fragmentShader: 'void main(){ gl_FragColor = vec4(.025, .03, .04, .46); }', transparent: true, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
});
/** Weapons are drawn a little larger than life, so they can be told apart from afar. */
const SIZE = 1.06;
/** Metres that one round of a clip covers. */
const WALKS = 1.45;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const tmp = new THREE.Vector3(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), wrist = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const turnOf = (x: number, y: number, z = 0) => q3.setFromEuler(e0.set(x, y, z));
const mix = new Mix(), PRESS = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0));

/** A joint that is pushed, swings past its rest a little and comes back. */
class Spring {
  v = 0; private speed = 0;
  push(by: number) { this.speed += by; }
  update(dt: number, stiff = 260, damp = 17) { for (let left = Math.min(dt, 0.1); left > 0; left -= 0.012) { const h = Math.min(left, 0.012); this.speed += (-stiff * this.v - damp * this.speed) * h; this.v += this.speed * h; } return this.v; }
}
const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class FighterView {
  readonly parts: Rigged; readonly group = new THREE.Group(); fx: Fx | null = null; tag: THREE.Sprite | null = null;
  private gun: Gun | null = null; private gunKey = ''; private shadow: THREE.Mesh; private flat: THREE.SkinnedMesh; private pack: THREE.Mesh | null = null; private limbs: { R: Limb; L: Limb }; private legs: { R: Limb; L: Limb };
  private walk = Math.random(); private speed = 0; private lx = NaN; private lz = 0; private vx = 0; private vz = 0; private legYaw = 0; private back = 1; private time = Math.random() * 9;
  private kick = new Kick(); private ready = 0; private reload = 0; private slid = 0; private rush = 0; private daze = 0; private air = 0; private land = 0; private stair = 0; private fallV = 0; private wasY = 0; private work = 0; private workT = 0; private workK = 0; private dead = 0; private death = ''; private twist = 0; private slideT = 0;
  private jolt = { x: new Spring(), z: new Spring(), head: new Spring() }; private struck = { from: 0, at: -9, head: false };
  /** Crouching, and going over a fence: how much of it shows, how far along it is, the way across, and the place of the free hand. */
  private down = 0; private over = 0; private vaultT = 0; private leaping = false; private cross = 0; private rail = new THREE.Vector3();
  /** Way the feet point. They stay where they are until the body has turned too far, then step around. */
  private face = NaN; private stepping = false; private step = 0; private px = 0; private pz = 0; private gain = 0; private sway = 0; private braced = 0; private burst = 0; private behind = 0;
  /** Turns and places of all joints in the space of the figure. */
  private g = Array.from({ length: COUNT }, () => new THREE.Quaternion()); private p = Array.from({ length: COUNT }, () => new THREE.Vector3()); private off: THREE.Vector3[]; private rested = 0; private level = 0;

  constructor(readonly role: Role, look: Look, blob: THREE.Material, readonly gear: Gear = []) {
    this.parts = makeFighter(role, look, gear); this.group.add(this.parts.root); this.parts.root.rotation.order = 'YXZ'; const rest = bonesOf(role);
    this.limbs = { R: limb(rest, 1), L: limb(rest, -1) }; this.legs = { R: limb(rest, 1, true), L: limb(rest, -1, true) }; this.off = rest.map((q, i) => { const u = UP[i]; return u < 0 ? new THREE.Vector3(...q) : new THREE.Vector3(q[0] - rest[u][0], q[1] - rest[u][1], q[2] - rest[u][2]); }); this.rested = rest[J.LeftFoot][1];
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blob); this.shadow.position.y = 0.03; this.group.add(this.shadow);
    const { skin, lods } = this.parts; this.flat = new THREE.SkinnedMesh(lods[2], shadowMat.clone()); this.flat.bind(skin.skeleton, new THREE.Matrix4()); this.flat.boundingSphere = skin.boundingSphere; this.flat.boundingBox = skin.boundingBox; this.flat.renderOrder = 1; this.parts.root.add(this.flat);
    (this.flat.material as THREE.ShaderMaterial).uniforms.lean.value.set(SUN.x / SUN.y, SUN.z / SUN.y).clampLength(0, 2.2);
  }
  setTag(name: string, color: string) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d')!;
    g.font = '700 32px Rubik, sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(name, 128, 38); g.fillStyle = color; g.fillText(name, 128, 38);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, fog: false, sizeAttenuation: false }));
    this.tag.scale.set(0.22, 0.048, 1); this.tag.position.y = 2.2; this.tag.renderOrder = 5; this.group.add(this.tag);
  }
  recoil() { if (!this.gun?.def.melee) this.kick.shot(); this.ready = 2.5; this.gun?.fire(); }
  /** Hit by a shot that flew in the direction `from`, given as a yaw. */
  flinch(head: boolean, from?: number) {
    const a = around((from ?? this.parts.root.rotation.y + Math.PI) - this.parts.root.rotation.y), k = head ? 1.5 : 1;
    this.jolt.x.push(-Math.cos(a) * 3.4 * k); this.jolt.z.push(Math.sin(a) * 2.6 * k + (Math.random() - 0.5)); this.jolt.head.push(-Math.cos(a) * (head ? 9 : 3)); if (from !== undefined) this.struck = { from, at: this.time, head };
  }
  /** Frees what belongs to this figure alone. The models are shared and stay. */
  dispose() { this.group.removeFromParent(); this.shadow.geometry.dispose(); (this.flat.material as THREE.Material).dispose(); this.parts.dispose(); this.gun?.dispose(); const m = this.tag?.material; m?.map?.dispose(); m?.dispose(); }
  get pace() { return this.speed; }
  /** Metres per second along each axis. Up is only counted in the air. */
  get moving() { return { x: this.vx, y: this.fallV, z: this.vz }; }
  /** Counts every time a foot lands, for the sound of steps. */
  footfalls = 0;
  /** A vault that is under way, for the view through these eyes. */
  get vaulting() { return this.over > 0.02 ? { k: clamp(this.vaultT / VAULT.time), on: this.over, rail: this.rail } : null; }
  /** Whoever is far away is drawn with fewer corners: 0 close up, 1 at some distance, 2 far away. */
  set detail(n: number) { if (n === this.level) return; this.level = n; this.parts.skin.geometry = this.parts.lods[n]; if (this.gun) this.gun.far = n > 0; }
  get detail() { return this.level; }
  /** Behind a wall only the name shows. */
  set hidden(on: boolean) { this.parts.root.visible = !on; }
  /** Simple graphics leave out the cast shadow. */
  set simple(on: boolean) { this.flat.visible = !on; }

  private arm(p: Pose) {
    const key = `${p.weapon}${p.gold}`; if (key === this.gunKey) return;
    this.gunKey = key; this.gun?.dispose(); const g = this.gun = new Gun(WEAPONS[p.weapon].id, p.gold ? GOLDEN : this.gear[3 + p.weapon]);
    g.mesh.scale.setScalar(SIZE); g.mesh.traverse((o) => { o.receiveShadow = true; }); g.far = this.level > 0; this.parts.gun.clear(); this.parts.gun.add(g.mesh);
    g.onShell = (kind) => { if (!this.fx || !this.group.visible) return; const m = g.mesh; m.updateWorldMatrix(true, false); this.fx.shell(kind, tmp.set(...g.port).applyMatrix4(m.matrixWorld), new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 0).normalize()); };
    g.onDrop = (clip) => this.toss(clip, -0.3, 0.4, LITTER);
  }
  /** Something leaves the hands and falls. */
  private toss(o: THREE.Object3D, side: number, up: number, life: number) {
    if (!this.fx || !this.group.visible || !this.gun) return;
    o.applyMatrix4((this.gun.mesh.updateWorldMatrix(true, false), this.gun.mesh.matrixWorld)); o.userData.size = o.scale.x;
    const s = Math.sin(this.parts.root.rotation.y), c = Math.cos(this.parts.root.rotation.y); this.fx.drop(o, c * side + this.vx * 0.5, up, -s * side + this.vz * 0.5, life);
  }

  /** The posture that the clips give, mixed from what the legs and the body are doing. */
  private posture(live: boolean, t: number, run: number, go: number, low: number, w: number, hold: number) {
    const c = clips, ph = this.walk, m = mix.start();
    if (!live) { const d = c.get(this.death), k = this.dead / d.sec * 1.15; m.add(d, k, 1, false); return m.end(); }
    const move = Math.max(go, this.step * 0.55), slow = 1 - ramp(this.speed, 1.6, 3.2) , fast = this.rush * ramp(this.speed, 3.5, 5.5), legs = (1 - this.air) * (1 - this.slid) * (1 - w), up = 4, sit = this.down * (1 - go);
    // The trunk swings along with running steps, but stays calm behind sights
    const calm = 0.55 * (1 - fast);
    const on = (n: string, k: number, s: number) => { m.add(c.get(n), k, s * (1 - calm), true, 1, up); m.add(c.get(n), k, s, true, 0, 1); m.add(c.get(n), k, s, true, 10, 14); m.add(c.get(n), k, s, true, 18, 22); m.add(c.get(n), k, s, true, 4, 10); m.add(c.get(n), k, s, true, 14, 18); };
    const aim = c.get('Rifle aim idle'), crouch = c.get('Crouch aim idle'), idle = legs * (1 - move);
    m.add(aim, t / aim.sec, idle * (1 - low) * (1 - hold)); m.add(c.get('Rifle idle (low ready)'), t / 3, idle * (1 - low) * hold); m.add(crouch, t / crouch.sec, idle * low * (1 - sit)); m.add(c.get('Crouch idle'), t / 3, idle * low * sit);
    on('Rifle walk (aiming)', ph, legs * move * slow * (1 - low)); on('Crouch walk (aiming)', ph, legs * move * low); on('Rifle run', ph + 0.12, legs * move * (1 - slow) * (1 - fast) * (1 - low)); on('Rifle sprint', ph + 0.12, legs * move * (1 - slow) * fast * (1 - low));
    m.add(aim, t / aim.sec, legs * move * calm, true, 1, up); m.add(c.get('Jump (in air)'), t / 0.8, this.air * (1 - this.slid)); m.add(c.get('Running slide'), 0.25 + 0.3 * clamp(this.slideT * 3), this.slid, false); m.add(c.get('Crouch idle'), t / 3, w * (1 - this.slid));
    void run; return m.end();
  }

  /** Legs of a runner in place of those of the clips. A foot on the ground stays where it is, and between two steps both are in the air. */
  private gait(run: number, drive: number, duty: number, way: number, hipYaw: number, tip: number, chain: (from: number, end: number) => void) {
    const { g, p: at } = this, s = Math.sin(way), c = Math.cos(way), lift = (hipsAt(this.walk, duty) - at[0].y) * run, back = 0.22 * tip * run, turnY = new THREE.Quaternion().setFromAxisAngle(Y, way * 0.35 + hipYaw * 0.65);
    // The hips stay a little behind the chest, so that the whole figure is balanced over its feet
    for (const v of at) { v.y += lift; v.x += s * back; v.z += c * back; }
    const pole: P3 = [-Math.sin(hipYaw * 0.6 + way * 0.4), 0, -Math.cos(hipYaw * 0.6 + way * 0.4)];
    for (const [l, sign, t] of [[this.legs.R, 1, this.walk], [this.legs.L, -1, this.walk + 0.5]] as const) {
      const f = footAt(t, drive, duty), wide = sign * 0.075, ankle = tmp.set(-s * f.x + Math.cos(hipYaw) * wide, f.y, -c * f.x - Math.sin(hipYaw) * wide); legFor(l, at[l.upper], v0.copy(ankle), pole, q0, q1);
      g[l.upper].slerp(q0, run); g[l.fore].slerp(q1, run); g[l.hand].slerp(q2.copy(turnY).multiply(turnOf(f.pitch, 0)), run); g[l.hand + 1].slerp(q2.copy(turnY).multiply(turnOf(f.toes, 0)), run); chain(l.fore, l.hand + 2);
    }
  }

  update(p: Pose, dt: number, bigHead: boolean, moon: boolean) {
    const q = this.parts, t = (this.time += dt), { g, p: at, off: bone } = this; this.arm(p); const gun = this.gun!;
    // On stairs the feet jump from step to step. The figure glides over them.
    const rise = p.y - this.wasY; if (!p.even && p.ground && this.air < 0.3 && Math.abs(rise) > 0.06 && Math.abs(rise) < 0.7) this.stair -= rise; this.stair *= Math.exp(-dt * 14);
    this.group.position.set(p.x, p.y + this.stair, p.z);
    if (Number.isNaN(this.lx)) { this.lx = p.x; this.lz = p.z; }
    if (dt > 0) { let vx = (p.x - this.lx) / dt, vz = (p.z - this.lz) / dt; const v = Math.hypot(vx, vz), lim = v > 21 ? 0 : 1; vx *= lim; vz *= lim; const e = ease(14, dt); this.vx += (vx - this.vx) * e; this.vz += (vz - this.vz) * e; this.lx = p.x; this.lz = p.z; }
    this.speed = Math.hypot(this.vx, this.vz);
    const to = (v: number, on: boolean | undefined, rate: number) => v + ((on ? 1 : 0) - v) * ease(rate, dt), live = p.alive;
    this.slideT = p.slide ? this.slideT + dt : 0; this.slid = to(this.slid, p.slide && live, 13); this.rush = to(this.rush, p.sprint && live, 8); this.daze = to(this.daze, p.blind && live, 10); this.kick.update(dt); this.ready -= dt; this.braced = to(this.braced, p.guard && live, 9); this.burst = to(this.burst, p.dash && live, p.dash ? 24 : 6);
    this.down = to(this.down, p.crouch && live && !p.slide, 14); if (p.vault && live) { if (this.over < 0.3 && !this.leaping) { this.vaultT = 0; this.leaping = true; } this.vaultT += dt; } else this.leaping = false; this.over = to(this.over, p.vault && live, p.vault ? 20 : 11); const leap = this.over, vk = clamp(this.vaultT / VAULT.time), high = Math.sin(Math.PI * vk) * leap; if (p.rail && live) this.rail.set(...p.rail);
    const jx = this.jolt.x.update(dt), jz = this.jolt.z.update(dt), jh = this.jolt.head.update(dt, 300, 14);

    // Landing bends the knees by as much as the fall was fast.
    if (dt > 0) { const vy = (p.y - this.wasY) / dt; if (p.ground && this.air > 0.5 && this.fallV < -2) this.land = clamp(-this.fallV / 13, 0.15, 1); if (!p.ground) this.fallV = Math.max(-14, Math.min(14, vy)); else this.fallV = 0; this.wasY = p.y; }
    this.air = to(this.air, !p.ground && live, 11); this.land *= Math.exp(-dt * 7);

    // Knocked out: falls the way the last shot pushed, and turns a little on the way down.
    if (live) this.dead = 0; else {
      if (!this.dead) { const recent = t - this.struck.at < 0.6, a = around(this.struck.from - p.yaw), ahead = recent ? Math.cos(a) > -0.25 : Math.sin(t * 77) > 0.35;
        this.death = recent && this.struck.head ? 'Shot in the head' : ahead ? 'Rifle death (fall forward)' : 'Rifle death (fall backward)'; this.twist = (recent ? -Math.sin(a) * 0.8 : 0) + Math.sin(t * 53) * 0.45; const m = gun.mesh.clone(); m.visible = true; this.toss(m, 0.8, 2.2, 6); }
      this.dead += dt;
    }
    const f = live ? 0 : ramp(this.dead, 0, 0.18); q.gun.visible = live;

    // Planting and disarming.
    const plant = this.role === RAIDER; this.work = to(this.work, p.using && live, 7);
    if (p.using) { this.workT += dt; const k = p.work ?? 0; this.workK = this.workT < 0.1 ? k : Math.max(this.workK, this.workK + (k - this.workK) * ease(18, dt)); } else if (this.work < 0.03) this.workT = this.workK = 0;
    const w = this.work;

    // --- Legs: they run where the body goes, and backwards when that is closer ---
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), ahead = -(this.vx * sy + this.vz * cy), side = this.vx * cy - this.vz * sy, k = clamp(this.speed / 5), go = ramp(this.speed, 0.15, 1.1);
    let turn = 0, back = 1; if (this.speed > 0.5) { turn = -Math.atan2(side, ahead); if (Math.abs(turn) > (this.back < 0 ? 1.65 : 1.95)) { turn -= Math.sign(turn) * Math.PI; back = -1; } }
    this.back = back; this.legYaw += (turn - this.legYaw) * ease(11, dt);
    if (dt > 0) { const e = ease(9, dt), ax = (this.vx - this.px) / dt, az = (this.vz - this.pz) / dt; this.gain += (clamp(-(ax * sy + az * cy) / 60, -0.17, 0.2) - this.gain) * e; this.sway += (clamp((ax * cy - az * sy) / 70, -0.14, 0.14) - this.sway) * e; this.px = this.vx; this.pz = this.vz; }
    // Standing still, the feet keep their place while the body looks around.
    if (Number.isNaN(this.face)) this.face = p.yaw;
    let off = around(this.face - p.yaw); const planted = go < 0.35 && p.ground && live && w < 0.05 && this.slid < 0.05;
    if (!planted) { this.stepping = false; off *= Math.exp(-dt * 13); } else { if (Math.abs(off) > 0.8) this.stepping = true; if (this.stepping) { off -= clamp(off * ease(10, dt), -5 * dt, 5 * dt); if (Math.abs(off) < 0.07) this.stepping = false; } off = clamp(off, -1.25, 1.25); }
    this.face = p.yaw + off; this.step = to(this.step, this.stepping, 14);
    const slow = Math.max(1 - ramp(this.speed, 1.6, 3.2), this.down), fast = this.rush * ramp(this.speed, 3.5, 5.5), runs = strideOf(this.speed, back < 0), stride = WALKS * slow + (1 - slow) * runs;
    const was = Math.floor(this.walk * 2); this.walk += (this.speed * dt / stride) * back + this.step * dt * 1.1; if (Math.floor(this.walk * 2) !== was) this.footfalls++; this.walk -= Math.floor(this.walk);
    const low = clamp(0.62 * this.land + 0.4 * this.braced + 0.25 * this.burst + this.down), relaxed = p.calm ? 1 : 0;
    this.behind = to(this.behind, back < 0, 10); const drive = (1 + fast) * (1 - this.behind), duty = dutyOf(drive, runs), run = (1 - slow) * go * (1 - this.air) * (1 - this.slid) * (1 - w) * (1 - low) * (live ? 1 : 0), knee = kneeSide(this.walk) * run, way = this.legYaw + off;
    const m = this.posture(live, t, k, go, low, w, relaxed);
    for (let j = 0; j < COUNT; j++) g[j].fromArray(m.q, j * 4);

    // --- Trunk: hips follow the legs, the chest looks where the weapon points ---
    const r = gun.update(dt, p.ammo ?? 1, (this.reload = p.reloading && live ? this.reload + dt / (p.load ?? WEAPONS[p.weapon].reload) : 0)), blow = gun.swing * (live ? 1 : 0), breath = Math.sin(t * 1.9), busy = r.tilt, still = (1 - w) * (1 - f), hipYaw = way * (1 - 0.35 * run) * still * (1 - this.slid) + 0.14 * knee;
    // Runners lean into the way they go, more the faster they are
    const v = Math.max(this.speed, 1), dive = run * (0.12 + 0.22 * fast), ahead1 = ahead / v, side1 = side / v, tip = dive * (ahead1 > 0 ? ahead1 : ahead1 * 0.3), tilt = -dive * 0.6 * side1;
    g[0].premultiply(turnOf(-0.35 * tip, 0, 0.05 * run * Math.cos(2 * Math.PI * (this.walk - duty / 2)) + 0.3 * tilt)).premultiply(turnOf(0, hipYaw));
    // Over a fence the body leans on the left hand, across the way it goes
    if (p.vault) this.cross = around(Math.atan2(-this.vx, -this.vz) - p.yaw); if (leap > 0.01) g[0].premultiply(turnOf(0, -this.cross)).premultiply(turnOf(-0.42 * high, 0, 0.62 * high)).premultiply(turnOf(0, this.cross));
    const lean = -0.05 * k * (1 - run) * Math.sign(ahead) * Math.min(1, Math.abs(ahead) / 3) - 0.65 * tip - this.gain - 0.25 * this.burst - 0.24 * this.down * go, bow = (p.pitch * 0.62 + jx + breath * 0.006 + this.kick.v * 0.045) * still + lean * still, bend = -0.16 * w;
    const spin = (-hipYaw - busy * 0.18 + blow * 0.45 - (0.05 + 0.11 * this.rush) * knee) * still, roll = (0.7 * tilt - side * 0.008 * (1 - run) - this.sway) * still + jz;
    // Each of the three joints of the back takes a third
    for (const j of [1, 2, 3]) g[j].premultiply(turnOf((bow + bend) / 3, spin / 3, roll / 3));
    // From here on turns are given in the space of the figure
    for (let j = 1; j < COUNT; j++) g[j].premultiply(g[UP[j]]);
    // The legs keep to the ground under hips that turned
    at[0].copy(bone[0]).add(tmp.set(m.hips[0], m.hips[1], m.hips[2]).applyQuaternion(turnOf(0, hipYaw))); if (moon && this.air > 0.5) at[0].y += 0.02 * Math.sin(t * 5); at[0].y -= 0.3 * high;
    // Crouched, the head is far ahead of the hips. The whole figure moves back, so that it stays where shots hit it.
    at[0].z += 0.26 * this.down * (1 - this.slid);
    const chain = (from: number, end: number) => { for (let j = from; j < end; j++) at[j].copy(bone[j]).applyQuaternion(g[UP[j]]).add(at[UP[j]]); };
    chain(1, COUNT);
    if (live) { const sole = (n: number, toe: number) => Math.min(at[n].y - this.rested, at[toe].y - bonesOf(this.role)[toe][1]), lift = Math.min(sole(J.LeftFoot, J.LeftToeBase), sole(J.RightFoot, J.RightToeBase)) * (1 - this.air) * (1 - this.slid * 0.6); for (const v of at) v.y -= lift; }

    if (run > 0.01) this.gait(run, drive, duty, way, hipYaw, tip, chain);

    if (leap > 0.01) {
      const s = Math.sin(this.cross), c = Math.cos(this.cross), pole: P3 = [-s * 0.9 + c * 0.3, 0.5, -c * 0.9 - s * 0.3];
      for (const [l, right] of [[this.legs.R, true], [this.legs.L, false]] as const) {
        const [x, y, z] = over(vk, right); legFor(l, at[l.upper], v0.set(at[0].x + c * x - s * z, at[0].y + y, at[0].z - s * x - c * z), pole, q0, q1);
        g[l.upper].slerp(q0, leap); g[l.fore].slerp(q1, leap); g[l.hand].slerp(q2.copy(g[l.fore]).multiply(turnOf(-0.35, 0)), leap); g[l.hand + 1].slerp(g[l.hand], leap); chain(l.fore, l.hand + 2);
      }
    }

    // --- Head: eyes on the target, cheek towards the sights ---
    const raise = clamp(this.ready * 3) * (1 - this.rush), sight = still * (1 - busy) * (1 - relaxed), headTurn = turnOf(p.pitch * 0.85 * still - 0.10 * sight * raise + jh - busy * 0.3 - 0.35 * w - 0.35 * this.daze, -busy * 0.28 + Math.sin(t * 7) * 0.14 * this.daze, -0.10 * sight * (0.4 + 0.6 * raise) - jz * 0.5);
    if (live) { g[J.Head].slerp(headTurn, 0.88); qa.copy(g[J.Spine2]).slerp(g[J.Head], 0.5); g[J.Neck].copy(qa); chain(J.Neck, J.Head + 1); }

    // --- Weapon: between the right shoulder and the eyes ---
    if (live) {
      const pistol = gun.def.hold[2] > -0.1 && !gun.def.melee, melee = gun.def.melee, aimed = raise * (1 - busy);
      // Collar bones come forward with the arms
      for (const [c, s] of [[J.RightShoulder, 1], [J.LeftShoulder, -1]] as const) { g[c].premultiply(turnOf(0, s * (s > 0 ? 0.12 : -0.3) * still * (1 - relaxed), 0)); }
      chain(J.LeftShoulder, J.LeftShoulder + 2); chain(J.RightShoulder, J.RightShoulder + 2);
      const chest = v0.copy(at[J.Neck]).lerp(at[J.Spine2], 0.28), swing = Math.sin(this.walk * Math.PI * 4) * k;
      qa.copy(turnOf((p.pitch + jx * 0.5 + 0.08 * busy - 0.5 * this.rush * (1 - busy) - 0.35 * this.daze - 0.55 * relaxed + 0.75 * high) * still, (-busy * 0.55 + 0.75 * this.rush * (1 - busy) + 0.55 * relaxed) * still - (0.02 + 0.15 * this.rush) * knee * (1 - busy), 0.12 * this.rush * knee * (1 - busy)));
      // Swung out to the right while loading, where it can be seen past the body. Slung on the back while both hands are needed.
      v1.set((pistol ? 0.03 : 0.115) - 0.035 * this.rush * knee + 0.05 * busy + Math.sin(w * Math.PI) * 0.3 - 0.07 * relaxed, (pistol ? 0.02 : -0.035) + 0.05 * aimed + r.tap * 0.03 - 0.10 * this.rush - 0.16 * relaxed + swing * 0.008, (pistol ? -0.50 : melee ? -0.36 : -0.33) + this.kick.v * 0.055 - blow * 0.14 + 0.08 * this.rush);
      q.gun.position.copy(chest).add(v1.applyQuaternion(qa));
      q.gun.quaternion.copy(qa).multiply(turnOf(this.kick.v * 0.075 - blow * 1.25 + r.tilt * 0.14 - r.tap * 0.06, 0, r.tilt * 0.5 - 0.06 * aimed - (melee ? 0.5 * (1 - Math.max(0, blow)) : 0) + swing * 0.01));
      if (w > 0.01) { q.gun.position.lerp(tmp.set(0.05, 0.1, 0.2).applyQuaternion(g[J.Spine2]).add(at[J.Spine2]), w); q.gun.quaternion.slerp(q0.copy(g[J.Spine2]).multiply(q1.setFromEuler(new THREE.Euler(1.35, 0, 0.75, 'ZXY'))), w); }

      // --- Hands ---
      const floor = 0, hipAt: P3 = [0, at[0].y, 0], job = w > 0.01 ? (plant ? plantAt(this.workK, this.workT, floor - hipAt[1]) : disarmAt(this.workK, this.workT, this.near(p, hipAt[1]))) : null;
      const hand = (s: 1 | -1, spot: THREE.Vector3, like: THREE.Quaternion, pole: P3, down: P3 | undefined) => {
        const l = s > 0 ? this.limbs.R : this.limbs.L; if (down) { spot.lerp(tmp.set(down[0], down[1] + hipAt[1], down[2]), w); like.slerp(PRESS, w); }
        gripAt(s, like, spot, q1, wrist); const reach = (l.a + l.b) * 0.995, d = at[l.upper].distanceTo(wrist);
        // What is just out of reach pulls the shoulder along, up to a hand's width
        if (d > reach) at[l.upper].lerp(wrist, Math.min(1 - reach / d, 0.09 / d));
        const elbow = reachFor(l, at[l.upper], wrist, q1, pole, g[l.upper], g[l.fore]); at[l.fore].copy(elbow); g[l.hand].copy(q1); at[l.hand].copy(d > reach + 0.09 ? tmp.copy(wrist).sub(elbow).setLength(l.b).add(elbow) : wrist);
      };
      hand(1, v1.set(0, -0.062, 0.03).multiplyScalar(SIZE).applyQuaternion(q.gun.quaternion).add(q.gun.position), q0.copy(q.gun.quaternion), [0.75 - 0.4 * relaxed, -1, 0.45], job?.right);
      v2.set(...r.hand).multiplyScalar(SIZE).applyQuaternion(q.gun.quaternion).add(q.gun.position); q0.copy(q.gun.quaternion);
      // Dazzled: an arm over the eyes.
      if (this.daze > 0.01) v2.lerp(tmp.set(-0.02, 0.02, -0.2).applyQuaternion(g[J.Head]).add(at[J.Head]), this.daze);
      // Over a fence the free hand holds on to its top, a little to the left.
      if (leap > 0.01) { const by = leap * ramp(vk, 0.06, 0.22) * (1 - ramp(vk, 0.6, 0.85)), dx = this.rail.x - p.x, dz = this.rail.z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw); v2.lerp(tmp.set(dx * c - dz * s - 0.3 * Math.cos(this.cross), this.rail.y - p.y + 0.03, dx * s + dz * c + 0.3 * Math.sin(this.cross)), by); q0.slerp(PRESS, by); }
      hand(-1, v2, q0, [-0.5, -1, 0.05], job?.left);

      // --- Beacon ---
      const carried = job && plant; const show = p.carrier || (!!carried && p.using);
      if (show && !this.pack) { this.pack = beacon(); this.parts.root.add(this.pack); }
      if (this.pack) {
        this.pack.visible = show;
        if (carried) { this.pack.position.set(job.box[0], job.box[1] + hipAt[1], job.box[2]); this.pack.rotation.set(0, job.spin, 0); this.pack.scale.setScalar(0.85 + 0.35 * ramp(this.workK, 0.12, 0.36)); }
        else { this.pack.position.set(0, -0.02, 0.34).applyQuaternion(g[J.Spine2]).add(at[J.Spine2]); this.pack.quaternion.copy(g[J.Spine2]).multiply(turnOf(0, Math.PI)); this.pack.scale.setScalar(0.8); }
      }
    } else if (this.pack) this.pack.visible = false;

    // --- Into the bones, which hang on each other ---
    q.root.rotation.set(0, p.yaw + this.twist * f, 0);
    for (let j = 0; j < COUNT; j++) {
      const u = UP[j], b = q.joints[j]; if (u < 0) { b.position.copy(at[j]); b.quaternion.copy(g[j]); continue; }
      qb.copy(g[u]).invert(); b.position.copy(at[j]).sub(at[u]).applyQuaternion(qb); b.quaternion.copy(qb).multiply(g[j]);
    }
    q.joints[J.Head].scale.setScalar(bigHead ? 1.9 : 1);
    this.shadow.visible = live && p.ground; if (this.tag) this.tag.visible = live;
    const u = (this.flat.material as THREE.ShaderMaterial).uniforms; u.low.value = p.floor ?? p.y;
  }
  /** Where the planted beacon is for somebody kneeling, or a spot in front when it is not known. */
  private near(p: Pose, hip: number): P3 {
    if (!p.bomb) return [0, -hip, -0.55];
    const dx = p.bomb[0] - p.x, dz = p.bomb[2] - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = dx * c - dz * s, z = dx * s + dz * c, d = Math.hypot(x, z) || 1, m = Math.min(d, 0.75);
    return [(x / d) * m, p.bomb[1] - p.y - hip, Math.min(-0.35, (z / d) * m)];
  }
  muzzleAt() { const g = this.gun; if (!g) return this.group.position.clone().setY(this.group.position.y + 1); g.mesh.updateWorldMatrix(true, false); return new THREE.Vector3(0, 0.07, g.muzzle).applyMatrix4(g.mesh.matrixWorld); }
}
