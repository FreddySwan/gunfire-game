// The account panel and the calls behind it. Guests can play without one.
import type { Look } from '../sim/config.ts';
import type { Profile, Reward } from '../sim/items.ts';
import { $, toast } from './hud.ts';
import { t } from './i18n.ts';

export interface Me { name: string | null; look: Look | null; off?: boolean; error?: string; profile?: Profile | null; day?: number; got?: string; r?: Reward | null }
export let me: Me = { name: null, look: null };

export const NO_SERVER = 'Could not reach the server.';
export async function call(path: string, body?: object): Promise<Me> {
  try {
    const r = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    return (await r.json()) as Me;
  } catch { return { name: null, look: null, error: NO_SERVER }; }
}

/** `changed` runs after logging in or out, `close` returns to the menu. */
export function setupAccount(guestName: () => string, look: () => Look, changed: (m: Me) => void, open: () => void, close: () => void) {
  const name = $<HTMLInputElement>('accname'), pass = $<HTMLInputElement>('accpass'), go = $<HTMLButtonElement>('accgo'), err = $('accerr');
  let fresh = true;
  const draw = () => {
    for (const b of $('accmode').querySelectorAll('button')) { const on = (b.dataset.v === '1') === fresh; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    go.textContent = t(fresh ? 'Create account' : 'Log in'); go.disabled = !!me.off; $('accnote').hidden = !fresh; pass.autocomplete = fresh ? 'new-password' : 'current-password';
    err.textContent = me.off ? t('Accounts are not set up on this server yet.') : '';
  };
  const use = (m: Me) => { me = m; $('acc').textContent = t(me.name ? 'Log out' : 'Log in'); changed(m); };
  for (const b of $('accmode').querySelectorAll('button')) b.onclick = () => { fresh = b.dataset.v === '1'; draw(); };
  $('acc').onclick = async () => {
    if (me.name) { const m = await call('logout', {}); if (m.error) toast(t(m.error)); else { use(m); toast(t('You are logged out')); } return; }
    if (!name.value) name.value = guestName(); draw(); open();
  };
  $('accx').onclick = close;
  $('accform').onsubmit = async (e) => {
    e.preventDefault(); go.disabled = true; err.textContent = '';
    const m = await call(fresh ? 'signup' : 'login', { name: name.value, password: pass.value, look: look() });
    go.disabled = false;
    if (!m.name) { err.textContent = t(m.error ?? NO_SERVER); return; }
    pass.value = ''; use(m); close(); toast(t('Hi, {n}! This device will remember you.', { n: m.name }));
  };
  void call('me').then((m) => { if (m.name || m.off) use(m); if (m.name) fresh = false; });
  return { open: () => $('acc').click(), relabel: () => { $('acc').textContent = t(me.name ? 'Log out' : 'Log in'); draw(); }, saveLook: () => { if (me.name) void call('look', { look: look() }); } };
}
