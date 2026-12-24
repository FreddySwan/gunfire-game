// A game against bots in a thread of its own. Weak phones and tablets have many slow processor cores: the bots think on one of them while another one draws.
import type { ClientMsg, ServerMsg } from '../sim/protocol.ts';
import type { Tally } from '../sim/items.ts';
import type { Player, Room } from '../sim/room.ts';
import { startRoom, type SoloGame } from './soloroom.ts';

/** What the page sends: the game to start, then a step or something the player did. */
export type ToArena = { game: SoloGame } | { tick: true } | { does: ClientMsg };
/** What comes back: messages as from a server, and what the player did once a match is over. */
export type FromArena = { says: ServerMsg } | { paid: Tally };

let room: Room, me: Player;
const post = (m: FromArena) => (self as unknown as { postMessage(m: FromArena): void }).postMessage(m);
addEventListener('message', (e: MessageEvent<ToArena>) => {
  const m = e.data;
  if ('tick' in m) room.tick();
  else if ('does' in m) { room.handle(me, m.does); if (m.does.t === 'again') room.start(); }
  else [room, me] = startRoom(m.game, (says) => post({ says }), (paid) => post({ paid }));
});
