import type { Look } from '../sim/config.ts';

// Touch sticks and buttons, plus keyboard and mouse. Produces one state object.
export interface Settings { sens: number; auto: boolean; first: boolean; mute: boolean; name: string; level: number; map: number; lang: '' | 'en' | 'uk'; look: Look }
export const settings: Settings = { sens: 1, auto: true, first: false, mute: false, name: '', level: 1, map: -1, lang: '', look: [0, 0, 0, 0] };
try { Object.assign(settings, JSON.parse(localStorage.getItem('gunfire') ?? '{}')); } catch { /* storage blocked */ }
export const saveSettings = () => { try { localStorage.setItem('gunfire', JSON.stringify(settings)); } catch { /* storage blocked */ } };

const $ = (id: string) => document.getElementById(id)!;

export class Input {
  mx = 0; mz = 0; lookX = 0; lookY = 0; touch = matchMedia('(pointer: coarse)').matches;
  down = { fire: false, jump: false, reload: false, use: false, jar: false };
  zoom = false; active = false;
  onView = () => {}; onCard = (_: number) => {}; onScore = (_: boolean) => {};
  private keys = new Set<string>(); private move = -1; private mox = 0; private moy = 0; private looks = new Map<number, [number, number]>();

  constructor(surface: HTMLElement) {
    this.mode(this.touch);
    const stick = $('stick'), knob = $('knob');
    surface.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      if (e.pointerType === 'mouse') {
        this.mode(false);
        if (document.pointerLockElement !== surface) { try { (surface.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed in this frame */ } }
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
        let dx = (e.clientX - this.mox) / 52, dy = (e.clientY - this.moy) / 52; const m = Math.hypot(dx, dy);
        if (m > 1) { dx /= m; dy /= m; }
        knob.style.transform = `translate(${dx * 42}px,${dy * 42}px)`;
        const k = m < 0.16 ? 0 : 1; this.mx = dx * k; this.mz = -dy * k;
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

    for (const k of ['fire', 'jump', 'reload', 'use', 'jar'] as const) {
      const b = $(`b-${k}`);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); this.down[k] = true; b.classList.add('on'); if (k === 'fire') this.looks.set(e.pointerId, [e.clientX, e.clientY]); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { this.down[k] = false; b.classList.remove('on'); });
    }
    $('b-zoom').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.zoom = !this.zoom; });
    $('b-view').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onView(); });

    addEventListener('keydown', (e) => {
      if (!this.active || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Tab') { e.preventDefault(); this.onScore(true); }
      if (e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.mode(false); this.keys.add(e.code);
      if (e.code === 'KeyV') this.onView();
      if (/^Digit[123]$/.test(e.code)) this.onCard(+e.code[5] - 1);
      this.fromKeys();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Tab') this.onScore(false); if (this.active && !this.touch) this.fromKeys(); });
    addEventListener('blur', () => this.clear());
  }
  private fromKeys() {
    const k = (...c: string[]) => c.some((q) => this.keys.has(q));
    this.mx = +k('KeyD', 'ArrowRight') - +k('KeyA', 'ArrowLeft'); this.mz = +k('KeyW', 'ArrowUp') - +k('KeyS', 'ArrowDown');
    this.down.jump = k('Space'); this.down.reload = k('KeyR'); this.down.use = k('KeyE', 'KeyF'); this.down.jar = k('KeyG', 'KeyQ');
  }
  clear() { this.keys.clear(); this.mx = this.mz = 0; for (const k of Object.keys(this.down) as (keyof Input['down'])[]) this.down[k] = false; this.zoom = false; this.move = -1; this.looks.clear(); $('stick').classList.remove('on'); }
  private mode(t: boolean) { this.touch = t; document.body.classList.toggle('touch', t); }
}
