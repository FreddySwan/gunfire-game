import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import effects from '../src/client/assets/sound/effects.json';
import stings from '../src/client/assets/sound/stings.json';
import { WEAPONS } from '../src/sim/config.ts';

const DIR = 'src/client/assets/sound/', sheet: Record<string, number[][]> = effects;
/** Seconds in an mp3 file with a constant bit rate, from its first frame header. */
function seconds(file: string) {
  const b = readFileSync(DIR + file); let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0; while (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) i++;
  return ((b.length - i) * 8) / ([0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][b[i + 2] >> 4] * 1000);
}

it('has a sound for every weapon and everything the client plays', () => {
  WEAPONS.forEach((q, w) => q.id !== 'blade' && expect(sheet[`s${w}`]?.length, `weapon ${w}`).toBeGreaterThan(0));
  const names = new Set(['f0', 'f1', 'f2', 'f3', 'step', 'stepsand', 'stepsnow']); for (const k of [0, 1, 2, 3, 4]) for (const s of ['out', 'in', 'act']) names.add(s + k);
  for (const f of readdirSync('src/client').filter((q) => q.endsWith('.ts'))) for (const m of readFileSync(`src/client/${f}`, 'utf8').matchAll(/audio\.play\('(\w+)'/g)) if (m[1] !== 'foot') names.add(m[1]);
  expect([...names].filter((n) => !sheet[n]?.length)).toEqual([]);
});
it('keeps every sound inside its file and apart from the others', () => {
  for (const [table, file] of [[sheet, 'effects.mp3'], [stings, 'stings.mp3']] as [Record<string, number[][]>, string][]) {
    const all = Object.values(table).flat().sort((a, b) => a[0] - b[0]), end = seconds(file); expect(all[0][0]).toBeGreaterThan(0.1);
    all.forEach(([from, len], i) => { expect(len).toBeGreaterThan(0.01); expect(from + len).toBeLessThanOrEqual(all[i + 1]?.[0] ?? end); });
  }
});
it('has loops as long as the bars they are written in', () => {
  for (const [file, len] of [['menu', (24 * 240) / 76], ['base', 64], ['drums', 64], ['hook', 64]] as [string, number][]) { const extra = seconds(`${file}.mp3`) - len; expect(extra).toBeGreaterThan(0.5); expect(extra).toBeLessThan(0.75); }
});
