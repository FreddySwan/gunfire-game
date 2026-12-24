// Plays the sound effects. They are cut from recordings by tools/audio/effects.py into one file.
import url from './assets/sound/effects.mp3?url';
import table from './assets/sound/effects.json';
import { MELEE, WEAPONS } from '../sim/config.ts';
import { TOUCH } from './look.ts';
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
  // Two minutes of sounds take 44 MB at full quality, too much for a phone.
  bank(url, TOUCH ? 32000 : 44100, TOUCH).then((q) => { takes = q; }, (e) => console.warn('No sound effects yet', e)).finally(() => { coming = false; });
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
    // An iPhone also has 'interrupted', after a call or another app. That one needs a push as well.
    load(); if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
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
/** Most sounds that play at once. The oldest one ends early. */
const VOICES = TOUCH ? 24 : 36;
/** A way to the speakers. Ways are used again and again: a match has thousands of sounds, and Safari would keep what each of them left behind until the page runs out of memory. */
interface Voice { g: GainNode; f: BiquadFilterNode; p: StereoPannerNode; s: AudioBufferSourceNode | null; placed: boolean }
const free: Voice[] = [], busy: Voice[] = [], last = new Map<string, number>();
function voice(c: AudioContext): Voice | null {
  const old = free.pop(); if (old) return old;
  // A few more than can be heard, because the ones that were cut off still fade out.
  if (busy.length >= VOICES + 8) return null;
  const v: Voice = { g: c.createGain(), f: c.createBiquadFilter(), p: c.createStereoPanner(), s: null, placed: false }; v.f.type = 'lowpass'; v.f.Q.value = 0.3; v.g.connect(master); v.f.connect(v.p).connect(master); return v;
}
const sheet: Table = table;
/** Plays one of the takes of a sound, never the same twice in a row, each a little higher or lower. `carry` is how far it carries. Nothing is made for a sound that nobody would hear. */
function take(name: string, vol: number, at: At, carry = 9, vary = 0.03) {
  // While the sound is held up, nothing that starts would ever end.
  const c = ctx, q = sheet[name]; if (!c || muted || !takes || !q || c.state !== 'running') return;
  const d = away(at), loudness = vol / (1 + (d / carry) ** 1.6); if (loudness < (TOUCH ? 0.02 : 0.006)) return;
  const v = voice(c); if (!v) return;
  let n = 0; if (q.length > 1) { const old = last.get(name) ?? -1; n = Math.floor(Math.random() * (q.length - (old < 0 ? 0 : 1))); if (old >= 0 && n >= old) n++; last.set(name, n); }
  const t = c.currentTime; v.g.gain.cancelScheduledValues(0); v.g.gain.setValueAtTime(loudness, t);
  if (at) {
    const dx = at.x - ear.x, dz = at.z - ear.z; v.p.pan.value = d < 1 ? 0 : Math.max(-0.8, Math.min(0.8, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d));
    // Air swallows the high part of a sound first.
    v.f.frequency.value = d > 12 ? Math.max(900, 16000 / (1 + ((d - 12) / 22) ** 1.3)) : c.sampleRate / 2;
  }
  if (v.placed !== !!at) { v.placed = !!at; v.g.disconnect(); v.g.connect(at ? v.f : master); }
  const s = v.s = c.createBufferSource(); s.buffer = takes.b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary; s.connect(v.g);
  s.onended = () => { s.onended = null; s.disconnect(); s.buffer = null; v.s = null; busy.splice(busy.indexOf(v), 1); free.push(v); };
  s.start(t, q[n][0] + takes.late, q[n][1]); busy.push(v);
  if (busy.length > VOICES) { const old = busy[busy.length - VOICES - 1]; old.g.gain.setTargetAtTime(0, t, 0.015); old.s!.stop(t + 0.08); }
}

/** How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones. */
const KIND = [0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3, -1];
export function shot(w: number, at: At) {
  const d = away(at), kind = KIND[w] ?? -1, far = kind < 0 ? 0 : Math.max(0, Math.min(1, (d - 16) / 34)), carry = kind < 0 ? 8 : 15;
  if (far < 1) take(`s${WEAPONS[w]?.kind === 'melee' ? MELEE : w}`, (at ? 0.8 : 0.75) * Math.sqrt(1 - far), at, carry);
  if (far > 0) take(`f${kind}`, 0.95 * Math.sqrt(far), at, carry, 0.05);
}
/** Which set of loading sounds a weapon has: pistol, rifle, bolt action, shells, heavy. None for the shovel. */
const LOADS = [0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3];
/** Loading a weapon: the magazine leaves, the new one goes in, the action closes. */
export function reload(step: 'out' | 'in' | 'act', w: number) { const k = LOADS[w] ?? -1; if (k >= 0) take(`${step}${k}`, 0.8, null, 9, 0.02); }

export type Sfx = 'foot' | Exclude<keyof typeof table, `${'s' | 'f' | 'out' | 'in' | 'act'}${number}`>;
/** So that a burst of hits does not add up to one loud noise. */
const BURSTS = new Set<Sfx>(['hit', 'armor', 'metal', 'guard']); let lastHit = -1;
/** Sounds that are heard from further away. */
const CARRY: Partial<Record<Sfx, number>> = { boom: 26, finale: 60, glitter: 20, scrap: 16, smash: 13, sentry: 13 };
export function play(s: Sfx, at: At = null) {
  if (!ctx) return; if (BURSTS.has(s)) { const n = ctx.currentTime; if (n - lastHit < 0.035) return; lastHit = n; }
  // Other people's steps are louder than one's own, because they matter.
  const step = s === 'foot' || s === 'step'; take(step ? `step${ground}` : s, s === 'step' ? 0.35 : 0.9, at, CARRY[s], step ? 0.07 : 0.03);
}
