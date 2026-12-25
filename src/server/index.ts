// Serves the built client and runs every online room. One Node process is enough.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { createHash, randomInt } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { gearOf, personOf } from '../sim/items.ts';
import type { ClientMsg, ServerMsg } from '../sim/protocol.ts';
import { ArenaRoom, openArena } from './arena.ts';
import { api, openAccounts, sessionKey } from './accounts.ts';
import { Room, cleanName, runLoop, type Player } from '../sim/room.ts';

const PORT = Number(process.env.PORT) || 8080;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 80;
const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(process.env.STATIC_DIR || (existsSync(join(here, 'client')) ? join(here, 'client') : 'dist/client'));
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.gz': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };

const rooms = new Map<string, Room>(), accounts = openAccounts(), arena = openArena(rooms);

// Text files are packed once and kept, which cuts the first download to about a quarter.
const packed = new Map<string, Promise<Buffer>>(), br = promisify(brotliCompress), gz = promisify(gzip);
function pack(file: string, how: 'br' | 'gzip') {
  const k = `${how}|${file}`; let p = packed.get(k);
  if (!p) { const raw = readFileSync(file); p = how === 'br' ? br(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : gz(raw); packed.set(k, p); }
  return p;
}

/** What tells the contents of a file apart from those of an older version. Files never change while the server runs. */
const marks = new Map<string, string>();
function mark(file: string) {
  let m = marks.get(file);
  if (!m) marks.set(file, m = createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 16));
  return m;
}

const http = createServer((req, res) => {
  const path = decodeURIComponentSafe((req.url ?? '/').split('?')[0]);
  if (path === '/health') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size, arena: arena?.version ?? 0 })); return; }
  if (path.startsWith('/api/')) { api(accounts, path, req, res).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"error":"Something went wrong. Try again."}'); }); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file = normalize(join(ROOT, path));
  if (file !== ROOT && !file.startsWith(ROOT + '/')) { res.writeHead(403).end(); return; }
  // A file of an older version must not be answered with the page, which would then be kept for a year.
  if (path.startsWith('/assets/') && !existsSync(file)) { res.writeHead(404, { 'cache-control': 'no-store' }).end(); return; }
  // This branch opens with the game on Unity, see public/unity. The browser game stays at /classic, also for its invite links.
  const unity = existsSync(join(ROOT, 'unity/index.html')), search = (req.url ?? '').split('?')[1];
  if (unity && (path === '/unity' || (path === '/' && !/(^|&)g=/.test(search ?? '')))) { res.writeHead(302, { location: `/unity/${search ? `?${search}` : ''}`, 'cache-control': 'no-cache' }).end(); return; }
  if (unity && path === '/unity/') file = join(ROOT, 'unity/index.html');
  else if (unity && path.startsWith('/unity/') && !existsSync(file)) { res.writeHead(404, { 'cache-control': 'no-store' }).end(); return; }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end('Client not built. Run: npm run build'); return; }
  const accept = String(req.headers['accept-encoding']), how = !/\.(html|js|css|svg|json|webmanifest)$/.test(file) ? null : /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
  const headers: Record<string, string> = {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff', vary: 'accept-encoding',
  };
  // Its files keep their names, so the browser asks each time and only loads again what has changed.
  if (path.startsWith('/unity/')) {
    headers.etag = `"${mark(file)}${how ? `-${how}` : ''}"`;
    if (String(req.headers['if-none-match']).split(/,\s*/).some((t) => t.replace('W/', '') === headers.etag)) { res.writeHead(304, headers).end(); return; }
  }
  if (how) { pack(file, how).then((d) => { res.writeHead(200, { ...headers, 'content-encoding': how, 'content-length': d.length }); res.end(req.method === 'HEAD' ? undefined : d); }).catch(() => { res.writeHead(500).end(); }); return; }
  res.writeHead(200, { ...headers, 'content-length': statSync(file).size });
  if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
});

function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return '/'; } }

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  for (;;) {
    const c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    if (!rooms.has(c)) return c;
  }
}

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws: WebSocket, req) => {
  let room: Room | null = null, me: Player | null = null, budget = 120, alive = true;
  const send = (m: ServerMsg) => {
    // Skip snapshots for a phone that cannot keep up instead of queueing them.
    if (ws.readyState !== ws.OPEN || (m.t === 'snap' && ws.bufferedAmount > 64_000)) return;
    ws.send(JSON.stringify(m));
  };
  const raw = (s: string) => { if (ws.readyState === ws.OPEN && ws.bufferedAmount <= 64_000) ws.send(s); };
  const refill = setInterval(() => { budget = Math.min(120, budget + 60); }, 1000);
  const beat = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; ws.ping(); }, 10_000);
  ws.on('pong', () => { alive = true; });
  const enter = (r: Room, name: unknown, token: unknown, look: unknown, badge: unknown) => {
    const tok = String(token ?? '').slice(0, 40);
    if (tok.length < 8) { send({ t: 'error', m: 'Please reload the page.' }); return; }
    // Checked on every entry, because the player may have logged out since.
    const account = accounts?.find(sessionKey(req)), shown = account?.name ?? cleanName(name);
    if (!account && accounts?.taken(shown)) { send({ t: 'error', m: 'That name belongs to an account. Log in or pick another.' }); return; }
    const p = r.join(shown, tok, send, look, { raw, account: account?.id, badge, person: account ? personOf(account.profile) : undefined, gear: account ? gearOf(account.profile) : undefined });
    if (typeof p === 'string') { send({ t: 'error', m: p }); return; }
    room = r; me = p;
  };
  const leave = (forGood: boolean) => {
    // A newer connection may already own this seat after a reconnect.
    if (room && me && me.send === send) room.drop(me, forGood);
    room = null; me = null;
  };
  ws.on('message', (data) => {
    if (--budget < 0) return;
    let m: ClientMsg;
    try { m = JSON.parse(String(data)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'create') {
      leave(true);
      if (rooms.size >= MAX_ROOMS) { send({ t: 'error', m: 'The server is full. Try again in a few minutes.' }); return; }
      const r = arena?.speaks(m.v) ? new ArenaRoom(newCode(), arena) : new Room(newCode());
      r.onReward = (p, tally) => {
        const got = accounts && p.account ? accounts.reward(p.account, tally) : { r: null, p: null };
        if (got.p) p.person = personOf(got.p);
        return got;
      };
      rooms.set(r.code, r);
      enter(r, m.name, m.token, m.look, m.badge);
    } else if (m.t === 'join') {
      leave(true);
      const r = rooms.get(String(m.code).toUpperCase());
      if (r instanceof ArenaRoom && !arena?.speaks(m.v)) send({ t: 'error', m: 'This game needs the newest version. Update and join again.' });
      else if (r) enter(r, m.name, m.token, m.look, m.badge); else send({ t: 'error', m: 'No game with that code. It may have ended.' });
    } else if (m.t === 'leave') leave(true);
    else if (room && me) room.handle(me, m);
  });
  ws.on('error', () => ws.terminate());
  ws.on('close', () => { clearInterval(refill); clearInterval(beat); leave(false); });
});

runLoop(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (r.online) { r.emptySince = 0; r.tick(); continue; }
    r.emptySince ||= now;
    if (now - r.emptySince > 60_000) { r.close(); rooms.delete(code); }
  }
});

http.listen(PORT, '0.0.0.0', () => console.log(`Gunfire server on :${PORT}`));
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { for (const c of wss.clients) c.close(1012); arena?.stop(); http.close(); setTimeout(() => { accounts?.close(); process.exit(0); }, 300); });
