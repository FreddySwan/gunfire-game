// Everything drawn with HTML on top of the 3D view.
import { classIcon, classRow } from './classes.ts';
import { SQUAD_SIZE, ENGINEER, SKILLS, BY_NADE, BY_SENTRY, CLASSES, DRAW_TIME, LOOT_TEXT, NADES, OFFERS, PERKS, RAIDER, TWISTS, WEAPONS, type Card } from '../sim/config.ts';
import { CELL, MAPS, type GameMap } from '../sim/map.ts';
import { t } from './i18n.ts';
import type { Thumbs } from './view.ts';
import { badgeOf, titleName } from './avatar.ts';
import { nobody, type Person } from '../sim/people.ts';
import { FLAG, type LobbyPlayer, type Snap } from '../sim/protocol.ts';
import { play } from './audio.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const last = new Map<string, string>();
/** Writes only when the value changed, to avoid layout work every frame. */
const set = (id: string, v: string) => { if (last.get(id) !== v) { last.set(id, v); $(id).textContent = v; } };
const width = (id: string, v: number) => { const k = `${id}%`, q = String(v); if (last.get(k) !== q) { last.set(k, q); $(id).style.width = `${q}%`; } };
/** Full width of the shot cone in degrees. */
const cone = (r: number) => +((r * 2 * 180) / Math.PI).toFixed(1);
export const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const picture = (src: string, cls = '') => { const i = document.createElement('img'); i.src = src; i.alt = ''; i.className = cls; i.draggable = false; return i; };
export const roleName = (r: number) => t(r === RAIDER ? 'Raiders' : 'Wardens');
/** The weapon a tap on the switch button takes out: the next one that can be used. */
export const nextSlot = (me: Snap['me']) => [1, 2].map((k) => (me.slot + k) % 3).find((k) => me.slots[k][1] < 0 || me.slots[k][1] + me.slots[k][2] > 0) ?? me.slot;
const gunName = (w: number, gold: boolean) => (gold ? t('Golden {w}', { w: t(WEAPONS[w].name) }) : t(WEAPONS[w].name));

/** Length of the reload ring, radius 18 in its own units. */
const RING = 2 * Math.PI * 18;
let toastT = 0;
/** Seconds the twist wheel spins before it stops. */
const SPIN = 1.4;
export function toast(s: string) { const box = $('toast'); box.textContent = s; box.classList.add('on'); clearTimeout(toastT); toastT = window.setTimeout(() => box.classList.remove('on'), 2400); }

/** A map from above, big enough to follow a player around on. */
export function drawMap(g2: HTMLCanvasElement, m: GameMap, letters = true) {
  const g = g2.getContext('2d')!, s = 5.5, W = m.w, H = m.h; g2.width = W * s * 2; g2.height = H * s * 2; g.setTransform(2, 0, 0, 2, 0, 0);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, h = m.heights[c]; if (h === 4) continue; g.fillStyle = !m.open(c) ? '#7b8068' : m.floor[c] ? (m.floor[c] > 1 ? '#ded6bb' : '#a89a74') : m.ground[c] === 1 ? '#9bdcf2' : m.ground[c] === 2 ? '#e9a92c' : '#c3b892'; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
  g.fillStyle = '#6b5f45'; for (const f of m.fences) g.fillRect(f.x * s - (f.side === 'w' ? 0.5 : 0), f.y * s - (f.side === 'n' ? 0.5 : 0), f.side === 'n' ? s : 1, f.side === 'n' ? 1 : s);
  if (!letters) return; g.font = "400 24px 'Russo One'"; g.textAlign = 'center'; g.fillStyle = '#1b1e1f';
  for (const q of m.sites) g.fillText(q.name, ((q.x0 + q.x1) / 2 / CELL) * s, ((q.z0 + q.z1) / 2 / CELL) * s + 9);
}
const HEAD = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/></svg>';

/** Name of a weapon, a grenade or the sentry gun, by the number in a knockout. */
const causeName = (w: number) => (w === BY_SENTRY ? SKILLS[ENGINEER].name : w >= BY_NADE ? NADES[w - BY_NADE]?.name : WEAPONS[w]?.name) ?? '';

export class Hud {
  names: string[] = []; you = 0; people: Person[] = []; faces: string[] = []; thumbs!: Thumbs;
  /** Skin somebody wears on a weapon, as Gun takes it. */
  skinOf: (w: number) => number = () => 0;
  private drawKey = ''; private wheelT = 0; private mapT = 1; private spin = 0; private bannerT = 0; private grid: HTMLCanvasElement; private hurtV = 0; private level: GameMap = MAPS[0]; private want = -1; private lastSec = -1;
  onCard = (_: number) => {}; onBuy = (_: number) => {};
  private wantBuy = -2;

  constructor() { this.grid = document.createElement('canvas'); this.setMap(MAPS[0]); }
  setMap(m: GameMap) {
    this.level = m;
    drawMap(this.grid, m);
  }
  /** Everybody's name, badge and level for this match. `faces` are pictures of the figures. */
  humans: boolean[] = [];
  cast(names: string[], people: Person[], faces: string[], humans: boolean[]) { this.names = names; this.people = people; this.faces = faces; this.humans = humans; this.teamKey = ''; }
  private teamKey = '';
  badge(i: number, level = false) { return badgeOf(this.people[i] ?? nobody(), this.faces[i], level); }
  /** Name, title and level of somebody, as shown next to their badge. */
  private who(i: number) { const p = this.people[i] ?? nobody(), d = el('div', 'whois'); d.append(el('b', '', this.names[i] ?? ''), el('small', '', p.level ? `${t('Level {n}', { n: p.level })} · ${t(titleName(p.level))}` : t('Guest'))); return d; }

  frame(s: Snap, dt: number, yaw: number, pos: { x: number; z: number }, mine: number) {
    const squad = mine < SQUAD_SIZE ? 0 : 1, me = s.f[mine], alive = (me[8] & FLAG.alive) !== 0;
    for (const q of [0, 1]) {
      set(`sc${q}`, String(s.sc[q]));
      const cls = `sc s${q}${s.roles[q] ? ' ward' : ''}${q === squad ? ' mine' : ''}`, box = $(`sc${q}`).parentElement!; if (box.className !== cls) box.className = cls;
    }
    this.teams(s, squad);
    const hot = s.b.s === 'planted' && s.ph === 'live', left = Math.max(0, Math.ceil(hot ? s.b.t : s.pt));
    set('time', s.ph === 'live' || s.ph === 'draw' ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '-'); $('clock').classList.toggle('hot', hot); $('clock').classList.toggle('late', !hot && s.ph === 'live' && left <= 15);
    set('roundn', t('Round {n}', { n: s.r }));
    set('twist', s.ph !== 'draw' && s.tw ? t(TWISTS[s.tw].name) : '');

    const hp = Math.max(0, me[6]); set('hpn', String(hp)); width('hp', hp); width('ar', Math.min(100, me[7])); set('arn', String(me[7])); $('arbox').hidden = me[7] <= 0; $('life').classList.toggle('low', hp < 35);
    // A pale bar follows the real one, so a loss can be seen.
    this.lagHp = hp >= this.lagHp ? hp : Math.max(hp, this.lagHp - dt * 55); width('hplag', Math.round(this.lagHp));
    const perk = alive && s.ph !== 'draw' ? `${me[8] & FLAG.slow ? t('Soaked!') : ''}|${t(PERKS[s.me.perk].name)}|${t('{p}% crit', { p: Math.round(s.me.luck * 100) })}` : '';
    if (last.get('perk') !== perk) { last.set('perk', perk); $('perk').replaceChildren(...perk.split('|').map((q, i) => el('span', i ? '' : 'wet', q)).filter((e) => e.textContent)); $('perk').prepend(classIcon(s.me.cls)); }
    set('pts', String(s.me.pts));
    set('gname', gunName(me[9], (me[8] & FLAG.gold) !== 0)); this.weapon(s, me); $('gun').classList.toggle('gold', (me[8] & FLAG.gold) !== 0);
    const melee = s.me.slots[s.me.slot][1] < 0, next = s.me.slots[nextSlot(s.me)][0], none = s.me.slots[0][1] + s.me.slots[0][2] <= 0; set('ammo', melee ? '∞' : String(s.me.ammo)); set('spare', melee ? '' : `/ ${s.me.spare}`);
    if (last.get('swap') !== String(next)) { last.set('swap', String(next)); $<HTMLImageElement>('swappic').src = this.thumbs.gun(next); }
    $('gun').classList.toggle('low', !melee && s.me.ammo <= s.me.mag * 0.25); $('gun').classList.toggle('out', !melee && s.me.spare <= 0); this.nades(s.me.nades); const bl = (s.ph === 'draw' ? 0 : Math.min(1, s.me.blind / 0.8)).toFixed(2); if (last.get('blind') !== bl) { last.set('blind', bl); $('blind').style.opacity = bl; }
    const raider = s.roles[squad] === RAIDER;
    $('b-use').classList.toggle('show', s.me.can !== '' || s.me.use > 0); set('b-use', t(raider ? 'Plant' : 'Disarm'));
    $('prog').style.display = s.me.use > 0 ? 'block' : 'none'; ($('prog').firstElementChild as HTMLElement).style.width = `${s.me.use * 100}%`; $('prog').lastElementChild!.textContent = t(raider ? 'Planting' : 'Disarming');

    let goal = ''; const carry = s.ph === 'live' && alive && raider && s.b.s === 'held' && s.b.by === mine, key = document.body.classList.contains('touch') ? '' : ' (E)';
    if (s.ph === 'live' && alive) {
      const site = this.level.sites[s.b.site]?.name ?? '';
      if (raider) goal = s.b.s === 'planted' ? t('Guard the beacon at {s}', { s: site }) : s.b.by === mine ? s.me.can ? t('Hold Plant for {n} seconds', { n: PERKS[s.me.perk].id === 'hands' ? 1.5 : 3 }) + key : t('You have the beacon. Take it to A or B') : s.b.s === 'dropped' ? t('Pick up the beacon') : t('{n} has the beacon. Help them reach A or B', { n: this.names[s.b.by] ?? '' });
      else goal = s.b.s === 'planted' ? (s.me.can ? t('Hold Disarm') + key : t('Disarm the beacon at {s}', { s: site })) : t('Defend sites A and B');
    }
    if (alive && s.ph === 'live' && none && s.me.can === '' && !carry) goal = t('No ammo! Find a green box');
    const box = $('goal'), line = box.lastElementChild!; if (line.textContent !== goal) line.textContent = goal;
    box.classList.toggle('carry', carry || (s.me.can !== '' && alive)); box.classList.toggle('act', s.me.can !== '' && s.me.use <= 0);
    this.hurtV = Math.max(0, this.hurtV - dt * 2.2); { const low = alive && s.ph === 'live' && hp < 35 ? 0.32 + 0.14 * Math.sin((this.beat += dt * 6)) : 0, v = Math.max(this.hurtV, low).toFixed(2); if (last.get('hurt') !== v) { last.set('hurt', v); $('hurt').style.opacity = v; } }
    this.turnHits(s, yaw, pos, dt);
    document.body.classList.toggle('said', this.bannerT > 0);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').textContent = '';
    // Twenty times a second is plenty for a map this small.
    if ((this.mapT += dt) > 0.05) { this.mapT = 0; this.map(s, yaw, pos, mine, squad); } this.draw(s, dt);
  }

  private lagHp = 100; private beat = 0;
  /** The badges of each squad. Own squad also shows its health. */
  private teams(s: Snap, squad: number) {
    const key = `${this.you}${s.roles}`; if (this.teamKey !== key) { this.teamKey = key; last.delete('t0'); last.delete('t1'); for (const q of [0, 1]) $(`team${q}`).replaceChildren(...Array.from({ length: SQUAD_SIZE }, (_, k) => { const i = q * SQUAD_SIZE + k, d = el('div', `mate${i === this.you ? ' me' : ''}`); d.append(this.badge(i)); if (q === squad) { const bar = el('i'); bar.append(el('u')); d.append(bar); } return d; })); }
    for (const q of [0, 1]) {
      const rows = s.f.slice(q * SQUAD_SIZE, (q + 1) * SQUAD_SIZE), now = rows.map((f) => `${f[8] & FLAG.alive ? 1 : 0}${q === squad ? Math.ceil(f[6] / 5) : ''}${f[8] & FLAG.carrier && s.roles[q] === RAIDER && q === squad ? 'c' : ''}`).join(); if (last.get(`t${q}`) === now) continue; last.set(`t${q}`, now);
      [...$(`team${q}`).children].forEach((d, k) => { const f = rows[k]; d.classList.toggle('x', !(f[8] & FLAG.alive)); d.classList.toggle('box', q === squad && (f[8] & FLAG.carrier) !== 0); const u = d.querySelector('u'); if (u) { u.style.width = `${f[6]}%`; u.classList.toggle('low', f[6] < 35); } });
    }
  }
  /** The weapon in hand: its picture, and one mark per round in the magazine. */
  private weapon(s: Snap, me: number[]) {
    const gold = (me[8] & FLAG.gold) !== 0, src = this.thumbs.gun(me[9], gold ? -1 : this.skinOf(me[9])); if (last.get('gpic') !== src) { last.set('gpic', src); $<HTMLImageElement>('gpic').src = src; }
    const k = `${s.me.ammo}/${s.me.mag}`; if (last.get('mag') !== k) { last.set('mag', k); const m = $('mag'); m.style.setProperty('--n', String(Math.min(40, s.me.mag))); (m.firstElementChild as HTMLElement).style.width = `${(s.me.ammo / Math.max(1, s.me.mag)) * 100}%`; }
    this.loadout(s.me.slots.map(([w, ammo]) => ({ w, ammo })), s.me.slot);
  }
  onSlot = (_: number) => {};
  /** Main weapon, pistol and melee weapon. `ammo` is -1 for a weapon that needs none. */
  loadout(slots: { w: number; ammo: number }[], active: number) {
    const box = $('slots'), key = slots.map((q) => q.w).join();
    if (last.get('slots') !== key) { last.set('slots', key); box.replaceChildren(...slots.map((q, i) => { const b = el('button'); b.setAttribute('aria-label', t(WEAPONS[q.w].name)); b.append(el('small', '', String(i + 1)), picture(this.thumbs.gun(q.w, this.skinOf(q.w))), el('em')); b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onSlot(i); }); return b; })); }
    slots.forEach((q, i) => { const b = box.children[i], text = q.ammo < 0 ? '∞' : String(q.ammo), cls = `${i === active ? 'pick' : ''}${q.ammo ? '' : ' none'}`; if (b.className !== cls) b.className = cls; if (b.lastElementChild!.textContent !== text) b.lastElementChild!.textContent = text; });
  }

  private hits: { x: number; z: number; t: number; e: HTMLElement }[] = [];
  /** Remembers where a hit came from. An arc around the crosshair points there for a moment. */
  from(x: number, z: number, d = 20, soaked = false) { let h = this.hits.find((q) => Math.hypot(q.x - x, q.z - z) < 2); if (!h) { h = { x, z, t: 0, e: el('i') }; this.hits.push(h); $('dirs').append(h.e); } h.e.className = soaked ? 'arm' : ''; h.e.style.setProperty('--w', `${Math.min(38, 12 + d * 0.45).toFixed(0)}deg`); Object.assign(h, { x, z, t: 0.9 + Math.min(0.9, d / 50) }); }
  private turnHits(_: Snap, yaw: number, pos: { x: number; z: number }, dt: number) {
    for (const h of this.hits) { h.t -= dt; const a = yaw - Math.atan2(-(h.x - pos.x), -(h.z - pos.z)); h.e.style.transform = `rotate(${a.toFixed(3)}rad)`; h.e.style.opacity = String(Math.max(0, Math.min(1, h.t * 1.6))); if (h.t <= 0) h.e.remove(); }
    this.hits = this.hits.filter((h) => h.t > 0);
  }

  private byT = 0;
  /** Picture of a weapon, a grenade or the sentry gun, by the number in a knockout. */
  private cause(w: number) { return w === BY_SENTRY ? this.thumbs.sentry() : w >= BY_NADE ? this.thumbs.nade(w - BY_NADE) : this.thumbs.gun(w); }
  /** Who knocked the player out, with what, and how much health they had left. -1 hides it. */
  outBy(i: number, w = 0, hp = 0) {
    const box = $('koby'); clearTimeout(this.byT); box.hidden = i < 0; if (i < 0) return; const right = el('div', 'with'); right.append(picture(this.cause(w)), el('small', '', `${t(causeName(w))} · ${t('{n} health left', { n: hp })}`));
    const mid = this.who(i); mid.prepend(el('small', 'kob', t('Knocked out by'))); box.replaceChildren(this.badge(i, true), mid, right); this.byT = window.setTimeout(() => { box.hidden = true; }, 4500);
  }
  onWatch = (_: 1 | -1) => {}; onWatchView = () => {}; private seen = -1; private watchFirst = false;
  /** Names the view that the button next to a watched team-mate changes to. */
  watchView(first: boolean) { this.watchFirst = first; const b = document.getElementById('specview'); if (b) { b.textContent = t(first ? '3rd' : '1st'); b.setAttribute('aria-label', t(first ? 'Switch to third person' : 'Switch to first person')); } }
  /** The team-mate the camera follows after a knockout, or -1. */
  watching(i: number, hp = 0) {
    const box = $('spec'); if (i !== this.seen) { this.seen = i; box.hidden = i < 0; if (i < 0) return; const mid = this.who(i); mid.prepend(el('small', 'kob', t('Watching'))); const bar = el('div', 'bar'); bar.append(el('i')); mid.append(bar);
      const button = (text: string, label: string, on: () => void) => { const b = el('button', '', text); b.setAttribute('aria-label', label); b.addEventListener('pointerdown', (e) => { e.stopPropagation(); on(); }); return b; };
      const view = button('', '', () => this.onWatchView()); view.id = 'specview';
      box.replaceChildren(button('‹', t('Previous player'), () => this.onWatch(-1)), this.badge(i, true), mid, button('›', t('Next player'), () => this.onWatch(1)), view, el('p', '', t('Click or A and D: another player, V: camera'))); this.watchView(this.watchFirst); }
    if (i >= 0) { const w = `${hp}%`, u = box.querySelector<HTMLElement>('.bar i')!; if (u.style.width !== w) u.style.width = w; }
  }

  nade = 0; onNade = (_: number) => {}; private stock: number[] = [];
  /** Shows the grenades. Moves on to another kind once the chosen one has run out. */
  private nades(have: number[]) {
    this.stock = have; const box = $('nades');
    if (!box.children.length) NADES.forEach((n, i) => { const b = el('button'), img = document.createElement('img'); img.src = this.thumbs.nade(i); img.alt = t(n.name); b.append(img, el('em')); b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.pickNade(i); }); box.append(b); });
    if (!have[this.nade]) { const n = have.findIndex((v) => v > 0); if (n >= 0) this.nade = n; }
    const key = `${have}|${this.nade}`; if (last.get('nades') === key) return; last.set('nades', key); this.onNade(this.nade);
    [...box.children].forEach((b, i) => { b.className = `${i === this.nade ? 'pick' : ''}${have[i] ? '' : ' none'}`; b.lastElementChild!.textContent = have[i] > 1 ? String(have[i]) : ''; });
    $<HTMLImageElement>('jarpic').src = this.thumbs.nade(this.nade); set('jars', String(have[this.nade])); $('b-jar').classList.toggle('none', !have[this.nade]); set('nname', t(NADES[this.nade].name));
  }
  /** A kind by number, -1 for the next one that is left, -2 for the one before. */
  pickNade(i: number) {
    if (i < 0) { const step = i === -1 ? 1 : NADES.length - 1; let n = this.nade; for (let k = 0; k < NADES.length; k++) { n = (n + step) % NADES.length; if (this.stock[n]) break; } i = n; }
    if (i >= NADES.length || !this.stock[i] || i === this.nade) return; this.nade = i; play('click'); this.nades(this.stock);
  }

  private marks = new Map<string, HTMLElement>();
  /** Signs over places in the world. `show` turns a point into screen pixels, held at the edge when off screen. */
  signs(s: Snap, mine: number, alive: boolean, show: (x: number, y: number, z: number) => { x: number; y: number; d: number }) {
    const raider = s.roles[mine < SQUAD_SIZE ? 0 : 1] === RAIDER, carry = s.b.by === mine && s.b.s === 'held', want: [string, string, string, number, number, number][] = [];
    if (s.ph === 'live') {
      if (s.b.s !== 'planted') this.level.sites.forEach((q) => want.push([q.name, carry && alive ? 'hot' : '', '', (q.x0 + q.x1) / 2, 2.6, (q.z0 + q.z1) / 2]));
      // Raiders always know where the beacon is. Wardens only see it once it is planted.
      if (s.b.s === 'planted' || (raider && s.b.s === 'dropped')) want.push(['box', 'bomb', '', s.b.x, 1.7, s.b.z]);
      for (const f of s.f) if (f[8] & FLAG.marked && f[8] & FLAG.alive && (f[0] < SQUAD_SIZE) !== (mine < SQUAD_SIZE)) want.push([`!${f[0]}`, 'mark', '', f[1], f[2] + 2.2, f[3]]);
      if (raider && s.b.s === 'held' && !carry) want.push(['box', 'bomb', this.names[s.b.by], s.b.x, s.b.y + 2.75, s.b.z]);
    }
    for (const [k, e] of this.marks) if (!want.some((w) => w[0] === k)) { e.remove(); this.marks.delete(k); }
    for (const [k, cls, name, x, y, z] of want) {
      let e = this.marks.get(k);
      if (!e) { e = el('div'); const u = el('u', '', k === 'box' ? '' : k[0]); if (k === 'box') u.append($('goal').firstElementChild!.cloneNode(true)); e.append(u, el('span')); $('marks').append(e); this.marks.set(k, e); }
      const p = show(x, y, z), txt = `${name ? `${name}, ` : ''}${Math.round(p.d)} ${t('m')}`; if (e.className !== cls) e.className = cls;
      if (e.lastElementChild!.textContent !== txt) e.lastElementChild!.textContent = txt;
      e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; e.style.opacity = p.d < 4 ? '0' : Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) < 60 ? '0.35' : '1';
    }
  }

  private lag = 0;
  /** Delay to the server in milliseconds, 0 to hide it. */
  ping(ms: number) { this.lag = ms && this.lag ? this.lag + (ms - this.lag) * 0.4 : ms; const n = Math.round(this.lag); set('ping', n ? t('{n} ms', { n }) : ''); $('ping').className = n > 150 ? 'bad' : n > 80 ? 'mid' : ''; }

  hurt(d = 20) { this.hurtV = Math.min(1, this.hurtV + 0.25 + d / 60); }
  banner(big: string, small = '', secs = 2.5) { const b = $('banner'); b.textContent = big; if (small) b.append(el('small', '', small)); this.bannerT = secs; }
  feed(by: number, to: number, w: number, roles: number[], lucky: boolean, head: boolean) {
    const d = el('div', by === this.you ? 'mine' : to === this.you ? 'lost' : ''), who = (i: number) => { const e = el('span', roles[i < SQUAD_SIZE ? 0 : 1] === RAIDER ? 'r' : 'w', this.names[i]); e.prepend(this.badge(i)); return e; };
    if (by >= 0 && by !== to) d.append(who(by)); if (causeName(w) && by !== to) { const g = picture(this.cause(w), 'with'); g.alt = t(causeName(w)); d.append(g); }
    if (head) { const h = el('span', 'head'); h.innerHTML = HEAD; d.append(h); } if (lucky) d.append(el('span', 'luck', t('critical')));
    d.append(who(to)); if (by < 0 || by === to) d.append(` ${t('caught an explosion')}`); $('feed').append(d); while ($('feed').children.length > 4) $('feed').firstChild!.remove(); setTimeout(() => d.remove(), 5500);
  }
  loot(id: string) { toast(t(LOOT_TEXT[id] ?? id)); }

  private map(s: Snap, yaw: number, pos: { x: number; z: number }, mine: number, squad: number) {
    const g = $<HTMLCanvasElement>('map').getContext('2d')!, full = 4.4, k = full / CELL; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 176, 198);
    // Large maps do not fit at a readable size, so the picture follows the player.
    const fit = (p: number, view: number, all: number) => (all <= view ? (all - view) / 2 : Math.max(0, Math.min(all - view, p * k - view / 2))), ox = fit(pos.x, 176, this.level.w * full), oz = fit(pos.z, 198, this.level.h * full);
    g.translate(-ox, -oz); g.globalAlpha = 0.85; g.drawImage(this.grid, 0, 0, this.level.w * full, this.level.h * full); g.globalAlpha = 1;
    for (const z of s.z) { g.fillStyle = z[1] ? 'rgba(232,60,30,.75)' : 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(z[2] * k, z[4] * k, z[5] * k, 0, 7); g.fill(); }
    const dot = (x: number, z: number, c: string, r = 5) => { g.fillStyle = c; g.strokeStyle = '#1b1e1f'; g.lineWidth = 1.5; g.beginPath(); g.arc(x * k, z * k, r, 0, 7); g.fill(); g.stroke(); };
    this.level.ammoSpots.forEach(([x, z], i) => { if (s.bx[i]) { g.fillStyle = '#2f8a3a'; g.fillRect(x * k - 4, z * k - 3, 8, 6); } });
    for (const c of s.c) { g.fillStyle = '#59633f'; g.fillRect(c[1] * k - 4, c[2] * k - 4, 8, 8); }
    if (s.b.s === 'held' && s.roles[squad] === RAIDER) dot(s.b.x, s.b.z, '#e9a92c', 9);
    for (const f of s.f) if (f[0] !== mine && f[8] & FLAG.alive) { const own = (f[0] < SQUAD_SIZE ? 0 : 1) === squad; if (own || s.rv[squad] > 0 || f[8] & FLAG.marked) dot(f[1], f[3], own ? '#4fd17a' : '#ff3b1f'); }
    if (s.b.s === 'dropped' && s.roles[squad] === RAIDER || s.b.s === 'planted') dot(s.b.x, s.b.z, '#e9a92c', 7);
    g.save(); g.translate(pos.x * k, pos.z * k); g.rotate(-yaw); g.fillStyle = '#fff'; g.strokeStyle = '#1b1e1f'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  private draw(s: Snap, dt: number) {
    const on = s.ph === 'draw', box = $('draw'); box.hidden = !on; document.body.classList.toggle('drawing', on); if (!on) { this.drawKey = ''; return; }
    const key = `${s.r}|${s.sc}`, dealt = JSON.stringify(s.me.cards); classRow(s.me.cls);
    if (key !== this.drawKey) {
      this.drawKey = key; this.want = -1; this.wantBuy = -2; this.offers(); this.lastSec = -1; this.wheelT = s.pt > DRAW_TIME - 1 ? SPIN : 0; this.spin = 0;
      const role = s.roles[this.you < SQUAD_SIZE ? 0 : 1];
      $('drawh').textContent = t(role === RAIDER ? 'Round {n}: you are a Raider' : 'Round {n}: you are a Warden', { n: s.r });
      $('drawp').textContent = `${t(this.level.name)}. ${t(role === RAIDER ? 'Plant the beacon at A or B.' : 'Protect A and B, or disarm the beacon.')}`;
      $('wheel').textContent = ''; this.dealt = '';
    }
    // A new class swaps the first card only.
    if (dealt !== this.dealt) { this.dealt = dealt; $('cards').replaceChildren(...s.me.cards.map((c, i) => this.card(c, i))); }
    // Show a tap at once. The server's answer follows a moment later.
    if (this.want >= 0 && s.me.picked === this.want) this.want = -1;
    const pick = this.want >= 0 ? this.want : s.me.picked;
    [...$('cards').children].forEach((c, i) => { c.classList.toggle('pick', pick === i); c.classList.toggle('off', pick >= 0 && pick !== i); c.setAttribute('aria-pressed', String(pick === i)); });
    const sec = Math.max(0, Math.ceil(s.pt)), n = $('count'); n.style.setProperty('--p', String(Math.max(0, Math.min(1, s.pt / DRAW_TIME))));
    if (sec !== this.lastSec) {
      this.lastSec = sec; n.firstElementChild!.textContent = String(sec); n.classList.toggle('hot', sec <= 3);
      if (sec <= 3 && sec > 0) { n.classList.remove('beat'); void n.offsetWidth; n.classList.add('beat'); play('tick'); }
    }
    // The same for an offer. -2 means nothing is waiting for an answer.
    if (this.wantBuy === s.me.buy) this.wantBuy = -2;
    const buy = this.wantBuy > -2 ? this.wantBuy : s.me.buy, card = s.me.cards[pick], cost = OFFERS[buy]?.price ?? 0; this.buying = buy;
    set('have', t('{n} points', { n: s.me.pts - cost }));
    [...$('offers').lastElementChild!.children].forEach((e, i) => { const b = e as HTMLButtonElement; b.disabled = s.me.pts < OFFERS[i].price || (OFFERS[i].w < 0 && !!card?.gold); b.classList.toggle('pick', buy === i); b.setAttribute('aria-pressed', String(buy === i)); });
    const o = OFFERS[buy], hint = card && o ? t('This round: {w} for {n} points + {k}', { w: o.w < 0 ? gunName(card.w, true) : gunName(o.w, false), n: o.price, k: t(PERKS[card.k].name) }) : card ? t('Your pick: {w} + {k}. Tap another to change.', { w: gunName(card.w, card.gold), k: t(PERKS[card.k].name) }) : t('Tap a card. No choice means a random one.');
    set('hint', hint); $('hint').classList.toggle('ok', !!card);
    const w = $('wheel');
    if (this.wheelT > 0) {
      this.wheelT -= dt; if ((this.spin -= dt) <= 0) { this.spin = 0.05 + (SPIN - this.wheelT) * 0.06; w.textContent = t(TWISTS[Math.floor(Math.random() * TWISTS.length)].name); play('spin'); }
      if (this.wheelT <= 0) { w.textContent = ''; play('crate'); }
    } else if (!w.firstElementChild) w.replaceChildren(t(TWISTS[s.tw].name), el('small', '', t(TWISTS[s.tw].blurb)));
  }
  /** Ring around the crosshair that fills while reloading. */
  ring(k: number, left: number) { const on = k > 0 && k < 1; $('ring').classList.toggle('on', on); if (on) { $('ringv').setAttribute('stroke-dasharray', `${(k * RING).toFixed(1)} ${RING}`); set('ringt', left.toFixed(1)); } }

  arsenal() {
    const list: (Node | string)[] = [], top = (f: (w: (typeof WEAPONS)[0]) => number) => Math.max(...WEAPONS.map(f));
    const dmg = (w: (typeof WEAPONS)[0]) => w.dmg * w.pellets, bars: [string, (w: (typeof WEAPONS)[0]) => number][] = [['Damage', dmg], ['Shots per second', (w) => w.rate * (w.ramp ? 2 : 1)], ['Range', (w) => w.range], ['Magazine', (w) => w.mag], ['Recoil', (w) => +((w.kick * 180) / Math.PI).toFixed(1)], ['Spread, still', (w) => cone(w.spread)], ['Spread, running', (w) => cone(w.spread * w.run)]];
    for (const [side, title] of [[4, 'One for each class'], [undefined, 'Both sides'], [0, 'Raiders only'], [1, 'Wardens only'], [2, 'For match points'], [5, 'Second weapon of each class'], [3, 'Everybody carries']] as [number | undefined, string][]) {
      list.push(el('h3', '', t(title)));
      WEAPONS.forEach((w, i) => {
        if ((w.cls !== undefined ? 4 : w.holster !== undefined ? 5 : w.carried ? 3 : w.price ? 2 : w.side) !== side) return;
        const row = el('div', `gunrow${side === 0 ? ' r' : ''}`), img = document.createElement('img'), text = el('div'); img.src = this.thumbs.gun(i); img.alt = '';
        text.append(el('b', '', t(w.name)), ...(w.cls !== undefined ? [el('b', 'pts', t(CLASSES[w.cls].name)), el('p', '', `${t(CLASSES[w.cls].blurb)}.`)] : []), ...(w.holster !== undefined ? [el('b', 'pts', t(CLASSES[w.holster].name))] : []), ...(w.price ? [el('b', 'pts', String(w.price))] : []), el('p', '', t(w.about)));
        for (const [name, f] of w.kind === 'melee' ? bars.slice(0, 3) : bars) { const s = el('div', 'stat'), bar = el('i'), fill = el('u'); fill.style.width = `${Math.max(3, (f(w) / top(f)) * 100)}%`; bar.append(fill); s.append(el('span', '', t(name)), bar, el('span', '', String(f(w)))); text.append(s); }
        const sp = el('div', 'stat'); sp.append(el('span', '', t('Spare ammo')), el('span'), el('span', '', w.kind === 'melee' ? '∞' : String(w.mag * w.spare))); text.append(sp);
        row.append(img, text); list.push(row);
      });
    }
    list.push(el('h3', '', t('Grenades')));
    NADES.forEach((n, i) => { const row = el('div', 'gunrow'), img = document.createElement('img'), text = el('div'); img.src = this.thumbs.nade(i); img.alt = ''; text.append(el('b', '', t(n.name)), el('p', '', t(n.blurb))); row.append(img, text); list.push(row); });
    $('guns').replaceChildren(...list);
  }

  private buying = -1;
  private offers() {
    $('offers').lastElementChild!.replaceChildren(...OFFERS.map((o, i) => {
      const b = el('button', 'offer'), img = document.createElement('img'); img.src = o.w < 0 ? this.thumbs.gun(2, -1) : this.thumbs.gun(o.w); img.alt = '';
      b.append(img, el('span', '', o.w < 0 ? t('Gold for your weapon') : t(WEAPONS[o.w].name)), el('b', 'pts', String(o.price))); b.onclick = () => this.choose(3 + i); return b;
    }));
  }
  private gained = 0; private gainT = 0;
  /** Adds to the points counter with a short note of how many. */
  gain(n: number) { this.gained += n; const e = $('pts'); e.dataset.up = `+${this.gained}`; e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); clearTimeout(this.gainT); this.gainT = window.setTimeout(() => { this.gained = 0; e.classList.remove('up'); }, 1600); }

  /** 0 to 2 pick a card, higher numbers an offer. Choosing the same offer again drops it. */
  choose(i: number) {
    if ($('draw').hidden) return; if (i < 3) { this.want = i; this.onCard(i); return; }
    const b = $('offers').lastElementChild!.children[i - 3] as HTMLButtonElement | undefined; if (!b || b.disabled) return;
    play('click'); this.wantBuy = this.buying === i - 3 ? -1 : i - 3; this.onBuy(this.wantBuy);
  }
  private dealt = '';
  private card(c: Card, i: number) {
    const b = el('button', `card${c.gold ? ' gold' : ''}`), img = document.createElement('img'); img.src = this.thumbs.gun(c.w, c.gold ? -1 : this.skinOf(c.w)); img.alt = ''; b.style.animationDelay = `${i * 0.09}s`;
    b.append(el('i', 'tick', `✓ ${t('Selected')}`), img, el('b', '', gunName(c.w, c.gold)), el('span', '', t(c.gold ? 'Hits harder, holds more' : WEAPONS[c.w].blurb)), el('hr'), el('b', '', t(PERKS[c.k].name)), el('span', '', t(PERKS[c.k].blurb)));
    b.onclick = () => { play('click'); this.choose(i); }; return b;
  }

  onPerson = (_: number) => {};
  board(s: Snap, title: string, final: boolean) {
    $('boardh').textContent = title; $('boardrow').hidden = !final; if (!final) $('reward').hidden = true;
    const score = (f: number[]) => f[10] * 2 + (f[12] ?? 0) - f[11] * 0.5, top = [...s.f].sort((a, b) => score(b) - score(a))[0];
    for (const q of [0, 1]) {
      const tb = $(`tb${q}`), cap = el('caption', s.roles[q] ? 'ward' : '', roleName(s.roles[q])), head = el('tr'); cap.append(el('span', '', String(s.sc[q]))); head.append(el('th', '', t('Player')), el('th', '', t('KO')), el('th', '', t('Help')), el('th', '', t('Out')));
      const rows = s.f.slice(q * SQUAD_SIZE, (q + 1) * SQUAD_SIZE).sort((a, b) => score(b) - score(a)).map((f) => {
        const r = el('tr', `${f[0] === this.you ? 'me' : ''}${final || f[8] & FLAG.alive ? '' : ' x'}`), name = el('td'), row = el('button', 'pl'); row.append(this.badge(f[0], true), el('span', '', this.names[f[0]]), classIcon(f[15])); if (final && f === top) row.append(el('em', 'mvp', '★'));
        row.onclick = () => this.onPerson(f[0]); name.append(row); r.append(name, el('td', '', String(f[10])), el('td', '', String(f[12] ?? 0)), el('td', '', String(f[11]))); return r;
      });
      tb.replaceChildren(cap, head, ...rows);
    }
    $('board').hidden = false;
  }

  lobby(players: LobbyPlayer[], you: number, host: number, onSquad: (n: 0 | 1) => void) {
    for (const q of [0, 1] as const) {
      const box = $(`sq${q}`), list = players.filter((p) => p.squad === q);
      box.classList.toggle('ward', q === 1);
      box.replaceChildren(el('h3', '', t(q ? 'Start as Wardens' : 'Start as Raiders')), ...list.map((p) => { const d = el('div', p.on ? 'pl' : 'pl bot'), tx = el('span', '', `${p.name}${p.id === you ? ` ${t('(you)')}` : ''}`); if (p.id === host) tx.append(el('small', '', t('host'))); d.append(badgeOf(p.person, this.thumbs.face(p.look, q), true), tx); return d; }), ...Array.from({ length: SQUAD_SIZE - list.length }, () => el('div', 'pl bot', t('Bot'))));
      box.onclick = () => onSquad(q);
    }
  }
}
