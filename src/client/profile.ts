// The player's own page, the card that opens for anybody in a match, and the
// celebration when a new level is reached.
import { CASES, levelOf, personOf, xpFor, type Profile, type Reward } from '../sim/items.ts';
import { COLORS, ICONS, TITLES, cleanBadge, nobody, titleOf, type Badge, type Person } from '../sim/people.ts';
import { me as account } from './account.ts';
import * as audio from './audio.ts';
import { badge, badgeOf, titleName } from './avatar.ts';
import { $, el, toast } from './hud.ts';
import { t } from './i18n.ts';
import { saveSettings, settings } from './input.ts';
import { sting } from './music.ts';
import type { Thumbs } from './view.ts';
import { doAct, wallet } from './wallet.ts';

let thumbs: Thumbs, face: () => string;
export const myPerson = (): Person => (wallet.p ? personOf(wallet.p) : { ...nobody(), badge: cleanBadge(settings.badge) });
const pic = (src: string) => { const i = document.createElement('img'); i.src = src; i.alt = ''; i.draggable = false; return i; };
const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0), ratio = (a: number, b: number) => (a / Math.max(1, b)).toFixed(1);

/** The badge, name and level in the menu's corner. */
export function drawMe() {
  const p = wallet.p, who = myPerson(); $('mepic').replaceChildren(badgeOf(who, face(), true)); $('mename').textContent = account.name || settings.name || t('Player');
  $('melv').textContent = p ? `${t('Level {n}', { n: who.level })} · ${t(titleName(who.level))}` : t('Log in for levels');
  const a = xpFor(who.level || 1), b = xpFor((who.level || 1) + 1); $('mebar').parentElement!.hidden = !p; $('mebar').style.width = p ? `${((p.xp - a) / (b - a)) * 100}%` : '0';
  const n = p?.cases.reduce((s, c) => s + c, 0) ?? 0; $('invn').hidden = !n; $('invn').textContent = String(n);
}

interface Medal { name: string; about: string; icon: (typeof ICONS)[number]['id']; need: number; have: (p: Profile) => number }
const MEDALS: Medal[] = [
  { name: 'First win', about: 'Win a match', icon: 'star', need: 1, have: (p) => p.won },
  { name: 'Confetti maker', about: 'Knock out 100 players', icon: 'flame', need: 100, have: (p) => p.ko },
  { name: 'Festival', about: 'Knock out 1000 players', icon: 'rocket', need: 1000, have: (p) => p.ko },
  { name: 'Turn it up', about: 'Plant or unplug 25 Boomboxes', icon: 'boombox', need: 25, have: (p) => p.goals },
  { name: 'One-person band', about: 'Knock out 15 players in one match', icon: 'bolt', need: 15, have: (p) => p.best },
  { name: 'On a roll', about: 'Win 5 matches in a row', icon: 'crown', need: 5, have: (p) => p.bestRow },
  { name: 'Early shift', about: 'Finish 50 matches', icon: 'moon', need: 50, have: (p) => p.played },
  { name: 'Collector', about: 'Own 20 different skins', icon: 'gem', need: 20, have: (p) => Object.keys(p.items).length },
];
const stat = (n: string, name: string) => { const d = el('div', 'num'); d.append(el('b', '', n), el('small', '', t(name))); return d; };
const numbers = (p: Person) => [stat(String(p.played), 'Matches'), stat(`${share(p.won, p.played)}%`, 'Wins'), stat(String(p.ko), 'Knockouts'), stat(ratio(p.ko, p.out), 'KO per loss'), stat(String(p.best), 'Best match')];

export function drawProfile() {
  const p = wallet.p, who = myPerson(), level = who.level || 1, title = titleOf(level);
  $('profgate').hidden = !!p; $('whopic').replaceChildren(badgeOf(who, face(), true)); $('whotitle').textContent = t(titleName(level)); $('whotitle').className = `title t${title}`;
  const a = xpFor(level), b = xpFor(level + 1), next = TITLES[title + 1]; $('whobar').parentElement!.hidden = $('whoxp').hidden = !p; $('whobar').style.width = p ? `${((p.xp - a) / (b - a)) * 100}%` : '0';
  if (p) $('whoxp').textContent = `${p.xp - a} / ${b - a} · ${next ? t('Next title at level {n}', { n: next.level }) : t('Highest title')}`;
  const pick = async (q: Badge) => { audio.wake(); audio.play('click'); if (p) { const r = await doAct({ a: 'badge', badge: q }); if (r.error) toast(t(r.error)); } else { settings.badge = q; saveSettings(); drawMe(); } drawProfile(); };
  $('icons').replaceChildren(...ICONS.map((q, i) => {
    const b = el('button', who.badge[0] === i ? 'on' : ''), locked = q.level > level; b.append(badge([i, who.badge[1]], face())); if (locked) { b.classList.add('lock'); b.append(el('small', '', String(q.level))); }
    b.setAttribute('aria-label', locked ? t('Opens at level {n}', { n: q.level }) : `${t('Badge')} ${i + 1}`); b.setAttribute('aria-pressed', String(who.badge[0] === i)); b.onclick = () => (locked ? toast(t('Opens at level {n}', { n: q.level })) : void pick([i, who.badge[1]])); return b;
  }));
  $('colors').replaceChildren(...COLORS.map((c, i) => { const b = el('button', who.badge[1] === i ? 'on' : ''); b.style.background = c; b.setAttribute('aria-label', `${t('Colour')} ${i + 1}`); b.setAttribute('aria-pressed', String(who.badge[1] === i)); b.onclick = () => void pick([who.badge[0], i]); return b; }));
  $('stats').hidden = !p; if (p) $('stats').replaceChildren(...numbers(who), stat(String(p.goals), 'Boomboxes'), stat(String(p.row), 'Wins in a row'));
  $('recentbox').hidden = !p?.recent.length; if (p) $('recent').replaceChildren(...p.recent.map(([won, ko, out]) => { const d = el('div', won ? 'win' : ''); d.append(el('b', '', t(won ? 'Win' : 'Loss')), el('small', '', `${ko} / ${out}`)); return d; }));
  $('medals').replaceChildren(...MEDALS.map((m) => {
    const have = p ? Math.min(m.need, m.have(p)) : 0, d = el('div', have >= m.need ? 'medal got' : 'medal'), tx = el('div'), bar = el('div', 'xpbar'), fill = el('i'); fill.style.width = `${(have / m.need) * 100}%`; bar.append(fill);
    tx.append(el('b', '', t(m.name)), el('small', '', t(m.about)), bar); d.append(badge([ICONS.findIndex((q) => q.id === m.icon), have >= m.need ? 2 : 7]), tx, el('small', 'of', `${have}/${m.need}`)); return d;
  }));
}

/** Somebody's card on top of the scoreboard. */
export function openCard(who: Person, name: string, picture: string, bot: boolean) {
  const box = $('detail'), level = who.level || 1, close = el('button', 'big', t('Close')), nums = el('div', 'nums'); close.onclick = () => { box.hidden = true; };
  box.style.setProperty('--k', COLORS[who.badge[1]]); nums.append(...numbers(who));
  const line = el('p', 'kind'); line.append(el('span', `title t${titleOf(level)}`, t(titleName(level))), ` ${who.level ? t('Level {n}', { n: who.level }) : t('Guest')}`); if (bot) line.append(el('span', 'botmark', t('Bot')));
  const kids: HTMLElement[] = [badgeOf(who, picture, true), el('h2', '', name), line]; if (who.level) kids.push(nums); $('detailbox').replaceChildren(...kids, close); box.hidden = false;
}

// --- A new level ----------------------------------------------------------------

let timer = 0, count = 0;
export function hideLevelUp() { clearTimeout(timer); clearInterval(count); $('levelup').hidden = true; }
/** Fills the screen for a moment: rays, confetti, the new badge frame and what came with it. */
export function levelUp(r: Reward, after = 1700) {
  hideLevelUp(); const from = levelOf(r.from); if (r.level <= from) return;
  timer = window.setTimeout(() => {
    const who = myPerson(), was = titleOf(from), now = titleOf(r.level), n = $('lvn'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, box = $('levelup');
    $('lvpic').replaceChildren(badge(who.badge, face(), now)); $('lvtitle').textContent = now > was ? t('New title: {n}', { n: t(TITLES[now].name) }) : t(TITLES[now].name); $('lvtitle').className = `title t${now}`;
    const gift = (img: HTMLElement, text: string) => { const d = el('div', 'gift'); d.append(img, el('small', '', text)); return d; }, coin = el('span', 'bigcoin');
    $('lvgifts').replaceChildren(...r.bonus.map((c) => gift(pic(thumbs.box(c)), t(CASES[c].name))), gift(coin, t('{n} coins', { n: 100 * r.bonus.length })), ...ICONS.flatMap((q, i) => (q.level > from && q.level <= r.level ? [gift(badge([i, who.badge[1]]), t('New badge'))] : [])));
    [...$('lvgifts').children].forEach((d, i) => { (d as HTMLElement).style.animationDelay = `${1 + i * 0.16}s`; });
    const tint = ['#f6c945', '#e8553a', '#1b8a84', '#f28aa5', '#ffffff', '#7ed957', '#8fd8ff'];
    // Two bursts from the badge, then paper falling from above.
    $('lvbits').replaceChildren(...(calm ? [] : Array.from({ length: 110 }, (_, i) => { const e = el('i', i < 60 ? 'bit' : 'fall'), a = Math.random() * 6.28, d = 130 + Math.random() * 330; e.style.cssText = i < 60 ? `--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 80}px;--r:${Math.random() * 900}deg;animation-delay:${i < 30 ? 0.42 : 1.5}s;background:${tint[i % 7]}` : `left:${Math.random() * 100}%;--r:${Math.random() * 900 - 450}deg;--x:${Math.random() * 120 - 60}px;animation-delay:${0.6 + Math.random() * 3.2}s;background:${tint[i % 7]}`; return e; })));
    n.textContent = String(from); box.hidden = false; let k = from; clearInterval(count); timer = window.setTimeout(() => { n.textContent = String(k = Math.min(r.level, k + 1)); n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit'); if (k < r.level) count = window.setInterval(() => { n.textContent = String(++k); if (k >= r.level) clearInterval(count); }, 180); }, calm ? 0 : 420);
    sting('levelup'); navigator.vibrate?.([40, 60, 90]); $('lvgo').focus({ preventScroll: true });
  }, after);
}

export function setupProfile(th: Thumbs, myFace: () => string, show: (id: string) => void) {
  thumbs = th; face = myFace; $('me').onclick = () => { audio.wake(); audio.play('click'); drawProfile(); show('profile'); $('profile').scrollTop = 0; }; $('profx').onclick = () => { drawMe(); show('menu'); };
  $('lvgo').onclick = () => { audio.play('click'); hideLevelUp(); };
}
