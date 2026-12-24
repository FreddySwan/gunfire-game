// Sets up a game of one player against bots, in the page or in a thread of its own.
import type { Look } from '../sim/config.ts';
import type { Gear, Tally } from '../sim/items.ts';
import type { Person } from '../sim/people.ts';
import type { ServerMsg } from '../sim/protocol.ts';
import { Room, type Player } from '../sim/room.ts';

export interface SoloGame { name: string; squad: 0 | 1; level: number; map: number; look: Look; gear: Gear; person: Person }
export function startRoom(g: SoloGame, on: (m: ServerMsg) => void, paid: (m: Tally) => void): [Room, Player] {
  const r = new Room('SOLO'); r.onReward = (_, m) => { paid(m); return null; };
  const p = r.join(g.name, 'solo-player', on, g.look, { gear: g.gear, person: g.person }) as Player;
  p.squad = g.squad; r.level = g.level; r.map = g.map; r.start(); return [r, p];
}
