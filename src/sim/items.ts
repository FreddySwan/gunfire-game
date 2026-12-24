// Skins, cases, levels and coins. Pure rules over a plain profile object, so the
// server, the offline build and the tests all run the same code. Coins are only
// earned by playing; nothing here can be bought with money.
import { BASIC, CLASSES, LOOK, WEAPONS, type Look } from './config.ts';
import { MASTERY_COINS, XP, advance, classXp, masteryOf, missionsOf, newDaily, type Daily, type Step } from './progress.ts';
import { ICONS, cleanBadge, type Badge, type Person } from './people.ts';

export const RANKS = [
  { name: 'Common', color: '#9fb6c3', odds: 50, price: 120 },
  { name: 'Uncommon', color: '#4c9df0', odds: 28, price: 250 },
  { name: 'Rare', color: '#9a62f2', odds: 14, price: 600 },
  { name: 'Epic', color: '#f0509f', odds: 6, price: 1500 },
  { name: 'Legendary', color: '#ffb81f', odds: 2, price: 4000 },
] as const;

/** Patterns the paint shader can draw. The order is the number the shader checks. */
export const PATTERNS = ['solid', 'stripes', 'dots', 'camo', 'fade', 'zigzag', 'checks', 'galaxy', 'lava'] as const;
export type Pattern = (typeof PATTERNS)[number];
/** Main colour, trim colour, pattern colour. */
export interface Paint { p: Pattern; c: [main: string, trim: string, extra: string]; size?: number }

export type Kind = 'gun' | 'hat' | 'face' | 'suit';
export interface Item { id: string; kind: Kind; name: string; rank: number; case: number; gun: number; paint?: Paint; model?: number;
  /** Comes with this mastery level of a class and from nowhere else: no case, shop or drop has it, and it cannot be sold. */
  earn?: { cls: number; level: number };
  /** Another shape of the melee weapon, by its name in the client's weapon models. */
  shape?: string }

export const CASES = [
  { name: 'Supply Case', colors: ['#59633f', '#e9a92c'] },
  { name: 'Desert Case', colors: ['#a88b5c', '#2b2f33'] },
  { name: 'Arctic Case', colors: ['#7f949c', '#f2f6f8'] },
] as const;
export const CASE_PRICE = 200;

const list: Item[] = [];
/** Saved profiles know an item by its first name, which never changes. The second one is shown. */
const idOf = (kind: string, first: string) => `${kind}-${first.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const gunAt = (id: string) => WEAPONS.findIndex((w) => w.id === id);
const guns = (c: number, rows: [gun: string, first: string, name: string, rank: number, p: Pattern, main: string, trim: string, extra: string, size?: number][]) =>
  rows.forEach(([g, first, name, rank, p, a, b, x, size]) => list.push({ id: idOf(g, first), kind: 'gun', name, rank, case: c, gun: gunAt(g), paint: { p, c: [a, b, x], size } }));
const wear = (kind: 'hat' | 'face', c: number, first: string, name: string, rank: number, model: number) => list.push({ id: idOf(kind, first), kind, name, rank, case: c, gun: -1, model });
const suit = (c: number, first: string, name: string, rank: number, p: Pattern, extra: string, trim: string, size?: number) => list.push({ id: idOf('suit', first), kind: 'suit', name, rank, case: c, gun: -1, paint: { p, c: ['', trim, extra], size } });

/** The first numbers belong to the free choices in LOOK. */
export const HAT0 = LOOK.hat.length, FACE0 = LOOK.face.length;

guns(0, [
  ['popper', 'Dill', 'Field Green', 0, 'camo', '#59633f', '#2b2f33', '#7b8257'], ['rattler', 'Rust Bucket', 'Rusted', 0, 'camo', '#8a4f30', '#2f2b28', '#b87a4a'], ['chugger', 'Bottle Green', 'Olive Drab', 0, 'solid', '#59633f', '#2b2f33', '#59633f'],
  ['knocker', 'Crate Wood', 'Walnut', 0, 'stripes', '#7a5232', '#2f2620', '#5f3d24'], ['hose', 'Garden', 'Jungle', 1, 'camo', '#3f5a2c', '#2b2f33', '#7b8f45'], ['lobber', 'Jam Label', 'Danger Close', 1, 'checks', '#e6e1d0', '#2b2f33', '#a63a28'],
  ['labeler', 'Barcode', 'Night Watch', 1, 'stripes', '#3a3f44', '#1b1e1f', '#1b1e1f', 0.6], ['postcard', 'Seaside', 'Coast Guard', 2, 'zigzag', '#3f6f94', '#e6e1d0', '#8fb3cc'], ['chugger', 'Hazard', 'Hazard', 2, 'stripes', '#e9a92c', '#1b1e1f', '#1b1e1f'],
  ['popcorn', 'Salted Caramel', 'Brass Rain', 3, 'fade', '#3a2a18', '#e6e1d0', '#d9a13b'], ['woofer', 'Deep Sea', 'Deep Sea', 3, 'galaxy', '#0b2a4a', '#58e0d0', '#58e0d0'], ['rattler', 'Molten Brine', 'Molten Core', 4, 'lava', '#1d1a1a', '#ff8a2a', '#ff6a1f'],
]);
guns(1, [
  ['rattler', 'Bubblegum', 'Sandstorm', 0, 'camo', '#c2a675', '#5a4a30', '#8f7446'], ['honker', 'Clown Car', 'Checkpoint', 0, 'checks', '#a63a28', '#2b2f33', '#e6e1d0'], ['popper', 'Ticket Stub', 'Dune', 0, 'solid', '#c2a675', '#3a2f20', '#c2a675'],
  ['popcorn', 'Blue Cinema', 'Blue Steel', 1, 'solid', '#3f5a76', '#c0c8cc', '#3f5a76'], ['woofer', 'Dance Floor', 'Sand Grid', 1, 'checks', '#a88b5c', '#2b2f33', '#c8b07c', 1.4], ['knocker', 'Big Top', 'Signal Flag', 1, 'stripes', '#e6e1d0', '#2b2f33', '#a63a28', 1.6],
  ['lobber', 'Candy Swirl', 'Mirage', 2, 'zigzag', '#c8743a', '#e6e1d0', '#e9c98a'], ['chugger', 'Carousel', 'Sunset Patrol', 2, 'fade', '#3a2440', '#e9a92c', '#c8553a'], ['hose', 'Water Pistol', 'Oasis', 2, 'fade', '#1f7f86', '#e6e1d0', '#8fd08a'],
  ['postcard', 'Night Ride', 'Desert Night', 3, 'galaxy', '#161a33', '#e9c25a', '#8f9fe0'], ['honker', 'Golden Parade', 'Golden Parade', 3, 'zigzag', '#e8b83c', '#5a1f24', '#fff2b0'], ['popper', 'Fireworks', 'Tracer Fire', 4, 'galaxy', '#12100e', '#ff6a2a', '#ffd25a'],
]);
guns(2, [
  ['chugger', 'Snowdrift', 'Snowdrift', 0, 'camo', '#eaf4fb', '#7f9cc0', '#b8d3e8'], ['postcard', 'Pine', 'Pine', 0, 'camo', '#2f5a44', '#e8f6ff', '#5c8f6d'], ['labeler', 'Frostbite', 'Frostbite', 0, 'solid', '#8fb8c8', '#e8f0f4', '#8fb8c8'],
  ['knocker', 'Ski Lodge', 'Winter Plaid', 1, 'checks', '#8f2f2f', '#2f2620', '#e6e1d0'], ['rattler', 'Mint Chip', 'Icebreaker', 1, 'camo', '#9fc4cc', '#2b3a42', '#5d8894', 0.7], ['popper', 'Icicle', 'Icicle', 1, 'fade', '#ffffff', '#2f6f98', '#7fc0de'],
  ['hose', 'Glacier', 'Glacier', 2, 'zigzag', '#2f6f98', '#ffffff', '#bfe0ee'], ['honker', 'Raspberry', 'Red Alert', 2, 'fade', '#7f1c1c', '#e6e1d0', '#e0503a'], ['lobber', 'Avalanche', 'Avalanche', 3, 'galaxy', '#3b5f8a', '#ffffff', '#ffffff'],
  ['labeler', 'Northern Lights', 'Northern Lights', 3, 'fade', '#1b1f4a', '#9dffcf', '#3affb0'], ['popcorn', 'Volcano Sundae', 'Eruption', 4, 'lava', '#2a1614', '#ffd257', '#ff5a1f'], ['woofer', 'Black Ice', 'Black Ice', 4, 'lava', '#0a0f1c', '#7fe9ff', '#43c8ff'],
]);
wear('hat', 0, 'Traffic cone', 'Ghillie hood', 0, HAT0); wear('hat', 0, 'Saucepan', 'Steel helmet', 1, HAT0 + 1); wear('hat', 0, 'Octopus', 'Night vision', 3, HAT0 + 2);
wear('hat', 1, 'Doughnut', 'Headset', 1, HAT0 + 3); wear('hat', 1, 'Top hat', 'Officer cap', 2, HAT0 + 4); wear('hat', 1, 'Crown', 'Golden helmet', 4, HAT0 + 5);
wear('hat', 2, 'Headphones', 'Ear defenders', 1, HAT0 + 6); wear('hat', 2, 'Horned helmet', 'Pilot helmet', 2, HAT0 + 7); wear('hat', 2, 'Halo', 'Phantom helmet', 4, HAT0 + 8);
wear('face', 0, 'Diving mask', 'Gas mask', 2, FACE0); wear('face', 1, 'Star glasses', 'Golden glasses', 2, FACE0 + 1); wear('face', 2, 'Robot visor', 'Assault mask', 3, FACE0 + 2);
suit(0, 'Polka dots', 'Digital camo', 1, 'checks', '#2c3224', '#2c3224', 0.7); suit(0, 'Factory camo', 'Woodland camo', 2, 'camo', '#363d29', '#363d29', 1.4); suit(0, 'Lava lamp', 'Ember', 4, 'lava', '#ffb257', '#22242e');
suit(1, 'Ringmaster', 'Tiger stripe', 1, 'stripes', '#2b2f33', '#2b2f33', 1.1); suit(1, 'Harlequin', 'Urban grid', 2, 'checks', '#2b2f33', '#6f777b', 1.6); suit(1, 'Stardust', 'Night sky', 3, 'galaxy', '#ffe066', '#161a33');
suit(2, 'Knitted jumper', 'Cold front', 0, 'zigzag', '#e6eef2', '#5c7080'); suit(2, 'Winter camo', 'Winter camo', 1, 'camo', '#eaf4fb', '#dfe8ec', 1.4); suit(2, 'Aurora', 'Aurora', 3, 'fade', '#9dffcf', '#1b1f4a');

/** Paint for the weapon of a class, earned with that class. */
const master = (cls: number, rows: [level: number, name: string, rank: number, p: Pattern, main: string, trim: string, extra: string, size?: number][]) =>
  rows.forEach(([level, name, rank, p, a, b, x, size]) => list.push({ id: idOf('master', name), kind: 'gun', name, rank, case: -1, gun: CLASSES[cls].w, paint: { p, c: [a, b, x], size }, earn: { cls, level } }));
master(0, [[3, 'Vanguard', 1, 'camo', '#8a7a4f', '#2b2f33', '#5f5a38'], [6, 'Breakthrough', 2, 'zigzag', '#2b2f33', '#c8743a', '#c8743a'], [10, 'Spearhead Gold', 4, 'fade', '#1b1e1f', '#e9a92c', '#a8641c']]);
master(1, [[3, 'Field Dressing', 1, 'stripes', '#e6e1d0', '#59633f', '#cfc8b0', 1.6], [6, 'Triage', 2, 'checks', '#e6e1d0', '#a63a28', '#d8d2bd', 1.5], [10, 'Guardian Angel', 4, 'galaxy', '#e8f2f2', '#3fa58a', '#bfe8dc']]);
master(2, [[3, 'Workshop', 1, 'solid', '#e0a22a', '#2b2f33', '#e0a22a'], [6, 'High Voltage', 2, 'stripes', '#1b1e1f', '#e9a92c', '#e9a92c', 1.2], [10, 'Forge', 4, 'lava', '#231a16', '#c8743a', '#ff8a2a']]);
master(3, [[3, 'Tall Grass', 1, 'camo', '#6b7040', '#3a3826', '#93905a', 0.8], [6, 'Night Shift', 2, 'camo', '#1d2530', '#0f1418', '#33404f'], [10, 'Unseen', 4, 'galaxy', '#0b0f16', '#5fe0ff', '#1f5f80']]);
master(4, [[3, 'Bulkhead', 1, 'solid', '#5c666b', '#23282b', '#5c666b'], [6, 'Siege', 2, 'camo', '#7a3a28', '#2b2f33', '#4a2a22'], [10, 'Unbreakable', 4, 'lava', '#14171a', '#e6e1d0', '#e9a92c']]);
// Skins for the melee weapon, some with a shape of their own, and for the second weapons. New ones only go to the end: gear is sent as positions in this list.
const blade = (c: number, shape: string | undefined, name: string, rank: number, p: Pattern, main: string, trim: string, extra: string, size?: number) => list.push({ id: idOf('wrench', name), kind: 'gun', name, rank, case: c, gun: gunAt('wrench'), paint: { p, c: [main, trim, extra], size }, shape });
blade(0, undefined, 'Trench Rust', 0, 'camo', '#8a4f30', '#2f2b28', '#b87a4a'); blade(0, 'knife', 'Combat Knife', 1, 'solid', '#aeb7bb', '#59633f', '#aeb7bb'); blade(0, 'machete', 'Jungle Machete', 2, 'camo', '#59633f', '#2b2f33', '#8f9a62'); blade(0, 'axe', 'Breaching Axe', 3, 'stripes', '#c8452e', '#1b1e1f', '#8f2a1c', 0.7); blade(0, 'talon', 'Ember Talon', 4, 'lava', '#1d1a1a', '#ff8a2a', '#ff6a1f');
blade(1, undefined, 'Sand Digger', 0, 'solid', '#c2a675', '#5a4a30', '#c2a675'); blade(1, 'machete', 'Dune Machete', 1, 'fade', '#c2a675', '#5a4a30', '#8f5a34'); blade(1, 'knife', 'Tiger Knife', 2, 'stripes', '#d98a2b', '#1b1e1f', '#1b1e1f', 0.5); blade(1, 'talon', 'Night Talon', 3, 'galaxy', '#161a33', '#e9c25a', '#8f9fe0'); blade(1, 'axe', 'Golden Axe', 4, 'solid', '#ffc928', '#5a1f24', '#ffc928');
blade(2, undefined, 'Snow Shovel', 0, 'zigzag', '#eaf4fb', '#2f6f98', '#8fb3cc'); blade(2, 'axe', 'Ice Axe', 1, 'solid', '#8fb8c8', '#e8f0f4', '#8fb8c8'); blade(2, 'talon', 'Frost Talon', 2, 'fade', '#ffffff', '#2f6f98', '#7fc0de'); blade(2, 'machete', 'Polar Machete', 3, 'camo', '#eaf4fb', '#2b3a42', '#9fc4d8', 0.7); blade(2, 'knife', 'Aurora Knife', 4, 'fade', '#1b1f4a', '#9dffcf', '#3affb0');
guns(0, [['corker', 'Pit Viper', 'Pit Viper', 1, 'camo', '#59633f', '#1b1e1f', '#a3ad62', 0.6], ['stub', 'Old Oak', 'Old Oak', 0, 'solid', '#8a6a3f', '#2f2620', '#8a6a3f']]);
guns(1, [['judge', 'Sheriff', 'Sheriff', 2, 'fade', '#c0c8cc', '#5a1f24', '#d9a13b'], ['flare', 'Sundown', 'Sundown', 1, 'fade', '#3a2440', '#e9a92c', '#e0503a']]);
guns(2, [['calmer', 'Ice Needle', 'Ice Needle', 1, 'zigzag', '#dff3fa', '#2f6f98', '#7fc0de'], ['judge', 'White Wolf', 'White Wolf', 3, 'camo', '#ffffff', '#1b1e1f', '#a9b8c2', 0.7]]);

export const ITEMS: readonly Item[] = list;
/** Everything that cases, the shop and drops may give. */
const FREE = () => ITEMS.filter((q) => !q.earn);
const index = new Map(ITEMS.map((q, i) => [q.id, i]));
export const itemAt = (id: string) => ITEMS[index.get(id) ?? -1] as Item | undefined;

// --- Gear: what somebody wears, as item numbers + 1. 0 means nothing special.

export const SLOTS = 3 + WEAPONS.length;
export type Gear = number[];
export const slotOf = (q: Item) => (q.kind === 'hat' ? 0 : q.kind === 'face' ? 1 : q.kind === 'suit' ? 2 : 3 + q.gun);
export const NO_GEAR: Gear = Array(SLOTS).fill(0);
/** Free choices with the owned hat and face on top. */
export const dress = (look: Look, gear: Gear): Look => [look[0], ITEMS[gear[0] - 1]?.model ?? look[1], ITEMS[gear[1] - 1]?.model ?? look[2], look[3]];
export function randomGear(rand: () => number): Gear {
  return Array.from({ length: SLOTS }, (_, s) => { if (rand() > (s < 3 ? 0.2 : 0.35)) return 0; const fit = ITEMS.map((q, i) => i).filter((i) => slotOf(ITEMS[i]) === s && ITEMS[i].rank < 3); return fit.length ? fit[Math.floor(rand() * fit.length)] + 1 : 0; });
}

// --- Profile ------------------------------------------------------------------

export interface Profile { xp: number; coins: number; cases: number[]; items: Record<string, number>; gear: (string | null)[]; played: number; won: number;
  badge: Badge;
  /** Totals since the profile page exists. `best` is the most knockouts in one match, `row` counts wins in a row. */
  ko: number; out: number; goals: number; mins: number; best: number; row: number; bestRow: number; recent: Played[];
  /** Class experience of the free classes, and how far today's missions are. */
  mastery: number[]; daily: Daily }
/** One finished match: won, knockouts, times knocked out, points taken, day. */
export type Played = [won: 0 | 1, ko: number, out: number, goals: number, day: number];
export const RECENT = 8;
export const newProfile = (): Profile => ({ xp: 0, coins: 200, cases: [1, 0, 0], items: {}, gear: Array(SLOTS).fill(null), played: 0, won: 0, badge: [0, 0], ko: 0, out: 0, goals: 0, mins: 0, best: 0, row: 0, bestRow: 0, recent: [], mastery: CLASSES.slice(0, BASIC).map(() => 0), daily: newDaily(0) });
/** The part of a profile that other players see. */
export const personOf = (p: Profile): Person => ({ badge: p.badge, level: levelOf(p.xp), played: p.played, won: p.won, ko: p.ko, out: p.out, best: p.best });

/** Reads a stored profile and drops whatever no longer exists. */
export function readProfile(v: unknown): Profile {
  const p = newProfile(), o = (v && typeof v === 'object' ? v : {}) as Partial<Profile>, n = (q: unknown, d: number) => (Number.isFinite(q) ? Math.max(0, Math.floor(q as number)) : d);
  if (!('xp' in o)) return p;
  p.xp = n(o.xp, 0); p.coins = n(o.coins, 0); p.cases = CASES.map((_, i) => n(o.cases?.[i], 0)); p.played = n(o.played, 0); p.won = n(o.won, 0);
  // Before matches were timed, rounds of about a minute were counted instead.
  for (const k of ['ko', 'out', 'goals', 'best', 'row', 'bestRow'] as const) p[k] = n(o[k], 0); p.mins = n(o.mins, n((o as { rounds?: number }).rounds, 0));
  p.badge = cleanBadge(o.badge, levelOf(p.xp));
  if (Array.isArray(o.recent)) p.recent = o.recent.filter((m) => Array.isArray(m) && m.length === 5).slice(0, RECENT).map((m) => [m[0] ? 1 : 0, n(m[1], 0), n(m[2], 0), n(m[3], 0), n(m[4], 0)]);
  p.mastery = CLASSES.slice(0, BASIC).map((_, i) => n(o.mastery?.[i], 0)); if (o.daily && Array.isArray(o.daily.have)) p.daily = { day: n(o.daily.day, 0), have: [0, 1, 2].map((i) => n(o.daily!.have[i], 0)) };
  for (const [id, c] of Object.entries(o.items ?? {})) if (itemAt(id) && n(c, 0)) p.items[id] = n(c, 0);
  p.gear = p.gear.map((_, s) => { const id = o.gear?.[s], q = id && p.items[id] ? itemAt(id) : undefined; return q && slotOf(q) === s ? q.id : null; });
  return p;
}
export const gearOf = (p: Profile): Gear => p.gear.map((id) => (id ? index.get(id)! + 1 : 0));

/** Total experience needed to reach a level. Level 1 is where everybody starts. */
export const xpFor = (level: number) => (level - 1) * 300 + ((level - 1) * (level - 2) / 2) * 120;
export function levelOf(xp: number) { let l = 1; while (l < 999 && xp >= xpFor(l + 1)) l++; return l; }

const roll = (rand: () => number, max = RANKS.length) => {
  let r = rand() * RANKS.slice(0, max).reduce((s, q) => s + q.odds, 0);
  for (let i = 0; i < max; i++) if ((r -= RANKS[i].odds) < 0) return i;
  return 0;
};
const any = <T>(a: readonly T[], rand: () => number) => a[Math.min(a.length - 1, Math.floor(rand() * a.length))];
/** The kind of case that a level brings. */
export const caseOf = (level: number) => level % CASES.length;
export const caseItems = (c: number) => ITEMS.filter((q) => q.case === c);
export function drawFrom(c: number, rand: () => number) { const rank = roll(rand); return any(caseItems(c).filter((q) => q.rank === rank), rand); }

// --- After a match --------------------------------------------------------------

export interface Tally { ko: number; goals: number; mins: number; won: boolean;
  /** Times knocked out. Browsers with an older copy of the game leave it out. */
  out?: number;
  /** Per free class: minutes, knockouts and points taken as that class. */
  cls?: number[][] }
export interface Reward { xp: number; coins: number; from: number; level: number; item?: string; case?: number; bonus: number[];
  /** Today's missions after this match, new mastery levels as class and level, and skins that came with levels. */
  missions: Step[]; mastery: [cls: number, level: number][]; earned: string[] }
/** Levels that bring a skin of at least this rank. */
export const MILESTONE = { every: 5, rank: 2 } as const;

export function reward(p: Profile, m: Tally, rand: () => number): Reward {
  let xp = XP.min * m.mins + XP.ko * m.ko + XP.goal * m.goals + (m.won ? XP.win : 0);
  let coins = 8 * m.mins + 6 * m.ko + 15 * m.goals + (m.won ? 60 : 20);
  if (p.daily.day !== today()) p.daily = newDaily(today());
  const missions = advance(p.daily, m); missionsOf(p.daily.day).forEach((q, i) => { if (missions[i].done) { xp += q.xp; coins += q.coins; } });
  const from = p.xp, was = levelOf(from), out: Reward = { xp, coins: 0, from, level: 0, bonus: [], missions, mastery: [], earned: [] };
  p.mastery.forEach((had, c) => { p.mastery[c] = had + classXp(m.cls?.[c]); for (let l = masteryOf(had) + 1; l <= masteryOf(p.mastery[c]); l++) { out.mastery.push([c, l]); coins += MASTERY_COINS; } });
  // Looks at everything reached, so a skin added later still arrives for those who are already past its level.
  for (const q of ITEMS) if (q.earn && !p.items[q.id] && masteryOf(p.mastery[q.earn.cls]) >= q.earn.level) { add(p, q.id); out.earned.push(q.id); }
  p.xp += xp; p.played++; if (m.won) p.won++;
  const down = m.out ?? 0; p.ko += m.ko; p.out += down; p.goals += m.goals; p.mins += m.mins; p.best = Math.max(p.best, m.ko); p.row = m.won ? p.row + 1 : 0; p.bestRow = Math.max(p.bestRow, p.row);
  p.recent = [[m.won ? 1 : 0, m.ko, down, m.goals, today()] as Played, ...p.recent].slice(0, RECENT);
  out.level = levelOf(p.xp);
  // Every new level brings a case and some coins.
  for (let l = was; l < out.level; l++) { const c = caseOf(l + 1); p.cases[c]++; out.bonus.push(c); coins += 100; if ((l + 1) % MILESTONE.every === 0) { const rank = MILESTONE.rank + (rand() < 0.25 ? 1 : 0), q = any(FREE().filter((i) => i.rank === rank), rand); add(p, q.id); out.earned.push(q.id); } }
  const luck = rand();
  if (luck < 0.45) { out.case = Math.floor(rand() * CASES.length); p.cases[out.case]++; } else if (luck < 0.8) { const rank = roll(rand); out.item = any(FREE().filter((q) => q.rank === rank), rand).id; add(p, out.item); }
  p.coins += coins; out.coins = coins; return out;
}
const add = (p: Profile, id: string) => { p.items[id] = (p.items[id] ?? 0) + 1; };

// --- Shop and inventory ----------------------------------------------------------

export const today = () => Math.floor(Date.now() / 86_400_000);
/** Six skins a day, the same for everyone. */
export function shopOf(day: number): Item[] {
  let s = (day * 2654435761) >>> 0;
  const rand = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out: Item[] = [], slots = [0, 0, 1, 2, 3, rand() < 0.25 ? 4 : 2];
  for (const rank of slots) out.push(any(FREE().filter((q) => q.rank === rank && !out.includes(q)), rand));
  return out;
}
export const sellPrice = (q: Item) => Math.floor(RANKS[q.rank].price / 4);

export type Action = { a: 'open' | 'case'; c: number } | { a: 'buy' | 'sell' | 'wear' | 'off'; id: string } | { a: 'badge'; badge: Badge };
/** Applies one tap in the inventory or shop. Returns an error text, or the item a case gave. */
export function act(p: Profile, m: Action, rand: () => number, day: number): { error?: string; got?: string } {
  if (m.a === 'open' || m.a === 'case') {
    const c = m.c; if (!Number.isInteger(c) || !CASES[c]) return { error: 'That does not exist.' };
    if (m.a === 'case') { if (p.coins < CASE_PRICE) return { error: 'Not enough coins.' }; p.coins -= CASE_PRICE; p.cases[c]++; return {}; }
    if (p.cases[c] < 1) return { error: 'You have no case of this kind.' };
    p.cases[c]--; const q = drawFrom(c, rand); add(p, q.id); return { got: q.id };
  }
  if (m.a === 'badge') {
    if (ICONS[m.badge?.[0]]?.level > levelOf(p.xp)) return { error: 'You need a higher level for that.' };
    p.badge = cleanBadge(m.badge, levelOf(p.xp)); return {};
  }
  const q = itemAt(String((m as { id?: unknown }).id)); if (!q) return { error: 'That does not exist.' };
  if (m.a === 'buy') {
    if (!shopOf(day).includes(q)) return { error: 'The shop has changed. Look again.' };
    if (p.coins < RANKS[q.rank].price) return { error: 'Not enough coins.' };
    p.coins -= RANKS[q.rank].price; add(p, q.id); return { got: q.id };
  }
  if (!p.items[q.id]) return { error: 'You do not have that.' };
  const slot = slotOf(q);
  if (m.a === 'wear') p.gear[slot] = q.id;
  else if (m.a === 'off') { if (p.gear[slot] === q.id) p.gear[slot] = null; } else if (m.a === 'sell') {
    if (q.earn) return { error: 'You earned this one. It cannot be sold.' };
    p.coins += sellPrice(q);
    if (--p.items[q.id] < 1) { delete p.items[q.id]; if (p.gear[slot] === q.id) p.gear[slot] = null; }
  } else return { error: 'That does not exist.' };
  return {};
}
