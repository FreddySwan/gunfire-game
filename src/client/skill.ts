// The skill of a class: its icon, the button for thumbs and the box next to the grenades on a computer.
import { CLASSES, SKILLS } from '../sim/config.ts';
import type { Self } from '../sim/protocol.ts';
import { $, el } from './hud.ts';
import { t } from './i18n.ts';

/** By id, in a 24 by 24 square. */
const DRAW: Record<string, string> = {
  dash: '<path d="M10 3l10 9-10 9v-5.5L13.8 12 10 8.5zM3 6l6.6 6L3 18v-3.6L5.6 12 3 9.6z"/>',
  heal: '<path d="M9.5 3h5v5.5H20v5h-5.5V19h-5v-5.5H4v-5h5.5z"/><path d="M3 20.300h18v1.700H3z"/>',
  sentry: '<path d="M3 5h8l1-2h5l1 2h2v6h-3l-1.5 2.500V15l4.5 7h-2.700L14 16.500V22h-2v-5.500L7.7 22H5l5-7v-1.500L8.5 11H7V9H3z"/>',
  scan: '<path d="M12 9.500a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM7.4 7.400a6.5 6.5 0 0 0 0 9.200L6 18a8.5 8.5 0 0 1 0-12zm9.2 0L18 6a8.5 8.5 0 0 1 0 12l-1.4-1.400a6.5 6.5 0 0 0 0-9.200zM4 4l1.3 1.300a9.5 9.5 0 0 0 0 13.400L4 20A11.3 11.3 0 0 1 4 4zm16 0a11.3 11.3 0 0 1 0 16l-1.3-1.300a9.5 9.5 0 0 0 0-13.400z"/>',
  blitz: '<path d="M13 3l9 9-9 9v-5l4-4-4-4zM6 5l7 7-7 7v-4l3-3-3-3zM1 8l4 4-4 4z"/>',
  cloak: '<path d="M12 2a7 7 0 0 0-7 7v13l2.500-2 2.250 2L12 20l2.250 2 2.250-2 2.500 2V9a7 7 0 0 0-7-7zM9.500 8.500a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zm5 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z"/>',
  jet: '<path d="M4 5a3 3 0 0 1 6 0v9H4zm10 0a3 3 0 0 1 6 0v9h-6zM10.700 7h2.600v4h-2.600zM4.500 15.500h5L7 22.500zm10 0h5l-2.500 7z"/>',
  siege: '<path d="M12 1.500l8 2.700v6.300c0 4.500-3 7.200-8 9-5-1.800-8-4.500-8-9V4.200zM3 21h18v2H3z"/>',
  guard: '<path d="M12 1.500l9 3v7c0 5.8-3.8 9.2-9 11-5.2-1.8-9-5.2-9-11v-7zM7 11v2.500h3.700V18h2.600v-4.500H17V11h-3.700V6.500h-2.600V11z"/>',
};
/** By its number in SKILLS. */
export function skillIcon(k: number) { const e = el('i', 'clsi'); e.innerHTML = `<svg viewBox="0 0 24 24">${DRAW[SKILLS[k]?.id] ?? ''}</svg>`; return e; }

let shown = -1, was = '', full = true;
/** Shows how long the skill of this fighter still needs. Called every frame. */
export function drawSkill(me: Self, alive: boolean) {
  const n = CLASSES[me.cls].skill, s = SKILLS[n];
  const button = $('b-skill'), box = $('skillbox');
  if (shown !== n) {
    shown = n; was = '';
    for (const o of [button, box]) o.replaceChildren(skillIcon(n), el('b'));
    box.append(el('kbd', '', 'F')); button.setAttribute('aria-label', t(s.name)); $('skname').textContent = t(s.name);
  }
  // While it works the ring runs down, afterwards it fills up again.
  // A tank empties and fills, and works at any level.
  const tank = s.id === 'jet', on = me.act > 0, share = on ? me.act / s.time : 1 - me.cool / s.cool, key = `${Math.round(share * 100)},${on},${alive},${Math.ceil(me.cool)}`; if (key === was) return; was = key;
  const ready = !on && (tank ? me.cool < s.cool * 0.9 : me.cool <= 0);
  for (const o of [button, box]) {
    o.style.setProperty('--k', String(Math.max(0, Math.min(1, share)))); o.classList.toggle('busy', on); o.classList.toggle('wait', !on && !ready); o.classList.toggle('out', !alive);
    if (ready && !full) { o.classList.remove('fresh'); void o.offsetWidth; o.classList.add('fresh'); }
    o.children[1].textContent = ready || on ? '' : String(Math.ceil(me.cool));
  }
  full = ready;
}
