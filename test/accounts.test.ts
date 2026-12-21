import { afterEach, expect, test } from 'vitest';
import { Accounts, openAccounts } from '../src/server/accounts.ts';

let a: Accounts;
afterEach(() => a.close());
const key = (r: Awaited<ReturnType<Accounts['signup']>>) => { if ('error' in r) throw new Error(r.error); return r.key; };

test('sign up, stay logged in, log out and log in again', async () => {
  a = new Accounts(':memory:');
  const k = key(await a.signup('Marmalade', 'pickles-forever', [1, 2, 3, 4], 'ip'));
  expect(a.find(k)).toMatchObject({ name: 'Marmalade', look: [1, 2, 3, 4] });
  a.logout(k); expect(a.find(k)).toBeNull();
  const again = key(await a.login('marmalade', 'pickles-forever', 'ip'));
  a.setLook(a.find(again)!.id, [0, 1, 0, 1]);
  expect(a.find(again)!.look).toEqual([0, 1, 0, 1]);
  expect(a.find('made-up')).toBeNull();
});

test('refuses weak, taken and reserved entries', async () => {
  a = new Accounts(':memory:');
  key(await a.signup('Оленка', 'pickles-forever', null, 'ip'));
  for (const [n, p, status] of [['оленка', 'pickles-forever', 409], ['Player', 'pickles-forever', 409], ['ab', 'pickles-forever', 400], ['<b>hi', 'pickles-forever', 400], ['Newcomer', 'short', 400]] as const) expect(await a.signup(n, p, null, 'ip')).toMatchObject({ status });
});

test('two sign-ups for one name at the same moment make one account', async () => {
  a = new Accounts(':memory:');
  const r = await Promise.all([a.signup('Twin', 'pickles-forever', null, 'x'), a.signup('twin', 'pickles-forever', null, 'y')]);
  expect(r.filter((q) => 'key' in q)).toHaveLength(1);
});

test('guessing passwords is stopped after ten tries', async () => {
  a = new Accounts(':memory:');
  key(await a.signup('Target', 'pickles-forever', null, 'home'));
  for (let i = 0; i < 10; i++) expect(await a.login('Target', `guess-${i}`, 'bad')).toMatchObject({ status: 401 });
  expect(await a.login('Target', 'pickles-forever', 'bad')).toMatchObject({ status: 429 });
  expect(await a.login('Target', 'pickles-forever', 'home')).toHaveProperty('key');
}, 30_000);

test('accounts stay off on Railway until there is a volume', () => {
  a = new Accounts(':memory:');
  expect(openAccounts({ RAILWAY_ENVIRONMENT_ID: 'x' })).toBeNull();
});

test('accounts from before levels keep working and can earn', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { mkdtempSync } = await import('node:fs'), { join } = await import('node:path'), { tmpdir } = await import('node:os');
  const file = join(mkdtempSync(join(tmpdir(), 'gunfire-')), 'old.db'), old = new DatabaseSync(file);
  old.exec('CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, folded TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, hash BLOB NOT NULL, look TEXT NOT NULL, created INTEGER NOT NULL)');
  old.prepare('INSERT INTO accounts VALUES (7, ?, ?, ?, ?, ?, 1)').run('Old', 'old', new Uint8Array(1), new Uint8Array(1), '[0,0,0,0]'); old.close();
  a = new Accounts(file);
  const { r, p } = a.reward(7, { ko: 3, goals: 0, rounds: 6, won: true }); expect(r!.xp).toBe(265); expect(p!.coins).toBeGreaterThan(200);
  a.close(); a = new Accounts(file); expect(a.reward(7, { ko: 0, goals: 0, rounds: 1, won: false }).p!.xp).toBe(285);
});
