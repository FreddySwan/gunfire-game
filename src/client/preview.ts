// One weapon, or one person who tries something on, up close and free to turn. It is drawn by the renderer of the game onto the same
// canvas, which style.css lifts above the menus meanwhile, so it needs neither a second context nor pictures of its own.
import * as THREE from 'three';
import { LOOK, WEAPONS, type Role } from '../sim/config.ts';
import { ITEMS, RANKS, dress, slotOf, type Item } from '../sim/items.ts';
import { $ } from './hud.ts';
import { settings } from './input.ts';
import { FighterView } from './fighter.ts';
import { Gun } from './guns.ts';
import { LITE } from './look.ts';
import { Turn, hold } from './turn.ts';
import type { Stage, Thumbs } from './view.ts';
import { myGear } from './wallet.ts';

/** Half the width and height of what has to fit, and the height of its middle. */
interface Fit { x: number; y: number; mid: number }
const BODY: Fit = { x: 0.62, y: 1, mid: 0.93 };
/** What people hold in their hands while they show their clothes, for each side. The same as on the outfit screen. */
const HELD = [7, 9];

export class Preview {
  readonly turn = new Turn(matchMedia('(prefers-reduced-motion:reduce)').matches);
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(26, 1, 0.05, 60); private table = new THREE.Group(); private fit = BODY;
  private gun: Gun | null = null; private man: FighterView | null = null; private item: Item | null = null; private side: Role = 0;

  constructor(private stage: Stage, private thumbs: Thumbs) {
    // The same lights as for the small pictures, so that no new shaders have to be built.
    const l = new THREE.DirectionalLight('#fff', LITE ? 2.4 : 3); l.position.set(-1.2, 3, 2.4); this.scene.add(new THREE.HemisphereLight('#fff', '#c9a87a', LITE ? 2.6 : 0.9), l, this.table);
    hold($('turn'), this.turn); addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.item) $('detail').click(); });
  }
  get on() { return !!this.item; }

  /** Shows an item. Clothes are worn by the player's own figure on one of the sides. */
  open(q: Item, side: Role = settings.side) {
    const again = this.item === q; this.clear(); this.item = q; this.side = side; $('detail').classList.add('look'); $('turn').hidden = false; this.backdrop(RANKS[q.rank].color);
    if (q.kind === 'gun') {
      this.gun = new Gun(WEAPONS[q.gun].id, ITEMS.indexOf(q) + 1); const box = new THREE.Box3().setFromObject(this.gun.mesh), size = box.getSize(new THREE.Vector3());
      this.gun.mesh.position.sub(box.getCenter(new THREE.Vector3())); this.table.add(this.gun.mesh); this.fit = { x: Math.max(size.z, size.y) * 0.54, y: size.y * 0.75, mid: 0 };
    } else {
      const gear = myGear().slice(); gear[slotOf(q)] = ITEMS.indexOf(q) + 1;
      // Some headgear would hide a mask or glasses.
      const look = dress(settings.look, gear); if (q.kind === 'face') look[1] = BARE;
      this.man = new FighterView(side, look, this.stage.blob, gear, LITE ? 1 : 0); this.table.add(this.man.group); this.fit = BODY;
    }
    if (!again) this.turn.reset(q.kind === 'gun' ? { yaw: -Math.PI / 2 - 0.3, pitch: 0.2, zoom: 1, low: -1.4, high: 1.4, near: 5 } : q.kind === 'suit' ? { yaw: 0.3, pitch: 0.08, zoom: 1, low: -0.05, high: 1.2, near: 7 } : { yaw: 0.45, pitch: 0.06, zoom: 4.6, panY: 0.72, low: -0.25, high: 1.2, near: 8 });
  }
  /** Shows the same clothes in the colours of the other side. */
  swap(side: Role) { if (this.item) this.open(this.item, side); }
  get role() { return this.side; }

  /** Draws it, if something is open. Hiding the card is enough to close it. */
  frame(dt: number) {
    if (!this.item) return false; if ($('detail').hidden) { this.close(); return false; }
    const { turn, cam, fit } = this, box = $('turn').getBoundingClientRect(), w = innerWidth, h = innerHeight, tan = Math.tan((cam.fov * Math.PI) / 360);
    turn.update(dt); this.table.rotation.y = turn.angle; this.man?.update({ x: 0, y: 0, z: 0, yaw: Math.PI, pitch: 0, alive: true, ground: true, gold: false, weapon: HELD[this.side], calm: true }, dt);
    // Far enough away to fit into the part of the screen that is free, and in the middle of it.
    const d = Math.max((fit.y * 1.1 * h) / (tan * Math.max(80, box.height)), (fit.x * 1.1 * h) / (tan * Math.max(80, box.width))) + (this.gun ? 0 : 0.2), s = Math.sin(turn.pitch), c = Math.cos(turn.pitch), y = turn.panY * fit.y;
    // People are followed from head to foot, weapons across the screen.
    cam.position.set(turn.panX * fit.x, fit.mid + s * d + (this.man ? y : y * c), c * d - (this.man ? 0 : y * s)); cam.rotation.set(-turn.pitch, 0, 0);
    cam.aspect = w / h; cam.zoom = turn.zoom; cam.setViewOffset(w, h, w / 2 - (box.left + box.width / 2), h / 2 - (box.top + box.height / 2), w, h);
    this.scene.environment = this.thumbs.sky; this.stage.show(this.scene, cam, dt); return true;
  }

  private clear() { this.gun?.mesh.removeFromParent(); this.gun?.dispose(); this.gun = null; this.man?.dispose(); this.man = null; (this.scene.background as THREE.Texture | null)?.dispose(); this.scene.background = null; }
  /** Gives back everything that was made for it. */
  close() { if (!this.item) return; this.clear(); this.item = null; $('detail').classList.remove('look'); $('turn').hidden = true; }

  /** A soft light behind it in the colour of its rank. */
  private backdrop(color: string) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 58, 4, 64, 64, 86), at = (k: number) => `#${new THREE.Color('#20251a').lerp(new THREE.Color(color), k).getHexString()}`;
    r.addColorStop(0, at(0.3)); r.addColorStop(0.55, at(0.1)); r.addColorStop(1, '#12150e'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.scene.background = t;
  }
}
/** The free choice of headgear that leaves the face open. */
const BARE = LOOK.hat.length - 1;
