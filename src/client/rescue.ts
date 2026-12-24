// Notices when the browser threw the page away in the middle of a match, which phones do when it takes too much memory.
// The next start then uses simple graphics, so that the game does not break off again, and says when and how it happened.
import { saveSettings, settings } from './input.ts';

/** What is known about a match that broke off: the map, how many seconds it ran, the look, and whether only the graphics card gave up. */
export interface Fall { map: string; s: number; lite: boolean; card: boolean }
const KEY = 'gunfire-match'; let playing = false, lost = false, since = 0, now: Fall = { map: '', s: 0, lite: false, card: false };
const mark = (on: boolean) => { try { if (on) localStorage.setItem(KEY, JSON.stringify(now)); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
const marked = (): Fall | null => { try { const q = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return q ? { map: '', s: 0, lite: false, card: false, ...(typeof q === 'object' ? q : {}) } : null; } catch { return null; } };

/** The last match, if it broke off. Has to be known before the first material is made, see LITE in look.ts. */
export const fell = matchMedia('(pointer: coarse)').matches ? marked() : null;
mark(false); if (fell) { settings.lite = true; saveSettings(); }

const beat = () => { if (!playing || document.hidden || lost) return; now.s = Math.round((Date.now() - since) / 1000); mark(true); };
setInterval(beat, 5000);
/** Between the start and the end of a match. A page that is closed or put away in the meantime did not break off. */
export function inMatch(on: boolean, map = '', lite = false) { playing = on; since = Date.now(); now = { map, s: 0, lite, card: false }; mark(on && !document.hidden); }
document.addEventListener('visibilitychange', () => { if (!lost) mark(playing && !document.hidden); });
addEventListener('pagehide', () => { if (!lost) mark(false); });

/** The surfaces are kept on the graphics card only. When a phone takes them away, they have to be loaded again. */
export function watchCard(canvas: HTMLCanvasElement) {
  canvas.addEventListener('webglcontextlost', () => {
    // In the background this is normal. During a match it means that there was too much to draw.
    if (playing && !document.hidden) { beat(); now.card = true; mark(true); lost = true; } if (!document.hidden) setTimeout(() => location.reload(), 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
}
