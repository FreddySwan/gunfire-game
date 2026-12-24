// Weapons in somebody's hands: parts that move, and rounds that disappear as they are fired.
import * as THREE from 'three';
import { ITEMS, type Paint } from '../sim/items.ts';
import { stuff } from './body.ts';
import { crude } from './crude.ts';
import { LITE, TOUCH } from './look.ts';
import { readPack, type Pack, type Shape } from './kit.ts';
import { BLOWS, reloadAt, swingAt, type P3, type Reload } from './anim.ts';
import { DEFS, PAINT, type Def, type Shell } from './arsenal.ts';
import { dyeOf, gearMaterial } from './paint.ts';
import url from './assets/guns.gz?url';

const GOLD: Paint = { p: 'solid', c: ['#f7cd78', '#4a4136', '#f7cd78'] }, AS_IT_IS: Paint = { p: 'solid', c: ['#ffffff', '#ffffff', '#ffffff'] };
/** Skin number for the golden weapon a card or crate can give. It always shows, so others are warned. */
export const GOLDEN = -1;

let pack: Pack & { cuts: Record<string, number[]> };
/** Loads the models. Call it once, before the first weapon is made. Returns the surfaces they need. */
export async function loadGuns() { pack = await readPack<{ cuts: Record<string, number[]> }>(url); return pack.surfaces; }
/** A model with its surfaces found in the stack. */
export function geometryOf(s: Shape, surfaces: string[]) {
  const g = new THREE.BufferGeometry(), mat = s.mat.slice(); for (let i = 0; i < mat.length; i += 4) mat[i] = stuff.layer(surfaces[mat[i]]);
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2));
  g.setAttribute('mat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('tint', new THREE.BufferAttribute(s.tint, 4)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); g.computeBoundingSphere(); return g;
}
interface Model { body: THREE.BufferGeometry[]; /** For weak devices, from further away. */ rough: THREE.BufferGeometry | null; clip: THREE.BufferGeometry[]; bolt: THREE.BufferGeometry | null; rounds: THREE.BufferGeometry | null; glass: THREE.BufferGeometry | null; cut: number[] }
const models = new Map<string, Model>();
function model(id: string): Model {
  let q = models.get(id); if (q) return q;
  const of = (part: string) => (pack.models[`${id}-${part}`] ?? []).map((s) => geometryOf(s, pack.surfaces));
  const far = pack.models[`${id}-body`]?.[1];
  q = { body: of('body'), rough: far && (LITE || TOUCH) ? geometryOf(crude(far, 420), pack.surfaces) : null, clip: of('clip'), bolt: of('bolt')[0] ?? null, rounds: of('round')[0] ?? null, glass: of('glass')[0] ?? null, cut: pack.cuts[id] ?? [0] }; models.set(id, q); return q;
}
/** Anything else from the same file, coarser when seen from far away. */
export const modelOf = (name: string, far = false) => { const m = model(name), b = m.body; return (far && m.rough) || (b[far || LITE ? 1 : 0] ?? b[0]); };
/** Same vertices, its own number of them to draw. */
const own = (g: THREE.BufferGeometry) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(g.index); q.boundingSphere = g.boundingSphere; return q; };

/** One weapon in somebody's hands. */
export class Gun {
  readonly mesh = new THREE.Group(); readonly muzzle: number; readonly def: Def;
  private clip = new THREE.Group(); private body: THREE.Mesh; private box: THREE.Mesh | null = null; private bolt: THREE.Mesh | null = null; private glass: THREE.Mesh | null = null; private away = false; private rounds: THREE.Mesh | null = null; private m: Model;
  private cycle = 9; private turn = 0; private shown = -1; private was = 0; private thrown = true;
  /** Called when an empty case flies out, and when the old magazine drops. */
  onShell: ((kind: Shell) => void) | null = null; onDrop: ((clip: THREE.Object3D) => void) | null = null;

  constructor(id: string, skin = 0) {
    // Some skins of the melee weapon change its shape.
    const item = ITEMS[skin - 1]; id = item?.shape ?? (id === 'blade' ? 'machete' : id); this.def = DEFS[id]; this.m = model(id); this.muzzle = this.def.muzzle;
    const [a, t] = PAINT[id] ?? [], dye = dyeOf(skin === GOLDEN ? GOLD : item?.paint ?? (a ? { p: 'solid', c: [a, t, a] } : AS_IT_IS)); dye.bare = !a && skin !== GOLDEN && !item?.paint; dye.shine = skin === GOLDEN; const paint = gearMaterial(dye), mesh = (g: THREE.BufferGeometry) => new THREE.Mesh(g, paint);
    if (this.m.rounds) { this.rounds = mesh(own(this.m.rounds)); (this.def.fixed ? this.mesh : this.clip).add(this.rounds); }
    if (this.m.clip.length) this.clip.add(this.box = mesh(this.m.clip[0])); this.clip.visible = !this.def.loose;
    this.mesh.add(this.body = mesh(this.m.body[0]), this.clip); if (this.m.bolt) this.mesh.add(this.bolt = mesh(this.m.bolt));
    if (this.m.glass) this.mesh.add(this.glass = mesh(this.m.glass));
    this.fill(1);
  }
  /** How many rounds show for a share of the magazine. Never empty while one round is left. */
  fill(share: number) {
    if (!this.rounds) return; const all = this.m.cut.length - 1, n = Math.min(all, Math.ceil(share * all - 1e-6));
    if (n !== this.shown) { this.shown = n; this.rounds.geometry.setDrawRange(0, this.m.cut[n]); this.rounds.visible = n > 0 && !this.away; }
  }
  /** Seen from some way off, with fewer details and without the small parts. */
  set far(on: boolean) { if (on === this.away) return; this.away = on; this.body.geometry = (on && LITE && this.m.rough) || (this.m.body[on ? 1 : 0] ?? this.m.body[0]); if (this.glass && TOUCH) this.glass.visible = !on; if (this.bolt && TOUCH) this.bolt.visible = !on; if (this.box) this.box.geometry = this.m.clip[on ? 1 : 0] ?? this.m.clip[0]; if (this.rounds) this.rounds.visible = !on && this.shown > 0; }
  /** Looking through the sight: nothing in it is in the way. */
  set through(on: boolean) { if (this.glass) this.glass.visible = !on; }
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
      const old = this.clip.clone(), n = this.rounds ? this.clip.children.indexOf(this.rounds) : -1;
      if (n >= 0) { const g = own(this.m.rounds!); g.setDrawRange(0, this.m.cut[this.shown]); (old.children[n] as THREE.Mesh).geometry = g; }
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
  dispose() { this.rounds?.geometry.dispose(); }
}
export type { Shell };
