// Plays the sound effects. They are cut from recordings by tools/audio/effects.py into one file.
import { BOOM_TIME } from '../sim/config.ts';
import url from './assets/sound/effects.mp3?url';
import table from './assets/sound/effects.json';
import { bank, type Bank, type Table } from './sound.ts';

let ctx: AudioContext | null = null, master: GainNode;
let ear = { x: 0, z: 0, yaw: 0 }, ground = '';
let muted = false, volume = 0.8, woken: () => void = () => {};
const loud = () => (muted ? 0 : volume * 0.8);
/** The shared audio context, or null until the page may make sound. */
export const context = () => ctx;
export const onWake = (f: () => void) => { woken = f; };

let takes: Bank | null = null, coming = false;
function load() {
  if (takes || coming) return; coming = true;
  bank(url, 44100).then((q) => { takes = q; }, (e) => console.warn('No sound effects yet', e)).finally(() => { coming = false; });
}
// Ready before the first touch. If this fails, the next touch tries again.
if (typeof OfflineAudioContext !== 'undefined') load();

export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = loud();
      // Holds back only the loudest moments, so that a blast does not flatten everything else.
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.16; master.connect(comp).connect(ctx.destination);
      woken();
    }
    load(); if (ctx.state === 'suspended') void ctx.resume();
  } catch { ctx = null; }
}
export function setVolume(v: number, off: boolean) { volume = v; muted = off; if (ctx) master.gain.value = loud(); }
/** Silence while the page is out of sight. */
export function rest(away: boolean) { if (ctx) void (away ? ctx.suspend() : ctx.resume()).catch(() => {}); }
export function setEar(x: number, z: number, yaw: number) { ear = { x, z, yaw }; }
/** What the floor of a map sounds like. */
export function setGround(map: string) { ground = map === 'peak' || map === 'glacier' ? 'snow' : map === 'fair' ? 'sand' : ''; }

type At = { x: number; z: number } | null;
const away = (at: At) => (at ? Math.hypot(at.x - ear.x, at.z - ear.z) : 0);
/** A way to the speakers from a place on the map, or null if nobody would hear it. `carry` is how far a sound carries. */
function out(vol: number, at: At, carry = 9): AudioNode | null {
  if (!ctx || muted) return null;
  const g = ctx.createGain(), d = away(at), v = vol / (1 + (d / carry) ** 1.6); if (v < 0.006) return null; g.gain.value = v;
  if (!at) { g.connect(master); return g; }
  const dx = at.x - ear.x, dz = at.z - ear.z, p = ctx.createStereoPanner(); p.pan.value = d < 1 ? 0 : Math.max(-0.8, Math.min(0.8, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d)); p.connect(master);
  // Air swallows the high part of a sound first.
  if (d > 12) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = Math.max(900, 16000 / (1 + ((d - 12) / 22) ** 1.3)); g.connect(f).connect(p); } else g.connect(p);
  return g;
}

/** Most sounds that play at once. The oldest one ends early. */
const VOICES = 36;
const voices: { s: AudioBufferSourceNode; g: GainNode }[] = [], last = new Map<string, number>();
const sheet: Table = table;
/** Plays one of the takes of a sound, never the same twice in a row, each a little higher or lower. */
function take(name: string, to: AudioNode, vary = 0.03) {
  const q = sheet[name]; if (!q || !takes || !ctx) return;
  let n = 0; if (q.length > 1) { const old = last.get(name) ?? -1; n = Math.floor(Math.random() * (q.length - (old < 0 ? 0 : 1))); if (old >= 0 && n >= old) n++; last.set(name, n); }
  const s = ctx.createBufferSource(), g = ctx.createGain(), v = { s, g }; s.buffer = takes.b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary; s.connect(g).connect(to);
  s.start(ctx.currentTime, q[n][0] + takes.late, q[n][1]); s.onended = () => { to.disconnect(); const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); };
  if (voices.push(v) > VOICES) { const old = voices.shift()!, t = ctx.currentTime; old.g.gain.setTargetAtTime(0, t, 0.015); old.s.stop(t + 0.08); }
}

/** How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones. */
const KIND = [0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3];
export function shot(w: number, at: At) {
  const d = away(at), kind = KIND[w] ?? -1, far = kind < 0 ? 0 : Math.max(0, Math.min(1, (d - 16) / 34)), carry = kind < 0 ? 8 : 15;
  if (far < 1) { const o = out((at ? 0.8 : 0.75) * Math.sqrt(1 - far), at, carry); if (o) take(`s${w}`, o); }
  if (far > 0) { const o = out(0.95 * Math.sqrt(far), at, carry); if (o) take(`f${kind}`, o, 0.05); }
}
/** Which set of loading sounds a weapon has: pistol, rifle, bolt action, shells, heavy. None for the shovel. */
const LOADS = [0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3];
/** Loading a weapon: the magazine leaves, the new one goes in, the action closes. */
export function reload(step: 'out' | 'in' | 'act', w: number) { const k = LOADS[w] ?? -1, o = k < 0 ? null : out(0.8, null); if (o) take(`${step}${k}`, o, 0.02); }

export type Sfx = 'foot' | Exclude<keyof typeof table, `${'s' | 'f' | 'out' | 'in' | 'act'}${number}`>;
/** So that a burst of hits does not add up to one loud noise. */
const BURSTS = new Set<Sfx>(['hit', 'armor', 'metal', 'guard']); let lastHit = -1;
/** Sounds that are heard from further away. */
const CARRY: Partial<Record<Sfx, number>> = { boom: 26, finale: 60, glitter: 20, scrap: 16, smash: 13, sentry: 13 };
export function play(s: Sfx, at: At = null) {
  if (!ctx) return; if (BURSTS.has(s)) { const n = ctx.currentTime; if (n - lastHit < 0.035) return; lastHit = n; }
  // Other people's steps are louder than one's own, because they matter.
  const step = s === 'foot' || s === 'step', o = out(s === 'step' ? 0.35 : 0.9, at, CARRY[s]); if (o) take(step ? `step${ground}` : s, o, step ? 0.07 : 0.03);
}

function tone(o: AudioNode, type: OscillatorType, f0: number, f1: number, len: number, vol: number, delay = 0) {
  const t = ctx!.currentTime + delay, a = ctx!.createOscillator(), g = ctx!.createGain();
  a.type = type; a.frequency.setValueAtTime(f0, t); a.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  a.connect(g).connect(o); a.start(t); a.stop(t + len);
}
// The beacon sends a short double beep over a hum, faster and higher as time runs out.
let beat = 0, nextBeat = 0;
export function groove(on: boolean, left: number, at: At) {
  if (!on || !ctx) { nextBeat = 0; return; }
  if (ctx.currentTime < nextBeat) return;
  const k = Math.max(0, Math.min(1, left / BOOM_TIME)), gap = 0.13 + 0.75 * k, f = 1500 - 420 * k;
  nextBeat = Math.max(ctx.currentTime, nextBeat) + gap;
  const o = out(0.8, at); if (!o) return; setTimeout(() => o.disconnect(), 900);
  tone(o, 'square', f, f, 0.055, 0.2); if (k > 0.2) tone(o, 'square', f * 1.26, f * 1.26, 0.05, 0.16, 0.085);
  if (beat++ % 2 === 0) tone(o, 'sine', 70, 62, Math.min(0.5, gap * 1.6), 0.5);
}
