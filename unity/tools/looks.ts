// Looks that several models of machines share.
import type { Look, P3 } from '../../src/client/soup.ts';

export const dark = (q: Look, k: number): Look => ({ ...q, c: q.c!.map((v) => v * k) as P3 });
export const BLACK: Look = { s: 'plain', c: [0.045, 0.045, 0.045] }, RUBBER: Look = { s: 'cloth', size: 0.5, c: [0.11, 0.11, 0.11] }, GLASS: Look = { s: 'plain', c: [0.05, 0.075, 0.09] }, IRON: Look = { s: 'steel', size: 1, c: [0.2, 0.2, 0.21] }, LAMP: Look = { s: 'plain', c: [2.2, 2.1, 1.8], glow: 0.35 }, RED: Look = { s: 'plain', c: [1.1, 0.08, 0.05] }, CANVAS: Look = { s: 'cloth', size: 0.6, c: [0.72, 0.66, 0.48] }, TREAD: Look = { s: 'steel', size: 0.8, c: [0.24, 0.225, 0.2] };
