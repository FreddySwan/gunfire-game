import { fightTune, menuTune, stingTune, type Sting } from './score.ts';
import { mixdown } from './synth.ts';

/** Makes one piece by name and hands the samples over without copying them. */
export type Piece = 'menu' | 'base' | 'drums' | 'hook' | Sting;
const tune = (k: Piece) => (k === 'menu' ? menuTune() : k === 'base' || k === 'drums' || k === 'hook' ? fightTune(k) : stingTune(k));
onmessage = (e: MessageEvent<Piece>) => { const s = mixdown(tune(e.data)); postMessage({ k: e.data, s }, { transfer: s.map((c) => c.buffer) }); };
