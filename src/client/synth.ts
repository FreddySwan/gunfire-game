// Turns notes into sound samples with plain arithmetic. No browser parts, so it
// runs in a worker and in the tests.
import type { Note, Tune } from './score.ts';

export const RATE = 24000;
/** Seconds that echoes ring on after the last note. */
export const TAIL = 2.2;
const TAU = Math.PI * 2, hz = (n: number) => 440 * 2 ** ((n - 69) / 12), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed / 2147483648; };

// Waves without the harsh overtones that a plain saw or square has at this rate.
const blep = (p: number, d: number) => { if (p < d) { const x = p / d; return x + x - x * x - 1; } if (p > 1 - d) { const x = (p - 1) / d; return x * x + x + x + 1; } return 0; };
const saw = (p: number, d: number) => 2 * p - 1 - blep(p, d);
const square = (p: number, d: number) => (p < 0.5 ? 1 : -1) + blep(p, d) - blep((p + 0.5) % 1, d);
const tri = (p: number) => 1 - 4 * Math.abs(p - 0.5);

/** A filter whose frequency can move. `kind` 0 keeps the lows, 1 the middle, 2 the highs. */
function filter(x: Float32Array, at: (t: number) => number, q: number, kind: 0 | 1 | 2) {
  let a = 0, b = 0, g = 0, h = 0; const k = 1 / q;
  for (let i = 0; i < x.length; i++) {
    if (!(i & 15)) { g = Math.tan((Math.PI * clamp(at(i / RATE), 30, RATE * 0.45)) / RATE); h = 1 / (1 + g * (g + k)); }
    const hi = (x[i] - (g + k) * a - b) * h, mid = g * hi + a, lo = g * mid + b; a = g * hi + mid; b = g * mid + lo; x[i] = kind === 0 ? lo : kind === 1 ? mid * k : hi;
  }
  return x;
}
const glide = (a: number, b: number, time: number) => (t: number) => a * (b / a) ** Math.min(1, t / time);
const make = (secs: number, f: (t: number, i: number) => number) => { const x = new Float32Array(Math.ceil(secs * RATE)); for (let i = 0; i < x.length; i++) x[i] = f(i / RATE, i); return x; };
/** Several detuned copies of a wave. `bend` returns cents at a time. */
function wave(secs: number, f: number, shape: (p: number, d: number) => number, cents: number[], bend?: (t: number) => number) {
  const p = cents.map((_, i) => (i * 0.37) % 1), d = cents.map((c) => (f * 2 ** (c / 1200)) / RATE); let k = 1;
  return make(secs, (t, i) => { if (bend && !(i & 31)) k = 2 ** (bend(t) / 1200); let v = 0; for (let n = 0; n < p.length; n++) { v += shape(p[n], d[n] * k); p[n] = (p[n] + d[n] * k) % 1; } return v / p.length; });
}
const noise = (secs: number, k = 1) => make(secs, () => rnd() * k);
/** Falls away from the start. */
const fall = (x: Float32Array, len: number) => { const k = Math.exp(-6.9 / (len * RATE)); let v = 1; const end = Math.min(x.length, 200); for (let i = 0; i < x.length; i++) { x[i] *= v * Math.min(1, i / 12) * Math.min(1, (x.length - i) / end); v *= k; } return x; };
/** Swells, holds and lets go. */
const hold = (x: Float32Array, rise: number, off: number) => { const n = x.length; for (let i = 0; i < n; i++) x[i] *= Math.min(1, i / (rise * RATE)) * Math.min(1, (n - i) / (off * RATE)); return x; };
const drop = (secs: number, a: number, b: number, time: number) => { let p = 0; return make(secs, (t) => { p += glide(a, b, time)(t) / RATE; return Math.sin(TAU * p); }); };
const add = (a: Float32Array, b: Float32Array, k: number) => { for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * k; return a; };

/** One note, and how much of it goes to the room. */
function voice(q: Note): [Float32Array, number] {
  const f = hz(q.n), L = q.len;
  switch (q.v) {
    case 'kick': return [fall(drop(0.3, 150, 44, 0.11), 0.34), 0];
    case 'snare': return [add(fall(filter(noise(0.2, 1.7), () => 1300, 0.7, 2), 0.2), fall(drop(0.12, 210, 150, 0.1), 0.12), 0.7), 0.25];
    case 'clap': return [filter(make(0.2, (t) => rnd() * (t < 0.033 ? 1 - ((t / 0.011) % 1) * 0.8 : Math.exp(-(t - 0.033) * 32))), () => 1500, 1.1, 1), 0.4];
    case 'hat': return [fall(filter(noise(0.06, 2.2), () => 7200, 0.7, 2), 0.055), 0];
    case 'open': return [fall(filter(noise(0.3, 2), () => 6400, 0.7, 2), 0.3), 0.1];
    case 'shaker': return [hold(filter(noise(0.07, 2.4), () => 5600, 1, 1), 0.02, 0.045), 0];
    case 'tom': return [fall(drop(0.34, f * 1.5, f * 0.8, 0.16), 0.36), 0.2];
    case 'crash': { const n = Math.max(0.6, L); return [fall(filter(noise(n, 1.6), () => 4300, 0.6, 2), n), 0.35]; }
    case 'riser': return [filter(make(L, (t) => rnd() * (t / L) ** 2), glide(400, 6500, L), 1.6, 1), 0.2];
    case 'sub': return [hold(make(L + 0.25, (t) => Math.sin(TAU * f * t)), 0.01, 0.3), 0];
    case 'bass': { const n = L + 0.05, x = add(wave(n, f, saw, [0]), wave(n, f, square, [-6]), 0.8); filter(x, glide(Math.min(2600, f * 16), Math.max(180, f * 3), 0.17), 2.2, 0); return [hold(add(x, make(n, (t) => Math.sin(TAU * f * t)), 0.9), 0.005, 0.06), 0]; }
    case 'keys': { const n = Math.max(0.26, L * 1.8); return [fall(make(n, (t) => tri((f * t) % 1) + (Math.sin(TAU * f * 2 * t) + Math.sin(TAU * f * 4 * t)) * 0.35 * Math.exp(-t * 22)), n), 0.35]; }
    case 'pluck': { const n = Math.max(0.22, L * 1.6); return [fall(filter(wave(n, f, square, [0]), glide(4800, 500, 0.15), 1.4, 0), n), 0.6]; }
    case 'pad': { const n = L + 0.4; return [hold(filter(wave(n, f, saw, [-9, 0, 8]), glide(900, 1300, L), 0.8, 0), Math.min(0.5, L * 0.3), 0.6), 0.5]; }
    case 'lead': { const n = L + 0.06, bend = L > 0.3 ? (t: number) => Math.sin(TAU * 5.4 * t) * 13 * Math.min(1, t / 0.35) : undefined, x = add(wave(n, f, square, [0], bend), wave(n, f, saw, [7], bend), 0.9); return [hold(filter(x, glide(4200, 2000, 0.3), 1, 0), 0.012, 0.08), 0.5]; }
    case 'brass': { const n = L + 0.08, up = Math.min(0.09, L); return [hold(filter(wave(n, f, saw, [-7, 6]), (t) => (t < up ? glide(700, 2400, up)(t) : glide(2400, 1100, Math.max(0.2, L))(t - up)), 1, 0), 0.022, 0.1), 0.3]; }
    case 'bell': return [fall(make(0.9, (t) => Math.sin(TAU * f * t) + Math.sin(TAU * f * 2.76 * t) * 0.4 * Math.exp(-t * 20)), 0.95), 0.6];
  }
}

/** An echo that repeats darker each time. */
function echo(x: Float32Array, secs: number, back: number) { const n = Math.round(secs * RATE), out = new Float32Array(x.length); let low = 0; for (let i = n; i < x.length; i++) { low += (x[i - n] + out[i - n] - low) * 0.55; out[i] = low * back; } return out; }
/** A small room: four loops of different length, then two that blur them. */
function room(x: Float32Array, spread: number) {
  const out = new Float32Array(x.length);
  for (const d of [1009, 1123, 1213, 1301]) { const n = d + spread, line = new Float32Array(n); let low = 0; for (let i = 0, p = 0; i < x.length; i++) { const v = line[p]; low += (v - low) * 0.6; line[p] = x[i] + low * 0.74; out[i] += v * 0.25; p = p + 1 === n ? 0 : p + 1; } }
  for (const d of [241, 83]) { const n = d + spread, line = new Float32Array(n); for (let i = 0, p = 0; i < x.length; i++) { const v = line[p], y = v - out[i] * 0.5; line[p] = out[i] + y * 0.5; out[i] = y; p = p + 1 === n ? 0 : p + 1; } }
  return out;
}

/** The finished piece, left and right, never louder than 0.9. A loop has its own echoes folded over its start. */
export function mixdown(tune: Tune): [Float32Array, Float32Array] {
  const all = Math.ceil((tune.len + TAIL) * RATE), dry = [new Float32Array(all), new Float32Array(all)], wet = [new Float32Array(all), new Float32Array(all)], made = new Map<string, [Float32Array, number]>();
  for (const q of tune.notes) {
    const key = `${q.v},${q.n},${q.len.toFixed(4)}`; let m = made.get(key); if (!m) { m = voice(q); made.set(key, m); }
    const [x, send] = m, from = Math.round(q.at * RATE), n = Math.min(x.length, all - from), a = ((q.pan + 1) * Math.PI) / 4;
    for (const [ch, k] of [[0, Math.cos(a)], [1, Math.sin(a)]] as const) { const v = q.vol * k, d = dry[ch], w = wet[ch], s = v * send; for (let i = 0; i < n; i++) { d[from + i] += x[i] * v; if (s) w[from + i] += x[i] * s; } }
  }
  const size = tune.loop ? Math.round(tune.len * RATE) : all;
  const out = dry.map((d, ch) => { add(add(d, echo(wet[ch], ch ? 0.29 : 0.26, 0.34), 1), room(wet[ch], ch * 23), 0.5); const o = d.slice(0, size); for (let i = size; i < all; i++) o[i - size] += d[i]; return o; }) as [Float32Array, Float32Array];
  // Soft limit: loud moments are rounded off instead of clipped.
  let peak = 0; for (const o of out) for (let i = 0; i < o.length; i++) { o[i] = Math.tanh(o[i] * 0.9); peak = Math.max(peak, Math.abs(o[i])); }
  const k = peak > 0.9 ? 0.9 / peak : 1; if (k < 1) for (const o of out) for (let i = 0; i < o.length; i++) o[i] *= k;
  return out;
}
