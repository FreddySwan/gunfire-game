// Player accounts: a name, a password and an outfit, kept in one SQLite file.
// The browser holds a random session key in a cookie, so a device stays logged in.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CLASSES, SQUAD_SIZE, WIN_ROUNDS, cleanLook, type Look } from '../sim/config.ts';
import { act, readProfile, reward, today, type Action, type Profile, type Tally } from '../sim/items.ts';
import { BOT_NAMES } from '../sim/people.ts';
import { cleanName } from '../sim/room.ts';

export interface Account { id: number; name: string; look: Look; profile: Profile }
export type Result = { account: Account; key: string } | { error: string; status: number };

/** Drops come from the system's secure random source. */
export const chance = () => randomInt(2 ** 40) / 2 ** 40;
const DAY = 86_400_000, REMEMBER = 400 * DAY; // Browsers cap cookies at 400 days.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const RESERVED = new Set(['player', 'гравець', ...BOT_NAMES.map((n) => fold(n))]);
const MAX_HASHING = 4, MAX_FAILS = 10, MAX_FAILS_IP = 40, MAX_FAILS_NAME = 60, FAIL_WINDOW = 15 * 60_000, MAX_SIGNUPS = 10, SIGNUP_WINDOW = 60 * 60_000;

/** Names that differ only in letter case or spacing count as the same name. */
export function fold(name: string) { return name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim(); }
const digest = (key: string) => createHash('sha256').update(key).digest('hex');

/** Nobody finishes a round faster than this: the weapon choice, the walk to the other squad and the pause after it. */
const MIN_ROUND = 12_000, MAX_MATCH = 2 * 60 * 60_000;
/** What was done as which class. Together it can never be more than the whole match. */
function byClass(v: unknown, all: { rounds: number; ko: number; goals: number }): number[][] | undefined {
  if (!Array.isArray(v) || v.length !== CLASSES.length || !v.every((q) => Array.isArray(q) && q.length === 3 && q.every((n) => Number.isInteger(n) && n >= 0))) return undefined;
  const sum = (k: number) => (v as number[][]).reduce((s, q) => s + q[k], 0); return sum(0) <= all.rounds && sum(1) <= all.ko && sum(2) <= all.goals ? (v as number[][]) : undefined;
}
/** Reads a result sent by a browser and refuses what the rules of a match do not allow. */
export function botTally(v: unknown): Tally | null {
  const o = Object(v) as Record<string, unknown>, whole = (q: unknown, lo: number, hi: number): q is number => Number.isInteger(q) && (q as number) >= lo && (q as number) <= hi;
  if (!whole(o.rounds, WIN_ROUNDS, 2 * WIN_ROUNDS - 1) || !whole(o.ko, 0, o.rounds * SQUAD_SIZE) || !whole(o.goals, 0, o.rounds) || !(o.out === undefined || whole(o.out, 0, o.rounds))) return null;
  return { ko: o.ko, out: o.out as number | undefined, goals: o.goals, rounds: o.rounds, won: o.won === true, cls: byClass(o.cls, o as { rounds: number; ko: number; goals: number }) };
}

/** Counts events per key and forgets them after `window` ms. */
class Limit {
  private seen = new Map<string, { n: number; until: number }>();
  constructor(private max: number, private window: number) {}
  full(k: string) { const e = this.seen.get(k); return !!e && e.until > Date.now() && e.n >= this.max; }
  add(k: string) {
    const now = Date.now(), e = this.seen.get(k);
    if (this.seen.size > 5000) for (const [q, v] of this.seen) if (v.until <= now) this.seen.delete(q);
    if (e && e.until > now) e.n++; else this.seen.set(k, { n: 1, until: now + this.window });
  }
  clear(k: string) { this.seen.delete(k); }
}

export class Accounts {
  private db: DatabaseSync; private hashing = 0;
  private fails = new Limit(MAX_FAILS, FAIL_WINDOW); private failsIp = new Limit(MAX_FAILS_IP, FAIL_WINDOW); private failsName = new Limit(MAX_FAILS_NAME, FAIL_WINDOW); private signups = new Limit(MAX_SIGNUPS, SIGNUP_WINDOW);

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, folded TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, hash BLOB NOT NULL, look TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS bot_matches (account INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, started INTEGER NOT NULL);`);
    // Accounts made before levels and skins existed get an empty profile.
    if (!this.db.prepare('PRAGMA table_info(accounts)').all().some((c) => c.name === 'profile')) this.db.exec("ALTER TABLE accounts ADD COLUMN profile TEXT NOT NULL DEFAULT '{}'");
    this.db.prepare('DELETE FROM sessions WHERE seen < ?').run(Date.now() - REMEMBER);
  }
  close() { this.db.close(); }

  private async hash(password: string, salt: Uint8Array): Promise<Buffer> {
    this.hashing++;
    try { return await new Promise((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, COST, (e, h) => (e ? no(e) : ok(h)))); } finally { this.hashing--; }
  }
  private open(account: Account): Result {
    const key = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO sessions (key, account, seen) VALUES (?, ?, ?)').run(digest(key), account.id, Date.now());
    return { account, key };
  }
  private row(name: string) { return this.db.prepare('SELECT * FROM accounts WHERE folded = ?').get(fold(name)); }
  taken(name: string) { return !!this.row(name); }

  async signup(name: unknown, password: unknown, look: unknown, ip: string): Promise<Result> {
    const n = String(name ?? '').trim();
    if (n.length < 3 || n !== cleanName(n)) return { status: 400, error: 'Use 3 to 14 letters or digits for the name.' };
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) return { status: 400, error: 'The password needs at least 8 characters.' };
    if (RESERVED.has(fold(n)) || this.taken(n)) return { status: 409, error: 'That name is taken.' };
    if (this.signups.full(ip) || this.hashing >= MAX_HASHING) return { status: 429, error: 'Too many tries. Wait a little and try again.' };
    this.signups.add(ip);
    const salt = randomBytes(16), hash = await this.hash(password, salt), l = cleanLook(look);
    const r = this.db.prepare('INSERT INTO accounts (name, folded, salt, hash, look, created) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(n, fold(n), salt, hash, JSON.stringify(l), Date.now());
    if (!r.changes) return { status: 409, error: 'That name is taken.' };
    return this.open({ id: Number(r.lastInsertRowid), name: n, look: l, profile: readProfile(null) });
  }

  async login(name: unknown, password: unknown, ip: string): Promise<Result> {
    const n = String(name ?? '').slice(0, 60), wrong: Result = { status: 401, error: 'Wrong name or password.' };
    const pair = `${ip}|${fold(n)}`, limits = [[this.fails, pair], [this.failsIp, ip], [this.failsName, fold(n)]] as const;
    if (limits.some(([l, k]) => l.full(k)) || this.hashing >= MAX_HASHING) return { status: 429, error: 'Too many tries. Wait a little and try again.' };
    if (typeof password !== 'string' || password.length > 200) return wrong;
    // Counted before the slow check, so parallel guesses cannot slip past the limit.
    for (const [l, k] of limits) l.add(k);
    const a = this.row(n);
    if (!a || !timingSafeEqual(await this.hash(password, a.salt as Uint8Array), a.hash as Uint8Array)) return wrong;
    this.fails.clear(pair);
    return this.open(this.read(a));
  }

  find(key: string | null): Account | null {
    if (!key) return null;
    const a = this.db.prepare('SELECT a.id, a.name, a.look, a.profile, s.seen FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.key = ? AND s.seen > ?').get(digest(key), Date.now() - REMEMBER);
    if (!a) return null;
    if (Date.now() - Number(a.seen) > DAY) this.db.prepare('UPDATE sessions SET seen = ? WHERE key = ?').run(Date.now(), digest(key));
    return this.read(a);
  }
  private read(a: Record<string, unknown>): Account {
    const json = (v: unknown) => { try { return JSON.parse(String(v)); } catch { return null; } };
    return { id: Number(a.id), name: String(a.name), look: cleanLook(json(a.look)), profile: readProfile(json(a.profile)) };
  }
  private save(id: number, p: Profile) { this.db.prepare('UPDATE accounts SET profile = ? WHERE id = ?').run(JSON.stringify(p), id); }

  /** One tap in the inventory or shop. Reading and saving happen without a pause in between, so taps cannot overlap. */
  act(a: Account, m: Action) { const r = act(a.profile, m, chance, today()); if (!r.error) this.save(a.id, a.profile); return r; }
  reward(id: number, m: Tally) {
    const row = this.db.prepare('SELECT id, name, look, profile FROM accounts WHERE id = ?').get(id); if (!row) return { r: null, p: null };
    const p = this.read(row).profile, r = reward(p, m, chance); this.save(id, p); return { r, p };
  }
  /** Bot matches run on the player's device. The server notes the start, so each one pays once and only after a believable time. */
  beginBots(id: number, now = Date.now()) { this.db.prepare('INSERT INTO bot_matches (account, started) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET started = excluded.started').run(id, now); }
  endBots(id: number, v: unknown, now = Date.now()) {
    const row = this.db.prepare('DELETE FROM bot_matches WHERE account = ? RETURNING started').get(id), m = botTally(v), took = now - Number(row?.started);
    return row && m && took >= m.rounds * MIN_ROUND && took < MAX_MATCH ? this.reward(id, m) : { r: null, p: null };
  }
  logout(key: string | null) { if (key) this.db.prepare('DELETE FROM sessions WHERE key = ?').run(digest(key)); }
  setLook(id: number, look: unknown) { this.db.prepare('UPDATE accounts SET look = ? WHERE id = ?').run(JSON.stringify(cleanLook(look)), id); }
}

/** Opens the account file, or returns null when nothing here would survive a redeploy. */
export function openAccounts(env = process.env): Accounts | null {
  const dir = env.DATA_DIR || env.RAILWAY_VOLUME_MOUNT_PATH || (env.RAILWAY_ENVIRONMENT_ID ? '' : 'data');
  if (!dir) { console.warn('Accounts are off: attach a volume to this Railway service to keep them.'); return null; }
  try { mkdirSync(dir, { recursive: true }); return new Accounts(join(dir, 'gunfire.db')); } catch (e) { console.error('Accounts are off:', e); return null; }
}

export const COOKIE = 'gunfire';
export function sessionKey(req: IncomingMessage) {
  for (const part of (req.headers.cookie ?? '').split(';')) { const i = part.indexOf('='); if (part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim() || null; }
  return null;
}

/** Answers everything under /api/. */
export async function api(accounts: Accounts | null, path: string, req: IncomingMessage, res: ServerResponse) {
  const reply = (status: number, body: object, key?: string) => {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
    if (key !== undefined) headers['set-cookie'] = `${COOKIE}=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${key ? REMEMBER / 1000 : 0}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
    res.writeHead(status, headers).end(JSON.stringify(body));
  };
  const key = sessionKey(req), show = (a: Account | null) => ({ name: a?.name ?? null, look: a?.look ?? null, profile: a?.profile ?? null, day: today() });
  if (!accounts) { reply(path === '/api/me' ? 200 : 503, { off: true, error: 'Accounts are not set up on this server yet.' }); return; }
  if (path === '/api/me' && req.method === 'GET') {
    // Sending the cookie again restarts its 400 days, so a device in use stays logged in.
    const a = accounts.find(key); reply(200, show(a), a ? key! : undefined); return;
  }
  if (req.method !== 'POST') { reply(405, { error: 'POST only' }); return; }
  // Other sites cannot send this type without permission, which blocks forged requests.
  if (!String(req.headers['content-type']).startsWith('application/json')) { reply(415, { error: 'JSON only' }); return; }
  let text = ''; for await (const c of req) { text += c; if (text.length > 2000) { reply(413, { error: 'Too long' }); return; } }
  let m: Record<string, unknown>; try { m = Object(JSON.parse(text || '{}')); } catch { reply(400, { error: 'Bad JSON' }); return; }
  // Railway's proxy sets X-Real-IP. Elsewhere a player could fake it, so it is ignored.
  const ip = String((process.env.RAILWAY_ENVIRONMENT_ID && req.headers['x-real-ip']) || req.socket.remoteAddress);
  if (path === '/api/signup' || path === '/api/login') {
    const r = await (path === '/api/signup' ? accounts.signup(m.name, m.password, m.look, ip) : accounts.login(m.name, m.password, ip));
    if ('error' in r) reply(r.status, { error: r.error }); else { accounts.logout(key); reply(200, show(r.account), r.key); }
  } else if (path === '/api/logout') { accounts.logout(key); reply(200, show(null), ''); }
  else if (path === '/api/look') { const a = accounts.find(key); if (!a) { reply(401, { error: 'Log in first.' }); return; } accounts.setLook(a.id, m.look); reply(200, {}); }
  else if (path === '/api/do') {
    // Nothing is awaited from here on, so the profile read is the one that gets saved.
    const a = accounts.find(key); if (!a) { reply(401, { error: 'Log in first.' }); return; }
    const r = accounts.act(a, m as unknown as Action); reply(r.error ? 400 : 200, { ...r, ...show(a) });
  } else if (path === '/api/bots') {
    const a = accounts.find(key); if (!a) { reply(401, { error: 'Log in first.' }); return; }
    if (!m.end) { accounts.beginBots(a.id); reply(200, {}); return; }
    const { r } = accounts.endBots(a.id, m.end); reply(200, { r, ...show(accounts.find(key)) });
  } else reply(404, { error: 'Not found' });
}
