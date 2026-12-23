// Moves one fighter: legs that match the direction of travel, hands that follow the weapon, and everything they do with them.
import * as THREE from 'three';
import { RAIDER, WEAPONS, type Look, type Role } from '../sim/config.ts';
import type { Gear } from '../sim/items.ts';
import { HIP, THIGH, clamp, plantAt, ramp, reach, squat, stride, disarmAt, type Leg, type P3 } from './anim.ts';
import { HEAD, SHOULDER, UNDER, makeFighter, outline, place, type Rigged } from './body.ts';
import { LITTER, type Fx } from './fx.ts';
import { GOLDEN, Gun } from './guns.ts';
import { ease } from './rig.ts';
import { Kick } from './sway.ts';

export interface Pose {
  x: number; y: number; z: number; yaw: number; pitch: number; alive: boolean; ground: boolean; using: boolean; gold: boolean; carrier: boolean; weapon: number; reloading?: boolean; slide?: boolean; sprint?: boolean; blind?: boolean; guard?: boolean; dash?: boolean;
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
  uniforms: { low: { value: 0 }, lean: { value: new THREE.Vector2(0.65, 0.42) } }, vertexShader: SHADOW, fragmentShader: 'void main(){ gl_FragColor = vec4(.09, .06, .14, .34); }', transparent: true, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
});
const tmp = new THREE.Vector3(), hand = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), m0 = new THREE.Matrix4(), GRIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, 0)), LIMP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0)), PRESS = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, 0, 0)), AT_REST: Leg = { thigh: 0, knee: 0 };
const SIZE = 1.15;

/** A joint that is pushed, swings past its rest a little and comes back. */
class Spring {
  v = 0; private speed = 0;
  push(by: number) { this.speed += by; }
  update(dt: number, stiff = 260, damp = 17) { for (let left = Math.min(dt, 0.1); left > 0; left -= 0.012) { const h = Math.min(left, 0.012); this.speed += (-stiff * this.v - damp * this.speed) * h; this.v += this.speed * h; } return this.v; }
}
const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class FighterView {
  readonly parts: Rigged; readonly group = new THREE.Group(); fx: Fx | null = null; tag: THREE.Sprite | null = null;
  private gun: Gun | null = null; private gunKey = ''; private shadow: THREE.Mesh; private flat: THREE.SkinnedMesh;
  private walk = 0; private speed = 0; private lx = NaN; private lz = 0; private vx = 0; private vz = 0; private legYaw = 0; private back = 1; private time = Math.random() * 9;
  private kick = new Kick(); private ready = 0; private reload = 0; private slid = 0; private rush = 0; private daze = 0; private air = 0; private land = 0; private stair = 0; private fallV = 0; private wasY = 0; private work = 0; private workT = 0; private workK = 0; private dead = 0; private fell = 0; private way = 1; private twist = 0;
  private jolt = { x: new Spring(), z: new Spring(), head: new Spring() }; private struck = { from: 0, at: -9 };
  /** Way the feet point. They stay where they are until the body has turned too far, then step around. */
  private face = NaN; private stepping = false; private step = 0; private px = 0; private pz = 0; private gain = 0; private sway = 0; private braced = 0; private burst = 0;

  constructor(readonly role: Role, look: Look, blob: THREE.Material, readonly gear: Gear = []) {
    this.parts = makeFighter(role, look, gear); this.group.add(this.parts.root); this.parts.root.rotation.order = 'YXZ'; this.parts.head.rotation.order = 'YXZ'; this.parts.aim.rotation.order = 'YXZ'; this.parts.chest.rotation.order = 'YXZ';
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blob); this.shadow.position.y = 0.03; this.group.add(this.shadow);
    const { skin } = this.parts, mat = shadowMat.clone(); this.flat = new THREE.SkinnedMesh(outline(), mat); this.flat.bind(skin.skeleton, new THREE.Matrix4()); this.flat.boundingSphere = skin.boundingSphere; this.flat.boundingBox = skin.boundingBox; this.flat.renderOrder = 1; this.parts.root.add(this.flat);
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
    this.jolt.x.push(-Math.cos(a) * 3.4 * k); this.jolt.z.push(Math.sin(a) * 2.6 * k + (Math.random() - 0.5)); this.jolt.head.push(-Math.cos(a) * (head ? 9 : 3)); if (from !== undefined) this.struck = { from, at: this.time };
  }
  /** Frees what belongs to this figure alone. The models are shared and stay. */
  dispose() { this.group.removeFromParent(); this.shadow.geometry.dispose(); (this.flat.material as THREE.Material).dispose(); this.parts.skin.skeleton.dispose(); this.gun?.dispose(); const m = this.tag?.material; m?.map?.dispose(); m?.dispose(); }
  get pace() { return this.speed; }
  /** Whoever is far away is drawn with fewer details. */
  set far(on: boolean) { const q = this.parts, [body, head] = on ? q.far : q.near; q.skin.geometry = body; q.head.geometry = head; if (this.gun) this.gun.far = on; }
  /** Behind a wall only the name shows. */
  set hidden(on: boolean) { this.parts.root.visible = !on; }
  /** Simple graphics leave out the cast shadow. */
  set simple(on: boolean) { this.flat.visible = !on; }

  private arm(p: Pose) {
    const key = `${p.weapon}${p.gold}`; if (key === this.gunKey) return;
    this.gunKey = key; this.gun?.dispose(); const g = this.gun = new Gun(WEAPONS[p.weapon].id, p.gold ? GOLDEN : this.gear[3 + p.weapon]);
    g.mesh.scale.setScalar(SIZE); g.mesh.traverse((o) => { o.receiveShadow = true; }); this.parts.gun.clear(); this.parts.gun.add(g.mesh);
    g.onShell = (kind) => { if (!this.fx || !this.group.visible) return; const m = g.mesh; m.updateWorldMatrix(true, false); this.fx.shell(kind, tmp.set(...g.port).applyMatrix4(m.matrixWorld), new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 0).normalize()); };
    g.onDrop = (clip) => this.toss(clip, -0.3, 0.4, LITTER);
  }
  /** Something leaves the hands and falls. */
  private toss(o: THREE.Object3D, side: number, up: number, life: number) {
    if (!this.fx || !this.group.visible || !this.gun) return;
    o.applyMatrix4((this.gun.mesh.updateWorldMatrix(true, false), this.gun.mesh.matrixWorld)); o.userData.size = o.scale.x;
    const s = Math.sin(this.parts.root.rotation.y), c = Math.cos(this.parts.root.rotation.y); this.fx.drop(o, c * side + this.vx * 0.5, up, -s * side + this.vz * 0.5, life);
  }

  update(p: Pose, dt: number, bigHead: boolean, moon: boolean) {
    const q = this.parts, t = (this.time += dt); this.arm(p); const gun = this.gun!;
    // On stairs the feet jump from step to step. The figure glides over them.
    const rise = p.y - this.wasY; if (p.ground && this.air < 0.3 && Math.abs(rise) > 0.06 && Math.abs(rise) < 0.7) this.stair -= rise; this.stair *= Math.exp(-dt * 14);
    this.group.position.set(p.x, p.y + this.stair, p.z);
    if (Number.isNaN(this.lx)) { this.lx = p.x; this.lz = p.z; }
    if (dt > 0) { let vx = (p.x - this.lx) / dt, vz = (p.z - this.lz) / dt; const v = Math.hypot(vx, vz), lim = v > 21 ? 0 : 1; vx *= lim; vz *= lim; const e = ease(14, dt); this.vx += (vx - this.vx) * e; this.vz += (vz - this.vz) * e; this.lx = p.x; this.lz = p.z; }
    this.speed = Math.hypot(this.vx, this.vz);
    const to = (v: number, on: boolean | undefined, rate: number) => v + ((on ? 1 : 0) - v) * ease(rate, dt), live = p.alive;
    this.slid = to(this.slid, p.slide && live, 13); this.rush = to(this.rush, p.sprint && live, 8); this.daze = to(this.daze, p.blind && live, 10); this.kick.update(dt); this.ready -= dt; this.braced = to(this.braced, p.guard && live, 9); this.burst = to(this.burst, p.dash && live, p.dash ? 24 : 6);
    const jx = this.jolt.x.update(dt), jz = this.jolt.z.update(dt), jh = this.jolt.head.update(dt, 300, 14);

    // Landing bends the knees by as much as the fall was fast.
    if (dt > 0) { const vy = (p.y - this.wasY) / dt; if (p.ground && this.air > 0.5 && this.fallV < -2) this.land = clamp(-this.fallV / 13, 0.15, 1); if (!p.ground) this.fallV = Math.max(-14, Math.min(14, vy)); else this.fallV = 0; this.wasY = p.y; }
    this.air = to(this.air, !p.ground, 14); this.land *= Math.exp(-dt * 8);

    // Knocked out: the knees give way, then the body tips over and settles.
    if (live) { this.dead = 0; this.fell = to(this.fell, false, 9); } else {
      if (!this.dead) { const recent = t - this.struck.at < 0.6, a = around(this.struck.from - p.yaw);
        // Falls the way the last shot pushed, and turns a little on the way down.
        this.way = recent ? (Math.cos(a) < 0.25 ? 1 : -1) : Math.sin(t * 77) > -0.35 ? 1 : -1; this.twist = (recent ? -Math.sin(a) * 0.8 : 0) + Math.sin(t * 53) * 0.45; const g = gun.mesh.clone(); g.visible = true; this.toss(g, 0.8, 2.2, 6); }
      this.dead += dt; const k = clamp((this.dead - 0.1) / 0.5); this.fell = k < 1 ? k * k : 1 - Math.sin(clamp((this.dead - 0.6) / 0.28) * Math.PI) * 0.07;
    }
    const f = this.fell; q.gun.visible = live;

    // Planting and disarming.
    const plant = this.role === RAIDER; this.work = to(this.work, p.using && live, 9);
    if (p.using) { this.workT += dt; const k = p.work ?? 0; this.workK = this.workT < 0.1 ? k : Math.max(this.workK, this.workK + (k - this.workK) * ease(18, dt)); } else if (this.work < 0.03) this.workT = this.workK = 0;
    const w = this.work;

    // --- Legs ---
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), ahead = -(this.vx * sy + this.vz * cy), side = this.vx * cy - this.vz * sy, k = clamp(this.speed / 5), go = clamp(this.speed / 1.2);
    let turn = 0, back = 1; if (this.speed > 0.5) { turn = -Math.atan2(side, ahead); if (Math.abs(turn) > (this.back < 0 ? 1.65 : 1.95)) { turn -= Math.sign(turn) * Math.PI; back = -1; } }
    this.back = back; this.legYaw += (turn - this.legYaw) * ease(11, dt);
    // Speeding up leans the body into the movement, braking leans it back.
    if (dt > 0) { const e = ease(9, dt), ax = (this.vx - this.px) / dt, az = (this.vz - this.pz) / dt; this.gain += (clamp(-(ax * sy + az * cy) / 60, -0.17, 0.2) - this.gain) * e; this.sway += (clamp((ax * cy - az * sy) / 70, -0.14, 0.14) - this.sway) * e; this.px = this.vx; this.pz = this.vz; }
    // Standing still, the feet keep their place while the body looks around.
    if (Number.isNaN(this.face)) this.face = p.yaw;
    let off = around(this.face - p.yaw); const planted = go < 0.35 && p.ground && live && w < 0.05 && this.slid < 0.05;
    if (!planted) { this.stepping = false; off *= Math.exp(-dt * 13); } else { if (Math.abs(off) > 0.8) this.stepping = true; if (this.stepping) { off -= clamp(off * ease(10, dt), -5 * dt, 5 * dt); if (Math.abs(off) < 0.07) this.stepping = false; } off = clamp(off, -1.25, 1.25); }
    this.face = p.yaw + off; this.step = to(this.step, this.stepping, 14);
    this.walk += this.speed * dt * (2.55 - 0.3 * this.rush) * back + this.step * dt * 11;
    const pace = Math.max(go, this.step * 0.5), ph = this.walk, s = Math.sin(ph), idle = 1 - pace, shift = (Math.sin(t * 0.55) + Math.sin(t * 0.23 + 2)) * 0.5 * idle * (live ? 1 : 0), sit = 0.025 + 0.17 * this.land + 0.09 * this.braced + 0.07 * this.burst + (live ? 0 : 0.26 * ramp(this.dead, 0, 0.22) * (1 - f)), low = squat(sit);
    const legs = [stride(ph, Math.max(k, this.step * 0.28)), stride(ph + Math.PI, Math.max(k, this.step * 0.28))].map((l, n): Leg => {
      const left = n === 0; let a = l.thigh * pace + low.thigh + (left ? 0.2 : -0.16) * idle, b = l.knee * pace + low.knee + (left ? 0.12 : 0.1) * idle;
      const blend = (x: number, y: number, m: number) => { a += (x - a) * m; b += (y - b) * m; };
      // In the air one knee comes up. A slide puts one leg out in front.
      blend(left ? 0.95 : 0.12, left ? 1.35 : 0.75 + (moon ? s * 0.3 : 0), this.air * (1 - f)); blend(left ? 1.5 : 1.25, left ? 0.12 : 1.75, this.slid); blend(left ? 1.73 : -0.8, left ? 1.73 : 0.8, w); blend(left ? 0.45 : 0.06, left ? 0.75 : 0.12, f * 0.9);
      return { thigh: a, knee: b };
    });
    const ground = Math.max(reach(legs[0]), reach(legs[1])), up = 0.04 * k * Math.abs(s) * (1 - w), hipYaw = (this.legYaw * 0.5 + off * 0.8) * (1 - w) + s * 0.13 * k;
    // On one knee the shin lies on the floor, so the hip is a thigh's length above it.
    q.body.position.y = (ground + (HIP - ground) * this.air + up) * (1 - w) * (1 - this.slid) + (THIGH * 0.7 + 0.08) * w + 0.27 * this.slid * (1 - w); q.body.position.x = s * 0.014 * k + shift * 0.026;
    [q.legL, q.legR].forEach((g, n) => {
      const l = legs[n] ?? AT_REST, yaw = (this.legYaw + off) * (1 - w) * (1 - this.slid), hx = n ? 0.108 : -0.108; g.thigh.position.set(hx * Math.cos(hipYaw), 0, -hx * Math.sin(hipYaw)); g.thigh.rotation.set(l.thigh, yaw * (0.85 + 0.15 * go) + (n ? -0.16 : 0.12) * idle, (n ? 0.055 : -0.055) * (1 + idle + w * 1.5 + f * 3 + this.braced * 1.6) - shift * 0.036 * idle); g.shin.rotation.x = -l.knee;
      // The sole stays level on the ground and the toes point down behind.
      g.foot.rotation.x = clamp(l.knee - l.thigh - 0.05, -0.5, 0.45) * (1 - this.air * 0.6) - Math.max(0, l.knee - 0.9) * 0.35;
    });
    if (w > 0.5) q.legR.foot.rotation.x = -0.9;

    // --- Trunk and head ---
    const r = gun.update(dt, p.ammo ?? 1, (this.reload = p.reloading && live ? this.reload + dt / (p.load ?? WEAPONS[p.weapon].reload) : 0)), blow = gun.swing * (live ? 1 : 0), breath = Math.sin(t * 1.9) * 0.0095, busy = r.tilt, lean = 0.1 * k * Math.sign(ahead) * Math.min(1, Math.abs(ahead) / 3) + 0.2 * this.rush + 0.2 * this.land + this.gain + 0.12 * this.braced + 0.38 * this.burst, still = (1 - w) * (1 - f);
    q.root.rotation.set(this.way * 1.52 * f + 0.45 * this.slid * (1 - f), p.yaw + this.twist * f, 0.12 * this.twist * f); q.root.position.y = 0.13 * f;
    q.hips.rotation.set(-lean * 0.4, hipYaw, s * 0.045 * k + shift * 0.06 - this.sway * 0.4);
    q.chest.position.y = breath * still; q.chest.rotation.set(-lean - 0.3 * w + this.kick.v * 0.05 * still + p.pitch * 0.18 * still + jx + Math.sin(t * 1.9 + 0.6) * 0.008 * still, (-0.42 + off * 0.22 + this.legYaw * 0.16 - s * 0.12 * k - busy * 0.26 + blow * 0.5) * still, (-s * 0.045 * k - side * 0.012 - this.sway - shift * 0.04) * still + jz);
    const big = bigHead ? 2 : 1; q.head.scale.set(HEAD[0] * big, HEAD[1] * big, HEAD[2] * big);
    q.head.rotation.set(p.pitch * 0.6 * still + lean * 0.8 - q.chest.rotation.x * 0.4 - busy * 0.32 - 0.2 * w - 0.35 * this.daze + 0.25 * f * this.way + jh + this.gain * 0.5, -q.chest.rotation.y - busy * 0.5 + Math.sin(t * 7) * 0.14 * this.daze + 0.5 * f, -0.09 * still * (1 - busy) + this.sway * 0.6 - jz * 0.5);

    // --- Weapon ---
    const raise = clamp(this.ready * 3) * (1 - this.rush);
    q.aim.position.set(jz * -0.2, 0.5 + breath * 1.4 + Math.cos(ph * 2) * 0.014 * k - 0.07 * this.land - 0.05 * this.braced, -jx * 0.25 - lean * 0.12);
    q.aim.rotation.set((p.pitch + jx * 0.5 + 0.08 * busy - 0.4 * this.rush - 0.35 * this.daze) * still, (-busy * 0.72 + 0.62 * this.rush) * still, 0);
    // Swung out to the right while loading, where the third-person camera can see it past the body. Slung on the back while both hands are needed.
    q.gun.position.set(0.15 - 0.1 * busy + Math.sin(w * Math.PI) * 0.35, -0.03 + 0.045 * raise + busy * 0.02 + r.tap * 0.03 + s * 0.008 * k, -0.33 + this.kick.v * 0.065 + 0.03 * raise - blow * 0.14);
    q.gun.rotation.set(this.kick.v * 0.09 - blow * 1.25 + r.tilt * 0.14 - r.tap * 0.06, 0, r.tilt * 0.5 + s * 0.03 * k - (gun.def.melee ? 0.5 * (1 - Math.max(0, blow)) : 0));
    if (w > 0.01) { q.gun.position.lerp(tmp.set(0.05, -0.12, 0.3), w); q.gun.quaternion.slerp(q0.setFromEuler(new THREE.Euler(1.35, 0, 0.75, 'ZXY')), w); }

    // --- Hands ---
    for (const o of [q.chest, q.aim, q.gun]) o.updateMatrix();
    m0.multiplyMatrices(q.aim.matrix, q.gun.matrix); q0.setFromRotationMatrix(m0);
    const floor = -q.body.position.y, job = w > 0.01 ? (plant ? plantAt(this.workK, this.workT, floor) : disarmAt(this.workK, this.workT, this.near(p))) : null;
    const shoulder = (x: number): P3 => { tmp.set(SHOULDER[0] * x, SHOULDER[1], SHOULDER[2]).applyMatrix4(q.chest.matrix); return [tmp.x, tmp.y, tmp.z]; };
    const finish = (h: THREE.Vector3, turn: THREE.Quaternion, x: number, at: P3 | null) => {
      if (at) { h.lerp(tmp.set(...at), w); turn.slerp(PRESS, w); }
      const sh = shoulder(x); if (f > 0.01) { const swing = Math.max(0, 1 - this.dead * 1.2); h.lerp(tmp.set(sh[0] + x * (0.34 + swing * 0.1), sh[1] + (x > 0 ? 0.22 : -0.18) + swing * 0.3, sh[2] + this.way * 0.12 - swing * 0.2), f); turn.slerp(LIMP, f); }
      place(x > 0 ? q.armR : q.armL, x, sh, h, turn, [x * (x > 0 ? 0.75 : 0.55), -1, x > 0 ? 0.45 : 0.1]);
    };
    hand.set(0, -0.062, 0.03).multiplyScalar(SIZE).applyMatrix4(m0); q1.copy(q0).multiply(GRIP); finish(hand, q1, 1, job?.right ?? null);
    hand.set(...r.hand).multiplyScalar(SIZE).applyMatrix4(m0); q1.copy(q0); if (gun.def.hold[2] < -0.1) q1.multiply(tmpQ.copy(UNDER).slerp(GRIP, r.grip)); else q1.multiply(GRIP);
    // Dazzled: an arm over the eyes.
    if (this.daze > 0.01) { hand.lerp(tmp.set(-0.06, 0.8, -0.36), this.daze); q1.slerp(LIMP, this.daze); }
    finish(hand, q1, -1, job?.left ?? null);

    // --- Beacon ---
    const carried = job && plant; q.pack.visible = p.carrier || (!!carried && p.using);
    if (carried) { q.pack.position.set(...job.box); q.pack.rotation.set(0, job.spin, 0); q.pack.scale.setScalar(0.85 + 0.35 * ramp(this.workK, 0.12, 0.36)); } else { q.pack.position.set(0, 0.24 + breath, 0.33); q.pack.rotation.set(lean * 0.6, Math.PI - 0.1 * still + s * 0.03 * k, 0); q.pack.scale.setScalar(0.85); }
    this.shadow.visible = live && p.ground; if (this.tag) this.tag.visible = live;
    const u = (this.flat.material as THREE.ShaderMaterial).uniforms; u.low.value = p.floor ?? p.y;
  }
  /** Where the planted beacon is for somebody kneeling, or a spot in front when it is not known. */
  private near(p: Pose): P3 {
    if (!p.bomb) return [0, -this.parts.body.position.y, -0.55];
    const dx = p.bomb[0] - p.x, dz = p.bomb[2] - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = dx * c - dz * s, z = dx * s + dz * c, d = Math.hypot(x, z) || 1, m = Math.min(d, 0.75);
    return [(x / d) * m, p.bomb[1] - p.y - this.parts.body.position.y, Math.min(-0.35, (z / d) * m)];
  }
  muzzleAt() { const g = this.gun; if (!g) return this.group.position.clone().setY(this.group.position.y + 1); g.mesh.updateWorldMatrix(true, false); return new THREE.Vector3(0, 0.07, g.muzzle).applyMatrix4(g.mesh.matrixWorld); }
}
