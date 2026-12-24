// What a player works towards besides the level: mastery of every class and three missions a day.
// Pure rules, used by the server, the offline build and the tests.
import { BASIC, CLASSES } from './config.ts';

/** Experience for a minute of a match, a knockout, and a capture point taken. */
export const XP = { min: 20, ko: 15, goal: 40, win: 100 } as const;

// --- Class mastery ------------------------------------------------------------

export const MASTERY_MAX = 10;
/** Total class experience needed for a mastery level. */
export const masteryFor = (level: number) => (level - 1) * 150 + ((level - 1) * (level - 2) / 2) * 90;
export function masteryOf(xp: number) { let l = 1; while (l < MASTERY_MAX && xp >= masteryFor(l + 1)) l++; return l; }
/** Coins for every new mastery level. */
export const MASTERY_COINS = 60;

// --- Missions -----------------------------------------------------------------

export type Goal = 'ko' | 'goals' | 'win' | 'match' | 'mins' | 'streak' | 'class';
/** `cls` is set when only minutes as that class count. `streak` means knockouts within one match. */
export interface Mission { goal: Goal; need: number; xp: number; coins: number; cls?: number }
/** One of each group a day: something about fighting, about the points, and about time or a class. */
export const POOL: Mission[][] = [
  [{ goal: 'ko', need: 10, xp: 120, coins: 60 }, { goal: 'ko', need: 20, xp: 220, coins: 110 }, { goal: 'streak', need: 6, xp: 140, coins: 70 }, { goal: 'streak', need: 9, xp: 220, coins: 110 }],
  [{ goal: 'goals', need: 4, xp: 140, coins: 70 }, { goal: 'goals', need: 8, xp: 240, coins: 120 }, { goal: 'win', need: 1, xp: 120, coins: 60 }, { goal: 'win', need: 2, xp: 220, coins: 110 }],
  [{ goal: 'match', need: 3, xp: 180, coins: 90 }, { goal: 'mins', need: 15, xp: 150, coins: 80 }, ...CLASSES.slice(0, BASIC).map((_, cls): Mission => ({ goal: 'class', need: 7, xp: 180, coins: 90, cls }))],
];
/** Steady picks, the same for everybody on that day. */
export function missionsOf(day: number): Mission[] {
  return POOL.map((list, n) => { let h = Math.imul((day * 3 + n) ^ 0x5bd1e995, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return list[(h >>> 0) % list.length]; });
}
/** How far today's missions are, in the order of missionsOf. */
export interface Daily { day: number; have: number[] }
export const newDaily = (day: number): Daily => ({ day, have: [0, 0, 0] });

/** What a match says about itself, as needed here. */
export interface Played { ko: number; goals: number; mins: number; won: boolean;
  /** Per free class: minutes, knockouts and points taken as that class. */
  cls?: number[][] }
export const classXp = (q: number[] | undefined) => (q ? XP.min * q[0] + XP.ko * q[1] + XP.goal * q[2] : 0);
export const noClasses = () => CLASSES.slice(0, BASIC).map(() => [0, 0, 0]);

export interface Step { from: number; to: number; done: boolean }
/** Adds a match to today's missions and says how far each came. `done` is true only in the match that finished it. */
export function advance(d: Daily, m: Played): Step[] {
  return missionsOf(d.day).map((q, n) => {
    const from = Math.min(q.need, d.have[n] ?? 0), plus = { ko: m.ko, goals: m.goals, win: m.won ? 1 : 0, match: 1, mins: m.mins, streak: 0, class: m.cls?.[q.cls ?? 0]?.[0] ?? 0 }[q.goal];
    const to = Math.min(q.need, q.goal === 'streak' ? Math.max(from, m.ko) : from + plus); d.have[n] = to;
    return { from, to, done: from < q.need && to >= q.need };
  });
}
