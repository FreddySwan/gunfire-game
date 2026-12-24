// The progress screen: today's missions, mastery of every class and what the next levels bring.
// Also the short notes during a match when a mission moves on.
import { BASIC, CLASSES } from '../sim/config.ts';
import { ITEMS, MILESTONE, caseOf, itemAt, levelOf, today, xpFor, type Item, type Reward } from '../sim/items.ts';
import { ICONS, TITLES } from '../sim/people.ts';
import { MASTERY_MAX, masteryFor, masteryOf, missionsOf, noClasses, type Mission, type Played } from '../sim/progress.ts';
import { play, wake } from './audio.ts';
import { badge } from './avatar.ts';
import { classIcon } from './classes.ts';
import { $, el } from './hud.ts';
import { t } from './i18n.ts';
import type { Thumbs } from './view.ts';
import { wallet } from './wallet.ts';

let thumbs: Thumbs;
const pic = (src: string) => { const i = document.createElement('img'); i.src = src; i.alt = ''; i.draggable = false; return i; };
const bar = (k: number, was = k) => { const b = el('div', 'xpbar'), f = el('i'); f.style.width = `${was * 100}%`; if (was !== k) setTimeout(() => { f.style.width = `${k * 100}%`; }, 500); b.append(f); return b; };
const TEXT: Record<Mission['goal'], string> = { ko: 'Knock out {n} players', goals: 'Take {n} points', win: 'Win matches: {n}', match: 'Finish {n} matches', mins: 'Play for {n} minutes', streak: 'Knock out {n} in one match', class: 'Play for {n} minutes as {c}' };
export const missionText = (q: Mission) => t(TEXT[q.goal], { n: q.need, c: q.cls === undefined ? '' : t(CLASSES[q.cls].name) });
const ICON: Record<Mission['goal'], (typeof ICONS)[number]['id']> = { ko: 'bullet', goals: 'beacon', win: 'trophy', match: 'shield', mins: 'moon', streak: 'flame', class: 'star' };

/** Today's progress. Yesterday's counts for nothing. */
const have = () => { const d = wallet.p?.daily; return d && d.day === today() ? d.have : [0, 0, 0]; };
export const missionsLeft = () => { const h = have(); return missionsOf(today()).filter((q, n) => h[n] < q.need).length; };
/** One mission as a row. `from` lets the bar grow from an earlier value. */
function row(q: Mission, now: number, from = now) {
  const d = el('div', `mission${now >= q.need ? ' done' : ''}`), tx = el('div'), pay = el('div', 'pay');
  pay.append(el('b', '', t('+{n} XP', { n: q.xp })), el('span', 'coin', String(q.coins)));
  tx.append(el('b', '', missionText(q)), bar(now / q.need, from / q.need)); d.append(q.cls === undefined ? badge([ICONS.findIndex((i) => i.id === ICON[q.goal]), now >= q.need ? 4 : 5]) : classIcon(q.cls), tx, el('small', 'of', now >= q.need ? '✓' : `${now}/${q.need}`), pay); return d;
}

const nextSkin = (cls: number, level: number): Item | undefined => ITEMS.filter((q) => q.earn?.cls === cls && q.earn.level > level).sort((a, b) => a.earn!.level - b.earn!.level)[0];
function classRow(cls: number) {
  const xp = wallet.p?.mastery[cls] ?? 0, level = masteryOf(xp), top = level >= MASTERY_MAX, a = masteryFor(level), b = masteryFor(level + 1), d = el('div', `master${top ? ' top' : ''}`), tx = el('div'), next = nextSkin(cls, level), gift = el('div', 'next');
  const head = el('b', '', t(CLASSES[cls].name)); head.append(el('em', '', String(level)));
  tx.append(head, bar(top ? 1 : (xp - a) / (b - a)), el('small', '', top ? t('Mastered') : `${xp - a} / ${b - a}`));
  if (next) { gift.append(pic(thumbs.gun(next.gun, ITEMS.indexOf(next) + 1)), el('small', '', t('Level {n}: {s}', { n: next.earn!.level, s: t(next.name) }))); gift.style.setProperty('--k', '#e9a92c'); } else gift.append(pic(thumbs.gun(CLASSES[cls].w, ITEMS.findIndex((q) => q.earn?.cls === cls && q.earn.level === MASTERY_MAX) + 1)), el('small', '', t('All skins earned')));
  d.append(classIcon(cls), tx, gift); return d;
}
/** The next levels with everything they bring. */
function road() {
  const now = wallet.p ? levelOf(wallet.p.xp) : 1;
  return Array.from({ length: 10 }, (_, k) => {
    const l = now + k, d = el('div', `stop${k ? '' : ' now'}`), gifts = el('div', 'gifts'), title = TITLES.find((q) => q.level === l), icon = ICONS.findIndex((q) => q.level === l && l > 1);
    if (k) { if (l % MILESTONE.every === 0) gifts.append(el('span', 'rare', t('Rare skin'))); if (title) gifts.append(el('span', '', t(title.name))); if (icon >= 0) gifts.append(badge([icon, 0])); if (!gifts.children.length || l % MILESTONE.every) gifts.append(pic(thumbs.box(caseOf(l)))); gifts.append(el('span', 'coin', '100')); } else gifts.append(el('span', '', t('You are here')));
    d.append(el('b', '', String(l)), gifts, el('small', '', k ? t('{n} XP', { n: xpFor(l) - (wallet.p?.xp ?? 0) }) : '')); return d;
  });
}
export function drawProgress() {
  const h = have(), list = missionsOf(today()), left = 24 - new Date().getUTCHours(); $('proggate').hidden = !!wallet.p;
  $('misstime').textContent = t('New ones in {n} h', { n: left }); $('missions').replaceChildren(...list.map((q, n) => row(q, Math.min(q.need, h[n]))));
  $('mastery').replaceChildren(...CLASSES.slice(0, BASIC).map((_, i) => classRow(i))); $('road').replaceChildren(...road());
}

/** What the last match did for missions and classes, for the end of a match. */
export function stepsOf(r: Reward) {
  const box = el('div', 'steps'), list = missionsOf(wallet.p?.daily.day || today());
  (r.missions ?? []).forEach((s, n) => { if (s.to > s.from) box.append(row(list[n], s.to, s.from)); });
  for (const [c, l] of r.mastery ?? []) { const d = el('div', 'mission done'); d.append(classIcon(c), el('b', '', t('{c}: mastery level {n}', { c: t(CLASSES[c].name), n: l }))); box.append(d); }
  for (const id of r.earned ?? []) { const q = itemAt(id); if (!q) continue; const d = el('div', 'mission done gift1'); d.append(pic(thumbs.item(q)), el('b', '', t('New skin: {n}', { n: t(q.name) }))); box.append(d); }
  return box;
}

// --- During a match -------------------------------------------------------------

let live: Played = { ko: 0, goals: 0, mins: 0, won: false, cls: noClasses() }, told: number[] = [], timer = 0;
export function matchStart() { live = { ko: 0, goals: 0, mins: 0, won: false, cls: noClasses() }; told = have().slice(); $('mnote').classList.remove('on'); }
/** Counts what the player just did, or another minute of the match, and shows a note when a mission came closer. */
export function did(what: 'ko' | 'goal' | 'min', cls: number) {
  const as = live.cls![CLASSES[cls].skill] ?? [0, 0, 0]; if (what === 'ko') { live.ko++; as[1]++; } else if (what === 'goal') { live.goals++; as[2]++; } else { live.mins++; as[0]++; }
  if (!wallet.p) return;
  const h = have(); let show: HTMLElement | null = null;
  missionsOf(today()).forEach((q, n) => {
    const now = Math.min(q.need, q.goal === 'streak' ? Math.max(h[n], live.ko) : h[n] + { ko: live.ko, goals: live.goals, win: 0, match: 0, mins: live.mins, class: live.cls![q.cls ?? 0][0] }[q.goal]);
    if (now > (told[n] ?? 0)) { const done = now >= q.need, d = el('div', done ? 'done' : ''); d.append(el('b', '', done ? `✓ ${t('Mission complete')}` : `${now}/${q.need}`), el('span', '', missionText(q)), bar(now / q.need, (told[n] ?? 0) / q.need)); if (!show || done) show = d; if (done) play('coin'); }
    told[n] = Math.max(told[n] ?? 0, now);
  });
  if (show) { const box = $('mnote'); box.replaceChildren(show); box.classList.add('on'); clearTimeout(timer); timer = window.setTimeout(() => box.classList.remove('on'), 2600); }
}

export function setupProgress(th: Thumbs, show: (id: string) => void) {
  thumbs = th; $('progb').onclick = () => { wake(); play('click'); drawProgress(); show('progress'); $('progress').scrollTop = 0; }; $('progx').onclick = () => { play('click'); show('menu'); };
}
export const drawMissionCount = () => { const n = missionsLeft(); $('progn').hidden = !n || !wallet.p; $('progn').textContent = String(n); };
