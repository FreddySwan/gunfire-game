// The music as plain notes, without any sound yet. Times are in seconds,
// pitches are MIDI numbers. `music.ts` turns this into audio.
export type Voice = 'kick' | 'snare' | 'clap' | 'hat' | 'open' | 'shaker' | 'tom' | 'crash' | 'riser' | 'bass' | 'sub' | 'keys' | 'pluck' | 'pad' | 'lead' | 'brass' | 'bell';
export interface Note { at: number; v: Voice; n: number; len: number; vol: number; pan: number }
export interface Tune { len: number; loop: boolean; notes: Note[] }

type Chord = [root: number, ...rest: number[]];
/** One bar is 16 steps. `swing` pushes every second step back a little. */
class Sheet {
  notes: Note[] = []; private step: number;
  constructor(bpm: number, private swing = 0) { this.step = 15 / bpm; }
  time(bar: number, s: number) { return (bar * 16 + s + (Math.round(s) % 2 ? this.swing : 0)) * this.step; }
  put(bar: number, s: number, v: Voice, n: number, steps: number, vol: number, pan = 0) { this.notes.push({ at: this.time(bar, s), v, n, len: steps * this.step, vol, pan }); }
  /** A drum line such as "x...o...": x is loud, o is soft. */
  drum(bar: number, v: Voice, line: string, vol: number, pan = 0) { [...line].forEach((c, s) => { if (c !== '.') this.put(bar, s, v, 0, 1, vol * (c === 'x' ? 1 : 0.45), pan); }); }
  chord(bar: number, s: number, v: Voice, c: number[], steps: number, vol: number) { c.forEach((n, i) => this.put(bar, s, v, n, steps, vol / Math.sqrt(c.length), ((i % 2) * 2 - 1) * 0.35)); }
  tune(bars: number, loop: boolean): Tune { return { len: bars * 16 * this.step, loop, notes: this.notes.sort((a, b) => a.at - b.at) }; }
}
type Line = [step: number, note: number, steps: number][];

/** A slow march for the menu: field drums, low strings and a horn call. */
export function menuTune(): Tune {
  const s = new Sheet(88), D: Chord = [38, 57, 62, 65], B: Chord = [34, 58, 62, 65], F: Chord = [41, 57, 60, 65], C: Chord = [36, 55, 60, 64], G: Chord = [31, 58, 62, 67], A: Chord = [33, 57, 61, 64];
  const song = [D, B, F, C, D, B, G, A];
  const horn: Line[] = [
    [[0, 62, 6], [6, 65, 2], [8, 69, 7]], [[0, 70, 6], [6, 69, 2], [8, 65, 7]], [[0, 69, 6], [6, 72, 2], [8, 77, 7]], [[0, 76, 5], [6, 74, 2], [8, 72, 4], [12, 67, 4]],
    [[0, 74, 6], [6, 69, 2], [8, 65, 7]], [[0, 70, 4], [4, 74, 4], [8, 77, 7]], [[0, 79, 6], [6, 77, 2], [8, 74, 7]], [[0, 73, 8], [8, 76, 7]],
  ];
  for (let b = 0; b < 16; b++) {
    const [root, ...tones] = song[b % 8], full = b >= 8, last = b % 8 === 7;
    s.drum(b, 'kick', 'x.......x.....o.', 0.5); s.put(b, 0, 'tom', 38, 4, 0.55, -0.2); if (b % 2) s.put(b, 10, 'tom', 43, 3, 0.35, 0.2);
    s.drum(b, 'snare', last ? 'x..ox.oox.ooxxxx' : b % 2 ? 'x..ox.oox..ox.oo' : 'x..ox...x..ox...', full ? 0.3 : 0.2, 0.15);
    for (const st of [0, 4, 6, 8, 12, 14]) s.put(b, st, 'bass', root + (st === 14 ? 7 : 0), 1.8, 0.32);
    s.chord(b, 0, 'pad', tones, 16, 0.42); s.put(b, 0, 'sub', root, 10, 0.22);
    // Low strings that never stop, like an engine far away
    for (let st = 0; st < 16; st += 2) s.put(b, st, 'pluck', tones[[0, 1, 2, 1][(st / 2) % 4]], 1.6, st % 8 ? 0.2 : 0.3, st % 4 ? 0.45 : -0.45);
    if (full) for (const [st, n, len] of horn[b - 8]) { s.put(b, st, 'brass', n, len, 0.36); s.put(b, st, 'lead', n - 12, len, 0.14, 0.3); }
    else if (b % 4 === 3) s.chord(b, 8, 'brass', tones, 6, 0.24);
  }
  s.put(0, 0, 'crash', 0, 8, 0.12); s.put(8, 0, 'crash', 0, 10, 0.24);
  return s.tune(16, true);
}

const EM: Chord = [28, 52, 55, 59], FF: Chord = [29, 53, 57, 60], DD: Chord = [26, 53, 57, 62], BB: Chord = [23, 54, 59, 63];
const FIGHT = [EM, EM, FF, EM, EM, EM, DD, BB];
/** The match theme comes in three layers of the same length, mixed by how tense the round is. */
export function fightTune(layer: 'base' | 'drums' | 'hook'): Tune {
  const s = new Sheet(132);
  const call: Line[] = [
    [[0, 64, 3], [3, 67, 3], [6, 71, 8]], [[0, 71, 3], [3, 69, 3], [6, 67, 4], [12, 64, 4]], [[0, 65, 3], [3, 69, 3], [6, 72, 8]], [[0, 71, 6], [8, 67, 7]],
    [[0, 76, 3], [3, 74, 3], [6, 71, 8]], [[0, 71, 3], [3, 74, 3], [6, 76, 8]], [[0, 77, 4], [4, 74, 4], [8, 69, 7]], [[0, 71, 6], [6, 75, 4], [12, 78, 4]],
  ];
  for (let b = 0; b < 16; b++) {
    const [root, ...tones] = FIGHT[b % 8], last = b % 8 === 7;
    if (layer === 'base') {
      // One repeated low note with a kick up a half step at the end of the bar
      for (const [st, up] of [[0, 0], [2, 0], [3, 0], [4, 12], [6, 0], [8, 0], [10, 0], [11, 0], [12, 12], [14, b % 2 ? 1 : 0]]) s.put(b, st, 'bass', root + 12 + up, 1, 0.36);
      if (b % 2 === 0 || last) s.chord(b, 0, 'pad', tones, last ? 16 : 32, 0.34); s.drum(b, 'hat', 'o.o.o.o.o.o.o.oo', 0.13, 0.3); if (b % 4 === 0) s.put(b, 0, 'sub', root, 12, 0.35);
    } else if (layer === 'drums') {
      s.drum(b, 'kick', last ? 'x..x..x.x.x.x.x.' : 'x..x..x...x.x...', 0.75); s.drum(b, 'snare', last ? '....x..o..x.xxxx' : '....x..o.o..x..o', 0.5); s.drum(b, 'hat', 'x.o.x.o.x.o.x.oo', 0.18, 0.2);
      for (const [i, st] of (b % 2 ? [2, 5, 7, 10, 13, 14] : [2, 7, 10, 15]).entries()) s.put(b, st, 'tom', 40 + (i % 3) * 4, 2, 0.42, -0.5 + (i % 3) * 0.5);
      if (b % 8 === 0) s.put(b, 0, 'crash', 0, 10, 0.26);
    } else {
      for (let st = 0; st < 16; st++) s.put(b, st, 'pluck', tones[[0, 1, 2, 1, 0, 2, 1, 2][st % 8]] + 12, 1, st % 4 ? 0.15 : 0.24, st % 2 ? 0.55 : -0.55);
      for (const st of b % 2 ? [0, 3, 10] : [0, 6]) s.chord(b, st, 'brass', tones, 1.6, 0.34);
      if (b >= 8) for (const [st, n, len] of call[b - 8]) s.put(b, st, 'brass', n, len, 0.24, 0.1);
      if (last) s.put(b, 0, 'riser', 0, 16, 0.16);
    }
  }
  return s.tune(16, true);
}

export type Sting = 'go' | 'roundwin' | 'roundlose' | 'victory' | 'defeat' | 'levelup';
/** Short pieces that play once over everything else. */
export function stingTune(k: Sting): Tune {
  const s = new Sheet(k === 'defeat' ? 84 : 132);
  const run = (v: Voice, from: number, gap: number, notes: number[], len: number, vol: number) => notes.forEach((n, i) => s.put(0, from + i * gap, v, n, len, vol, ((i % 3) - 1) * 0.35));
  switch (k) {
    case 'go': s.drum(0, 'snare', 'x.xxx...........', 0.4); s.put(0, 0, 'tom', 38, 6, 0.8); s.put(0, 0, 'kick', 0, 4, 1); s.put(0, 0, 'crash', 0, 14, 0.4); s.put(0, 0, 'sub', 28, 6, 0.8); s.chord(0, 0, 'brass', [52, 59, 64, 71], 6, 0.75); return s.tune(1, false);
    case 'roundwin': s.chord(0, 0, 'brass', [60, 64, 67], 1.6, 0.55); s.chord(0, 2, 'brass', [60, 64, 67], 1.6, 0.55); s.chord(0, 4, 'brass', [65, 69, 72], 2.6, 0.6); s.chord(0, 8, 'brass', [67, 72, 76, 79], 9, 0.7); s.drum(0, 'snare', 'x.x.x...x.......', 0.35); s.drum(0, 'kick', 'x...x...x.......', 0.7); s.put(0, 8, 'crash', 0, 12, 0.3); s.put(0, 8, 'bass', 36, 7, 0.6); return s.tune(1.5, false);
    case 'roundlose': run('brass', 0, 4, [64, 62, 60], 3.4, 0.34); s.chord(0, 12, 'brass', [52, 57, 60], 10, 0.5); s.put(0, 12, 'sub', 33, 8, 0.6); s.put(0, 12, 'tom', 40, 4, 0.6); return s.tune(1.5, false);
    case 'victory':
      for (const [b, c] of [[60, 64, 67, 72], [65, 69, 72, 77], [67, 71, 74, 79]].entries()) { for (const st of [0, 3, 6]) s.chord(b, st, 'brass', c, st === 6 ? 6 : 2, 0.55); s.put(b, 0, 'bass', c[0] - 24, 5, 0.6); s.put(b, 6, 'bass', c[0] - 24, 8, 0.6); s.drum(b, 'kick', 'x..x..x...x.x...', 0.8); s.drum(b, 'snare', '....x.......xxoo', 0.45); s.drum(b, 'hat', 'x.x.x.x.x.x.x.x.', 0.2); }
      for (const [b, l] of ([[[0, 79, 3], [3, 84, 3], [6, 88, 6], [13, 86, 3]], [[0, 84, 3], [3, 81, 3], [6, 89, 7]], [[0, 86, 3], [3, 83, 3], [6, 91, 8]], [[0, 96, 14]]] as Line[]).entries()) for (const [st, n, len] of l) s.put(b, st, 'lead', n, len, 0.3);
      s.chord(3, 0, 'brass', [60, 67, 72, 76], 16, 0.7); s.put(3, 0, 'bass', 36, 14, 0.7); s.put(3, 0, 'crash', 0, 16, 0.42); s.put(3, 0, 'kick', 0, 4, 1); s.drum(3, 'snare', 'xoxoxoxox.......', 0.3); s.put(3, 0, 'tom', 36, 8, 0.7); return s.tune(4.5, false);
    case 'defeat': s.chord(0, 0, 'pad', [57, 60, 64], 16, 0.6); s.chord(1, 0, 'pad', [53, 57, 60], 16, 0.6); s.chord(2, 0, 'pad', [52, 57, 59, 64], 14, 0.6); for (const [b, st, n, len] of [[0, 0, 76, 5], [0, 6, 74, 4], [0, 10, 72, 5], [1, 0, 72, 5], [1, 6, 71, 4], [1, 10, 69, 6], [2, 2, 64, 12]]) s.put(b, st, 'keys', n, len, 0.4); s.put(0, 0, 'sub', 33, 12, 0.5); s.put(1, 0, 'sub', 29, 12, 0.5); s.put(2, 0, 'sub', 28, 12, 0.5); return s.tune(3, false);
    case 'levelup':
      s.put(0, 0, 'riser', 0, 8, 0.4); s.drum(0, 'snare', 'oooxoxxx', 0.4); run('brass', 0, 2, [55, 60, 64, 67], 1.7, 0.4); s.chord(0, 8, 'brass', [60, 67, 72, 76, 79], 14, 0.85); s.put(0, 8, 'bass', 36, 10, 0.7); s.put(0, 8, 'kick', 0, 4, 1); s.put(0, 8, 'crash', 0, 20, 0.45); s.put(0, 8, 'tom', 36, 8, 0.8);
      s.chord(1, 4, 'brass', [65, 69, 72, 77], 3.4, 0.6); s.chord(1, 8, 'brass', [67, 72, 76, 84], 14, 0.8); s.put(1, 4, 'bass', 41, 3, 0.6); s.put(1, 8, 'bass', 36, 12, 0.7); s.put(1, 8, 'kick', 0, 4, 0.9); s.put(1, 8, 'crash', 0, 16, 0.35); return s.tune(2.6, false);
  }
}
