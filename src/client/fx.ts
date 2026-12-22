// Pooled effects: confetti, tracers, flashes and rings.
import * as THREE from 'three';

const COLORS = ['#e8553a', '#f6c945', '#1b8a84', '#7b3fa0', '#ffffff', '#6fae3a', '#2f7fb8'].map((c) => new THREE.Color(c));
const MAX = 420, TR = 60;

export class Fx {
  private bits: THREE.InstancedMesh; private p = Array.from({ length: MAX }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0, life: 0, fl: 0 })); private n = 0; private busy = 0; private lit = 0;
  private lines: THREE.InstancedMesh; private tr = Array.from({ length: TR }, () => ({ life: 0, max: 1, m: new THREE.Matrix4(), len: 0, a: new THREE.Vector3(), q: new THREE.Quaternion(), w: 1 })); private tn = 0;
  private rings: { m: THREE.Mesh; t: number; r: number }[] = []; private flashes: { m: THREE.Mesh; t: number }[] = [];
  private o = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.02, 0.16), new THREE.MeshBasicMaterial(), MAX);
    this.lines = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3b8', transparent: true, opacity: 0.85 }), TR);
    for (const m of [this.bits, this.lines]) { m.frustumCulled = false; scene.add(m); }
    for (let i = 0; i < MAX; i++) this.bits.setColorAt(i, COLORS[i % COLORS.length]);
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: '#ffd873', transparent: true, depthWrite: false })); m.visible = false; scene.add(m); this.rings.push({ m, t: 9, r: 1 }); }
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: '#fff0a0' })); m.visible = false; scene.add(m); this.flashes.push({ m, t: 9 }); }
  }

  confetti(x: number, y: number, z: number, n: number, v = 4) {
    this.busy = 2.6;
    for (let i = 0; i < n; i++) {
      const q = this.p[this.n++ % MAX], a = Math.random() * 6.28, u = Math.random() * v;
      Object.assign(q, { x, y, z, vx: Math.cos(a) * u, vy: 1 + Math.random() * v, vz: Math.sin(a) * u, r: Math.random() * 6, s: 0.6 + Math.random(), life: 1.2 + Math.random() * 1.2, fl: y - 3 });
    }
  }
  tracer(a: THREE.Vector3, b: THREE.Vector3, w = 1) {
    const t = this.tr[this.tn++ % TR], d = b.clone().sub(a);
    t.len = d.length(); if (t.len < 0.4) return;
    t.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()); t.a.copy(a).add(b).multiplyScalar(0.5); t.life = t.max = 0.09; t.w = w; this.lit = 0.2;
  }
  flash(p: THREE.Vector3) { const f = this.flashes.find((q) => q.t > 0.05) ?? this.flashes[0]; f.t = 0; f.m.position.copy(p); f.m.rotation.set(Math.random() * 3, Math.random() * 3, 0); f.m.visible = true; }
  boom(x: number, y: number, z: number, r: number) {
    const q = this.rings.find((o) => o.t > 0.4) ?? this.rings[0]; q.t = 0; q.r = r; q.m.position.set(x, y, z); q.m.visible = true;
    this.confetti(x, y + 0.3, z, Math.min(160, Math.round(r * 16)), 4 + r);
  }

  /** Bright sparkle that spreads out, for a glitter ball. */
  sparkle(x: number, y: number, z: number) { const q = this.rings.find((o) => o.t > 0.4) ?? this.rings[0]; q.t = 0; q.r = 2.4; q.m.position.set(x, y, z); q.m.visible = true; this.confetti(x, y, z, 120, 8); }

  update(dt: number) {
    const o = this.o;
    // Nothing in the air: skip the work and the upload to the graphics chip.
    this.busy -= dt; this.lit -= dt; this.bits.visible = this.busy > 0; this.lines.visible = this.lit > 0;
    if (this.bits.visible) for (let i = 0; i < MAX; i++) {
      const q = this.p[i];
      if (q.life > 0) {
        q.life -= dt; q.vy = Math.max(-2.2, q.vy - 9 * dt); q.vx *= 1 - 1.6 * dt; q.vz *= 1 - 1.6 * dt;
        q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt; q.r += dt * 7;
      }
      o.position.set(q.x, q.y, q.z); o.rotation.set(q.r, q.r * 0.7, 0); o.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 2) : 0); o.updateMatrix(); this.bits.setMatrixAt(i, o.matrix);
    }
    if (this.bits.visible) this.bits.instanceMatrix.needsUpdate = true;
    if (this.lines.visible) for (let i = 0; i < TR; i++) {
      const t = this.tr[i]; t.life -= dt; const k = Math.max(0, t.life / t.max);
      o.position.copy(t.a); o.quaternion.copy(t.q); o.scale.set(k * t.w, k * t.w, t.life > 0 ? t.len : 0); o.updateMatrix(); this.lines.setMatrixAt(i, o.matrix);
    }
    if (this.lines.visible) this.lines.instanceMatrix.needsUpdate = true;
    for (const q of this.rings) { if (q.t > 0.4) { q.m.visible = false; continue; } q.t += dt; const k = q.t / 0.4; q.m.scale.setScalar(q.r * (0.25 + 0.75 * Math.sqrt(k))); (q.m.material as THREE.MeshBasicMaterial).opacity = 0.65 * Math.max(0, 1 - k); }
    for (const f of this.flashes) { f.t += dt; if (f.t > 0.05) f.m.visible = false; }
  }
}
