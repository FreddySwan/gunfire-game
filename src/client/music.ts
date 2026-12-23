// Plays the music. Every piece is made once in a worker and then looped by the
// browser itself, so a busy frame can never make it stutter.
import { context, onWake } from './audio.ts';
import type { Sting } from './score.ts';
import { RATE, TAIL } from './synth.ts';
import type { Piece } from './synth.worker.ts';
import Maker from './synth.worker.ts?worker&inline';

// --- Playing ------------------------------------------------------------------

export type Mood = 'off' | 'menu' | 'draw' | 'live' | 'hot' | 'planted' | 'over';
type Layer = 'menu' | 'base' | 'drums' | 'hook';
const LAYERS: Layer[] = ['menu', 'base', 'drums', 'hook'];
/** Loudness of each layer. Quiet while people fight, so steps and shots stay easy to hear. */
const MIX: Record<Mood, [menu: number, base: number, drums: number, hook: number, bright: number]> = {
  off: [0, 0, 0, 0, 9000], menu: [0.62, 0, 0, 0, 11000], draw: [0, 0.75, 0.6, 0.7, 11000], live: [0, 0.34, 0.2, 0, 5200], hot: [0, 0.45, 0.42, 0.3, 11000], planted: [0, 0.22, 0.16, 0, 2600], over: [0, 0.3, 0, 0.12, 1600],
};

let mood: Mood = 'off', volume = 0.7, bus: GainNode | null = null, duck: GainNode, tone: BiquadFilterNode, making = false;
const gains = new Map<Layer, GainNode>(), loops = new Map<Layer, AudioBufferSourceNode>(), ready = new Map<Piece, Promise<AudioBuffer>>(), done = new Map<Layer, AudioBuffer>();
let maker: Worker | null = null; const waiting = new Map<Piece, (b: AudioBuffer) => void>();
function buffer(k: Piece) {
  let p = ready.get(k); if (p) return p;
  if (!maker) { maker = new Maker(); maker.onmessage = (e: MessageEvent<{ k: Piece; s: Float32Array<ArrayBuffer>[] }>) => { const { k: name, s } = e.data, b = context()!.createBuffer(2, s[0].length, RATE); s.forEach((c, i) => b.copyToChannel(c, i)); waiting.get(name)?.(b); waiting.delete(name); }; }
  p = new Promise((ok) => { waiting.set(k, ok); maker!.postMessage(k); }); ready.set(k, p); return p;
}
const isFight = (m: Mood) => m !== 'off' && m !== 'menu';

function setup() {
  const c = context(); if (!c || bus) return;
  bus = c.createGain(); duck = c.createGain(); tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.4; tone.frequency.value = 9000; bus.gain.value = volume * 0.8; tone.connect(duck).connect(bus).connect(c.destination);
  for (const k of LAYERS) { const g = c.createGain(); g.gain.value = 0; g.connect(tone); gains.set(k, g); }
  void prepare();
}
/** Makes what is needed now first, then the rest, one after another. */
async function prepare() {
  if (making) return; making = true;
  try {
    const order: Layer[] = isFight(mood) ? ['base', 'drums', 'hook', 'menu'] : LAYERS;
    for (const k of order) { done.set(k, await buffer(k)); apply(1.2); }
    for (const k of ['go', 'roundwin', 'roundlose', 'victory', 'defeat', 'levelup'] as Sting[]) await buffer(k);
    maker?.terminate();
  } catch (e) { console.warn('No music on this device', e); }
}
function start(keys: Layer[]) {
  const c = context()!; if (keys.some((k) => !done.has(k)) || loops.has(keys[0])) return;
  const t = c.currentTime + 0.05; for (const k of keys) { const s = c.createBufferSource(); s.buffer = done.get(k)!; s.loop = true; s.connect(gains.get(k)!); s.start(t); loops.set(k, s); }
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
  const c = context(); if (!c || !bus || c.state !== 'running') return; const asked = c.currentTime;
  void buffer(k).then((b) => {
    // Too late to fit the moment, for example right after the page has loaded.
    if (c.currentTime - asked > 0.6) return;
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime; s.buffer = b; g.gain.value = 0.7; s.connect(g).connect(bus!); s.start();
    if (k === 'go') return;
    duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.15, t, 0.05); duck.gain.setTargetAtTime(1, t + b.duration - TAIL, 0.6);
  }, () => {});
}
onWake(setup);
