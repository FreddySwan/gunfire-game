// Finds out whether the server has a newer version of the game. An app on the home screen of a phone stays open for days, and nobody reloads it.
const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src') ?? '';
let asked = Date.now(), old = false;

/** Name of this version, for telling old ones apart on a picture of the screen. */
export const version = /index-([\w-]+)\.js/.exec(mine)?.[1] ?? '';
/** True once the server's page starts another script than this one. */
export const outdated = () => old;
/** Asks the server, at most once a minute. */
export async function lookForUpdate() {
  if (__SOLO__ || import.meta.env.DEV || !mine || old || Date.now() - asked < 60_000) return old; asked = Date.now();
  try { const r = await fetch('/', { cache: 'no-store' }), page = r.ok ? await r.text() : ''; old = page.includes('id="view"') && !page.includes(mine); } catch { /* no connection */ }
  return old;
}
