// Who somebody is besides their figure: a badge, a level with a title, and a
// record. Bots get all of it from their name, so the same bot is always the same.
import { LOOK, cleanLook, type Look } from './config.ts';
import { dress, randomGear, type Gear } from './items.ts';

/** Pictures for a badge and the level that unlocks each. The first shows the player's own figure. */
export const ICONS = [
  { id: 'me', level: 1 }, { id: 'star', level: 1 }, { id: 'bolt', level: 1 }, { id: 'bullet', level: 1 }, { id: 'beacon', level: 2 }, { id: 'wolf', level: 3 }, { id: 'flame', level: 4 }, { id: 'moon', level: 5 },
  { id: 'skull', level: 6 }, { id: 'grenade', level: 8 }, { id: 'robot', level: 10 }, { id: 'shield', level: 12 }, { id: 'crown', level: 15 }, { id: 'gem', level: 20 }, { id: 'rocket', level: 25 }, { id: 'trophy', level: 30 },
] as const;
export const COLORS = ['#3f6f94', '#c8743a', '#e9a92c', '#6a4f7d', '#59633f', '#7f949c', '#a63a28', '#2b2f33'] as const;
/** Picture and background colour of a badge. */
export type Badge = [icon: number, color: number];
export const cleanBadge = (v: unknown, level = 1): Badge => {
  const [i, c] = (Array.isArray(v) ? v : []) as unknown[], ok = (q: unknown, n: number): q is number => Number.isInteger(q) && (q as number) >= 0 && (q as number) < n;
  return [ok(i, ICONS.length) && ICONS[i].level <= level ? i : 0, ok(c, COLORS.length) ? c : 0];
};

/** Titles that come with levels. They also set the frame around a badge. */
export const TITLES = [
  { name: 'Recruit', level: 1 }, { name: 'Private', level: 5 }, { name: 'Sergeant', level: 10 }, { name: 'Lieutenant', level: 20 }, { name: 'Captain', level: 35 }, { name: 'General', level: 50 },
] as const;
export const titleOf = (level: number) => { let n = 0; while (n + 1 < TITLES.length && level >= TITLES[n + 1].level) n++; return n; };

/** What everybody in a match may see about somebody. */
export interface Person { badge: Badge; level: number; played: number; won: number; ko: number; out: number; best: number }
export const nobody = (): Person => ({ badge: [0, 0], level: 0, played: 0, won: 0, ko: 0, out: 0, best: 0 });

/** Nicknames of bots. They are names, so they stay the same in every language. */
export const BOT_NAMES = [
  'Vovchyk_07', 'n1ka', 'kartoplya', 'Tykhyi', 'borshch.exe', 'Mriya', 'xSOKILx', 'Zefirka', 'dimasik2011', 'Lunatic', 'Pan Kit', 'marusya', 'KOZAK_77', 'smetanka', 'Frosty', 'just_oleh', 'hrim', 'Pixel', 'sonya4ka', 'NoScopeNazar',
  'vareniky', 'Shadow_UA', 'tapok', 'Yarko', 'QuietFox', 'bober', 'Kira', 'zhuk', 'Taras.B', 'melon', 'Raptor', 'not_a_pro', 'Ostap', 'pes_barbos', 'Lys', 'cactus', 'Dynia', 'el_pampukh', 'Zirka', 'AFK_ihor',
];

/** Steady random numbers from a text. */
export function dice(text: string) {
  let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** The person and the clothes behind a bot's name. Most are beginners, a few have played for long. */
export function botPerson(name: string): Person & { look: Look; gear: Gear } {
  const r = dice(name), level = 1 + Math.floor(r() ** 2 * 44), open = ICONS.map((_, i) => i).filter((i) => ICONS[i].level <= level);
  const badge: Badge = [r() < 0.45 ? 0 : open[Math.floor(r() * open.length)], Math.floor(r() * COLORS.length)];
  // About as many matches as that level takes, with a believable record.
  const played = Math.max(1, Math.round(level * (1.2 + level * 0.19) * (0.8 + r() * 0.5))), won = Math.min(played, Math.round(played * (0.36 + r() * 0.26))), each = 4 + r() * 6, ko = Math.round(played * each), out = Math.round(ko / (0.65 + r() * 0.9)), best = Math.min(ko, Math.round(each + Math.min(9, Math.sqrt(played)) * (0.7 + r() * 0.6)));
  const gear = randomGear(r), look = cleanLook([Math.floor(r() * LOOK.skin.length), Math.floor(r() * LOOK.hat.length), r() < 0.4 ? 0 : Math.floor(r() * LOOK.face.length), r() < 0.4 ? 0 : Math.floor(r() * LOOK.accent.length)]);
  return { badge, level, played, won, ko, out, best, gear, look: dress(look, gear) };
}
