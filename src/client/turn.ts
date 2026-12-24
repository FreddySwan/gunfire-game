// Turning something with a finger or the mouse: drag to turn, pinch or scroll to come closer, two fingers or the right button to move along it.

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export interface Start { yaw: number; pitch: number; zoom: number; panY?: number;
  /** How far it may be looked at from below and above, and how close the eye may come. */
  low: number; high: number; near: number }
/** Radians that something swings to each side while nobody has touched it yet. */
const SWING = 0.5;

/** Where somebody looks from. Knows nothing about the page, see `hold` for that. */
export class Turn {
  yaw = 0; pitch = 0; zoom = 1;
  /** Middle of the view, as a share of the size of the thing. */
  panX = 0; panY = 0;
  private from: Start = { yaw: 0, pitch: 0, zoom: 1, low: 0, high: 0, near: 1 }; private spin = 0; private held = false; private touched = false; private time = 0;
  constructor(private calm = false) {}
  reset(from = this.from) { this.from = from; this.yaw = from.yaw; this.pitch = from.pitch; this.zoom = from.zoom; this.panX = 0; this.panY = from.panY ?? 0; this.spin = this.time = 0; this.touched = this.held = false; this.keep(); }
  /** Seen from here now, with the swing. */
  get angle() { return this.yaw + (this.touched || this.calm ? 0 : Math.sin(this.time * 0.6) * SWING); }
  /** Stops the swing where it is. */
  grab() { this.yaw = this.angle; this.touched = this.held = true; this.spin = 0; }
  letGo() { this.held = false; }
  /** By radians. `dt` is the time since the last call and gives the speed that is left after letting go. */
  drag(x: number, y: number, dt = 0) { this.yaw += x; this.pitch += y; if (dt > 0) this.spin += (clamp(x / dt, -9, 9) - this.spin) * 0.4; this.keep(); }
  closer(by: number) { if (!this.touched) { this.grab(); this.letGo(); } this.zoom *= by; this.keep(); }
  pan(x: number, y: number) { this.panX += x; this.panY += y; this.keep(); }
  private keep() {
    this.pitch = clamp(this.pitch, this.from.low, this.from.high); this.zoom = clamp(this.zoom, 1, this.from.near);
    // All of it is in view from afar, so there is nowhere to move to.
    const room = 1 - 1 / this.zoom; this.panX = clamp(this.panX, -room, room); this.panY = clamp(this.panY, -room, room);
  }
  update(dt: number) { this.time += dt; if (this.held) { this.spin *= Math.exp(-dt * 12); return; } this.yaw += this.spin * dt; this.spin *= Math.exp(-dt * 3.5); }
}

/** Lets fingers, mouse and keys on `el` move `turn`. `size` tells how many pixels the whole thing takes at zoom 1. */
export function hold(el: HTMLElement, turn: Turn, size = () => Math.min(el.clientWidth, el.clientHeight) || 300) {
  const at = new Map<number, { x: number; y: number }>(); let last = 0, right = false, tapped = 0, way = 0;
  const middle = () => { const p = [...at.values()], a = p[0], b = p[1] ?? a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  el.addEventListener('pointerdown', (e) => {
    if (e.target !== el || at.size > 1) return;
    el.setPointerCapture(e.pointerId); at.set(e.pointerId, { x: e.clientX, y: e.clientY }); right = e.button === 2; last = e.timeStamp; way = 0; turn.grab();
  });
  el.addEventListener('pointermove', (e) => {
    const p = at.get(e.pointerId); if (!p) return;
    const was = middle(), slow = 1 / Math.sqrt(turn.zoom); p.x = e.clientX; p.y = e.clientY; const now = middle(), dx = now.x - was.x, dy = now.y - was.y; way += Math.abs(dx) + Math.abs(dy);
    if (at.size > 1 && was.d > 0) turn.closer(now.d / was.d);
    if (at.size > 1 || right) turn.pan((-2 * dx) / size() / turn.zoom, (2 * dy) / size() / turn.zoom); else turn.drag(dx * 0.011 * slow, dy * 0.008 * slow, (e.timeStamp - last) / 1000);
    last = e.timeStamp;
  });
  const up = (e: PointerEvent) => {
    if (!at.delete(e.pointerId) || at.size) return;
    // Whoever stopped before letting go does not want it to spin on.
    if (e.timeStamp - last > 70) turn.grab(); turn.letGo();
    if (e.type === 'pointerup' && way < 8) { if (e.timeStamp - tapped < 320) { turn.reset(); tapped = 0; } else tapped = e.timeStamp; }
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { if (e.target !== el) return; e.preventDefault(); turn.closer(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0022)); }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.target !== el) return;
    const step = ({ ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] } as Record<string, [number, number]>)[e.key];
    if (step) { turn.grab(); turn.drag(...step); turn.letGo(); } else if (e.key === '+' || e.key === '=') turn.closer(1.2); else if (e.key === '-') turn.closer(1 / 1.2); else return; e.preventDefault();
  });
}
