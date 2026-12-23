// Choosing a class: the screen with all five, the buttons that open it, and the row before a round.
import { CLASSES, SKILLS, WEAPONS } from '../sim/config.ts';
import { play, wake } from './audio.ts';
import { $, el } from './hud.ts';
import { t } from './i18n.ts';
import { saveSettings, settings } from './input.ts';
import { skillIcon } from './skill.ts';
import type { Thumbs } from './view.ts';

/** In the order of CLASSES, in a 24 by 24 square. */
const DRAW = [
  '<path d="M12 2l9 7.5v5L12 7l-9 7.5v-5zM12 10.5l9 7.5v5l-9-7.5L3 23v-5z"/>',
  '<path d="M8.5 2.5h7v6h6v7h-6v6h-7v-6h-6v-7h6z"/>',
  '<path d="M21.5 6.2l-3.7 3.7-3-.8-.7-2.9 3.7-3.7a6.3 6.3 0 0 0-8 8.1L2.3 18a2.6 2.6 0 0 0 3.7 3.7l7.5-7.5a6.3 6.3 0 0 0 8-8z"/>',
  '<path d="M11 1h2v3.1A8 8 0 0 1 19.9 11H23v2h-3.1a8 8 0 0 1-6.9 6.9V23h-2v-3.1A8 8 0 0 1 4.1 13H1v-2h3.1A8 8 0 0 1 11 4.1zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
  '<path d="M12 1l9.5 3v7.5c0 6-4 9.5-9.5 11.5-5.5-2-9.5-5.5-9.5-11.5V4zm-6.5 5.3v4.2h13V6.3L12 4.2zm.3 7.2c.8 3 3.2 5 6.2 6.3 3-1.3 5.4-3.3 6.2-6.3z"/>',
];
export function classIcon(i: number) { const e = el('i', 'clsi'); e.innerHTML = `<svg viewBox="0 0 24 24">${DRAW[i] ?? ''}</svg>`; return e; }
/** The remembered choice. */
export const myClass = () => (CLASSES[settings.cls] ? settings.cls : 0);

let thumbs: Thumbs, send: (i: number) => void = () => {};
const picture = (w: number) => { const i = document.createElement('img'); i.src = thumbs.gun(w); i.alt = ''; i.draggable = false; return i; };

export function pickClass(i: number) { settings.cls = i; saveSettings(); send(i); drawClass(); }
/** Fills every button that shows the class. */
export function drawClass() {
  const i = myClass(), c = CLASSES[i];
  for (const id of ['mcls', 'lcls', 'pcls']) { const text = el('span'); text.append(el('small', '', t('Class')), el('b', '', t(c.name))); $(id).replaceChildren(classIcon(i), text, picture(c.w)); }
  if (!$('cls').hidden) grid();
}
function grid() {
  $('clsgrid').replaceChildren(...CLASSES.map((c, i) => {
    const on = i === myClass(), b = el('button', `cls${on ? ' on' : ''}`), gun = el('div', 'clsgun'), top = el('div', 'clstop'); b.setAttribute('aria-pressed', String(on));
    top.append(classIcon(i), el('b', '', t(c.name))); gun.append(picture(c.w), el('b', '', t(WEAPONS[c.w].name)), el('span', '', t(WEAPONS[c.w].blurb)));
    const skill = el('div', 'clskill'), second = el('div', 'clssec'); skill.append(skillIcon(i), el('b', '', t(SKILLS[i].name)), el('span', '', t(SKILLS[i].blurb))); second.append(picture(c.p), el('span', '', t(WEAPONS[c.p].name))); gun.append(second);
    b.append(top, el('p', '', t(c.blurb)), skill, gun); b.onclick = () => { play('click'); pickClass(i); }; return b;
  }));
}
export const hideClasses = () => { $('cls').hidden = true; };

/** The row over the cards before a round. */
export function classRow(now: number) {
  const box = $('drawcls'); if (box.dataset.k === `${now}`) return; box.dataset.k = `${now}`;
  box.replaceChildren(...CLASSES.map((c, i) => {
    const b = el('button', i === now ? 'on' : ''); b.title = t(c.blurb); b.setAttribute('aria-pressed', String(i === now)); b.append(classIcon(i), el('span', '', t(c.name)));
    b.onclick = () => { play('click'); pickClass(i); }; return b;
  }));
}

/** `onPick` passes a choice to the running match, `playing` says if there is one. */
export function setupClasses(th: Thumbs, onPick: (i: number) => void, playing: () => boolean) {
  thumbs = th; send = onPick;
  for (const id of ['mcls', 'lcls', 'pcls']) $(id).onclick = () => { wake(); play('click'); $('clsnote').hidden = !playing(); $('cls').hidden = false; grid(); $('cls').scrollTop = 0; };
  $('clsx').onclick = () => { play('click'); hideClasses(); };
}
