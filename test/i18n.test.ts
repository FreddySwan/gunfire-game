import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { UK } from '../src/client/i18n.ts';
import { CLASSES, LOOK, LOOT_TEXT, NADES, SKILLS, WEAPONS } from '../src/sim/config.ts';
import { CASES, ITEMS, RANKS } from '../src/sim/items.ts';
import { TITLES } from '../src/sim/people.ts';
import { MAPS } from '../src/sim/map.ts';

it('translates every class, weapon, crate, map, title and match result', () => {
  const need = [...[...CLASSES, ...SKILLS, ...WEAPONS, ...MAPS].flatMap((o) => [o.name, o.blurb]), ...Object.values(LOOT_TEXT), ...NADES.flatMap((n) => [n.name, n.blurb]), ...WEAPONS.map((w) => w.about), ...TITLES.map((q) => q.name), ...LOOK.hat, ...LOOK.face, ...[...ITEMS, ...CASES, ...RANKS].map((q) => q.name)];
  for (const m of (readFileSync('src/sim/items.ts', 'utf8') + readFileSync('src/server/accounts.ts', 'utf8')).matchAll(/error: '([^']+)'/g)) if (!/JSON|POST|Not found|Too long/.test(m[1])) need.push(m[1]);
  const world = readFileSync('src/sim/world.ts', 'utf8'); for (const m of world.matchAll(/\.finish\(\w+, '([^']+)'/g)) need.push(m[1]);
  expect(need).toContain('Score reached'); expect(need.filter((s) => !UK[s])).toEqual([]);
});
it('translates every text used by the client and keeps placeholders', () => {
  const src = ['hud', 'main', 'account', 'vault', 'profile', 'classes', 'deploy', 'progress'].map((f) => readFileSync(`src/client/${f}.ts`, 'utf8')).join('\n'), used = new Set<string>();
  for (const m of src.matchAll(/\b(?:t|tr)\((?:[\w.& ()|!=<>?]*\? )?'((?:[^'\\]|\\.)+)'(?: : '((?:[^'\\]|\\.)+)')?/g)) for (const s of [m[1], m[2]]) if (s) used.add(s);
  for (const m of src.matchAll(/(?:name|about|ko|goals|win|match|mins|streak|class): '([^']* [^']+)'|stat\([^']*'([^']+)'\)/g)) used.add(m[1] ?? m[2]);
  expect(used.size).toBeGreaterThan(40);
  expect([...used].filter((s) => !UK[s])).toEqual([]);
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [en, uk] of Object.entries(UK)) expect(holes(uk), en).toBe(holes(en));
});
it('translates the page itself', () => {
  const html = readFileSync('index.html', 'utf8').split('<body>')[1].replace(/<script[\s\S]*?<\/script>/g, '');
  const text = [...html.matchAll(/>([^<>]+)</g)].map((m) => m[1].trim().replace(/\s+/g, ' ')).filter((s) => /[A-Za-z]{2}/.test(s) && s !== 'Gunfire');
  expect(text.filter((s) => !UK[s])).toEqual([]);
});
