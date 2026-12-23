// Weapons in somebody's hands: parts that move, and rounds that disappear as they are fired.
import * as THREE from 'three';
import { ITEMS, type Paint } from '../sim/items.ts';
import { Build } from './build.ts';
import { glow, vinyl } from './look.ts';
import { paintMaterial } from './paint.ts';
import { BLOWS, reloadAt, swingAt, type P3, type Reload } from './anim.ts';
import { DEFS, INK, PAINT, type Def, type Shell } from './arsenal.ts';

const GOLD: Paint = { p: 'solid', c: ['#ffc928', '#fff2b0', '#ffc928'] };
/** Skin number for the golden weapon a card or crate can give. It always shows, so others are warned. */
export const GOLDEN = -1;

const PIPS = 5, PIP = ['#ff4a36', '#ffb02e', '#8df06a', '#8df06a', '#8df06a'];
/** Geometry of steps that can be hidden from the end: `cut[n]` is how much to draw for the first n. */
interface Steps { geo: THREE.BufferGeometry; cut: number[] }
function steps(n: number, make: (b: Build, i: number) => void): Steps {
  const b = new Build(), cut = [0]; for (let i = 0; i < n; i++) { make(b, i); cut.push(b.count); }
  return { geo: b.geo(), cut };
}
interface Model { body: THREE.BufferGeometry; far: THREE.BufferGeometry; clip: THREE.BufferGeometry; bolt: THREE.BufferGeometry | null; rounds: Steps; pips: Steps }
const models = new Map<string, Model>();
function model(id: string): Model {
  let q = models.get(id); if (q) return q;
  const d = DEFS[id], make = (f: (b: Build, m: string, t: string) => void, coarse = false) => { const b = new Build(); b.coarse = coarse; b.main = '#fffffe'; b.trims = ['#fffffd']; f(b, b.main, b.trims[0]); return b.geo(); }, [x, y, z] = d.pips;
  q = {
    body: make((b, m, t) => { d.body(b, m, t); if (!d.melee) b.soft(0.04, 0.02, PIPS * 0.019 + 0.012, INK, [x, y - 0.008, z], {}, 0.006); }), far: make((b, m, t) => { d.body(b, m, t); d.bolt?.(b, m, t); }, true), clip: make(d.clip), bolt: d.bolt ? make(d.bolt) : null, rounds: steps(d.n || 1, d.melee ? (b) => b.box(0.004, 0.004, 0.004, INK, [0, 0, 0]) : d.round),
    pips: steps(PIPS, (b, i) => b.box(0.026, 0.008, 0.013, PIP[i], [x, y + 0.003, z + ((PIPS - 1) / 2 - i) * 0.019])),
  };
  models.set(id, q); return q;
}
/** Same vertices, its own number of them to draw. */
const own = (g: THREE.BufferGeometry) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.boundingSphere = g.boundingSphere; return q; };

/** One weapon in somebody's hands. */
export class Gun {
  readonly mesh = new THREE.Group(); readonly muzzle: number; readonly def: Def;
  private clip = new THREE.Group(); private body: THREE.Mesh; private bolt: THREE.Mesh | null = null; private away = false; private rounds: THREE.Mesh; private pips: THREE.Mesh; private m: Model;
  private cycle = 9; private turn = 0; private shown = -1; private lit = -1; private was = 0; private thrown = true;
  /** Called when an empty case flies out, and when the old magazine drops. */
  onShell: ((kind: Shell) => void) | null = null; onDrop: ((clip: THREE.Object3D) => void) | null = null;

  constructor(id: string, skin = 0) {
    // Some skins of the melee weapon change its shape.
    id = ITEMS[skin - 1]?.shape ?? id; this.def = DEFS[id]; this.m = model(id); this.muzzle = this.def.muzzle;
    const [a, t] = PAINT[id] ?? PAINT.wrench, paint = paintMaterial((skin === GOLDEN ? GOLD : ITEMS[skin - 1]?.paint ?? { p: 'solid', c: [a, t, a] }) as Paint);
    this.rounds = new THREE.Mesh(own(this.m.rounds.geo), vinyl); this.pips = new THREE.Mesh(own(this.m.pips.geo), glow);
    this.clip.add(new THREE.Mesh(this.m.clip, paint)); (this.def.fixed ? this.mesh : this.clip).add(this.rounds); this.clip.visible = !this.def.loose;
    this.mesh.add(this.body = new THREE.Mesh(this.m.body, paint), this.clip, this.pips);
    if (this.m.bolt) this.mesh.add(this.bolt = new THREE.Mesh(this.m.bolt, paint));
    this.fill(1);
  }
  /** How many rounds and lights show for a share of the magazine. Never empty while one round is left. */
  fill(share: number) {
    const n = Math.min(this.def.n, Math.ceil(share * this.def.n - 1e-6)), l = Math.min(PIPS, Math.ceil(share * PIPS - 1e-6));
    if (n !== this.shown) { this.shown = n; this.rounds.geometry.setDrawRange(0, this.m.rounds.cut[n]); this.rounds.visible = n > 0; }
    if (l !== this.lit) { this.lit = l; this.pips.geometry.setDrawRange(0, this.m.pips.cut[l]); this.pips.visible = l > 0 && !this.away && !this.def.melee; }
  }
  /** Far away the small parts are left out. */
  set far(on: boolean) { if (on === this.away) return; this.away = on; this.body.geometry = on ? this.m.far : this.m.body; if (this.bolt) this.bolt.visible = !on; this.pips.visible = !on && this.lit > 0 && !this.def.melee; }
  private shots = 0; private dry = true;
  fire() { this.shots++; this.cycle = 0; this.thrown = false; }
  /** How far into a blow a melee weapon is, 0 for the others. */
  get swing() { return this.def.melee ? swingAt(this.cycle) : 0; }
  /** Which of its blows a melee weapon is in the middle of. */
  get blow() { const l = this.def.light ? BLOWS.light : BLOWS.heavy; return l[Math.max(0, this.shots - 1) % l.length]; }
  /** Moves the parts. `reload` runs from 0 to 1. Returns where the left hand goes and how the weapon tilts. */
  update(dt: number, share: number, reload: number): Reload {
    if (reload > 0 && this.was <= 0) this.dry = share <= 0;
    const d = this.def, r = reloadAt(reload, d, this.dry || !!d.loose);
    this.cycle += dt;
    // A bolt snaps back with the shot. A pump or a long bolt is worked by hand a moment later.
    const c = d.manual ? (this.cycle - 0.16) / 0.42 : this.cycle / 0.09, k = c > 0 && c < 1 ? Math.sin(Math.PI * Math.sqrt(c)) : 0;
    if (!this.thrown && c > (d.manual ? 0.4 : 0)) { this.thrown = true; if (d.shell) this.onShell?.(d.shell); }
    const back = Math.max(k * (d.manual ? 1 : 0.7), r.bolt) * d.pull;
    if (this.bolt) {
      if (d.step) { this.turn += (this.shots * d.step[1] - this.turn) * (1 - Math.exp(-dt * 22)); const a = this.turn + r.bolt * 3; this.bolt.rotation.z = a; this.bolt.position.set(d.step[0] * Math.sin(a), d.step[0] * (1 - Math.cos(a)), 0); } else if (d.turns) { this.turn += ((this.cycle < 0.3 ? 26 : 0) + r.bolt * 14) * dt; this.bolt.rotation.z = this.turn; this.bolt.position.set(d.turns * Math.sin(this.turn), d.turns * (1 - Math.cos(this.turn)), 0); }
      else this.bolt.position.z = back;
    }
    if (reload > 0.2 && this.was <= 0.2 && !d.loose && this.onDrop) {
      const old = this.clip.clone(), n = this.clip.children.indexOf(this.rounds);
      if (n >= 0) { const g = own(this.m.rounds.geo); g.setDrawRange(0, this.m.rounds.cut[this.shown]); (old.children[n] as THREE.Mesh).geometry = g; }
      this.onDrop(old);
    }
    this.was = reload;
    this.clip.visible = r.shown; this.clip.position.set(...r.clip);
    this.fill(reload <= 0 || reload >= 1 ? share : d.fixed ? (reload > 0.64 ? 1 : share) : reload > 0.3 ? 1 : share);
    if (d.manual && k && !d.turns && d.hold[2] === d.handle[2]) r.hand = [r.hand[0], r.hand[1], r.hand[2] + back];
    return r;
  }
  /** Where cases leave, in the weapon's own space. */
  get port(): P3 { return this.def.port ?? [0, 0, 0]; }
  dispose() { this.rounds.geometry.dispose(); this.pips.geometry.dispose(); }
}
export type { Shell };
