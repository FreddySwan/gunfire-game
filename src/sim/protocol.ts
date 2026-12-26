import type { Look } from './config.ts';
import type { Gear, Profile, Reward } from './items.ts';
import type { Badge, Person } from './people.ts';
import type { Cmd } from './move.ts';
import type { GameEvent, Phase } from './world.ts';

export type ClientMsg =
  /** `v` is the version of the arena that this copy of the game understands, see src/server/arena.ts. */
  | { t: 'create'; name: string; token: string; look: Look; badge?: Badge; v?: number }
  | { t: 'join'; code: string; name: string; token: string; look: Look; badge?: Badge; v?: number }
  | { t: 'squad'; squad: 0 | 1 }
  /** How good the bots are, and in an arena also how many there are at most. */
  | { t: 'bots'; level: number; n?: number }
  | { t: 'map'; map: number }
  /** Whether the next match is hide and seek. Only in an arena. */
  | { t: 'mode'; mode: number }
  | { t: 'start' }
  | { t: 'again' }
  | { t: 'cmd'; c: Cmd[] }
  /** The class and its main weapon for the next life, and coming back at a point or, with -1, at the base. */
  | { t: 'class'; i: number; arm: number; o?: boolean }
  /** Where artillery strikes, and the helicopter it aims at or 0. Only in an arena. */
  | { t: 'strike'; x: number; z: number; bird?: number }
  | { t: 'deploy'; at: number }
  | { t: 'ping'; n: number }
  | { t: 'leave' };

export interface LobbyPlayer { id: number; name: string; squad: number; on: boolean; look: Look; person: Person }
export type ServerMsg =
  | { t: 'lobby'; code: string; you: number; host: number; players: LobbyPlayer[]; level: number; map: number; playing: boolean; arena?: number; bots?: number; hunt?: boolean; mode?: number; round?: number }
  | { t: 'go'; you: number; every: number; map: number; names: string[]; humans: boolean[]; looks: Look[]; gear: Gear[]; people: Person[]; levels?: number[]; arena?: number; hunt?: boolean; mode?: number; round?: number }
  | { t: 'reward'; r: Reward | null; p: Profile | null }
  | { t: 'snap'; s: Snap }
  | { t: 'pong'; n: number }
  | { t: 'error'; m: string };

/** id, x, y, z, yaw, pitch, hp, armor, flags, weapon, kills, deaths, assists, magazine in tenths, class */
export type FighterRow = number[];
export const FLAG = { alive: 1, ground: 2, safe: 4, reloading: 8, gold: 16, rush: 64, slow: 128, marked: 256, slide: 512, sprint: 1024, blind: 2048, guard: 4096, dash: 8192, crouch: 16384, vault: 32768, lift: 65536, cloak: 131072 } as const;

export interface Snap {
  n: number; t: number; ph: Phase; pt: number; sc: [number, number];
  /** Grenades: id, x, y, z, kind. Patches: id, kind (0 smoke, 1 fire, 2 healing), x, y, z, radius, seconds left, owner. */
  f: FighterRow[]; j: number[][]; z: number[][]; c: number[][]; bx: number[]; rv: number[];
  /** Props that are gone, as in GameMap.broken. */
  bk: string;
  /** Sentry guns: id, owner, x, y, z, direction, health. */
  tu: number[][];
  /** Capture points: who holds it or -1, how far it leans (-1 Raiders, 1 Wardens), people of each side there. */
  p: number[][];
  me: Self; ev: GameEvent[];
}
export interface Self {
  ack: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean; jumps: number; held: boolean; slide: number; run: number; crouch: number; vault: number;
  speed: number; mj: number; frozen: boolean;
  ammo: number; spare: number; mag: number; reload: number; nades: number[]; blind: number;
  /** Match points. */
  pts: number;
  /** Main weapon, pistol, melee: weapon, rounds loaded or -1 when it needs none, spare rounds. `slot` is the one in the hands. */
  slots: number[][]; slot: number;
  /** Number in CLASSES and of the main weapon in its `arms`. `next` and `narm` take over with the next life. */
  cls: number; arm: number; next: number; narm: number;
  /** Seconds until they may come back and until they do anyway, whether they asked to, and where: a point or -1. */
  wait: number; auto: number; ready: boolean; at: number;
  /** Skill of the class: seconds until it is ready, and seconds it still works. `dash` belongs to the movement. */
  cool: number; act: number; dash: number;
}
