// All sound is synthesised, so there is nothing to download.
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

const SHOTS: ((o: AudioNode) => void)[] = [
  (o) => { tone(o, 'triangle', 620, 130, 0.09, 0.8); hiss(o, 2400, 1, 0.07, 0.6); },
  (o) => { tone(o, 'square', 330, 110, 0.05, 0.28); hiss(o, 3200, 1, 0.05, 0.55); },
  (o) => { tone(o, 'sawtooth', 250, 70, 0.09, 0.45); hiss(o, 1500, 0.8, 0.11, 0.8); },
  (o) => { tone(o, 'sine', 170, 40, 0.24, 1.1); hiss(o, 800, 0.5, 0.24, 1.2); },
  (o) => { tone(o, 'sawtooth', 900, 60, 0.2, 0.5); hiss(o, 1800, 0.5, 0.4, 0.9); },
  (o) => { tone(o, 'sine', 140, 430, 0.13, 1); hiss(o, 500, 2, 0.1, 0.5); },
  (o) => { tone(o, 'sawtooth', 233, 220, 0.34, 0.5); tone(o, 'sawtooth', 294, 277, 0.34, 0.45); },
  (o) => { tone(o, 'triangle', 700 + Math.random() * 300, 260, 0.045, 0.6); hiss(o, 1900, 2, 0.05, 0.6); },
  (o) => { tone(o, 'sine', 95, 38, 0.4, 1.5); tone(o, 'square', 62, 48, 0.25, 0.25); },
  (o) => { hiss(o, 3600, 3, 0.04, 0.8); tone(o, 'square', 1200, 700, 0.03, 0.15); },
  (o) => { hiss(o, 2300, 0.7, 0.1, 0.45); },
  (o) => { hiss(o, 4200, 0.9, 0.08, 0.75); tone(o, 'triangle', 480, 160, 0.06, 0.55); },
  (o) => { const f = [262, 330, 392, 523][Math.floor(Math.random() * 4)]; tone(o, 'square', f, f, 0.09, 0.22); tone(o, 'sine', 130, 60, 0.08, 0.7); hiss(o, 1200, 0.8, 0.06, 0.5); },
  (o) => { tone(o, 'sine', 300, 1500, 0.35, 0.45); hiss(o, 1600, 0.5, 0.35, 1.1); },
  (o) => { tone(o, 'sine', 420, 980, 0.05, 0.9); hiss(o, 1500, 1.4, 0.05, 0.7); },
  (o) => { hiss(o, 520, 1.1, 0.2, 0.9); hiss(o, 1300, 1.6, 0.11, 0.5, 0.05); },
];
export function shot(w: number, at: At) { const o = out(at ? 0.55 : 0.5, at); if (o) SHOTS[w]?.(o); }

export type Sfx = 'shell' | 'bolt' | 'hit' | 'head' | 'lucky' | 'hurt' | 'ko' | 'boom' | 'finale' | 'jump' | 'reload' | 'crate' | 'dud' | 'plant' | 'click' | 'win' | 'lose' | 'spin' | 'tick' | 'ammo' | 'bonk' | 'empty' | 'live' | 'step' | 'foot' | 'reel' | 'coin' | 'spring' | 'toss' | 'slide' | 'flour' | 'glitter' | 'burn';
export function play(s: Sfx, at: At = null) {
  const o = out(0.6, at); if (!o) return;
  const notes = (n: number[], gap: number, type: OscillatorType = 'triangle', v = 0.4) => n.forEach((f, i) => tone(o, type, f, f, gap * 2.2, v, i * gap));
  switch (s) {
    case 'shell': tone(o, 'triangle', 3900, 3300, 0.05, 0.1); tone(o, 'triangle', 5200, 4700, 0.04, 0.06, 0.07); break;
    case 'bolt': hiss(o, 3200, 5, 0.03, 0.7); hiss(o, 1800, 5, 0.04, 0.8, 0.09); break;
    case 'toss': hiss(o, 900, 1.5, 0.14, 0.5); break;
    case 'slide': hiss(o, 700, 0.8, 0.45, 0.8); break;
    case 'flour': hiss(o, 500, 0.4, 0.7, 1.3, 0, 'lowpass'); hiss(o, 2600, 0.6, 0.5, 0.3); break;
    case 'glitter': notes([2093, 2637, 3136, 3951], 0.03, 'triangle', 0.5); hiss(o, 6000, 0.7, 0.4, 0.9); break;
    case 'burn': tone(o, 'triangle', 1900, 500, 0.08, 0.5); hiss(o, 900, 0.5, 1.4, 0.9); break;
    case 'hit': tone(o, 'triangle', 900, 700, 0.05, 0.4); break;
    case 'head': tone(o, 'triangle', 1400, 1100, 0.09, 0.5); break;
    case 'lucky': notes([880, 1175, 1568, 2093], 0.05, 'triangle', 0.45); break;
    case 'hurt': tone(o, 'sine', 190, 80, 0.14, 0.9); break;
    case 'ko': tone(o, 'square', 500, 90, 0.25, 0.25); hiss(o, 4200, 1, 0.3, 0.3); break;
    case 'boom': tone(o, 'sine', 120, 28, 0.55, 1.6); hiss(o, 420, 0.4, 0.55, 1.6, 0, 'lowpass'); hiss(o, 5000, 1, 0.35, 0.3, 0.04); break;
    case 'finale': tone(o, 'sine', 90, 22, 1.6, 2); hiss(o, 300, 0.3, 1.5, 2, 0, 'lowpass'); notes([523, 659, 784, 1047], 0.09, 'square', 0.2); break;
    case 'jump': tone(o, 'sine', 260, 460, 0.1, 0.25); break;
    case 'reload': hiss(o, 2600, 4, 0.04, 0.6); break;
    case 'crate': notes([392, 523, 659, 784], 0.06, 'square', 0.18); break;
    case 'dud': tone(o, 'sawtooth', 300, 90, 0.5, 0.35); break;
    case 'spring': tone(o, 'sine', 150, 900, 0.35, 0.6); break;
    case 'plant': notes([330, 330, 494], 0.11, 'square', 0.25); break;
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

// The Boombox plays its own short groove and speeds up as time runs out.
const BASS = [110, 0, 110, 131, 0, 98, 110, 0], LEAD = [440, 0, 523, 0, 0, 587, 0, 494];
let beat = 0, nextBeat = 0;
export function groove(on: boolean, left: number, at: At) {
  if (!on || !ctx) { nextBeat = 0; return; }
  if (ctx.currentTime < nextBeat) return;
  const gap = 0.1 + 0.11 * Math.max(0, Math.min(1, left / 28));
  nextBeat = Math.max(ctx.currentTime, nextBeat) + gap;
  const o = out(1.1, at), i = beat++ % 8; if (!o) return;
  if (BASS[i]) tone(o, 'square', BASS[i], BASS[i], gap * 0.9, 0.22);
  if (LEAD[i] && beat % 32 > 15) tone(o, 'triangle', LEAD[i], LEAD[i], gap * 0.8, 0.25);
  if (i % 4 === 0) tone(o, 'sine', 150, 45, 0.12, 0.7);
  if (i % 2) hiss(o, 7000, 1, 0.03, 0.25);
}
