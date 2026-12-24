// Choosing a class and its main weapon: the screen with all of them, the buttons that open it, and the parts the deploy screen shares.
import { BASIC, CLASSES, SKILLS, WEAPONS } from '../sim/config.ts';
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
  // The ones that cost points
  '<path d="M21.500 2.500c-5.500 1.200-11 5.200-14.200 10.200l4 4C16.300 13.500 20.300 8 21.500 2.500zM5.800 13.300l-1.600 1.600 1.700 1.700L2 20.500 3.500 22l3.900-3.900 1.700 1.700 1.600-1.600z"/>',
  '<path d="M12 4.500c5 0 8.800 3.600 11 7.500-2.200 3.900-6 7.500-11 7.500S3.200 15.900 1 12c2.200-3.900 6-7.500 11-7.500zm0 2.500a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm-.9 1.500h1.800v2.600h2.600v1.800h-2.600v2.600h-1.800v-2.600H8.500v-1.800h2.600z"/>',
  '<path d="M21.800 2.200c-5.300-.8-9.700 1-12.800 5L5 7.600 2 11.500l4.300.6 5.600 5.600.6 4.300 3.900-3 .4-4c4-3.100 5.800-7.500 5-12.800zM16 6.300a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600zM5.600 14.700C3.700 15.500 3 18 2.500 21.500 6 21 8.500 20.300 9.300 18.400z"/>',
  '<path d="M12 1l9.500 3.500v7c0 6-4 9.500-9.500 11.500-5.500-2-9.500-5.500-9.500-11.500v-7zm0 4.700l-1.700 3.700-4 .5 3 2.700-.8 4L12 14.600l3.500 2-.8-4 3-2.700-4-.5z"/>',
];
export function classIcon(i: number) { const e = el('i', 'clsi'); e.innerHTML = `<svg viewBox="0 0 24 24">${DRAW[i] ?? ''}</svg>`; return e; }
/** The remembered choice: a free class, and which of its main weapons. */
export const myClass = () => (settings.cls >= 0 && settings.cls < BASIC ? settings.cls : 0);
export const myArm = () => (CLASSES[myClass()].arms[settings.arm] === undefined ? 0 : settings.arm);

let thumbs: Thumbs, send: (i: number, arm: number) => void = () => {};
const picture = (w: number) => { const i = document.createElement('img'); i.src = thumbs.gun(w); i.alt = ''; i.draggable = false; return i; };

/** Remembers a free class for every new match. One that costs points only counts for the next life. */
export function pickClass(i: number, arm = 0) { if (i < BASIC) { settings.cls = i; settings.arm = arm; saveSettings(); drawClass(); } send(i, arm); }
/** Fills every button that shows the class. */
export function drawClass() {
  const i = myClass(), c = CLASSES[i];
  for (const id of ['mcls', 'lcls', 'pcls']) { const text = el('span'); text.append(el('small', '', t('Class')), el('b', '', t(c.name))); $(id).replaceChildren(classIcon(i), text, picture(c.arms[myArm()])); }
  if (!$('cls').hidden) grid();
}
function grid() {
  const now = myClass();
  $('clsgrid').replaceChildren(...CLASSES.map((c, i) => {
    const on = i === now, b = el(c.price ? 'div' : 'button', `cls${on ? ' on' : ''}${c.price ? ' elite' : ''}`), gun = el('div', 'clsgun'), top = el('div', 'clstop'), w = c.arms[on ? myArm() : 0], s = SKILLS[c.skill];
    top.append(classIcon(i), el('b', '', t(c.name))); if (c.price) top.append(el('b', 'pts', String(c.price))); gun.append(picture(w), el('b', '', t(WEAPONS[w].name)), el('span', '', t(WEAPONS[w].blurb)));
    const skill = el('div', 'clskill'), second = el('div', 'clssec'); skill.append(skillIcon(c.skill), el('b', '', t(s.name)), el('span', '', t(s.blurb))); if (c.p >= 0) { second.append(picture(c.p), el('span', '', t(WEAPONS[c.p].name))); gun.append(second); }
    const say = el('p', '', t(c.blurb)); if (c.flaw) say.append(el('em', 'flaw', t(c.flaw))); b.append(top, say, skill, gun); if (!c.price) { b.setAttribute('aria-pressed', String(on)); b.onclick = () => { play('click'); if (!on) pickClass(i); }; } return b;
  }));
  $('clsgrid').children[BASIC].before(el('h3', '', t('For match points')));
  armRow($('clsarms'), now, myArm(), (a) => pickClass(now, a));
}
export const hideClasses = () => { $('cls').hidden = true; };

/** The main weapons of a class, one of them chosen. */
export function armRow(box: HTMLElement, cls: number, arm: number, on: (arm: number) => void) {
  box.replaceChildren(...CLASSES[cls].arms.map((w, a) => {
    const b = el('button', `arm${a === arm ? ' on' : ''}`), text = el('span'); b.setAttribute('aria-pressed', String(a === arm)); text.append(el('b', '', t(WEAPONS[w].name)), el('small', '', t(WEAPONS[w].blurb))); b.append(picture(w), text);
    b.onclick = () => { play('click'); on(a); }; return b;
  }));
}

/** `onPick` passes a choice to the running match, `playing` says if there is one. */
export function setupClasses(th: Thumbs, onPick: (i: number, arm: number) => void, playing: () => boolean) {
  thumbs = th; send = onPick;
  for (const id of ['mcls', 'lcls', 'pcls']) $(id).onclick = () => { wake(); play('click'); $('clsnote').hidden = !playing(); $('cls').hidden = false; grid(); $('cls').scrollTop = 0; };
  $('clsx').onclick = () => { play('click'); hideClasses(); };
}
