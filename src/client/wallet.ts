// The player's level, coins and items on this side of the connection. With an
// account the server decides everything and this only keeps its last answer.
// The bots-only page has no server, so there the same rules run here.
import { NO_GEAR, act, gearOf, itemAt, newProfile, readProfile, reward, today, type Action, type Profile, type Reward, type Tally } from '../sim/items.ts';
import { call } from './account.ts';

const KEY = 'gunfire-profile';
export const wallet: { p: Profile | null; day: number; changed: () => void } = { p: null, day: today(), changed: () => {} };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(wallet.p)); } catch { /* storage blocked */ } };
if (__SOLO__) { wallet.p = newProfile(); try { wallet.p = readProfile(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { /* storage blocked */ } }

export function setWallet(p: Profile | null, day = wallet.day) { wallet.p = p; wallet.day = day; wallet.changed(); }
export const myGear = () => (wallet.p ? gearOf(wallet.p) : NO_GEAR);
export const owned = (kind: string) => Object.keys(wallet.p?.items ?? {}).map((id) => itemAt(id)!).filter((q) => q.kind === kind);

let line: Promise<unknown> = Promise.resolve();
/** Sends one tap and waits for the answer. Taps are sent one after another. */
export function doAct(m: Action): Promise<{ error?: string; got?: string }> {
  const run = async () => {
    if (!wallet.p) return { error: 'Log in first.' };
    if (__SOLO__) { wallet.day = today(); const r = act(wallet.p, m, Math.random, wallet.day); keep(); wallet.changed(); return r; }
    const r = await call('do', m);
    if (r.profile) setWallet(readProfile(r.profile), r.day); return { error: r.error, got: r.got };
  };
  const r = line.then(run); line = r.catch(() => {}); return r;
}
/** Pays out a match on the bots-only page. */
export function localReward(m: Tally): { r: Reward | null; p: Profile | null } {
  if (!__SOLO__ || !wallet.p) return { r: null, p: null };
  const r = reward(wallet.p, m, Math.random); keep(); return { r, p: wallet.p };
}
