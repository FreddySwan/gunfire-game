// Everything drawn with HTML on top of the 3D view.
import { LITE } from './look.ts';
import { classIcon } from './classes.ts';
import { SQUAD_SIZE, SCORE_GOAL, POINT, SKILLS, ENGINEER, BY_NADE, BY_SENTRY, CLASSES, LOOT_TEXT, MELEE, NADES, RAIDER, WEAPONS } from '../sim/config.ts';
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
export const nextSlot = (me: Snap['me']) => me.slots.map((_, k) => (me.slot + k) % me.slots.length).slice(1).find((k) => me.slots[k][1] < 0 || me.slots[k][1] + me.slots[k][2] > 0) ?? me.slot;
const gunName = (w: number, gold: boolean) => (gold ? t('Golden {w}', { w: t(WEAPONS[w].name) }) : t(WEAPONS[w].name));

/** Length of the reload ring, radius 18 in its own units. */
const RING = 2 * Math.PI * 18;
let toastT = 0;
export function toast(s: string) { const box = $('toast'); box.textContent = s; box.classList.add('on'); clearTimeout(toastT); toastT = window.setTimeout(() => box.classList.remove('on'), 2400); }

/** A map from above, big enough to follow a player around on. */
export function drawMap(g2: HTMLCanvasElement, m: GameMap) {
  const g = g2.getContext('2d')!, s = 5.5, W = m.w, H = m.h; g2.width = W * s * 2; g2.height = H * s * 2; g.setTransform(2, 0, 0, 2, 0, 0);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, h = m.heights[c]; if (h === 4) continue; g.fillStyle = !m.open(c) ? '#7b8068' : m.floor[c] ? (m.floor[c] > 1 ? '#ded6bb' : '#a89a74') : m.ground[c] === 1 ? '#9bdcf2' : m.ground[c] === 2 ? '#e9a92c' : '#c3b892'; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
  g.fillStyle = '#6b5f45'; for (const f of m.fences) g.fillRect(f.x * s - (f.side === 'w' ? 0.5 : 0), f.y * s - (f.side === 'n' ? 0.5 : 0), f.side === 'n' ? s : 1, f.side === 'n' ? 1 : s);
}
/** Colour of a side, or of a point that nobody holds. */
export const sideClass = (owner: number) => (owner < 0 ? 'n' : owner === RAIDER ? 'r' : 'w');
const SIDES = ['#e6e1d0', '#d0682f', '#4d8fc6'];
const HEAD = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/></svg>';

/** Name of a weapon, a grenade or the sentry gun, by the number in a knockout. */
const causeName = (w: number) => (w === BY_SENTRY ? SKILLS[ENGINEER].name : w >= BY_NADE ? NADES[w - BY_NADE]?.name : WEAPONS[w]?.name) ?? '';

export class Hud {
  names: string[] = []; you = 0; people: Person[] = []; faces: string[] = []; thumbs!: Thumbs;
  /** Skin somebody wears on a weapon, as Gun takes it. */
  skinOf: (w: number) => number = () => 0;
  private mapT = 1; private bannerT = 0; private grid: HTMLCanvasElement; private hurtV = 0; private level: GameMap = MAPS[0];

  constructor() { this.grid = document.createElement('canvas'); this.setMap(MAPS[0]); }
  setMap(m: GameMap) { this.level = m; drawMap(this.grid, m); }
  /** Everybody's name, badge and level for this match. `faces` are pictures of the figures. */
  humans: boolean[] = [];
  cast(names: string[], people: Person[], faces: string[], humans: boolean[]) { this.names = names; this.people = people; this.faces = faces; this.humans = humans; }
  badge(i: number, level = false) { return badgeOf(this.people[i] ?? nobody(), this.faces[i], level); }
  /** Name, title and level of somebody, as shown next to their badge. */
  private who(i: number) { const p = this.people[i] ?? nobody(), d = el('div', 'whois'); d.append(el('b', '', this.names[i] ?? ''), el('small', '', p.level ? `${t('Level {n}', { n: p.level })} · ${t(titleName(p.level))}` : t('Guest'))); return d; }

  frame(s: Snap, dt: number, yaw: number, pos: { x: number; z: number }, mine: number) {
    const squad = mine < SQUAD_SIZE ? 0 : 1, me = s.f[mine], alive = (me[8] & FLAG.alive) !== 0;
    for (const q of [0, 1]) { set(`sc${q}`, String(s.sc[q])); width(`run${q}`, Math.min(100, (s.sc[q] / SCORE_GOAL) * 100)); $(`sc${q}`).parentElement!.classList.toggle('mine', q === squad); }
    this.points(s, squad);
    const left = Math.max(0, Math.ceil(s.pt)), over = s.ph === 'live' && left <= 0;
    set('time', over ? t('Overtime') : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`); $('clock').classList.toggle('late', s.ph === 'live' && left <= 60); $('clock').classList.toggle('over', over);

    const hp = Math.max(0, me[6]), full = CLASSES[s.me.cls].hp; set('hpn', String(hp)); width('hp', (hp / full) * 100); width('ar', (me[7] / Math.max(100, CLASSES[s.me.cls].armor)) * 100); set('arn', String(me[7])); $('arbox').hidden = me[7] <= 0; $('life').classList.toggle('low', hp < full * 0.35);
    // A pale bar follows the real one, so a loss can be seen.
    this.lagHp = hp >= this.lagHp ? hp : Math.max(hp, this.lagHp - dt * 55); width('hplag', Math.round((this.lagHp / full) * 100));
    const state = `${s.me.cls}|${!alive ? '' : me[8] & FLAG.safe ? t('Protected') : me[8] & FLAG.slow ? t('Soaked!') : ''}`;
    if (last.get('perk') !== state) { last.set('perk', state); $('perk').replaceChildren(classIcon(s.me.cls), el('span', '', t(CLASSES[s.me.cls].name)), ...(state.endsWith('|') ? [] : [el('span', 'wet', state.split('|')[1])])); }
    set('pts', String(s.me.pts));
    set('gname', gunName(me[9], (me[8] & FLAG.gold) !== 0)); this.weapon(s, me); $('gun').classList.toggle('gold', (me[8] & FLAG.gold) !== 0);
    document.body.classList.toggle('bare', !!CLASSES[s.me.cls].price); $('b-swap').hidden = s.me.slots.length < 2; $('b-reload').hidden = $('b-zoom').hidden = s.me.slots[s.me.slot][1] < 0;
    const melee = s.me.slots[s.me.slot][1] < 0, next = s.me.slots[nextSlot(s.me)][0], none = s.me.slots[0][1] >= 0 && s.me.slots[0][1] + s.me.slots[0][2] <= 0; set('ammo', melee ? '∞' : String(s.me.ammo)); set('spare', melee ? '' : `/ ${s.me.spare}`);
    if (last.get('swap') !== String(next)) { last.set('swap', String(next)); $<HTMLImageElement>('swappic').src = this.thumbs.gun(next); }
    $('gun').classList.toggle('low', !melee && s.me.ammo <= s.me.mag * 0.25); $('gun').classList.toggle('out', !melee && s.me.spare <= 0); this.nades(s.me.nades); const bl = Math.min(1, s.me.blind / 0.8).toFixed(2); if (last.get('blind') !== bl) { last.set('blind', bl); $('blind').style.opacity = bl; }
    // What to do next: take the point one stands on, or go to the closest one that is not held yet.
    const all = this.level.points, k = alive ? this.level.pointAt(pos.x, pos.z) : -1, here = s.p[k], lean = here ? here[1] * (squad ? 1 : -1) : 0, foes = here ? here[3 - squad] : 0, held = here?.[0] === squad && lean >= 1, both = !!here && here[2 + squad] === foes;
    let goal = '';
    if (s.ph === 'live' && alive) {
      const next = all.map((q, i) => ({ q, i, d: Math.hypot(q.x - pos.x, q.z - pos.z) })).filter(({ i }) => s.p[i][0] !== squad).sort((a, b) => a.d - b.d)[0];
      goal = none ? t('No ammo! Find a green box') : here ? (foes ? t('{s} is contested. Push them out!', { s: all[k].name }) : held ? t('Point {s} is yours', { s: all[k].name }) : '') : next ? t('Take point {s}', { s: next.q.name }) : t('Hold all points');
    }
    const box = $('goal'); if (box.textContent !== goal) box.textContent = goal; box.classList.toggle('carry', s.ph === 'live' && foes > 0);
    // The bar runs from the enemy's flag over none at all to the own one.
    const taking = !!here && s.ph === 'live' && !held && !both, bar = $('prog'); bar.style.display = taking ? 'block' : 'none';
    if (taking) { const freeing = here[0] === 1 - squad; (bar.firstElementChild as HTMLElement).style.width = `${Math.round(Math.max(0, freeing ? 1 + lean : lean) * 100)}%`; bar.lastElementChild!.textContent = t(foes > here[2 + squad] ? 'Losing {s}' : freeing ? 'Clearing {s}' : 'Taking {s}', { s: all[k].name }); }
    this.hurtV = Math.max(0, this.hurtV - dt * 2.2); { const low = alive && s.ph === 'live' && hp < full * 0.35 ? 0.32 + 0.14 * Math.sin((this.beat += dt * 6)) : 0, v = Math.max(this.hurtV, low).toFixed(2); if (last.get('hurt') !== v) { last.set('hurt', v); $('hurt').style.opacity = v; } }
    this.turnHits(s, yaw, pos, dt);
    document.body.classList.toggle('said', this.bannerT > 0);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').textContent = '';
    // Twenty times a second is plenty for a map this small.
    if ((this.mapT += dt) > (LITE ? 0.1 : 0.05)) { this.mapT = 0; this.map(s, yaw, pos, mine, squad); }
  }

  private lagHp = 100; private beat = 0;
  /** The letters under the clock: who holds each point, and how far somebody has got with taking it. */
  private points(s: Snap, squad: number) {
    const box = $('flags'), pts = this.level.points; if (box.children.length !== pts.length) { box.replaceChildren(...pts.map((p) => el('i', '', p.name))); last.delete('flags'); }
    const key = s.p.join('|') + squad; if (last.get('flags') === key) return; last.set('flags', key);
    s.p.forEach((q, i) => { const e = box.children[i] as HTMLElement; e.className = this.flagClass(q, squad); e.style.setProperty('--k', Math.abs(q[1]).toFixed(2)); });
  }
  /** Side that holds a point, side it leans to, and whether people are fighting over it. */
  private flagClass(q: number[], squad: number) { return `${sideClass(q[0])} to-${sideClass(q[1] < 0 ? 0 : q[1] > 0 ? 1 : -1)}${q[0] === squad ? ' own' : ''}${q[2] && q[3] ? ' fight' : q[0] === squad && q[3 - squad] ? ' lost' : ''}`; }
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
    const squad = mine < SQUAD_SIZE ? 0 : 1, want: [string, string, number, number, number][] = [];
    if (s.ph === 'live') {
      this.level.points.forEach((q, i) => want.push([q.name, this.flagClass(s.p[i], squad), q.x, this.level.floorAt(q.x, q.z) + 7.6, q.z]));
      if (alive) for (const f of s.f) if (f[8] & FLAG.marked && f[8] & FLAG.alive && (f[0] < SQUAD_SIZE) !== (mine < SQUAD_SIZE)) want.push([`!${f[0]}`, 'mark', f[1], f[2] + 2.2, f[3]]);
    }
    for (const [k, e] of this.marks) if (!want.some((w) => w[0] === k)) { e.remove(); this.marks.delete(k); }
    const taken: { x: number; y: number }[] = [];
    for (const [k, cls, x, y, z] of want) {
      let e = this.marks.get(k);
      if (!e) { e = el('div'); e.append(el('u', '', k[0]), el('span')); $('marks').append(e); this.marks.set(k, e); }
      const p = show(x, y, z);
      // Letters never cover each other: a later one moves below.
      if (k[0] !== '!') { for (const o of taken) if (Math.abs(o.x - p.x) < 34 && Math.abs(o.y - p.y) < 46) p.y = o.y + 46; taken.push(p); }
      const txt = `${Math.round(p.d)} ${t('m')}`; if (e.className !== cls) e.className = cls;
      if (e.lastElementChild!.textContent !== txt) e.lastElementChild!.textContent = txt;
      e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; { const i = this.level.points.findIndex((q) => q.name === k); if (i >= 0) e.style.setProperty('--k', Math.abs(s.p[i][1]).toFixed(2)); } e.style.opacity = p.d < (k[0] === '!' ? 4 : POINT.r) ? '0' : Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) < 60 ? '0.35' : '1';
    }
  }

  private lag = 0; private fps = 0;
  /** Frames a second, 0 to hide them. */
  rate(n: number, work = 0, worst = 0) { this.fps = n; this.work = work ? `CPU ${work}/${worst}` : ''; this.corner(); }
  private work = '';
  private corner() { const n = Math.round(this.lag); set('ping', [this.fps ? t('{n} fps', { n: this.fps }) : '', this.fps ? this.work : '', n ? t('{n} ms', { n }) : ''].filter(Boolean).join(' · ')); }
  /** Delay to the server in milliseconds, 0 to hide it. */
  ping(ms: number) { this.lag = ms && this.lag ? this.lag + (ms - this.lag) * 0.4 : ms; const n = Math.round(this.lag); this.corner(); $('ping').className = n > 150 ? 'bad' : n > 80 ? 'mid' : ''; }

  hurt(d = 20) { this.hurtV = Math.min(1, this.hurtV + 0.25 + d / 60); }
  banner(big: string, small = '', secs = 2.5) { const b = $('banner'); b.textContent = big; if (small) b.append(el('small', '', small)); this.bannerT = secs; }
  feed(by: number, to: number, w: number, lucky: boolean, head: boolean) {
    const d = el('div', by === this.you ? 'mine' : to === this.you ? 'lost' : ''), who = (i: number) => { const e = el('span', i < SQUAD_SIZE ? 'r' : 'w', this.names[i]); e.prepend(this.badge(i)); return e; };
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
    // The points: how far each one reaches, in the colour of whoever holds it.
    this.level.points.forEach((q, i) => { const c = SIDES[s.p[i][0] + 1], x = q.x * k, z = q.z * k; g.globalAlpha = 0.4; g.fillStyle = c; g.beginPath(); g.arc(x, z, POINT.r * k, 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = 2; g.stroke(); g.font = "400 17px 'Russo One'"; g.textAlign = 'center'; g.fillStyle = '#1b1e1f'; g.fillText(q.name, x, z + 6); });
    for (const f of s.f) if (f[0] !== mine && f[8] & FLAG.alive) { const own = (f[0] < SQUAD_SIZE ? 0 : 1) === squad; if (own || s.rv[squad] > 0 || f[8] & FLAG.marked) dot(f[1], f[3], own ? '#4fd17a' : '#ff3b1f'); }
    g.save(); g.translate(pos.x * k, pos.z * k); g.rotate(-yaw); g.fillStyle = '#fff'; g.strokeStyle = '#1b1e1f'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  /** Ring around the crosshair that fills while reloading. */
  ring(k: number, left: number) { const on = k > 0 && k < 1; $('ring').classList.toggle('on', on); if (on) { $('ringv').setAttribute('stroke-dasharray', `${(k * RING).toFixed(1)} ${RING}`); set('ringt', left.toFixed(1)); } }

  arsenal() {
    const list: (Node | string)[] = [], top = (f: (w: (typeof WEAPONS)[0]) => number) => Math.max(...WEAPONS.map(f));
    const dmg = (w: (typeof WEAPONS)[0]) => w.dmg * w.pellets, bars: [string, (w: (typeof WEAPONS)[0]) => number][] = [['Damage', dmg], ['Shots per second', (w) => w.rate * (w.ramp ? 2 : 1)], ['Range', (w) => w.range], ['Magazine', (w) => w.mag], ['Recoil', (w) => +((w.kick * 180) / Math.PI).toFixed(1)], ['Spread, still', (w) => cone(w.spread)], ['Spread, running', (w) => cone(w.spread * w.run)]];
    const row = (i: number, note = '') => {
      const w = WEAPONS[i], d = el('div', 'gunrow'), text = el('div'), melee = w.kind === 'melee'; text.append(el('b', '', t(w.name)), ...(note ? [el('em', '', note)] : []), el('p', '', t(w.about)));
      for (const [name, f] of melee ? bars.slice(0, 3) : bars) { const s = el('div', 'stat'), bar = el('i'), fill = el('u'); fill.style.width = `${Math.max(3, (f(w) / top(f)) * 100)}%`; bar.append(fill); s.append(el('span', '', t(name)), bar, el('span', '', String(f(w)))); text.append(s); }
      const sp = el('div', 'stat'); sp.append(el('span', '', t('Spare ammo')), el('span'), el('span', '', melee ? '∞' : String(w.mag * w.spare))); text.append(sp); d.append(picture(this.thumbs.gun(i)), text); return d;
    };
    for (const c of CLASSES) {
      const h = el('h3', '', t(c.name)); if (c.price) h.append(el('b', 'pts', String(c.price))); list.push(h, el('p', 'note', `${t(c.blurb)}.${c.flaw ? ` ${t('Weakness')}: ${t(c.flaw)}.` : ''}`), ...c.arms.map((i) => row(i)));
      if (!c.price) list.push(row(c.p, t('Second weapon')));
    }
    list.push(el('h3', '', t('Everybody carries')), row(MELEE));
    list.push(el('h3', '', t('Grenades')));
    NADES.forEach((n, i) => { const d = el('div', 'gunrow'), text = el('div'); text.append(el('b', '', t(n.name)), el('p', '', t(n.blurb))); d.append(picture(this.thumbs.nade(i)), text); list.push(d); });
    $('guns').replaceChildren(...list);
  }

  private gained = 0; private gainT = 0;
  /** Adds to the points counter with a short note of how many. */
  gain(n: number) { this.gained += n; const e = $('pts'); e.dataset.up = `+${this.gained}`; e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); clearTimeout(this.gainT); this.gainT = window.setTimeout(() => { this.gained = 0; e.classList.remove('up'); }, 1600); }

  onPerson = (_: number) => {};
  board(s: Snap, title: string, final: boolean) {
    $('boardh').textContent = title; $('boardrow').hidden = !final; if (!final) $('reward').hidden = true;
    const score = (f: number[]) => f[10] * 2 + (f[12] ?? 0) - f[11] * 0.5, top = [...s.f].sort((a, b) => score(b) - score(a))[0];
    for (const q of [0, 1]) {
      const tb = $(`tb${q}`), cap = el('caption', q ? 'ward' : '', roleName(q)), head = el('tr'); cap.append(el('span', '', String(s.sc[q]))); head.append(el('th', '', t('Player')), el('th', '', t('KO')), el('th', '', t('Help')), el('th', '', t('Out')));
      const rows = s.f.slice(q * SQUAD_SIZE, (q + 1) * SQUAD_SIZE).sort((a, b) => score(b) - score(a)).map((f) => {
        const r = el('tr', `${f[0] === this.you ? 'me' : ''}${final || f[8] & FLAG.alive ? '' : ' x'}`), name = el('td'), row = el('button', 'pl'); row.append(this.badge(f[0], true), el('span', '', this.names[f[0]]), classIcon(f[14])); if (final && f === top) row.append(el('em', 'mvp', '★'));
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
      box.replaceChildren(el('h3', '', roleName(q)), ...list.map((p) => { const d = el('div', p.on ? 'pl' : 'pl bot'), tx = el('span', '', `${p.name}${p.id === you ? ` ${t('(you)')}` : ''}`); if (p.id === host) tx.append(el('small', '', t('host'))); d.append(badgeOf(p.person, this.thumbs.face(p.look, q), true), tx); return d; }), ...Array.from({ length: SQUAD_SIZE - list.length }, () => el('div', 'pl bot', t('Bot'))));
      box.onclick = () => onSquad(q);
    }
  }
}
