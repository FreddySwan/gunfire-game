import type { Look } from '../sim/config.ts';
import { LARGEST } from '../sim/map.ts';
import type { Badge } from '../sim/people.ts';

// Touch sticks and buttons, plus keyboard and mouse. Produces one state object.
/** Phones and tablets with 4 GB or less, or few cores, have graphics chips that cannot keep up with the full look. Safari has no deviceMemory and reports too few cores, so iPhones start with full graphics and rely on the adaptive resolution. */
function weak() {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  return memory !== undefined && matchMedia('(pointer: coarse)').matches && (memory <= 4 || navigator.hardwareConcurrency <= 4);
}
export interface Settings { sens: number; auto: boolean; first: boolean; /** View of team-mates after a knockout, once it was chosen. */ watchFirst?: boolean; mute: boolean; name: string; level: number; map: number; lang: '' | 'en' | 'uk'; look: Look; lite: boolean; /** Whether the look was already chosen for this device. */ tuned?: boolean; /** Frame rate in the corner. */ stats: boolean; /** Glow and film colours. Turned off by itself on slow devices. */ fancy: boolean; music: number; sfx: number; side: 0 | 1; badge: Badge; /** Class and main weapon of every new match. */ cls: number; arm: number }
export const settings: Settings = { sens: 1, auto: true, first: false, mute: false, name: '', level: 1, map: LARGEST, lang: '', look: [0, 0, 0, 0], lite: weak(), fancy: true, stats: matchMedia('(pointer: coarse)').matches, music: 0.7, sfx: 0.8, side: 0, badge: [0, 0], cls: 0, arm: 0 };
/** Pace while Shift is held, as a share of running speed. */
export const STROLL = 0.45;
/** Speed for a stick pushed `m` of the way: slow and precise first, running near the edge. */
export const stickSpeed = (m: number) => (m < 0.12 ? 0 : m < 0.55 ? 0.2 + ((m - 0.12) / 0.43) * 0.3 : Math.min(1, 0.5 + ((m - 0.55) / 0.35) * 0.5));
try { Object.assign(settings, JSON.parse(localStorage.getItem('gunfire') ?? '{}')); } catch { /* storage blocked */ }
// Once, also for those who played before this was known about their device. Afterwards their own choice counts.
if (!settings.tuned) { settings.tuned = true; if (weak()) settings.lite = true; }
export const saveSettings = () => { try { localStorage.setItem('gunfire', JSON.stringify(settings)); } catch { /* storage blocked */ } };

const $ = (id: string) => document.getElementById(id)!;

export class Input {
  mx = 0; mz = 0; lookX = 0; lookY = 0; touch = matchMedia('(pointer: coarse)').matches;
  /** Called when the player wants to look at the weapon. */
  onLook = () => {};
  down = { fire: false, jump: false, reload: false, jar: false, slide: false, skill: false, crouch: false };
  /** Chosen kind of grenade. Holding its button aims, letting go throws. */
  nade = 0; toss = false;
  /** Weapon to take out with the next command: 0 main, 1 pistol, 2 melee, -1 to keep the current one. */
  slot = -1;
  zoom = false; active = false;
  /** Knocked out and watching a team-mate: clicks and side keys pick another one. */
  watching = false; onWatch = (_: 1 | -1) => {};
  /** Number keys, and Enter or Space while waiting for the next life. */
  onDigit = (_: number) => {}; onDeploy = () => {};
  onView = () => {}; onScore = (_: boolean) => {}; onNade = (_: number) => {}; onSwap = () => {};
  private keys = new Set<string>(); private move = -1; private mox = 0; private moy = 0; private looks = new Map<number, [number, number]>();

  constructor(private surface: HTMLElement) {
    this.mode(this.touch);
    const stick = $('stick'), knob = $('knob');
    surface.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      if (e.pointerType === 'mouse') {
        this.mode(false);
        this.lock();
        if (this.watching) { if (e.button === 0) this.onWatch(1); if (e.button === 2) this.onWatch(-1); return; }
        if (e.button === 0) this.down.fire = true;
        if (e.button === 2) this.zoom = true;
        this.looks.set(e.pointerId, [e.clientX, e.clientY]);
        return;
      }
      this.mode(true); surface.setPointerCapture(e.pointerId);
      if (this.move < 0 && e.clientX < innerWidth * 0.45) {
        this.move = e.pointerId; this.mox = e.clientX; this.moy = e.clientY;
        stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; stick.classList.add('on');
      } else this.looks.set(e.pointerId, [e.clientX, e.clientY]);
    });
    const drag = (e: PointerEvent) => {
      if (!this.active) return;
      if (document.pointerLockElement === surface) { this.lookX += e.movementX * 0.0024; this.lookY += e.movementY * 0.0024; return; }
      if (e.pointerId === this.move) {
        let dx = (e.clientX - this.mox) / 62, dy = (e.clientY - this.moy) / 62; const m = Math.hypot(dx, dy) || 1e-6;
        if (m > 1) { dx /= m; dy /= m; }
        knob.style.transform = `translate(${dx * 52}px,${dy * 52}px)`;
        const k = stickSpeed(m) / Math.min(1, m); this.mx = dx * k; this.mz = -dy * k; stick.classList.toggle('run', m >= 0.8);
      }
      const l = this.looks.get(e.pointerId);
      if (l) { const s = e.pointerType === 'mouse' ? 0.0035 : 0.0058; this.lookX += (e.clientX - l[0]) * s; this.lookY += (e.clientY - l[1]) * s; l[0] = e.clientX; l[1] = e.clientY; }
    };
    addEventListener('pointermove', drag);
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { if (e.button === 0) this.down.fire = false; if (e.button === 2) this.zoom = false; }
      if (e.pointerId === this.move) { this.move = -1; this.mx = this.mz = 0; stick.classList.remove('on'); knob.style.transform = ''; }
      this.looks.delete(e.pointerId);
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('contextmenu', (e) => e.preventDefault());

    for (const k of ['fire', 'jump', 'reload', 'jar', 'skill'] as const) {
      const b = $(`b-${k}`); if (!b) continue;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); this.down[k] = true; b.classList.add('on'); if (k === 'fire' || k === 'jar') this.looks.set(e.pointerId, [e.clientX, e.clientY]); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { if (k === 'jar' && this.down.jar && t === 'pointerup') this.toss = true; this.down[k] = false; b.classList.remove('on'); });
    }
    // One button for both: a slide while running, otherwise down and up again. Jumping also gets up.
    const low = $('b-slide'), sit = (on: boolean) => { this.down.crouch = on; low.classList.toggle('on', on); };
    low.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); low.setPointerCapture(e.pointerId); if (!this.down.crouch && Math.hypot(this.mx, this.mz) > 0.7) this.down.slide = true; else sit(!this.down.crouch); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) low.addEventListener(t, () => { this.down.slide = false; });
    $('b-jump').addEventListener('pointerdown', () => sit(false));
    $('b-zoom').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.zoom = !this.zoom; });
    $('gunbox').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onLook(); });
    $('b-swap').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onSwap(); });
    $('b-view').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onView(); });

    addEventListener('keydown', (e) => {
      if (!this.active || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Tab') { e.preventDefault(); this.onScore(true); }
      if (e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.mode(false); this.keys.add(e.code);
      if (e.code === 'KeyV') this.onView();
      if (/^Digit[1-9]$/.test(e.code)) this.onDigit(+e.code[5] - 1);
      if (e.code === 'Enter' || e.code === 'Space') this.onDeploy();
      if (this.watching) { if (['ArrowRight', 'KeyD', 'Space'].includes(e.code)) this.onWatch(1); if (['ArrowLeft', 'KeyA'].includes(e.code)) this.onWatch(-1); }
      if (e.code === 'KeyX') this.onSwap();
      if (e.code === 'KeyT') this.onLook();
      if (e.code === 'KeyQ') this.onNade(-1);
      this.fromKeys();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Tab') this.onScore(false); if (this.active && !this.touch) this.fromKeys(); });
    addEventListener('wheel', (e) => { if (this.active && document.pointerLockElement === surface) this.onNade(e.deltaY > 0 ? -1 : -2); }, { passive: true });
    addEventListener('blur', () => this.clear());
  }
  /** Hides the mouse pointer and lets it turn the view. Works after a click or a key only. */
  lock() { if (document.pointerLockElement === this.surface) return; try { (this.surface.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed in this frame */ } }
  private fromKeys() {
    const k = (...c: string[]) => c.some((q) => this.keys.has(q));
    this.mx = +k('KeyD', 'ArrowRight') - +k('KeyA', 'ArrowLeft'); this.mz = +k('KeyW', 'ArrowUp') - +k('KeyS', 'ArrowDown');
    const pace = (k('ShiftLeft', 'ShiftRight') ? STROLL : 1) / Math.max(1, Math.hypot(this.mx, this.mz)); this.mx *= pace; this.mz *= pace;
    this.down.jump = k('Space'); this.down.reload = k('KeyR'); this.down.skill = k('KeyF'); this.down.slide = this.down.crouch = k('KeyC'); const jar = k('KeyG'); if (this.down.jar && !jar) this.toss = true; this.down.jar = jar;
  }
  clear() { this.keys.clear(); this.mx = this.mz = 0; for (const k of Object.keys(this.down) as (keyof Input['down'])[]) this.down[k] = false; $('b-slide').classList.remove('on'); this.toss = false; this.slot = -1; this.zoom = false; this.move = -1; this.looks.clear(); $('stick').classList.remove('on'); }
  private mode(t: boolean) { this.touch = t; document.body.classList.toggle('touch', t); }
}
