// Everything drawn with HTML on top of the 3D view.
import { DRAW_TIME, LOOT_TEXT, PERKS, RAIDER, TWISTS, WEAPONS, type Card } from '../sim/config.ts';
import { CELL, H, SITES, W, heights } from '../sim/map.ts';
import { FLAG, type LobbyPlayer, type Snap } from '../sim/protocol.ts';
import { play } from './audio.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const last = new Map<string, string>();
/** Writes only when the value changed, to avoid layout work every frame. */
const set = (id: string, v: string) => { if (last.get(id) !== v) { last.set(id, v); $(id).textContent = v; } };
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
export const roleName = (r: number) => (r === RAIDER ? 'Raiders' : 'Wardens');

let toastT = 0;
export function toast(s: string) { const t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = window.setTimeout(() => t.classList.remove('on'), 2400); }

export class Hud {
  names: string[] = []; you = 0; thumbs: string[][] = [];
  private drawKey = ''; private wheelT = 0; private spin = 0; private bannerT = 0; private grid: HTMLCanvasElement; private hurtV = 0;
  onCard = (_: number) => {};

  constructor() {
    this.grid = document.createElement('canvas'); this.grid.width = 176; this.grid.height = 198;
    const g = this.grid.getContext('2d')!, s = 5.5;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = heights[j * W + i]; if (h === 4) continue; g.fillStyle = h ? '#7f9a8a' : '#e9d9b0'; g.fillRect(i * s, j * s, s + 0.5, s + 0.5); }
    g.font = "400 26px 'Lilita One'"; g.textAlign = 'center'; g.fillStyle = '#0f4c55';
    for (const q of SITES) g.fillText(q.name, ((q.x0 + q.x1) / 2 / CELL) * s, ((q.z0 + q.z1) / 2 / CELL) * s + 9);
  }

  frame(s: Snap, dt: number, yaw: number, pos: { x: number; z: number }, mine: number) {
    const squad = mine < 4 ? 0 : 1, me = s.f[mine], alive = (me[8] & FLAG.alive) !== 0;
    for (const q of [0, 1]) {
      set(`sc${q}`, String(s.sc[q]));
      const cls = `sc s${q}${s.roles[q] ? ' ward' : ''}${q === squad ? ' mine' : ''}`, box = $(`sc${q}`).parentElement!; if (box.className !== cls) box.className = cls;
      const pips = s.f.slice(q * 4, q * 4 + 4).map((f) => (f[8] & FLAG.alive ? '1' : '0')).join('');
      if (last.get(`p${q}`) !== pips) { last.set(`p${q}`, pips); $(`pips${q}`).innerHTML = [...pips].map((p) => `<u class="${p === '1' ? '' : 'x'}"></u>`).join(''); }
    }
    const hot = s.b.s === 'planted' && s.ph === 'live', t = Math.max(0, Math.ceil(hot ? s.b.t : s.pt));
    set('clock', s.ph === 'live' || s.ph === 'draw' ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '-'); $('clock').classList.toggle('hot', hot);
    set('twist', s.ph !== 'draw' && s.tw ? TWISTS[s.tw].name : '');

    const hp = Math.max(0, me[6]); set('hpn', String(hp)); $('hp').style.width = `${hp}%`; $('hp').classList.toggle('low', hp < 35); $('ar').style.width = `${Math.min(100, me[7])}%`;
    set('perk', alive && s.ph !== 'draw' ? `${PERKS[s.me.perk].name} · ${Math.round(s.me.luck * 100)}% luck` : '');
    set('gname', `${me[8] & FLAG.gold ? 'Golden ' : ''}${WEAPONS[me[9]].name}`); $('gun').classList.toggle('gold', (me[8] & FLAG.gold) !== 0);
    set('ammo', s.me.reload > 0 ? 'Reloading' : `${s.me.ammo} / ${s.me.mag}`); set('jars', String(s.me.jars));
    const raider = s.roles[squad] === RAIDER;
    $('b-use').classList.toggle('show', s.me.can !== '' || s.me.use > 0); set('b-use', raider ? 'Plant' : 'Unplug');
    $('prog').style.display = s.me.use > 0 ? 'block' : 'none'; ($('prog').firstElementChild as HTMLElement).style.width = `${s.me.use * 100}%`; $('prog').lastElementChild!.textContent = raider ? 'Planting' : 'Unplugging';

    let goal = '';
    if (s.ph === 'live' && alive) {
      const site = SITES[s.b.site]?.name ?? '';
      if (raider) goal = s.b.s === 'planted' ? `Guard the Boombox at ${site}` : s.b.by === mine ? (s.me.can ? 'Hold Plant' : 'You have the Boombox. Take it to A or B') : s.b.s === 'dropped' ? 'Pick up the Boombox' : `Escort ${this.names[s.b.by] ?? 'the carrier'} to a site`;
      else goal = s.b.s === 'planted' ? (s.me.can ? 'Hold Unplug' : `Unplug the Boombox at ${site}`) : 'Defend sites A and B';
    }
    set('goal', goal);
    this.hurtV = Math.max(0, this.hurtV - dt * 2.2); $('hurt').style.opacity = String(this.hurtV);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').textContent = '';
    this.map(s, yaw, pos, mine, squad); this.draw(s, dt);
  }

  hurt() { this.hurtV = Math.min(1, this.hurtV + 0.6); }
  mark() { const m = $('mark'); m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); }
  banner(big: string, small = '', secs = 2.5) { const b = $('banner'); b.textContent = big; if (small) b.append(el('small', '', small)); this.bannerT = secs; }
  pop(x: number, y: number, d: number, lucky: boolean, head: boolean) {
    const p = el('div', `pop${lucky ? ' l' : head ? ' h' : ''}`, lucky ? `Lucky! ${d}` : String(d)); p.style.left = `${x + (Math.random() - 0.5) * 26}px`; p.style.top = `${y}px`; $('pops').append(p); setTimeout(() => p.remove(), 820);
  }
  feed(by: number, to: number, w: number, roles: number[], lucky: boolean) {
    const d = el('div'), who = (i: number) => el('span', roles[i < 4 ? 0 : 1] === RAIDER ? 'r' : 'w', this.names[i]);
    if (by >= 0) d.append(who(by), ` ${lucky ? 'lucky ' : ''}${WEAPONS[w]?.name ?? ''} `);
    d.append(who(to)); if (by < 0 || by === to) d.append(' went boom'); $('feed').append(d); while ($('feed').children.length > 4) $('feed').firstChild!.remove(); setTimeout(() => d.remove(), 5000);
  }
  loot(id: string) { toast(LOOT_TEXT[id] ?? id); }

  private map(s: Snap, yaw: number, pos: { x: number; z: number }, mine: number, squad: number) {
    const g = $<HTMLCanvasElement>('map').getContext('2d')!, k = 5.5 / CELL; g.clearRect(0, 0, 176, 198); g.globalAlpha = 0.85; g.drawImage(this.grid, 0, 0); g.globalAlpha = 1;
    const dot = (x: number, z: number, c: string, r = 5) => { g.fillStyle = c; g.strokeStyle = '#16232b'; g.lineWidth = 1.5; g.beginPath(); g.arc(x * k, z * k, r, 0, 7); g.fill(); g.stroke(); };
    for (const c of s.c) { g.fillStyle = '#7b3fa0'; g.fillRect(c[1] * k - 4, c[2] * k - 4, 8, 8); }
    for (const f of s.f) if (f[0] !== mine && f[8] & FLAG.alive) { const own = (f[0] < 4 ? 0 : 1) === squad; if (own || s.rv[squad] > 0) dot(f[1], f[3], own ? '#4fd17a' : '#ff3b1f'); }
    if (s.b.s === 'dropped' && s.roles[squad] === RAIDER || s.b.s === 'planted') dot(s.b.x, s.b.z, '#f6c945', 7);
    g.save(); g.translate(pos.x * k, pos.z * k); g.rotate(-yaw); g.fillStyle = '#fff'; g.strokeStyle = '#16232b'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  private draw(s: Snap, dt: number) {
    const on = s.ph === 'draw', box = $('draw'); box.hidden = !on; document.body.classList.toggle('drawing', on); if (!on) { this.drawKey = ''; return; }
    const key = `${s.r}|${s.sc}|${JSON.stringify(s.me.cards)}`;
    if (key !== this.drawKey) {
      this.drawKey = key; this.wheelT = s.pt > DRAW_TIME - 1 ? 2.2 : 0; this.spin = 0;
      const role = s.roles[this.you < 4 ? 0 : 1];
      $('drawh').textContent = `Round ${s.r}: you are ${role === RAIDER ? 'a Raider' : 'a Warden'}`;
      $('drawp').textContent = role === RAIDER ? 'Plant the Boombox at A or B. Pick a card.' : 'Protect A and B, or unplug the Boombox. Pick a card.';
      $('cards').replaceChildren(...s.me.cards.map((c, i) => this.card(c, i)));
      $('wheel').textContent = '';
    }
    [...$('cards').children].forEach((c, i) => { c.classList.toggle('pick', s.me.picked === i); c.classList.toggle('off', s.me.picked >= 0 && s.me.picked !== i); });
    const w = $('wheel');
    if (this.wheelT > 0) {
      this.wheelT -= dt; if ((this.spin -= dt) <= 0) { this.spin = 0.05 + (2.2 - this.wheelT) * 0.06; w.textContent = TWISTS[Math.floor(Math.random() * TWISTS.length)].name; play('spin'); }
      if (this.wheelT <= 0) { w.textContent = ''; play('crate'); }
    } else if (!w.firstElementChild) w.replaceChildren(TWISTS[s.tw].name, el('small', '', TWISTS[s.tw].blurb));
  }
  private card(c: Card, i: number) {
    const b = el('button', `card${c.gold ? ' gold' : ''}`), img = document.createElement('img'); img.src = this.thumbs[c.w][c.gold ? 1 : 0]; img.alt = ''; b.style.animationDelay = `${i * 0.09}s`;
    b.append(img, el('b', '', `${c.gold ? 'Golden ' : ''}${WEAPONS[c.w].name}`), el('span', '', c.gold ? 'Hits harder, holds more' : WEAPONS[c.w].blurb), el('hr'), el('b', '', PERKS[c.k].name), el('span', '', PERKS[c.k].blurb));
    b.onclick = () => { play('click'); this.onCard(i); }; return b;
  }

  board(s: Snap, title: string, final: boolean) {
    $('boardh').textContent = title; $('boardrow').hidden = !final;
    for (const q of [0, 1]) {
      const t = $(`tb${q}`), cap = el('caption', '', `${roleName(s.roles[q])}: ${s.sc[q]}`), head = el('tr'); head.append(el('th', '', 'Player'), el('th', '', 'KO'), el('th', '', 'Out'));
      const rows = s.f.slice(q * 4, q * 4 + 4).sort((a, b) => b[10] - a[10]).map((f) => { const r = el('tr', f[0] === this.you ? 'me' : ''); r.append(el('td', '', this.names[f[0]]), el('td', '', String(f[10])), el('td', '', String(f[11]))); return r; });
      t.replaceChildren(cap, head, ...rows);
    }
    $('board').hidden = false;
  }

  lobby(players: LobbyPlayer[], you: number, host: number, onSquad: (n: 0 | 1) => void) {
    for (const q of [0, 1] as const) {
      const box = $(`sq${q}`), list = players.filter((p) => p.squad === q);
      box.replaceChildren(el('h3', '', q ? 'Start as Wardens' : 'Start as Raiders'), ...list.map((p) => el('div', '', `${p.name}${p.id === you ? ' (you)' : ''}${p.id === host ? ', host' : ''}`)), ...Array.from({ length: 4 - list.length }, () => el('div', 'bot', 'Bot')));
      box.onclick = () => onSquad(q);
    }
  }
}
