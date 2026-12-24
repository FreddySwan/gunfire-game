// Notices when the browser threw the page away in the middle of a match, which phones do when it takes too much memory.
// The next start then uses simple graphics, so that the game does not break off again.
import { saveSettings, settings } from './input.ts';

const KEY = 'gunfire-match'; let playing = false, lost = false;
const mark = (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
const marked = () => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };

/** Whether the last match broke off. Has to be known before the first material is made, see LITE in look.ts. */
export const fell = matchMedia('(pointer: coarse)').matches && marked();
mark(false); if (fell) { settings.lite = true; saveSettings(); }

/** Between the start and the end of a match. A page that is closed or put away in the meantime did not break off. */
export function inMatch(on: boolean) { playing = on; mark(on && !document.hidden); }
document.addEventListener('visibilitychange', () => { if (!lost) mark(playing && !document.hidden); });
addEventListener('pagehide', () => { if (!lost) mark(false); });

/** The surfaces are kept on the graphics card only. When a phone takes them away, they have to be loaded again. */
export function watchCard(canvas: HTMLCanvasElement) {
  canvas.addEventListener('webglcontextlost', () => {
    // In the background this is normal. During a match it means that there was too much to draw.
    lost = playing && !document.hidden; if (!document.hidden) setTimeout(() => location.reload(), 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
}
