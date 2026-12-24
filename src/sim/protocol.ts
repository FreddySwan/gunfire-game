import type { Card, Look } from './config.ts';
import type { Gear, Profile, Reward } from './items.ts';
import type { Badge, Person } from './people.ts';
import type { Cmd } from './move.ts';
import type { GameEvent, Phase } from './world.ts';

export type ClientMsg =
  | { t: 'create'; name: string; token: string; look: Look; badge?: Badge }
  | { t: 'join'; code: string; name: string; token: string; look: Look; badge?: Badge }
  | { t: 'squad'; squad: 0 | 1 }
  | { t: 'bots'; level: number }
  | { t: 'map'; map: number }
  | { t: 'start' }
  | { t: 'again' }
  | { t: 'cmd'; c: Cmd[] }
  | { t: 'card'; i: number }
  | { t: 'buy'; i: number }
  | { t: 'class'; i: number }
  | { t: 'ping'; n: number }
  | { t: 'leave' };

export interface LobbyPlayer { id: number; name: string; squad: number; on: boolean; look: Look; person: Person }
export type ServerMsg =
  | { t: 'lobby'; code: string; you: number; host: number; players: LobbyPlayer[]; level: number; map: number; playing: boolean }
  | { t: 'go'; you: number; every: number; map: number; names: string[]; humans: boolean[]; looks: Look[]; gear: Gear[]; people: Person[]; levels?: number[] }
  | { t: 'reward'; r: Reward | null; p: Profile | null }
  | { t: 'snap'; s: Snap }
  | { t: 'pong'; n: number }
  | { t: 'error'; m: string };

/** id, x, y, z, yaw, pitch, hp, armor, flags, weapon, kills, deaths, assists, magazine in tenths, percent planted or disarmed, class */
export type FighterRow = number[];
export const FLAG = { alive: 1, ground: 2, using: 4, reloading: 8, gold: 16, carrier: 32, rush: 64, slow: 128, marked: 256, slide: 512, sprint: 1024, blind: 2048, guard: 4096, dash: 8192, crouch: 16384, vault: 32768 } as const;

export interface Snap {
  n: number; t: number; ph: Phase; pt: number; r: number; sc: [number, number]; tw: number; win: number; why: string;
  /** Grenades: id, x, y, z, kind. Patches: id, kind (0 smoke, 1 fire, 2 healing), x, y, z, radius, seconds left, owner. */
  f: FighterRow[]; j: number[][]; z: number[][]; c: number[][]; bx: number[]; rv: number[];
  /** Props that are gone, as in GameMap.broken. */
  bk: string;
  /** Sentry guns: id, owner, x, y, z, direction, health. */
  tu: number[][];
  b: { s: string; x: number; y: number; z: number; t: number; site: number; by: number };
  me: Self; ev: GameEvent[]; roles: [number, number];
}
export interface Self {
  ack: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean; jumps: number; held: boolean; slide: number; run: number; crouch: number; vault: number;
  speed: number; gravity: number; mj: number; frozen: boolean;
  ammo: number; spare: number; mag: number; reload: number; nades: number[]; blind: number; perk: number; luck: number; use: number; can: string; cards: Card[]; picked: number;
  /** Match points, and the offer chosen for this round or -1. */
  pts: number; buy: number;
  /** Main weapon, pistol, melee: weapon, rounds loaded or -1 when it needs none, spare rounds. `slot` is the one in the hands. */
  slots: number[][]; slot: number;
  /** Number in CLASSES. `next` takes over at the next round. */
  cls: number; next: number;
  /** Skill of the class: seconds until it is ready, and seconds it still works. `dash` belongs to the movement. */
  cool: number; act: number; dash: number;
}
