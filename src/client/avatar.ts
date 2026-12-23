// Badges: a picture on a colour, a frame that shows the title, and the level.
import { COLORS, ICONS, TITLES, titleOf, type Badge, type Person } from '../sim/people.ts';

/** Everything is drawn in a 24 by 24 square. `b` marks parts in the badge's own colour. */
const DRAW: Record<(typeof ICONS)[number]['id'], string> = {
  me: '<circle cx="12" cy="8.5" r="5"/><path d="M2.5 23c0-6 4-8.5 9.5-8.5s9.5 2.5 9.5 8.5z"/>',
  star: '<path d="M12 1.8l3.1 6.5 7.1.9-5.2 5 1.3 7.1-6.3-3.5-6.3 3.5 1.3-7.1-5.2-5 7.1-.9z"/>',
  bolt: '<path d="M14.5 1L4 13.8h6.2L8.8 23 20 9.6h-6.7z"/>',
  pickle: '<g transform="rotate(32 12 12)"><rect x="7" y="1.5" width="10" height="21" rx="5"/><g class="b"><circle cx="10.2" cy="6.5" r="1"/><circle cx="13.8" cy="9.5" r="1"/><circle cx="10.2" cy="13" r="1"/><circle cx="13.8" cy="16" r="1"/><circle cx="10.5" cy="19" r="1"/></g></g>',
  boombox: '<path d="M6 8V3h12v5h-2.2V5.2H8.2V8z"/><rect x="1.5" y="7.5" width="21" height="13" rx="2.5"/><g class="b"><circle cx="7" cy="14.5" r="3.4"/><circle cx="17" cy="14.5" r="3.4"/><rect x="10" y="9.3" width="4" height="1.8" rx=".6"/></g><circle cx="7" cy="14.5" r="1.4"/><circle cx="17" cy="14.5" r="1.4"/>',
  cat: '<path d="M3 2.5l5.2 3.6a11 11 0 0 1 7.6 0L21 2.5V13c0 5.5-4 9-9 9s-9-3.5-9-9z"/><g class="b"><ellipse cx="8.3" cy="12.3" rx="1.3" ry="2"/><ellipse cx="15.7" cy="12.3" rx="1.3" ry="2"/><path d="M10.6 16h2.8L12 17.7z"/></g>',
  flame: '<path d="M13 1c.5 4.5 6.5 6.5 6.5 13.3A7.5 7.5 0 0 1 12 22.5a7.5 7.5 0 0 1-7.5-8c0-3.3 2-5 2.5-8 2 .8 3 2.2 3.3 4C12.3 8 13.5 5 13 1z"/><path class="b" d="M12.2 12.5c.2 2 2.6 2.8 2.6 5.3a2.9 2.9 0 0 1-5.8 0c0-2 1.8-2.8 3.2-5.3z"/>',
  moon: '<path d="M21 15.2A10 10 0 1 1 9.3 2.5a8.2 8.2 0 0 0 11.7 12.7z"/><path d="M17 3l.9 2.1 2.1.9-2.1.9L17 9l-.9-2.1L14 6l2.1-.9z"/>',
  ghost: '<path d="M4 22.5V10.5a8 8 0 0 1 16 0v12l-2.7-2.3-2.6 2.3-2.7-2.3-2.7 2.3-2.6-2.3z"/><g class="b"><ellipse cx="9.2" cy="10.5" rx="1.5" ry="2.1"/><ellipse cx="14.8" cy="10.5" rx="1.5" ry="2.1"/><ellipse cx="12" cy="15" rx="1.5" ry="1.2"/></g>',
  mushroom: '<path d="M1.5 13C1.5 6.5 6 2 12 2s10.5 4.5 10.5 11z"/><path d="M8.3 14.2h7.4l.8 6a2 2 0 0 1-2 2.3h-5a2 2 0 0 1-2-2.3z"/><g class="b"><circle cx="8" cy="8.5" r="1.9"/><circle cx="14.5" cy="6" r="1.5"/><circle cx="17.2" cy="10.2" r="1.3"/></g>',
  robot: '<circle cx="12" cy="2.7" r="1.9"/><rect x="11.2" y="3" width="1.6" height="4"/><rect x="3.5" y="6.5" width="17" height="15" rx="3.5"/><rect x=".8" y="11" width="2" height="6" rx="1"/><rect x="21.2" y="11" width="2" height="6" rx="1"/><g class="b"><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><rect x="7.5" y="16.5" width="9" height="2" rx="1"/></g>',
  fish: '<path d="M1.5 12C5.5 5.5 12.5 5 16.5 9.8L22.5 5.5v13l-6-4.3C12.5 19 5.5 18.5 1.5 12z"/><g class="b"><circle cx="6.8" cy="10.8" r="1.3"/><path d="M10.5 8.5c1.5 2.2 1.5 4.8 0 7l1.3.4c1.7-2.5 1.7-5.3 0-7.8z"/></g>',
  crown: '<path d="M1.5 6.5l5.3 4L12 3l5.2 7.5 5.3-4-2 11.5H3.5z"/><rect x="3.5" y="19" width="17" height="2.5" rx="1"/><g class="b"><circle cx="12" cy="14" r="1.6"/><circle cx="7" cy="14.7" r="1.1"/><circle cx="17" cy="14.7" r="1.1"/></g>',
  gem: '<path d="M6 3h12l4.5 6.5L12 22 1.5 9.5z"/><path class="b" d="M2.5 9h19v1.1h-6L12 20l-3.5-9.9h-6zm6.9 1.1L12 17.5l2.6-7.4zM8.5 9.2L12 3.5l3.5 5.7-.9.5L12 5.5 9.4 9.7z"/>',
  rocket: '<path d="M12 .8c5 3.5 5.8 9 4.3 15.2H7.7C6.2 9.8 7 4.3 12 .8z"/><path d="M6.5 10.5L2.5 18l4.6-1.5zM17.5 10.5l4 7.5-4.6-1.5zM9.5 17.3h5L12 23.5z"/><circle class="b" cx="12" cy="8.5" r="2.2"/>',
  trophy: '<path d="M6.5 2h11v2.2H22c0 4.5-1.7 7-5 7.5a6 6 0 0 1-3.7 3.2v3.3h3.7v3.3H7v-3.3h3.7v-3.3A6 6 0 0 1 7 11.7C3.7 11.2 2 8.7 2 4.2h4.5zM4.2 6.2c.2 1.8 1 2.9 2.3 3.2V6.2zm15.6 0h-2.3v3.2c1.3-.3 2.1-1.4 2.3-3.2z"/>',
};
const svg = (id: keyof typeof DRAW) => `<svg viewBox="0 0 24 24">${DRAW[id]}</svg>`;

/** `face` is a picture of the figure, used when the badge shows its owner. */
export function badge(b: Badge, face = '', title = 0, level = 0) {
  const e = document.createElement('span'), id = ICONS[b[0]]?.id ?? 'me'; e.className = `av t${title}`; e.style.setProperty('--bg', COLORS[b[1]] ?? COLORS[0]); if (b[1] === 2) e.classList.add('light');
  if (id === 'me' && face) { const i = document.createElement('img'); i.src = face; i.alt = ''; i.draggable = false; e.append(i); } else e.innerHTML = svg(id);
  if (level) { const n = document.createElement('em'); n.textContent = String(level); e.append(n); } return e;
}
export const badgeOf = (p: Person, face = '', showLevel = false) => badge(p.badge, face, titleOf(p.level || 1), showLevel ? p.level : 0);
export const titleName = (level: number) => TITLES[titleOf(level || 1)].name;
