// Plays the music. Orchestra recordings made by tools/audio/music.py, looped by
// the browser itself, so a busy frame can never make them stutter.
import { context, onWake } from './audio.ts';
import base from './assets/sound/base.mp3?url';
import drums from './assets/sound/drums.mp3?url';
import hook from './assets/sound/hook.mp3?url';
import menu from './assets/sound/menu.mp3?url';
import stings from './assets/sound/stings.mp3?url';
import table from './assets/sound/stings.json';
import { TOUCH } from './look.ts';
import { bank, recording, type Bank } from './sound.ts';

export type Mood = 'off' | 'menu' | 'draw' | 'live' | 'hot' | 'planted' | 'over';
export type Sting = keyof typeof table;
type Layer = 'menu' | 'base' | 'drums' | 'hook';
const LAYERS: Layer[] = ['menu', 'base', 'drums', 'hook'], FILES: Record<Layer, string> = { menu, base, drums, hook };
/** Seconds that a loop lasts: 24 bars at 76 beats a minute, 32 bars at 120. Every file holds LEAD seconds more on both ends, because encoders blur the edges. */
const LENGTH: Record<Layer, number> = { menu: (24 * 240) / 76, base: 64, drums: 64, hook: 64 }, LEAD = 0.25;
/** Music has little above 12 kHz, and this halves the memory it takes. */
const RATE = 24000;
/** Seconds that echoes ring on after the last note of a short piece. */
const TAIL = 3;
/** Loudness of each layer. Quiet while people fight, so steps and shots stay easy to hear. */
const MIX: Record<Mood, [menu: number, base: number, drums: number, hook: number, bright: number]> = {
  off: [0, 0, 0, 0, 11000], menu: [1.35, 0, 0, 0, 11900], draw: [0, 0.72, 0.64, 0.64, 11900], live: [0, 0.42, 0.1, 0, 6500], hot: [0, 0.5, 0.45, 0.32, 11900], planted: [0, 0.36, 0.26, 0, 3800], over: [0, 0.35, 0, 0.14, 1800],
};

let mood: Mood = 'off', volume = 0.7, bus: GainNode | null = null, duck: GainNode, tone: BiquadFilterNode, making = false, short: Bank | null = null;
const gains = new Map<Layer, GainNode>(), loops = new Map<Layer, AudioBufferSourceNode>(), done = new Map<Layer, AudioBuffer>();
const isFight = (m: Mood) => m !== 'off' && m !== 'menu';

function setup() {
  const c = context(); if (!c || bus) return;
  bus = c.createGain(); duck = c.createGain(); tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.4; tone.frequency.value = 9000; bus.gain.value = volume * 0.8; tone.connect(duck).connect(bus).connect(c.destination);
  for (const k of LAYERS) { const g = c.createGain(); g.gain.value = 0; g.connect(tone); gains.set(k, g); }
  void prepare();
}
/** Loads what is needed now first, then the rest. All layers of the match theme come together. */
async function prepare() {
  if (making) return; making = true;
  const one = async (k: Layer) => { if (!done.has(k)) done.set(k, await recording(FILES[k], RATE, TOUCH)); }, fight = () => Promise.all([one('base'), one('drums'), one('hook')]).then(() => apply(1.2)), calm = () => one('menu').then(() => apply(1.2));
  try {
    if (isFight(mood)) { await fight(); short ??= await bank(stings, RATE, TOUCH); await calm(); } else { await calm(); short ??= await bank(stings, RATE, TOUCH); await fight(); }
  } catch (e) { console.warn('No music yet', e); setTimeout(() => void prepare(), 20000); } finally { making = false; }
}
function start(keys: Layer[]) {
  const c = context()!; if (keys.some((k) => !done.has(k)) || loops.has(keys[0])) return;
  const t = c.currentTime + 0.05; for (const k of keys) { const s = c.createBufferSource(); s.buffer = done.get(k)!; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + LENGTH[k]; s.connect(gains.get(k)!); s.start(t, LEAD); loops.set(k, s); }
}
function stop(keys: Layer[], after: number) { const c = context()!; for (const k of keys) { const s = loops.get(k); if (s) { s.stop(c.currentTime + after); loops.delete(k); } } }

function apply(fade: number) {
  const c = context(); if (!c || !bus) return;
  const t = c.currentTime, mix = MIX[mood];
  // Both pieces start from their first bar, and all layers of the match theme start together.
  if (mood === 'menu') { stop(['base', 'drums', 'hook'], fade * 4); start(['menu']); } else if (isFight(mood)) { stop(['menu'], fade * 4); start(['base', 'drums', 'hook']); }
  LAYERS.forEach((k, i) => gains.get(k)!.gain.setTargetAtTime(mix[i], t, fade)); tone.frequency.setTargetAtTime(mix[4], t, fade);
}
/** Follows the game. Cheap to call every frame. */
export function setMood(m: Mood) { if (m === mood) return; const fade = m === 'draw' ? 0.12 : m === 'over' ? 0.15 : 0.5; mood = m; apply(fade); }
export function setMusic(v: number) { volume = v; const c = context(); if (c && bus) bus.gain.setTargetAtTime(v * 0.8, c.currentTime, 0.05); }
/** Plays a short piece and turns the rest down for as long as it lasts. */
export function sting(k: Sting) {
  const c = context(); if (!c || !bus || !short || c.state !== 'running') return;
  const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, [from, len] = table[k][0]; s.buffer = short.b; g.gain.value = 1; s.connect(g).connect(bus); s.start(t, from + short.late, len);
  if (k === 'go') return;
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.12, t, 0.05); duck.gain.setTargetAtTime(1, t + len - TAIL, 0.6);
}
onWake(setup);
