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

/** A lazy seaside groove for the menu. */
export function menuTune(): Tune {
  const s = new Sheet(104, 0.28), D: Chord = [38, 57, 60, 64, 65], G: Chord = [31, 59, 62, 65, 69], B: Chord = [34, 57, 62, 65, 69], C: Chord = [36, 57, 60, 64, 67], A: Chord = [33, 55, 60, 64, 67];
  const song = [D, G, D, G, B, C, A, D];
  const melody: Line[] = [
    [[0, 69, 3], [3, 72, 3], [6, 74, 4], [12, 77, 2], [14, 76, 2]], [[0, 74, 5], [6, 71, 3], [10, 69, 2], [12, 67, 4]], [[0, 69, 3], [3, 72, 3], [6, 74, 4], [12, 81, 4]], [[0, 79, 3], [3, 77, 3], [6, 74, 6]],
    [[0, 77, 3], [3, 74, 3], [6, 81, 5], [12, 79, 4]], [[0, 76, 5], [6, 79, 5], [12, 76, 4]], [[0, 72, 3], [3, 76, 3], [6, 79, 4], [12, 76, 2], [14, 72, 2]], [[0, 74, 8]],
  ];
  for (let b = 0; b < 16; b++) {
    const [root, ...tones] = song[b % 8], full = b >= 8, last = b % 8 === 7;
    s.drum(b, 'kick', last ? 'x.....x.x.....x.' : 'x.....x...x.....', 0.62); s.drum(b, 'snare', last ? '....x.......x.oo' : '....x.......x..o', 0.5); s.drum(b, 'hat', 'x.o.x.o.x.o.x.oo', 0.2, 0.25); s.drum(b, 'shaker', 'o.xoo.xoo.xoo.xo', 0.13, -0.4);
    for (const [st, up, len] of [[0, 0, 2.5], [3, 0, 1], [6, 12, 1.5], [8, 7, 1.5], [11, 0, 1.5], [14, 10, 1.5]]) s.put(b, st, 'bass', root + up, len, 0.36);
    s.chord(b, 0, 'pad', tones, 16, 0.26);
    for (const st of b % 2 ? [2, 7, 10] : [2, 5, 10, 13]) s.chord(b, st, 'keys', tones, 1.6, 0.66);
    if (full) for (const [st, n, len] of melody[b - 8]) s.put(b, st, 'lead', n, len, 0.46);
    else for (const [i, st] of [0, 3, 6, 9, 12].entries()) s.put(b, st, 'pluck', tones[(i + b) % 4] + 12, 2, 0.4, i % 2 ? 0.5 : -0.5);
  }
  s.put(0, 0, 'crash', 0, 8, 0.16); s.put(8, 0, 'crash', 0, 8, 0.22);
  return s.tune(16, true);
}

const AM: Chord = [33, 57, 60, 64], F: Chord = [29, 57, 60, 65], GG: Chord = [31, 55, 59, 62], E: Chord = [28, 56, 59, 64];
const FIGHT = [AM, AM, F, GG, AM, AM, F, E];
/** The match theme comes in three layers of the same length, mixed by how tense the round is. */
export function fightTune(layer: 'base' | 'drums' | 'hook'): Tune {
  const s = new Sheet(126);
  const riff: Line[] = [
    [[0, 76, 2], [3, 76, 2], [6, 74, 2], [8, 72, 3], [12, 69, 3]], [[0, 72, 2], [3, 74, 2], [6, 76, 5], [12, 79, 3]], [[0, 77, 2], [3, 76, 2], [6, 72, 2], [8, 69, 5]], [[0, 74, 2], [3, 71, 2], [6, 74, 2], [8, 79, 6]],
    [[0, 81, 3], [4, 79, 2], [6, 76, 2], [8, 74, 3], [12, 76, 3]], [[0, 72, 2], [3, 74, 2], [6, 76, 5], [12, 72, 3]], [[0, 77, 3], [4, 76, 2], [6, 77, 2], [8, 81, 5]], [[0, 80, 4], [6, 76, 4], [12, 71, 4]],
  ];
  for (let b = 0; b < 16; b++) {
    const [root, ...tones] = FIGHT[b % 8], last = b % 8 === 7;
    if (layer === 'base') {
      for (const [st, up] of [[0, 0], [2, 0], [3, 12], [5, 0], [6, 0], [8, 0], [10, 0], [11, 12], [13, 0], [14, 7]]) s.put(b, st, 'bass', root + 12 + up, 1.1, 0.34);
      if (b % 2 === 0 || b % 8 > 5) s.chord(b, 0, 'pad', tones, b % 8 > 5 ? 16 : 32, 0.36);
      s.drum(b, 'shaker', 'x.o.x.o.x.o.x.oo', 0.16, 0.3);
    } else if (layer === 'drums') {
      s.drum(b, 'kick', last ? 'x...x...x...x.x.' : 'x...x...x..xx...', 0.75); s.drum(b, 'snare', '....x.......x...', 0.55); s.drum(b, 'clap', '....x.......x...', 0.3); s.drum(b, 'hat', 'o.x.o.x.o.x.o.xo', 0.24, 0.2); s.drum(b, 'open', b % 2 ? '..............x.' : '................', 0.2, 0.2);
      if (last) for (const [i, st] of [10, 11, 13, 14, 15].entries()) s.put(b, st, 'tom', 52 - i * 3, 2, 0.5, -0.4 + i * 0.2);
      if (b % 8 === 0) s.put(b, 0, 'crash', 0, 10, 0.26);
    } else {
      for (let st = 0; st < 16; st++) s.put(b, st, 'pluck', tones[[0, 1, 2, 1][st % 4]] + (st % 8 > 3 ? 24 : 12), 1, st % 4 ? 0.13 : 0.2, st % 2 ? 0.55 : -0.55);
      for (const st of b % 2 ? [0, 6, 12] : [0, 3, 6]) s.chord(b, st, 'brass', tones, 1.7, 0.3);
      if (b >= 8) for (const [st, n, len] of riff[b - 8]) s.put(b, st, 'lead', n, len, 0.3);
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
    case 'go': s.put(0, 0, 'kick', 0, 4, 1); s.put(0, 0, 'crash', 0, 14, 0.4); s.put(0, 0, 'sub', 33, 6, 0.8); s.chord(0, 0, 'brass', [57, 64, 69, 76], 5, 0.7); return s.tune(1, false);
    case 'roundwin': s.chord(0, 0, 'brass', [60, 64, 67], 1.6, 0.55); s.chord(0, 2, 'brass', [60, 64, 67], 1.6, 0.55); s.chord(0, 4, 'brass', [65, 69, 72], 2.6, 0.6); s.chord(0, 8, 'brass', [67, 72, 76, 79], 9, 0.7); run('bell', 8, 1, [84, 88, 91, 96], 4, 0.26); s.drum(0, 'snare', 'x.x.x...x.......', 0.35); s.drum(0, 'kick', 'x...x...x.......', 0.7); s.put(0, 8, 'crash', 0, 12, 0.3); s.put(0, 8, 'bass', 36, 7, 0.6); return s.tune(1.5, false);
    case 'roundlose': run('brass', 0, 4, [64, 62, 60], 3.4, 0.34); s.chord(0, 12, 'brass', [52, 57, 60], 10, 0.5); s.put(0, 12, 'sub', 33, 8, 0.6); s.put(0, 12, 'tom', 40, 4, 0.6); return s.tune(1.5, false);
    case 'victory':
      for (const [b, c] of [[60, 64, 67, 72], [65, 69, 72, 77], [67, 71, 74, 79]].entries()) { for (const st of [0, 3, 6]) s.chord(b, st, 'brass', c, st === 6 ? 6 : 2, 0.55); s.put(b, 0, 'bass', c[0] - 24, 5, 0.6); s.put(b, 6, 'bass', c[0] - 24, 8, 0.6); s.drum(b, 'kick', 'x..x..x...x.x...', 0.8); s.drum(b, 'snare', '....x.......xxoo', 0.45); s.drum(b, 'hat', 'x.x.x.x.x.x.x.x.', 0.2); }
      for (const [b, l] of ([[[0, 79, 3], [3, 84, 3], [6, 88, 6], [13, 86, 3]], [[0, 84, 3], [3, 81, 3], [6, 89, 7]], [[0, 86, 3], [3, 83, 3], [6, 91, 8]], [[0, 96, 14]]] as Line[]).entries()) for (const [st, n, len] of l) s.put(b, st, 'lead', n, len, 0.3);
      s.chord(3, 0, 'brass', [60, 67, 72, 76], 16, 0.7); s.put(3, 0, 'bass', 36, 14, 0.7); s.put(3, 0, 'crash', 0, 16, 0.42); s.put(3, 0, 'kick', 0, 4, 1); [84, 88, 91, 96, 100, 103].forEach((n, i) => s.put(3, i, 'bell', n, 6, 0.24, (i % 3 - 1) * 0.5)); return s.tune(4.5, false);
    case 'defeat': s.chord(0, 0, 'pad', [57, 60, 64], 16, 0.6); s.chord(1, 0, 'pad', [53, 57, 60], 16, 0.6); s.chord(2, 0, 'pad', [52, 57, 59, 64], 14, 0.6); for (const [b, st, n, len] of [[0, 0, 76, 5], [0, 6, 74, 4], [0, 10, 72, 5], [1, 0, 72, 5], [1, 6, 71, 4], [1, 10, 69, 6], [2, 2, 64, 12]]) s.put(b, st, 'keys', n, len, 0.4); s.put(0, 0, 'sub', 33, 12, 0.5); s.put(1, 0, 'sub', 29, 12, 0.5); s.put(2, 0, 'sub', 28, 12, 0.5); return s.tune(3, false);
    case 'levelup':
      s.put(0, 0, 'riser', 0, 8, 0.4); run('pluck', 0, 1, [60, 64, 67, 72, 76, 79, 84, 88], 2, 0.4); s.chord(0, 8, 'brass', [60, 67, 72, 76, 79], 14, 0.85); s.put(0, 8, 'bass', 36, 10, 0.7); s.put(0, 8, 'kick', 0, 4, 1); s.put(0, 8, 'crash', 0, 20, 0.45); run('bell', 9, 1, [84, 91, 88, 96, 91, 100, 96, 103], 5, 0.26);
      s.chord(1, 4, 'brass', [65, 69, 72, 77], 3.4, 0.6); s.chord(1, 8, 'brass', [67, 72, 76, 84], 14, 0.8); s.put(1, 4, 'bass', 41, 3, 0.6); s.put(1, 8, 'bass', 36, 12, 0.7); s.put(1, 8, 'kick', 0, 4, 0.9); s.put(1, 8, 'crash', 0, 16, 0.35); return s.tune(2.6, false);
  }
}
