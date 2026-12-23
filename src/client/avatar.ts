// Badges: a picture on a colour, a frame that shows the title, and the level.
import { COLORS, ICONS, TITLES, titleOf, type Badge, type Person } from '../sim/people.ts';

/** Everything is drawn in a 24 by 24 square. `b` marks parts in the badge's own colour. */
const DRAW: Record<(typeof ICONS)[number]['id'], string> = {
  me: '<circle cx="12" cy="8.5" r="5"/><path d="M2.5 23c0-6 4-8.5 9.5-8.5s9.5 2.5 9.5 8.5z"/>',
  star: '<path d="M12 1.8l3.1 6.5 7.1.9-5.2 5 1.3 7.1-6.3-3.5-6.3 3.5 1.3-7.1-5.2-5 7.1-.9z"/>',
  bolt: '<path d="M14.5 1L4 13.8h6.2L8.8 23 20 9.6h-6.7z"/>',
  bullet: '<path d="M12 .8c2.6 2.4 4 5.2 4 8.7H8C8 6 9.4 3.2 12 .8z"/><path d="M7.4 10.8h9.2v9H7.4z"/><path d="M6.4 21h11.2v2.2H6.4z"/><path class="b" d="M9 12.3h1.6v6H9z"/>',
  beacon: '<rect x="2.5" y="9.5" width="19" height="12.5" rx="1.5"/><path d="M17.5 9.5L19.3 2l1.5.4-1.7 7.1z"/><path d="M8.2 5.2a5 5 0 0 1 7.6 0l-1.3 1.1a3.3 3.3 0 0 0-5 0zM6 3.1a8 8 0 0 1 9-2l-.7 1.6a6.2 6.2 0 0 0-7 1.5z"/><g class="b"><circle cx="8.7" cy="15.7" r="3.8"/><rect x="14.5" y="12.2" width="4.6" height="1.9"/><rect x="14.5" y="15.2" width="4.6" height="1.9"/><rect x="14.5" y="18.2" width="4.6" height="1.9"/></g><circle cx="8.7" cy="15.7" r="1.5"/>',
  wolf: '<path d="M2.5 1.5l6.3 4.3h6.4l6.3-4.3-.6 9.7 1.6 3.3-4.7 1.6L12 23l-5.8-6.9-4.7-1.6 1.6-3.3z"/><g class="b"><path d="M5.8 10.2l4.4 1.6-1.7 1.7-2.5-1.2zM18.2 10.2l-4.4 1.6 1.7 1.7 2.5-1.2zM10 18.2h4L12 21z"/></g>',
  flame: '<path d="M13 1c.5 4.5 6.5 6.5 6.5 13.3A7.5 7.5 0 0 1 12 22.5a7.5 7.5 0 0 1-7.5-8c0-3.3 2-5 2.5-8 2 .8 3 2.2 3.3 4C12.3 8 13.5 5 13 1z"/><path class="b" d="M12.2 12.5c.2 2 2.6 2.8 2.6 5.3a2.9 2.9 0 0 1-5.8 0c0-2 1.8-2.8 3.2-5.3z"/>',
  moon: '<path d="M21 15.2A10 10 0 1 1 9.3 2.5a8.2 8.2 0 0 0 11.7 12.7z"/><path d="M17 3l.9 2.1 2.1.9-2.1.9L17 9l-.9-2.1L14 6l2.1-.9z"/>',
  skull: '<path d="M12 1.5c-5.5 0-9.5 3.7-9.5 9 0 3.2 1.4 5.3 3.7 6.7v4.3a1.3 1.3 0 0 0 1.3 1.3h9a1.3 1.3 0 0 0 1.3-1.3v-4.3c2.3-1.4 3.7-3.5 3.7-6.7 0-5.3-4-9-9.5-9z"/><g class="b"><circle cx="8" cy="11.2" r="2.6"/><circle cx="16" cy="11.2" r="2.6"/><path d="M12 14l1.5 3h-3zM9.3 19.2h1.3v3.6H9.3zM13.4 19.2h1.3v3.6h-1.3z"/></g>',
  grenade: '<path d="M9.5 1.5h5V5h-5z"/><path d="M15 2.2l5.8 3.3-.6 6.5-1.8-.2.4-5.2-4.2-2.3z"/><path d="M12 6.3c5 0 7.8 3.5 7.8 8.2S16.8 23 12 23s-7.8-3.8-7.8-8.5S7 6.3 12 6.3z"/><g class="b"><path d="M4.5 11.7h15v1.3h-15zM4.7 16.7h14.6V18H4.7zM8.8 6.8h1.3v15.7H8.8zM13.9 6.8h1.3v15.7h-1.3z"/></g>',
  robot: '<circle cx="12" cy="2.7" r="1.9"/><rect x="11.2" y="3" width="1.6" height="4"/><rect x="3.5" y="6.5" width="17" height="15" rx="3.5"/><rect x=".8" y="11" width="2" height="6" rx="1"/><rect x="21.2" y="11" width="2" height="6" rx="1"/><g class="b"><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><rect x="7.5" y="16.5" width="9" height="2" rx="1"/></g>',
  shield: '<path d="M12 1l9.5 3.3v7.2c0 6-4 9.7-9.5 11.7-5.5-2-9.5-5.7-9.5-11.7V4.3z"/><path class="b" d="M12 6.2l5.5 4.3v3.1L12 9.3l-5.5 4.3v-3.1zM12 12l5.5 4.3-1.5 2.3-4-3.5-4 3.5-1.5-2.3z"/>',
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
