// Two ways to play, one interface: a WebSocket to the server, or a Room that
// runs on the device for solo games.
import type { FromArena, ToArena } from './arena.ts';
import { startRoom, type SoloGame } from './soloroom.ts';
import type { Look } from '../sim/config.ts';
import type { ClientMsg, ServerMsg } from '../sim/protocol.ts';
import type { Tally } from '../sim/items.ts';
import type { Badge } from '../sim/people.ts';
import type { Room } from '../sim/room.ts';

export interface Link { /** The game itself when it runs in this page, for checks from the console. */ room?: Room; send(m: ClientMsg): void; tick(): void; close(): void; solo: boolean; /** Updates come unevenly, from a server or another thread. */ far: boolean }

/** `apart` lets the bots think in a thread of their own. */
export function soloLink(game: SoloGame, apart: boolean, on: (m: ServerMsg) => void, paid: (m: Tally) => void): Link {
  if (apart && !__SOLO__ && typeof Worker !== 'undefined') return apartLink(game, on, paid);
  const [room, me] = startRoom(game, on, paid);
  return { solo: true, far: false, room, send: (m) => { room.handle(me, m); if (m.t === 'again') room.start(); }, tick: () => room.tick(), close: () => {} };
}
function apartLink(game: SoloGame, on: (m: ServerMsg) => void, paid: (m: Tally) => void): Link {
  let here: Link | null = null, heard = false, dead = false; const w = new Worker(new URL('./arena.ts', import.meta.url), { type: 'module' }), post = (m: ToArena) => w.postMessage(m);
  w.onmessage = (e: MessageEvent<FromArena>) => { heard = true; if (dead) return; if ('says' in e.data) on(e.data.says); else paid(e.data.paid); };
  // Without threads the bots play in the page, as they do everywhere else.
  w.onerror = (e) => { console.warn('Bots stay in the page', e.message); if (heard || dead || here) return; w.terminate(); here = soloLink(game, false, on, paid); };
  post({ game });
  return { solo: true, get far() { return !here; }, send: (m) => (here ? here.send(m) : post({ does: m })), tick: () => (here ? here.tick() : post({ tick: true })), close: () => { dead = true; w.terminate(); } };
}

export function token() {
  // Kept per tab, so a reload returns to the same seat but two tabs are two players.
  let t = '';
  try { t = sessionStorage.getItem('gunfire-token') ?? ''; } catch { /* storage blocked */ }
  if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('gunfire-token', t); } catch { /* storage blocked */ } }
  return t;
}

/** Reconnects on its own and rejoins the same room with the same token. */
export function onlineLink(name: string, code: string | null, look: Look, badge: Badge, on: (m: ServerMsg) => void, status: (s: 'open' | 'retry' | 'lost') => void): Link {
  let ws: WebSocket, dead = false, tries = 0, room = code;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { tries = 0; status('open'); ws.send(JSON.stringify(room ? { t: 'join', code: room, name, token: token(), look, badge } : { t: 'create', name, token: token(), look, badge })); };
    ws.onmessage = (e) => { const m = JSON.parse(e.data as string) as ServerMsg; if (m.t === 'lobby') room = m.code; if (m.t === 'error') dead = true; on(m); };
    ws.onclose = () => { if (dead) return; if (++tries > 8) { status('lost'); return; } status('retry'); setTimeout(() => { if (!dead) open(); }, Math.min(4000, 400 * tries)); };
  };
  open();
  const beat = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', n: Math.round(performance.now()) })); }, 2000);
  return {
    solo: false, far: true, tick: () => {},
    send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
    close: () => { dead = true; clearInterval(beat); if (ws.readyState === 1) ws.send('{"t":"leave"}'); ws.close(); },
  };
}
