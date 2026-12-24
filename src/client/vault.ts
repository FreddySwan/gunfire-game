// Inventory, shop, opening cases and the reward after a match.
import { CASES, CASE_PRICE, RANKS, caseItems, drawFrom, itemAt, levelOf, sellPrice, shopOf, slotOf, xpFor, type Item, type Profile, type Reward } from '../sim/items.ts';
import { WEAPONS } from '../sim/config.ts';
import * as audio from './audio.ts';
import { $, el, toast } from './hud.ts';
import { t } from './i18n.ts';
import { stepsOf } from './progress.ts';
import { levelUp } from './profile.ts';
import type { Preview } from './preview.ts';
import type { Thumbs } from './view.ts';
import { doAct, wallet } from './wallet.ts';

let thumbs: Thumbs, preview: Preview, show: (id: string) => void, tab: 'gun' | 'wear' | 'case' = 'gun', back = 'inventory', spinning = 0;
const KINDS: Record<string, string> = { hat: 'Headgear', face: 'Face', suit: 'Suit' };
const what = (q: Item) => (q.kind === 'gun' ? t(WEAPONS[q.gun].name) : t(KINDS[q.kind]));
const pic = (src: string) => { const i = document.createElement('img'); i.src = src; i.alt = ''; i.draggable = false; return i; };
const btn = (text: string, cls: string, on: () => void) => { const b = el('button', cls, text) as HTMLButtonElement; b.onclick = () => { audio.wake(); audio.play('click'); on(); }; return b; };
const price = (n: number) => { const s = el('span', 'coin', String(n)); return s; };
const wearing = (q: Item) => wallet.p?.gear[slotOf(q)] === q.id;

function tile(q: Item, on: (() => void) | null, extra: Node[] = []) {
  const b = el(on ? 'button' : 'div', 'tile'); b.style.setProperty('--k', RANKS[q.rank].color); b.append(pic(thumbs.item(q)), el('b', '', t(q.name)), el('small', '', what(q)), ...extra);
  if (on) b.onclick = () => { audio.wake(); audio.play('click'); on(); }; return b;
}
const caseTile = (c: number, note: Node, on: () => void) => { const b = el('button', 'tile box'); b.append(pic(thumbs.box(c)), el('b', '', t(CASES[c].name)), note); b.onclick = () => { audio.wake(); audio.play('click'); on(); }; return b; };

/** Coins, wherever they are shown. */
export function drawWallet() { for (const e of document.querySelectorAll('.coins')) e.textContent = wallet.p ? String(wallet.p.coins) : ''; }

export function inventory() {
  back = 'inventory'; const p = wallet.p, g = $('invgrid'); show('inventory');
  for (const b of $('invtabs').querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === tab); b.setAttribute('aria-pressed', String(b.dataset.v === tab)); b.onclick = () => { audio.play('click'); tab = b.dataset.v as typeof tab; inventory(); }; }
  $('invgate').hidden = !!p; if (!p) { g.replaceChildren(); return; }
  if (tab === 'case') { g.replaceChildren(...CASES.map((_, c) => caseTile(c, el('small', '', t('You have {n}', { n: p.cases[c] })), () => openCase(c)))); return; }
  const mine = Object.keys(p.items).map((id) => itemAt(id)!).filter((q) => (q.kind === 'gun') === (tab === 'gun')).sort((a, b) => +wearing(b) - +wearing(a) || b.rank - a.rank || a.gun - b.gun);
  g.replaceChildren(...mine.map((q) => { const extra: Node[] = []; if (p.items[q.id] > 1) extra.push(el('i', 'count', `×${p.items[q.id]}`)); if (wearing(q)) extra.push(el('i', 'worn', '✓')); return tile(q, () => detail(q), extra); }));
  if (!mine.length) g.append(el('p', 'empty', t('Nothing here yet. Finish matches, open cases or visit the shop.')));
}

export function shop() {
  back = 'shop'; show('shop'); const p = wallet.p; $('shopgate').hidden = !!p;
  $('shopcases').replaceChildren(...CASES.map((_, c) => caseTile(c, price(CASE_PRICE), () => openCase(c))));
  $('shopskins').replaceChildren(...shopOf(wallet.day).map((q) => tile(q, () => detail(q), [price(RANKS[q.rank].price)])));
  const left = Math.max(0, (wallet.day + 1) * 86_400_000 - Date.now()) / 3_600_000; $('shoptime').textContent = t('New skins in {h} h', { h: Math.max(1, Math.ceil(left)) });
}
const again = () => (back === 'shop' ? shop() : inventory());

async function tap(m: Parameters<typeof doAct>[0], ok = '') { const r = await doAct(m); if (r.error) { audio.play('empty'); toast(t(r.error)); } else if (ok) toast(t(ok)); return r; }

/** One item up close, to turn around, with everything that can be done to it. `only` leaves out the buttons for that. */
function detail(q: Item, only = false) {
  const box = $('detail'), p = wallet.p, n = p?.items[q.id] ?? 0, row = el('div', 'row'), close = () => { box.hidden = true; if (!only) again(); };
  box.style.setProperty('--k', RANKS[q.rank].color);
  if (only) { /* Nothing to buy or wear here: the item is just one that a case may give. */ } else if (back === 'shop') {
    const b = btn(t('Buy for {n}', { n: RANKS[q.rank].price }), 'big', async () => { b.disabled = true; const r = await tap({ a: 'buy', id: q.id }); if (r.error) { b.disabled = false; return; } audio.play('crate'); toast(t('{n} is yours', { n: t(q.name) })); back = 'inventory'; tab = q.kind === 'gun' ? 'gun' : 'wear'; inventory(); detail(q); });
    b.disabled = !p || p.coins < RANKS[q.rank].price; row.append(b);
  } else {
    row.append(btn(t(wearing(q) ? 'Take off' : 'Equip'), 'big', async () => { await tap({ a: wearing(q) ? 'off' : 'wear', id: q.id }); close(); }));
    // Selling cannot be undone, so it takes a second tap.
    let sure = false; if (!q.earn) { const s = btn(t('Sell for {n}', { n: sellPrice(q) }), '', async () => { if (!sure) { sure = true; s.textContent = t('Really sell?'); return; } await tap({ a: 'sell', id: q.id }); if (wallet.p?.items[q.id]) { again(); detail(q); } else close(); }); row.append(s); }
  }
  row.append(btn(t('Close'), only ? 'big' : 'link', close));
  // Clothes look different on the two sides, because jackets keep the colour of the side.
  const sides = el('span', 'seg'); if (q.kind !== 'gun') ['Raider', 'Warden'].forEach((name, k) => { const b = btn(t(name), '', () => { preview.swap(k as 0 | 1); mark(); }); sides.append(b); });
  const mark = () => [...sides.children].forEach((b, k) => { b.classList.toggle('on', k === preview.role); b.setAttribute('aria-pressed', String(k === preview.role)); });
  $('turnhint').textContent = t(matchMedia('(pointer: coarse)').matches ? 'Drag to turn, pinch to come closer' : 'Drag to turn, scroll to come closer');
  $('detailbox').replaceChildren(el('span', 'rank', t(RANKS[q.rank].name)), el('h2', '', t(q.name)), el('p', '', q.earn ? `${what(q)} · ${t('Earned with mastery')}` : n ? `${what(q)} · ${t('You have {n}', { n })}` : what(q)), ...(sides.children.length ? [sides] : []), row);
  box.hidden = false; preview.open(q); mark();
}

// --- Cases --------------------------------------------------------------------

export function openCase(c: number) {
  show('casev'); const p = wallet.p; $('reelbox').hidden = true; $('won').hidden = true; $('caseinfo').hidden = false;
  $('casename').textContent = t(CASES[c].name); $<HTMLImageElement>('casepic').src = thumbs.box(c); $('casepic').className = '';
  const have = p?.cases[c] ?? 0; $('casehave').textContent = t('You have {n}', { n: have });
  $('odds').replaceChildren(...RANKS.map((r) => { const s = el('span', '', `${t(r.name)} ${r.odds}%`); s.style.setProperty('--k', r.color); return s; }));
  $('casegrid').replaceChildren(...caseItems(c).sort((a, b) => a.rank - b.rank).map((q) => tile(q, () => detail(q, true))));
  const go = have > 0 ? btn(t('Open case'), 'big', () => void spin(c)) : btn(t('Buy for {n}', { n: CASE_PRICE }), 'big', async () => { go.disabled = true; const r = await tap({ a: 'case', c }); if (!r.error) audio.play('ammo'); openCase(c); });
  go.disabled = !p || (have < 1 && p.coins < CASE_PRICE); $('casebtns').replaceChildren(go, btn(t('Back'), '', again)); $('casev').scrollTop = 0;
}

const TILES = 58, STOP = 51;
/** The strip races past and slows down on the item that was already drawn. */
async function spin(c: number) {
  const me = ++spinning, buttons = $('casebtns').querySelectorAll('button'); buttons.forEach((b) => (b.disabled = true));
  const r = await tap({ a: 'open', c }); if (me !== spinning) return;
  if (!r.got) { openCase(c); return; }
  const won = itemAt(r.got)!, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $('casepic').className = 'burst'; audio.play('crate'); await new Promise((ok) => setTimeout(ok, calm ? 50 : 520));
  $('caseinfo').hidden = true; $('reelbox').hidden = false; $('casebtns').replaceChildren();
  const strip = $('reel');
  strip.replaceChildren(...Array.from({ length: TILES }, (_, i) => {
    const q = i === STOP ? won : drawFrom(c, Math.random);
    if (q.rank < 4) return tile(q, null);
    // Legendary items stay a surprise until the strip has stopped.
    const s = el('div', 'tile star'); s.style.setProperty('--k', RANKS[4].color); s.append(el('u', '', '★'), el('b', '', t('Legendary')), el('small', '', '?')); return s;
  }));
  const step = (strip.children[1] as HTMLElement).offsetLeft - (strip.children[0] as HTMLElement).offsetLeft, half = (strip.children[0] as HTMLElement).offsetWidth / 2, view = $('reelwin').clientWidth / 2;
  const end = STOP * step + half - view, stop = end + (Math.random() - 0.5) * step * 0.78, first = 2 * step, secs = calm ? 0.5 : 6.4; let skip = false, lastTile = -1, lastTick = 0;
  $('reelbox').onclick = () => { skip = true; };
  await new Promise<void>((ok) => {
    let t0 = 0;
    const move = (now: number) => {
      if (me !== spinning) { ok(); return; }
      t0 ||= now; const k = skip ? 1 : Math.min(1, (now - t0) / 1000 / secs), x = first + (stop - first) * (1 - (1 - k) ** 4.2);
      strip.style.transform = `translate3d(${-x}px,0,0)`;
      const at = Math.floor((x + view) / step); if (at !== lastTile) { lastTile = at; if (now - lastTick > 38) { lastTick = now; audio.play('reel'); } }
      if (k < 1) requestAnimationFrame(move); else ok();
    };
    requestAnimationFrame(move);
  });
  if (me !== spinning) return;
  strip.style.transition = 'transform .35s ease-out'; strip.style.transform = `translate3d(${-end}px,0,0)`; await new Promise((ok) => setTimeout(ok, calm ? 0 : 650)); strip.style.transition = '';
  if (me !== spinning) return;
  $('reelbox').hidden = true; reveal(won, c);
}

function reveal(q: Item, c: number) {
  const box = $('won'), fresh = (wallet.p?.items[q.id] ?? 1) < 2; box.hidden = false; box.style.setProperty('--k', RANKS[q.rank].color); box.dataset.rank = String(q.rank);
  audio.play(q.rank >= 4 ? 'win' : q.rank >= 3 ? 'lucky' : 'crate'); if (q.rank >= 3) navigator.vibrate?.(60);
  const bits = Array.from({ length: 10 + q.rank * 9 }, (_, i) => { const s = el('i', 'bit'), a = Math.random() * 6.28, d = 90 + Math.random() * 190; s.style.cssText = `--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 40}px;--r:${Math.random() * 720}deg;background:${i % 3 ? RANKS[q.rank].color : '#fff'}`; return s; });
  box.replaceChildren(el('div', 'rays'), ...bits, pic(thumbs.item(q)), el('span', 'rank', t(RANKS[q.rank].name)), el('h2', '', t(q.name)), el('p', '', `${what(q)}${fresh ? ` · ${t('New!')}` : ''}`));
  const more = wallet.p?.cases[c] ?? 0;
  $('casebtns').replaceChildren(btn(t('Equip'), 'big', async () => { await tap({ a: 'wear', id: q.id }, 'Equipped'); tab = q.kind === 'gun' ? 'gun' : 'wear'; inventory(); }), ...(more ? [btn(t('Open another ({n})', { n: more }), '', () => openCase(c))] : []), btn(t('Done'), '', again));
}

// --- After a match ----------------------------------------------------------------

export function showReward(r: Reward | null, p: Profile | null, note = '') {
  const box = $('reward'); box.hidden = false; if (note) { box.replaceChildren(el('p', '', t(note))); return; }
  if (!r || !p) { box.replaceChildren(el('p', '', t(wallet.p ? 'No reward this time: you have to play to earn it.' : 'Log in to earn levels, coins and skins for your matches.'))); return; }
  const l0 = levelOf(r.from), bar = el('div', 'xpbar'), fill = el('i'), a = xpFor(r.level), b = xpFor(r.level + 1); bar.append(fill);
  fill.style.width = `${r.level > l0 ? 0 : ((r.from - a) / (b - a)) * 100}%`; setTimeout(() => { fill.style.width = `${((p.xp - a) / (b - a)) * 100}%`; }, 400);
  const left = el('div'), top = el('div', 'gain'), coins = price(r.coins); coins.prepend('+'); top.append(el('b', '', t('Level {n}', { n: r.level })), el('span', '', t('+{n} XP', { n: r.xp })), coins); left.append(top, bar);
  levelUp(r); if (r.level > l0) left.append(el('p', 'up', t('New level! You also get a case and 100 coins.')));
  box.replaceChildren(left);
  const steps = stepsOf(r);
  if (r.item) { const d = tile(itemAt(r.item)!, null); d.classList.add('drop'); box.append(d); } else if (r.case !== undefined) { const d = el('div', 'tile box drop'); d.append(pic(thumbs.box(r.case)), el('b', '', t(CASES[r.case].name)), el('small', '', t('Dropped'))); box.append(d); } else box.append(el('p', 'nodrop', t('No drop this time')));
  box.append(steps);
}

export function setupVault(th: Thumbs, pre: Preview, showScreen: (id: string) => void) {
  thumbs = th; preview = pre; show = (id) => { $('detail').hidden = true; spinning++; showScreen(id); };
  $('inv').onclick = () => { audio.wake(); inventory(); }; $('shopb').onclick = () => { audio.wake(); shop(); };
  for (const id of ['invx', 'shopx']) $(id).onclick = () => show('menu');
  $('detail').onclick = (e) => { if (e.target === $('detail')) $('detail').hidden = true; };
}
