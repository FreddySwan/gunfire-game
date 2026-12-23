// Two ways to play, one interface: a WebSocket to the server, or a Room that
// runs inside the page for solo games.
import type { Look } from '../sim/config.ts';
import type { ClientMsg, ServerMsg } from '../sim/protocol.ts';
import type { Gear, Tally } from '../sim/items.ts';
import type { Badge, Person } from '../sim/people.ts';
import { Room, type Player } from '../sim/room.ts';

export interface Link { /** The game itself when it runs in this page, for checks from the console. */ room?: Room; send(m: ClientMsg): void; tick(): void; close(): void; solo: boolean }

export function soloLink(name: string, squad: 0 | 1, level: number, map: number, look: Look, on: (m: ServerMsg) => void, gear: Gear, person: Person, paid: (m: Tally) => void): Link {
  const room = new Room('SOLO'); room.onReward = (_, m) => { paid(m); return null; };
  const me = room.join(name, 'solo-player', on, look, { gear, person }) as Player;
  me.squad = squad; room.level = level; room.map = map; room.start();
  return { solo: true, room, send: (m) => { if (m.t === 'again') { room.handle(me, m); room.start(); } else room.handle(me, m); }, tick: () => room.tick(), close: () => {} };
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
    solo: false, tick: () => {},
    send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
    close: () => { dead = true; clearInterval(beat); if (ws.readyState === 1) ws.send('{"t":"leave"}'); ws.close(); },
  };
}
