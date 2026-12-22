// Animated fighters, cameras and everything that is drawn from a snapshot.
import * as THREE from 'three';
import { MAPS, type GameMap } from '../sim/map.ts';
import { EYE, LOOK, NADE_GRAVITY, RAIDER, TICK, WEAPONS, type Look, type Role } from '../sim/config.ts';
import { Fx } from './fx.ts';
import { buildLevel } from './level.ts';
import { Rig, ease } from './rig.ts';
import { fly } from '../sim/world.ts';
import { CASES, ITEMS, type Gear, type Item } from '../sim/items.ts';
import { paintTime } from './paint.ts';
import { GOLDEN, ammoGeo, boomboxGeo, caseGeo, crateGeo, makeFighter, makeGun, makeMag, nadeGeo, vinyl, type FighterParts } from './models.ts';

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; alive: boolean; ground: boolean; using: boolean; gold: boolean; carrier: boolean; weapon: number; reloading?: boolean; slide?: boolean; sprint?: boolean; blind?: boolean }

/** Reload pose at `k` from 0 to 1: tilt the weapon, fetch ammo, push it in, settle. */
export function reloadPose(k: number) {
  const up = (a: number, b: number) => { const q = Math.max(0, Math.min(1, (k - a) / (b - a))); return q * q * (3 - 2 * q); };
  if (k <= 0 || k >= 1) return { tilt: 0, reach: 0, mag: false, tap: 0 };
  return { tilt: up(0, 0.16) * (1 - up(0.84, 1)), reach: up(0.12, 0.34) * (1 - up(0.46, 0.72)), mag: k > 0.34 && k < 0.76, tap: Math.max(0, 1 - Math.abs(k - 0.76) / 0.07) };
}

const PUFF = new THREE.IcosahedronGeometry(1, 2), POOL = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), FLAME = new THREE.ConeGeometry(0.3, 1, 6, 1, true).translate(0, 0.5, 0);
// Clouds are solid from both sides: nobody sees through them, not even from inside.
const FLOUR = ['#fbf4e2', '#efe4cb'].map((color) => new THREE.MeshLambertMaterial({ color, emissive: '#8f8672', side: THREE.DoubleSide }));
const SAUCE = new THREE.MeshBasicMaterial({ color: '#b3200f', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -3 });
const FIRE = ['#ff5a1f', '#ff9a2e', '#ffd34d'].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));

const blobTex = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(30,20,10,.55)'); r.addColorStop(1, 'rgba(30,20,10,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
};

export class FighterView {
  parts: FighterParts; readonly group = new THREE.Group(); muzzle = new THREE.Object3D();
  private walk = 0; private speed = 0; private lx = 0; private lz = 0; private fall = 0; private kick = 0; private reload = 0; private slid = 0; private rush = 0; private daze = 0; private gunKey = ''; private shadow: THREE.Mesh;
  tag: THREE.Sprite | null = null;

  constructor(readonly role: Role, look: Look, blob: THREE.Material, readonly gear: Gear = []) {
    this.parts = makeFighter(role, look, gear); this.group.add(this.parts.root);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), blob); this.shadow.position.y = 0.03; this.group.add(this.shadow);
  }
  setTag(name: string, color: string) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d')!;
    g.font = '700 32px Rubik, sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(name, 128, 38); g.fillStyle = color; g.fillText(name, 128, 38);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, fog: false, sizeAttenuation: false }));
    this.tag.scale.set(0.22, 0.048, 1); this.tag.position.y = 2.25; this.tag.renderOrder = 5; this.group.add(this.tag);
  }
  recoil() { this.kick = 1; }
  /** Frees what belongs to this figure alone. The models are shared and stay. */
  dispose() { this.group.removeFromParent(); this.shadow.geometry.dispose(); const m = this.tag?.material; m?.map?.dispose(); m?.dispose(); }
  get pace() { return this.speed; }

  update(p: Pose, dt: number, bigHead: boolean, moon: boolean) {
    const q = this.parts;
    this.group.position.set(p.x, p.y, p.z);
    const v = dt > 0 ? Math.hypot(p.x - this.lx, p.z - this.lz) / dt : 0;
    this.speed += (Math.min(v, 9) - this.speed) * Math.min(1, dt * 10); this.lx = p.x; this.lz = p.z;
    this.walk += this.speed * dt * 2.5;
    const k = Math.min(1, this.speed / 4), s = Math.sin(this.walk), bob = Math.abs(Math.cos(this.walk)) * 0.06 * k;
    q.root.rotation.y = p.yaw;
    this.fall += ((p.alive ? 0 : 1) - this.fall) * Math.min(1, dt * 9);
    q.root.rotation.x = this.fall * 1.5; q.root.position.y = bob + this.fall * 0.2;
    const crouch = p.using ? 0.22 : 0;
    if (p.ground) { q.legL.rotation.x = s * 0.85 * k; q.legR.rotation.x = -s * 0.85 * k; } else { q.legL.rotation.x = 0.7; q.legR.rotation.x = -0.35 - (moon ? Math.sin(this.walk) * 0.2 : 0); }
    q.torso.rotation.z = s * 0.05 * k; q.torso.rotation.y = s * 0.09 * k; q.torso.rotation.x = -crouch;
    q.head.scale.setScalar(bigHead ? 2 : 1); q.head.rotation.x = p.pitch * 0.6 - crouch; q.head.rotation.z = -s * 0.05 * k;
    this.kick = Math.max(0, this.kick - dt * 8);
    q.aim.rotation.x = (p.using ? -0.7 : p.pitch) + this.kick * 0.12;
    this.reload = p.reloading ? this.reload + dt / WEAPONS[p.weapon].reload : 0;
    const r = reloadPose(this.reload);
    q.gun.rotation.set(r.tilt * 0.35, 0, r.tilt * 0.55); q.gun.position.y = -0.03 - r.tilt * 0.05 + r.tap * 0.05; q.armL.rotation.set(-r.reach * 0.95, -r.reach * 0.35, 0); q.mag.visible = r.mag;
    q.head.rotation.x -= r.tilt * 0.22;
    // Swing the weapon out to the right and up, where the third-person camera can see it past the body.
    q.aim.rotation.y = -r.tilt * 0.95; q.aim.rotation.x += r.tilt * 0.3; q.torso.rotation.y -= r.tilt * 0.5; q.head.rotation.y = -r.tilt * 0.55; q.aim.position.z = this.kick * 0.07;
    // Slide: sit back with the legs forward. Sprint: lean in with the weapon lowered. Dazzled: arm over the eyes.
    const to = (v: number, on: boolean | undefined, rate: number) => v + ((on && p.alive ? 1 : 0) - v) * ease(rate, dt);
    this.slid = to(this.slid, p.slide, 16); this.rush = to(this.rush, p.sprint, 9); this.daze = to(this.daze, p.blind, 10);
    if (this.slid > 0.01) { const d = this.slid; q.root.position.y -= 0.5 * d; q.root.rotation.x += 0.42 * d; q.legL.rotation.x += (1.25 - q.legL.rotation.x) * d; q.legR.rotation.x += (0.75 - q.legR.rotation.x) * d; q.aim.rotation.x -= 0.4 * d; q.head.rotation.x -= 0.4 * d; }
    if (this.rush > 0.01) { q.torso.rotation.x -= 0.2 * this.rush; q.aim.rotation.x -= 0.55 * this.rush; q.aim.rotation.y += 0.45 * this.rush; }
    if (this.daze > 0.01) { q.head.rotation.x -= 0.35 * this.daze; q.head.rotation.y += Math.sin(this.walk + p.x) * 0.2 * this.daze; q.armL.rotation.x += 1.5 * this.daze; }
    q.pack.visible = p.carrier; this.shadow.visible = p.alive && p.ground;
    if (this.tag) this.tag.visible = p.alive;
    const key = `${p.weapon}${p.gold}`;
    if (key !== this.gunKey) {
      this.gunKey = key; q.gun.clear(); q.mag.clear(); q.mag.add(makeMag(WEAPONS[p.weapon].id)); const g = makeGun(WEAPONS[p.weapon].id, p.gold ? GOLDEN : this.gear[3 + p.weapon]); g.mesh.scale.setScalar(1.15); q.gun.add(g.mesh);
      this.muzzle.position.set(0, 0.07, g.muzzle * 1.15); q.gun.add(this.muzzle);
    }
  }
  muzzleAt() { return this.muzzle.getWorldPosition(new THREE.Vector3()); }
}

export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(70, 1, 0.08, 500); fx: Fx;
  hands = new THREE.Scene(); handCam = new THREE.PerspectiveCamera(58, 1, 0.02, 10); private handRoot = new THREE.Group(); private handKey = ''; private handKick = 0; private handMuzzle = -0.5; private sway = 0; private handL = new THREE.Group(); private handMag = new THREE.Group(); private boxes: THREE.Mesh[] = [];
  blob: THREE.Material; bomb: THREE.Mesh; private crates = new Map<number, THREE.Group>(); private jars = new Map<number, THREE.Mesh>(); private fog = new THREE.Fog('#cfe9dc', 60, 230); private beam: THREE.Mesh;
  /** Share of a full sprint or slide, which widens the view a little. */
  rush = 0;
  private ratio = 1; private slow = 0; private frames = 0; shake = 0; private time = 0; rig = new Rig(); map: GameMap = MAPS[0]; private level: THREE.Group | null = null; private clear = '#cfe9dc';

  constructor(canvas: HTMLCanvasElement, private lite = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = !lite; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false; this.renderer.autoClear = false;
    this.scene.fog = this.fog;
    this.setMap(MAPS[0]);
    this.blob = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    this.fx = new Fx(this.scene);
    this.bomb = new THREE.Mesh(boomboxGeo(), vinyl); this.bomb.visible = false; this.scene.add(this.bomb);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 8, 1, true).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: '#f6c945', transparent: true, opacity: 0.4, depthWrite: false })); this.beam.visible = false; this.scene.add(this.beam);
    this.hands.add(new THREE.HemisphereLight('#eaf6ff', '#d9a86a', 1.9)); const l = new THREE.DirectionalLight('#ffe9c2', 2.4); l.position.set(2, 4, 3); this.hands.add(l, this.handRoot);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  setMap(m: GameMap) {
    if (this.level && this.map === m) return;
    if (this.level) {
      this.scene.remove(this.level);
      this.level.traverse((o) => {
        const q = o as THREE.Mesh; q.geometry?.dispose();
        if (q.material) { const mat = q.material as THREE.MeshLambertMaterial; mat.map?.dispose(); mat.dispose(); }
        if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).dispose();
      });
    }
    const { group, fog } = buildLevel(m); this.map = m; this.level = group;
    this.boxes = m.ammoSpots.map(([x, z], i) => { const b = new THREE.Mesh(ammoGeo(), vinyl); b.position.set(x, m.floorAt(x, z), z); b.rotation.y = i * 1.3; group.add(b); return b; }); this.clear = fog; this.scene.add(group);
    this.renderer.shadowMap.needsUpdate = true; this.setFog(false);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.lite ? 1 : 2) * this.ratio); this.renderer.setSize(w, h, false);
    this.cam.aspect = this.handCam.aspect = w / h; this.handCam.fov = w < h ? 74 : 58; this.cam.updateProjectionMatrix(); this.handCam.updateProjectionMatrix();
  }
  /** Lowers the resolution on phones that cannot hold a smooth frame rate. */
  pace(dt: number) {
    this.frames++; if (dt > 1 / 48) this.slow++;
    if (this.frames < 90) return;
    const share = this.slow / this.frames; this.frames = this.slow = 0; this.good = share < 0.04 ? this.good + 1 : 0;
    if (share > 0.35 && this.ratio > 0.5) { this.ratio = Math.max(0.5, this.ratio - 0.12); this.tries++; this.resize(); }
    // Sharpen again after a long smooth stretch, for example once a hot phone has cooled down.
    else if (this.good > 12 * this.tries && this.ratio < 1) { this.ratio = Math.min(1, this.ratio + 0.12); this.good = 0; this.resize(); }
  }
  private good = 0; private tries = 1;
  /** Simple graphics for older devices: no shadows and at most one pixel per point. */
  setLite(on: boolean) {
    if (on === this.lite) return;
    this.lite = on; this.renderer.shadowMap.enabled = !on; this.renderer.shadowMap.needsUpdate = true;
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; }); this.resize();
  }
  setFog(thick: boolean) { this.fog.near = thick ? 3 : 60; this.fog.far = thick ? 19 : 230; this.fog.color.set(thick ? '#c9dba0' : this.clear); }

  third(x: number, y: number, z: number, yaw: number, pitch: number, zoom: number, dt: number) {
    const back = this.rig.third(this.map, x, y, z, yaw, pitch, zoom, dt);
    this.cam.position.set(this.rig.x, this.rig.camY, this.rig.z); this.look(yaw, pitch, zoom, dt); return back;
  }
  first(x: number, y: number, z: number, yaw: number, pitch: number, zoom: number, dt: number) { this.cam.position.set(x, this.rig.height(y, dt) + EYE - this.rig.drop, z); this.look(yaw, pitch, zoom, dt); }
  private look(yaw: number, pitch: number, zoom: number, dt: number) {
    // Shake is a smooth wobble rather than a random jump every frame.
    const j = Math.min(1.5, this.shake) ** 2 * 0.016, t = this.time;
    this.cam.rotation.set(pitch + (Math.sin(t * 41) + Math.sin(t * 27.3)) * j * 0.5, yaw + (Math.sin(t * 35.7 + 1) + Math.sin(t * 23.1)) * j * 0.5, 0, 'YXZ');
    const base = (this.cam.aspect < 1 ? 82 : 66) + 6 * this.rush, f = (2 * Math.atan(Math.tan((base * Math.PI) / 360) / zoom) * 180) / Math.PI;
    const n = this.cam.fov + (f - this.cam.fov) * ease(16, dt); if (Math.abs(n - this.cam.fov) > 0.01) { this.cam.fov = n; this.cam.updateProjectionMatrix(); }
  }
  /** Close view of one figure, beside or above the wardrobe panel. */
  mirror() {
    const land = this.cam.aspect > 1; this.cam.fov = land ? 38 : 44; this.cam.position.set(32, 1.5, land ? 57.6 : 59.2); this.cam.updateProjectionMatrix();
    this.cam.lookAt(land ? 30.9 : 32, land ? 1.05 : 0.1, 53);
  }
  orbit(t: number) {
    const a = Math.sin(t * 0.12) * 0.12, land = this.cam.aspect > 1;
    this.cam.position.set(31.4 + Math.sin(a) * 5, 1.35, 57.2); this.cam.fov = land ? 46 : 62; this.cam.updateProjectionMatrix();
    this.cam.lookAt(land ? 30.1 : 31.3, land ? 1.3 : 0.35, 52);
  }

  handsUpdate(role: Role, look: Look, weapon: number, skin: number, dt: number, moving: number, reload: number, yawV: number) {
    const key = `${role},${weapon},${skin},${look[3]}`;
    if (key !== this.handKey) {
      this.handKey = key; this.handRoot.clear();
      const g = makeGun(WEAPONS[weapon].id, skin); this.handMuzzle = g.muzzle; this.handRoot.add(g.mesh);
      this.handL.clear(); this.handMag.clear(); this.handMag.add(makeMag(WEAPONS[weapon].id)); this.handMag.position.set(-0.03, 0.08, -0.27); this.handL.add(this.handMag); this.handRoot.add(this.handL);
      const c = role === RAIDER ? ['#4b2e55', '#e8553a'] : ['#f6c945', '#1b8a84']; if (look[3]) c[0] = LOOK.accent[look[3]];
      const mat = (h: string) => new THREE.MeshPhongMaterial({ color: h, shininess: 38, specular: '#333' });
      const mitt = new THREE.SphereGeometry(0.075, 14, 10), arm = new THREE.CapsuleGeometry(0.062, 0.4, 4, 10);
      for (const [x, y, z, rx, rz] of [[0.02, -0.08, 0.05, 1.25, 0.25], [-0.06, -0.05, -0.27, 1.05, -0.65]]) { const m = new THREE.Mesh(mitt, mat(c[0])); m.position.set(x, y, z); const a = new THREE.Mesh(arm, mat(c[1])); a.position.set(x + (rz > 0 ? 0.07 : -0.16), y - 0.12, z + 0.25); a.rotation.set(rx, 0, rz); (rz > 0 ? this.handRoot : this.handL).add(m, a); }
    }
    this.sway += dt * 9 * moving; this.handKick = Math.max(0, this.handKick - dt * 8);
    const r = reloadPose(reload), narrow = this.cam.aspect < 1;
    this.handRoot.position.set((narrow ? 0.14 : 0.27) + Math.cos(this.sway) * 0.008 * moving - yawV * 0.02, -0.26 - r.tilt * 0.07 + r.tap * 0.035 + Math.abs(Math.sin(this.sway)) * 0.012 * moving - this.rush * 0.06, -0.6 + this.handKick * 0.08);
    this.handRoot.rotation.set(this.handKick * 0.12 - r.tilt * 0.1, 0.05 + r.tilt * 0.3 + this.rush * 0.35, r.tilt * 0.5);
    this.handL.position.set(-r.reach * 0.1, -r.reach * 0.42, r.reach * 0.12); this.handMag.visible = r.mag;
  }
  handsKick() { this.handKick = 1; }
  handMuzzleWorld() { const v = new THREE.Vector3(0, 0.06, this.handMuzzle).applyMatrix4(this.handRoot.matrixWorld); return v.multiplyScalar(1).applyQuaternion(this.cam.quaternion).add(this.cam.position); }

  items(boxes: number[], crates: number[][], jars: number[][], bomb: { s: string; x: number; y: number; z: number; t: number }, dt: number) {
    this.time += dt;
    this.boxes.forEach((b, i) => { b.visible = boxes[i] !== 0; });
    const sync = <T extends THREE.Object3D>(map: Map<number, T>, ids: Set<number>) => { for (const [id, m] of map) if (!ids.has(id)) { this.scene.remove(m); map.delete(id); } };
    sync(this.crates, new Set(crates.map((c) => c[0]))); sync(this.jars, new Set(jars.map((c) => c[0])));
    for (const [id, x, z, y] of crates) {
      let g = this.crates.get(id);
      if (!g) { g = new THREE.Group(); g.add(new THREE.Mesh(crateGeo(), vinyl)); const chute = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 6, 0, 6.29, 0, 1.4), new THREE.MeshLambertMaterial({ color: '#f6c945', side: THREE.DoubleSide })); chute.position.y = 1.55; g.add(chute); this.crates.set(id, g); this.scene.add(g); }
      g.children[1].visible = y > 0; g.position.set(x, this.map.floorAt(x, z) + (y > 0 ? y : 0.1 + Math.sin(this.time * 2.5 + id) * 0.08), z); g.rotation.y = this.time * 0.9 + id;
    }
    for (const [id, x, y, z, kind] of jars) { let m = this.jars.get(id); if (!m) { m = new THREE.Mesh(nadeGeo(kind ?? 0), vinyl); this.jars.set(id, m); this.scene.add(m); m.position.set(x, y, z); } m.position.lerp(new THREE.Vector3(x, y, z), ease(30, dt)); m.rotation.x += dt * 9; m.rotation.z += dt * 5; }
    const on = bomb.s === 'dropped' || bomb.s === 'planted'; this.beam.visible = on; this.bomb.visible = on || bomb.s === 'menu';
    if (this.bomb.visible) { this.bomb.position.set(bomb.x, bomb.y, bomb.z); const p = bomb.s === 'planted' ? 1 + Math.max(0, Math.sin(this.time * (9 + (28 - bomb.t) * 0.5))) * 0.13 : 1; this.bomb.scale.set(1.2 / Math.sqrt(p), 1.2 * p, 1.2 / Math.sqrt(p)); this.beam.position.copy(this.bomb.position); }
  }

  private zones = new Map<number, THREE.Group>();
  /** Flour clouds and burning sauce: id, kind, x, y, z, radius, seconds left. */
  patches(list: number[][], total: number[]) {
    for (const [id, g] of this.zones) if (!list.some((z) => z[0] === id)) { this.scene.remove(g); this.zones.delete(id); }
    for (const [id, kind, x, y, z, r, left] of list) {
      let g = this.zones.get(id);
      if (!g) {
        g = new THREE.Group(); g.position.set(x, y, z);
        if (kind === 0) for (let n = 0; n < 17; n++) { const a = n * 2.4, q = n ? Math.sqrt(n / 17) : 0, m = new THREE.Mesh(PUFF, FLOUR[n % 2]); m.position.set(Math.cos(a) * r * 0.66 * q, (n % 3) * 0.85 - 0.55, Math.sin(a) * r * 0.66 * q); m.userData.s = r * (0.44 + (n % 4) * 0.045); g.add(m); }
        else { const p = new THREE.Mesh(POOL, SAUCE); p.scale.setScalar(r); p.position.y = 0.035; g.add(p); for (let n = 0; n < 22; n++) { const a = n * 2.4, q = Math.sqrt((n + 0.5) / 22) * r * 0.88, m = new THREE.Mesh(FLAME, FIRE[n % 3]); m.position.set(Math.cos(a) * q, 0, Math.sin(a) * q); m.userData.s = 0.7 + (n % 5) * 0.16; g.add(m); } }
        this.zones.set(id, g); this.scene.add(g);
      }
      const age = total[kind] - left, open = Math.min(1, age / (kind ? 0.35 : 0.7)) * Math.min(1, left / 0.8), k = open * (2 - open), t = this.time;
      g.children.forEach((c, n) => {
        const s = c.userData.s as number | undefined; if (s === undefined) { c.scale.setScalar(r * k); return; }
        if (kind === 0) c.scale.setScalar(Math.max(0.01, s * k * (1 + Math.sin(t * 1.1 + n * 1.7) * 0.05))); else { const h = Math.max(0.01, s * k * (0.75 + 0.35 * Math.sin(t * 11 + n * 2.1))); c.scale.set(k * 0.9 + 0.01, h, k * 0.9 + 0.01); c.rotation.z = Math.sin(t * 7 + n) * 0.14; }
      });
    }
  }

  private arc: THREE.InstancedMesh | null = null; private spot: THREE.Mesh | null = null;
  /** Dots along the way a grenade would fly, with a ring where it ends up. Null hides them. */
  aimArc(from: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null, fuse: number, lands: boolean, moon: boolean) {
    if (!this.arc) {
      if (!from) return;
      const mat = new THREE.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.9, fog: false });
      this.arc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), mat, 48); this.arc.frustumCulled = false; this.spot = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 28).rotateX(Math.PI / 2), mat); this.scene.add(this.arc, this.spot);
    }
    this.arc.visible = this.spot!.visible = !!from; if (!from) return;
    const j = { ...from }, m = new THREE.Matrix4(), dt = TICK; let n = 0;
    for (let t = 0; t < fuse; t += dt) { const h = fly(this.map, j, moon ? 6 : NADE_GRAVITY, dt); if (n < 48) this.arc.setMatrixAt(n++, m.makeTranslation(j.x, j.y, j.z)); if (lands && h?.ny) break; }
    this.arc.count = n; this.arc.instanceMatrix.needsUpdate = true; this.spot!.position.set(j.x, Math.max(this.map.floorAt(j.x, j.z) + 0.05, j.y), j.z);
  }

  render(withHands: boolean, dt: number) {
    this.shake = Math.max(0, this.shake - dt * 3); this.fx.update(dt);
    paintTime(this.time);
    this.renderer.clear(); this.renderer.render(this.scene, this.cam);
    if (withHands) { this.renderer.clearDepth(); this.renderer.render(this.hands, this.handCam); }
  }
}

/** Small pictures for cards, inventory and shop. Made on demand and kept. */
export class Thumbs {
  private r: THREE.WebGLRenderer | null = null; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 2, 0.1, 20); private cv = document.createElement('canvas'); private done = new Map<string, string>();
  constructor() {
    this.cv.width = 280; this.cv.height = 140;
    this.scene.add(new THREE.HemisphereLight('#fff', '#c9a87a', 2.6)); const l = new THREE.DirectionalLight('#fff', 2.4); l.position.set(2, 3, 1); this.scene.add(l);
  }
  private shoot(key: string, make: () => THREE.Object3D, frame: (box: THREE.Box3) => void) {
    let url = this.done.get(key); if (url) return url;
    this.r ??= new THREE.WebGLRenderer({ canvas: this.cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    const o = make(); this.scene.add(o); o.updateMatrixWorld(true); frame(new THREE.Box3().setFromObject(o)); this.r.render(this.scene, this.cam); this.scene.remove(o);
    url = this.cv.toDataURL('image/png'); this.done.set(key, url); return url;
  }
  /** `skin` as in makeGun. */
  gun(weapon: number, skin = 0) {
    return this.shoot(`g${weapon},${skin}`, () => makeGun(WEAPONS[weapon].id, skin).mesh, (b) => {
      const m = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), d = Math.max(z.z * 1.25, z.y * 2.8) + 0.25;
      this.cam.position.set(m.x + d * 0.98, m.y + d * 0.25, m.z - d * 0.3); this.cam.lookAt(m);
    });
  }
  item(q: Item) {
    if (q.kind === 'gun') return this.gun(q.gun, ITEMS.indexOf(q) + 1);
    return this.shoot(q.id, () => {
      const look: Look = [1, q.kind === 'hat' ? q.model! : 7, q.kind === 'face' ? q.model! : 6, 0], p = makeFighter(q.case === 1 ? 0 : 1, look, [0, 0, q.kind === 'suit' ? ITEMS.indexOf(q) + 1 : 0]);
      if (q.kind !== 'suit') { const g = new THREE.Group(); p.head.position.set(0, 0, 0); g.add(p.head); return g; }
      return p.root;
    }, () => {
      const [y, d] = q.kind === 'suit' ? [0.98, 3.2] : q.kind === 'hat' ? [0.52, 2.75] : [0.32, 1.75];
      this.cam.position.set(d * 0.42, y + d * 0.12, -d * 0.9); this.cam.lookAt(0, y, 0);
    });
  }
  box(c: number) { return this.shoot(`c${c}`, () => new THREE.Mesh(caseGeo(CASES[c].colors[0], CASES[c].colors[1]), vinyl), () => { this.cam.position.set(1.7, 1.55, -2.75); this.cam.lookAt(0, 0.42, 0); }); }
  nade(kind: number) { return this.shoot(`n${kind}`, () => new THREE.Mesh(nadeGeo(kind), vinyl), () => { this.cam.position.set(0.92, 0.4, -0.66); this.cam.lookAt(0, 0.03, 0); }); }
  /** Gives the graphics memory back before a match. Finished pictures stay. */
  rest() { this.r?.dispose(); this.r?.forceContextLoss(); this.r = null; this.cv = Object.assign(document.createElement('canvas'), { width: 280, height: 140 }); }
}
