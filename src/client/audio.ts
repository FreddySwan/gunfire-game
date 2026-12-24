// All sound is synthesised, so there is nothing to download.
import { BOOM_TIME } from '../sim/config.ts';
let ctx: AudioContext | null = null, master: GainNode, noise: AudioBuffer;
let ear = { x: 0, z: 0, yaw: 0 };
let muted = false, volume = 0.8, woken: () => void = () => {};
const loud = () => (muted ? 0 : volume * 0.7);
/** The shared audio context, or null until the page may make sound. */
export const context = () => ctx;
export const onWake = (f: () => void) => { woken = f; };

export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = loud();
      const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      woken();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { ctx = null; }
}
export function setVolume(v: number, off: boolean) { volume = v; muted = off; if (ctx) master.gain.value = loud(); }
/** Silence while the page is out of sight. */
export function rest(away: boolean) { if (ctx) void (away ? ctx.suspend() : ctx.resume()).catch(() => {}); }
export function setEar(x: number, z: number, yaw: number) { ear = { x, z, yaw }; }

type At = { x: number; z: number } | null;
function out(vol: number, at: At): AudioNode | null {
  if (!ctx) return null;
  const g = ctx.createGain(); let v = vol;
  if (at) {
    const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz);
    v *= 1 / (1 + (d / 9) ** 1.6); if (v < 0.006) return null;
    const p = ctx.createStereoPanner(); p.pan.value = d < 1 ? 0 : Math.max(-0.8, Math.min(0.8, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d));
    g.connect(p).connect(master);
  } else g.connect(master);
  g.gain.value = v; return g;
}
function tone(o: AudioNode, type: OscillatorType, f0: number, f1: number, len: number, vol: number, delay = 0) {
  const t = ctx!.currentTime + delay, a = ctx!.createOscillator(), g = ctx!.createGain();
  a.type = type; a.frequency.setValueAtTime(f0, t); a.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  a.connect(g).connect(o); a.start(t); a.stop(t + len);
}
function hiss(o: AudioNode, freq: number, q: number, len: number, vol: number, delay = 0, type: BiquadFilterType = 'bandpass') {
  const t = ctx!.currentTime + delay, s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(o); s.start(t, Math.random() * 0.5, len);
}

/** A gunshot: the crack, the body and the echo. `k` is how heavy it is. */
function bang(o: AudioNode, k: number, crack = 2400, echo = 0.5) { hiss(o, crack, 0.7, 0.035 + k * 0.03, 0.75 + k * 0.3); tone(o, 'triangle', 240 - k * 70, 48, 0.05 + k * 0.09, 0.6 + k * 0.55); hiss(o, 950 - k * 350, 0.5, 0.09 + k * 0.17, 0.45 + k * 0.5, 0.008, 'lowpass'); hiss(o, 620, 0.6, 0.2 + k * 0.4, 0.1 * echo + k * 0.12 * echo, 0.05); }
/** Metal parts that move. */
const clack = (o: AudioNode, f: number, delay: number, v = 0.35) => hiss(o, f, 6, 0.025, v, delay);
/** By weapon number. */
const SHOTS: ((o: AudioNode) => void)[] = [
  (o) => { bang(o, 0.22, 2900, 0.4); },
  (o) => { bang(o, 0.16, 2600, 0.3); clack(o, 3400, 0.03, 0.2); },
  (o) => { bang(o, 0.5, 2100); clack(o, 2900, 0.05, 0.2); },
  (o) => { bang(o, 1, 1500, 1); clack(o, 1500, 0.24, 0.5); clack(o, 2100, 0.36, 0.5); },
  (o) => { bang(o, 1.1, 2600, 1.8); hiss(o, 1300, 0.4, 0.75, 0.3, 0.07); clack(o, 2300, 0.4, 0.4); },
  (o) => { tone(o, 'sine', 210, 70, 0.16, 1.2); hiss(o, 420, 1.2, 0.13, 0.9); clack(o, 1700, 0.12, 0.3); },
  (o) => { tone(o, 'sine', 68, 30, 0.45, 1.6); tone(o, 'sawtooth', 900, 60, 0.16, 0.3); hiss(o, 260, 0.5, 0.4, 1.2, 0, 'lowpass'); },
  (o) => { bang(o, 0.2, 1900, 0.25); tone(o, 'sawtooth', 330, 300, 0.05, 0.1); },
  (o) => { bang(o, 1.35, 1700, 2.2); tone(o, 'sine', 58, 26, 0.5, 1.1); },
  (o) => { bang(o, 0.38, 2500, 0.5); tone(o, 'sine', 1750, 1750, 0.05, 0.14, 0.05); },
  (o) => { hiss(o, 3300, 0.6, 0.12, 0.42); hiss(o, 900, 0.6, 0.1, 0.25); },
  (o) => { hiss(o, 1300, 1, 0.07, 0.7); tone(o, 'sine', 190, 70, 0.06, 0.6); clack(o, 3300, 0.035, 0.35); },
  (o) => { bang(o, 0.7, 1500, 0.8); clack(o, 1800, 0.05, 0.3); },
  (o) => { hiss(o, 700, 0.4, 0.65, 1.3); tone(o, 'sawtooth', 130, 420, 0.4, 0.3); tone(o, 'sine', 95, 40, 0.25, 1.1); },
  (o) => { bang(o, 0.2, 3100, 0.3); clack(o, 3700, 0.03, 0.2); },
  (o) => { hiss(o, 620, 1.1, 0.18, 0.8); tone(o, 'triangle', 2100, 1900, 0.16, 0.1, 0.06); },
  (o) => { bang(o, 0.48, 2700, 0.6); clack(o, 3600, 0.045, 0.25); },
  (o) => { bang(o, 0.17, 3300, 0.25); tone(o, 'sine', 620, 520, 0.03, 0.12); },
  (o) => { bang(o, 0.85, 1250, 0.7); clack(o, 1500, 0.07, 0.5); },
  (o) => { hiss(o, 1050, 0.9, 0.1, 0.85); tone(o, 'sine', 150, 50, 0.1, 0.9); hiss(o, 520, 0.6, 0.4, 0.14, 0.05); clack(o, 2700, 0.06, 0.3); },
  (o) => { bang(o, 0.45, 1750, 0.6); clack(o, 2300, 0.04, 0.3); },
  (o) => { hiss(o, 2300, 1.4, 0.07, 0.55); tone(o, 'sine', 900, 380, 0.06, 0.35); clack(o, 3000, 0.05, 0.25); },
  (o) => { bang(o, 1.05, 1350, 1.1); hiss(o, 420, 0.5, 0.25, 0.7, 0.01, 'lowpass'); },
  (o) => { bang(o, 0.95, 1900, 1.2); clack(o, 2500, 0.16, 0.35); },
  (o) => { hiss(o, 1500, 0.6, 0.3, 0.8); tone(o, 'sawtooth', 260, 900, 0.3, 0.16); tone(o, 'sine', 160, 60, 0.12, 0.9); },
];
export function shot(w: number, at: At) { const o = out(at ? 0.55 : 0.5, at); if (o) SHOTS[w]?.(o); }

export type Sfx = 'shell' | 'bolt' | 'hit' | 'head' | 'lucky' | 'hurt' | 'ko' | 'boom' | 'finale' | 'jump' | 'reload' | 'crate' | 'dud' | 'plant' | 'click' | 'win' | 'lose' | 'spin' | 'tick' | 'ammo' | 'bonk' | 'empty' | 'live' | 'step' | 'foot' | 'reel' | 'coin' | 'spring' | 'toss' | 'slide' | 'flour' | 'glitter' | 'burn' | 'smash' | 'armor' | 'metal' | 'guard' | 'kill' | 'dash' | 'heal' | 'deploy' | 'scan' | 'shield' | 'sentry' | 'scrap';
/** So that a burst of hits does not add up to one loud noise. */
let lastHit = -1;
const soon = () => { const n = ctx!.currentTime; if (n - lastHit < 0.035) return true; lastHit = n; return false; };
export function play(s: Sfx, at: At = null) {
  const o = out(0.6, at); if (!o) return;
  const notes = (n: number[], gap: number, type: OscillatorType = 'triangle', v = 0.4) => n.forEach((f, i) => tone(o, type, f, f, gap * 2.2, v, i * gap));
  switch (s) {
    case 'shell': tone(o, 'triangle', 3900, 3300, 0.05, 0.1); tone(o, 'triangle', 5200, 4700, 0.04, 0.06, 0.07); break;
    case 'bolt': hiss(o, 3200, 5, 0.03, 0.7); hiss(o, 1800, 5, 0.04, 0.8, 0.09); break;
    case 'toss': hiss(o, 900, 1.5, 0.14, 0.5); break;
    case 'slide': hiss(o, 700, 0.8, 0.45, 0.8); break;
    case 'flour': hiss(o, 500, 0.4, 0.7, 1.3, 0, 'lowpass'); hiss(o, 2600, 0.6, 0.5, 0.3); break;
    case 'glitter': hiss(o, 3600, 0.4, 0.22, 1.9); tone(o, 'sine', 150, 45, 0.18, 1.3); tone(o, 'sine', 3300, 3250, 0.9, 0.12, 0.05); break;
    case 'smash': hiss(o, 900, 0.7, 0.2, 1.4); for (const d of [0, 0.05, 0.11, 0.19, 0.3]) hiss(o, 1500 - d * 2400, 3, 0.05, 0.9 - d * 1.6, d); tone(o, 'triangle', 170, 60, 0.16, 0.8); break;
    case 'burn': tone(o, 'triangle', 1900, 500, 0.08, 0.5); hiss(o, 900, 0.5, 1.4, 0.9); break;
    // A dull thud with a click for a body, a crack with a ring for a helmet, a clang for armour.
    case 'hit': if (soon()) break; hiss(o, 1900, 1.6, 0.03, 0.85); tone(o, 'triangle', 760, 420, 0.055, 0.5); tone(o, 'sine', 210, 90, 0.06, 0.45); break;
    case 'head': hiss(o, 4200, 1.2, 0.03, 0.9); tone(o, 'triangle', 2100, 1750, 0.13, 0.5); tone(o, 'sine', 3150, 2900, 0.2, 0.2, 0.008); tone(o, 'sine', 260, 90, 0.08, 0.7); break;
    case 'armor': if (soon()) break; hiss(o, 3000, 2.5, 0.035, 0.7); tone(o, 'triangle', 1280, 1190, 0.08, 0.32); tone(o, 'sine', 190, 90, 0.05, 0.4); break;
    case 'metal': if (soon()) break; tone(o, 'triangle', 640, 610, 0.09, 0.32); tone(o, 'sine', 1730, 1690, 0.07, 0.16); hiss(o, 3600, 3, 0.02, 0.5); break;
    case 'guard': if (soon()) break; tone(o, 'sine', 540, 480, 0.14, 0.4); tone(o, 'sine', 1080, 990, 0.1, 0.16); break;
    case 'kill': hiss(o, 2600, 0.9, 0.05, 1); tone(o, 'sine', 170, 48, 0.2, 1.1); tone(o, 'triangle', 1050, 1050, 0.08, 0.35, 0.03); tone(o, 'triangle', 1575, 1575, 0.2, 0.32, 0.1); break;
    case 'dash': hiss(o, 1100, 0.7, 0.24, 1.3); hiss(o, 3000, 0.8, 0.12, 0.5, 0.02); tone(o, 'sine', 130, 330, 0.16, 0.5); break;
    case 'heal': notes([523, 659, 784], 0.09, 'sine', 0.42); hiss(o, 2400, 0.6, 0.5, 0.16, 0.05); break;
    case 'deploy': clack(o, 1500, 0, 1.2); clack(o, 2300, 0.13, 1.1); clack(o, 2900, 0.26, 1.1); tone(o, 'sawtooth', 160, 420, 0.32, 0.16, 0.08); tone(o, 'square', 1320, 1320, 0.05, 0.12, 0.46); break;
    case 'scan': tone(o, 'sine', 1480, 700, 0.55, 0.45); tone(o, 'sine', 1480, 700, 0.5, 0.18, 0.28); tone(o, 'sine', 90, 50, 0.3, 0.6); break;
    case 'shield': tone(o, 'sawtooth', 110, 330, 0.3, 0.2); tone(o, 'sine', 330, 660, 0.35, 0.4); hiss(o, 1700, 1, 0.3, 0.35); break;
    case 'sentry': bang(o, 0.14, 2700, 0.35); clack(o, 2100, 0.03, 0.3); break;
    case 'scrap': tone(o, 'sine', 140, 38, 0.3, 1.2); hiss(o, 1200, 0.6, 0.3, 1.2); for (const d of [0.08, 0.17, 0.3]) { clack(o, 2600 - d * 3000, d, 1); tone(o, 'triangle', 900 - d * 900, 800 - d * 900, 0.07, 0.25, d); } break;
    case 'lucky': notes([880, 1175, 1568, 2093], 0.05, 'triangle', 0.45); break;
    case 'hurt': tone(o, 'sine', 190, 80, 0.14, 0.9); break;
    case 'ko': tone(o, 'square', 500, 90, 0.25, 0.25); hiss(o, 4200, 1, 0.3, 0.3); break;
    case 'boom': tone(o, 'sine', 120, 28, 0.55, 1.6); hiss(o, 420, 0.4, 0.55, 1.6, 0, 'lowpass'); hiss(o, 5000, 1, 0.35, 0.3, 0.04); break;
    case 'finale': tone(o, 'sine', 90, 22, 1.8, 2); hiss(o, 300, 0.3, 1.8, 2, 0, 'lowpass'); for (const d of [0.35, 0.7, 1.15]) { tone(o, 'sine', 75, 26, 0.6, 1.3, d); hiss(o, 380, 0.4, 0.6, 1.2, d, 'lowpass'); } break;
    case 'jump': tone(o, 'sine', 260, 460, 0.1, 0.25); break;
    case 'reload': hiss(o, 2600, 4, 0.04, 0.6); break;
    case 'crate': notes([392, 523, 659, 784], 0.06, 'square', 0.18); break;
    case 'dud': tone(o, 'sawtooth', 300, 90, 0.5, 0.35); break;
    case 'spring': tone(o, 'sine', 150, 900, 0.35, 0.6); break;
    case 'plant': notes([990, 990, 1320], 0.11, 'square', 0.2); break;
    case 'click': tone(o, 'triangle', 640, 760, 0.05, 0.35); break;
    case 'win': notes([523, 659, 784, 1047, 1319], 0.1, 'square', 0.2); break;
    case 'lose': notes([392, 349, 311, 262], 0.15, 'triangle', 0.4); break;
    case 'spin': tone(o, 'square', 880, 880, 0.025, 0.12); break;
    case 'ammo': for (const d of [0, 0.07, 0.14]) hiss(o, 3000 - d * 5000, 5, 0.04, 0.8, d); tone(o, 'triangle', 520, 780, 0.12, 0.35, 0.16); break;
    case 'bonk': tone(o, 'sine', 240, 90, 0.12, 0.8); hiss(o, 700, 1, 0.08, 0.5); break;
    case 'empty': hiss(o, 2000, 6, 0.03, 0.7); break;
    case 'tick': tone(o, 'triangle', 1046, 1046, 0.09, 0.55); break;
    case 'live': notes([523, 784], 0.12, 'square', 0.25); break;
    case 'foot': hiss(o, 380, 1, 0.07, 1.1); break;
    case 'reel': tone(o, 'square', 1500, 900, 0.018, 0.16); hiss(o, 3400, 4, 0.02, 0.35); break;
    case 'coin': notes([1175, 1568], 0.06, 'triangle', 0.3); break;
    case 'step': hiss(o, 500, 1.2, 0.05, 0.35); break;
  }
}

// The beacon sends a short double beep over a hum, faster and higher as time runs out.
let beat = 0, nextBeat = 0;
export function groove(on: boolean, left: number, at: At) {
  if (!on || !ctx) { nextBeat = 0; return; }
  if (ctx.currentTime < nextBeat) return;
  const k = Math.max(0, Math.min(1, left / BOOM_TIME)), gap = 0.13 + 0.75 * k, f = 1500 - 420 * k;
  nextBeat = Math.max(ctx.currentTime, nextBeat) + gap;
  const o = out(1.1, at); if (!o) return;
  tone(o, 'square', f, f, 0.055, 0.2); if (k > 0.2) tone(o, 'square', f * 1.26, f * 1.26, 0.05, 0.16, 0.085);
  if (beat++ % 2 === 0) tone(o, 'sine', 70, 62, Math.min(0.5, gap * 1.6), 0.5);
}
