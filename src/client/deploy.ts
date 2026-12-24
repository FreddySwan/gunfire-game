// The screen before the match and after a knockout: class, main weapon and the place to come back to.
import { AUTO_DEPLOY, CLASSES, READY_TIME, RESPAWN_TIME, SCORE_GOAL, SKILLS, SQUAD_SIZE } from '../sim/config.ts';
import { CELL, MAPS, type GameMap } from '../sim/map.ts';
import { FLAG, type Snap } from '../sim/protocol.ts';
import { play } from './audio.ts';
import { armRow, classIcon, pickClass } from './classes.ts';
import { $, drawMap, el, sideClass } from './hud.ts';
import { t } from './i18n.ts';

/** Seconds that a knockout stays in view before the screen opens. */
const LOOK_BACK = 1.3;

export class Deploy {
  /** Asks to come back at a point or, with -1, at the base. */
  onGo = (_: number) => {};
  open = false;
  private map: GameMap = MAPS[0]; private you = 0;
  /** What was tapped last, until the server confirms it: class and weapon, and whether to come back. */
  private want: [number, number] | null = null; private went = false;
  /** Where to come back, and whether the player chose that place. */
  private at = -1; private chosen = false; private shown = ''; private sec = -1; private by = '';

  constructor() { $('dgo').onclick = () => this.go(); }
  setMap(m: GameMap) { this.map = m; drawMap($<HTMLCanvasElement>('dplan'), m); $('deploy').style.setProperty('--w', String(m.w / m.h)); }
  /** Who knocked the player out, for the line under the heading. */
  outBy(name: string) { this.by = name; }
  close() { this.open = false; $('deploy').hidden = true; document.body.classList.remove('deploying'); }

  /** Number keys choose a class. */
  digit(i: number) { const b = $('dcls').children[i] as HTMLButtonElement | undefined; if (this.open && b && !b.disabled) b.click(); }
  go() { if (!this.open || this.went) return; this.went = true; play('click'); this.onGo(this.at); }

  frame(s: Snap, you: number) {
    const ready = s.ph === 'ready', me = s.me, dead = s.ph === 'live' && !(s.f[you][8] & FLAG.alive), on = ready || (dead && me.wait < RESPAWN_TIME - LOOK_BACK);
    if (on !== this.open) {
      this.open = on; $('deploy').hidden = !on; $('deploy').classList.toggle('ready', ready); document.body.classList.toggle('deploying', on);
      if (on) { this.want = null; this.went = false; this.chosen = false; this.shown = ''; this.sec = -1; this.you = you; document.exitPointerLock?.(); }
    }
    if (!on) return;
    const squad = this.you < SQUAD_SIZE ? 0 : 1; if (this.want && this.want[0] === me.next && this.want[1] === me.narm) this.want = null; if (me.ready) this.went = true;
    const [cls, arm] = this.want ?? [me.next, me.narm], c = CLASSES[cls], free = (k: number) => k < 0 || (s.p[k][0] === squad && !s.p[k][3 - squad]);
    if (!this.chosen || !free(this.at)) { this.chosen = false; const best = this.front(s, squad, free); if (best !== this.at) { this.at = best; if (this.went && !ready) this.onGo(best); } }

    // The parts that a click can hit are only rebuilt when something about them changed.
    const poor = CLASSES.map((q) => q.price > me.pts), key = `${cls},${arm}|${poor}|${ready}|${this.at}|${s.p.map((q, i) => `${q[0]}${free(i)}`)}`;
    if (key !== this.shown) {
      this.shown = key; const pick = (i: number, a: number) => { this.want = [i, a]; pickClass(i, a); };
      $('dcls').replaceChildren(...CLASSES.map((q, i) => {
        const b = el('button', `${i === cls ? 'on' : ''}${q.price ? ' elite' : ''}`) as HTMLButtonElement; b.disabled = poor[i]; b.title = t(q.blurb); b.setAttribute('aria-pressed', String(i === cls)); b.append(classIcon(i), el('span', '', t(q.name))); if (q.price) b.append(el('b', 'pts', String(q.price)));
        b.onclick = () => { play('click'); pick(i, 0); }; return b;
      }));
      armRow($('darms'), cls, arm, (a) => pick(cls, a));
      const k = SKILLS[c.skill]; $('dabout').replaceChildren(el('b', '', `${t(c.blurb)}. `), `${t(k.name)}: ${t(k.blurb)}.`, ...(c.flaw ? [el('em', 'flaw', `${t('Weakness')}: ${t(c.flaw)}.`)] : []));
      const home = this.map.spawns[squad].reduce((a, q) => [a[0] + q[0] / this.map.spawns[squad].length, a[1] + q[1] / this.map.spawns[squad].length], [0, 0]);
      const spot = (at: number, name: string, x: number, z: number, side: number) => {
        const b = el('button', `spot ${sideClass(side)}${at === this.at ? ' on' : ''}`, name) as HTMLButtonElement; b.style.left = `${(x / CELL / this.map.w) * 100}%`; b.style.top = `${(z / CELL / this.map.h) * 100}%`; b.disabled = !free(at); b.setAttribute('aria-pressed', String(at === this.at)); b.setAttribute('aria-label', at < 0 ? t('Base') : t('Point {s}', { s: name }));
        b.onclick = () => { play('click'); this.at = at; this.chosen = true; if (this.went && !ready) this.onGo(at); }; return b;
      };
      const base = spot(-1, '', home[0], home[1], squad); base.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7M6.500 9.500V20h11V9.500"/></svg>';
      $('dspots').replaceChildren(...this.map.points.map((p, i) => spot(i, p.name, p.x, p.z, s.p[i][0])), base);
      $('dwhere').textContent = ready ? t(this.map.name) : t('You come back here: {s}', { s: this.at < 0 ? t('Base') : t('Point {s}', { s: this.map.points[this.at].name }) });
    }

    const put = (id: string, v: string) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
    put('deployh', t(ready ? 'Choose your class' : 'Back into the fight')); put('deployp', ready ? t('Take the points and hold them. The first side with {n} wins.', { n: SCORE_GOAL }) : this.by ? t('Knocked out by {n}', { n: this.by }) : t('Knocked out')); put('have', t('{n} points', { n: me.pts }));
    const wait = me.wait > 0 && !ready, left = ready ? s.pt : wait ? me.wait : me.auto, sec = Math.max(0, Math.ceil(left)), ring = $('count'); ring.style.setProperty('--p', String(Math.max(0, Math.min(1, left / (ready ? READY_TIME : wait ? RESPAWN_TIME : AUTO_DEPLOY - RESPAWN_TIME)))));
    if (sec !== this.sec) { this.sec = sec; ring.firstElementChild!.textContent = String(sec); ring.classList.toggle('hot', !wait && sec <= 3); if (!wait && sec <= 3 && sec > 0) play('tick'); }
    const go = $<HTMLButtonElement>('dgo'); go.classList.toggle('wait', this.went); go.disabled = this.went; put('dgo', this.went ? (ready ? t('Ready. Waiting for the others') : t('Coming back')) : t(ready ? 'Ready' : 'Deploy'));
  }
  /** The free place that is closest to a point somebody still has to take. */
  private front(s: Snap, squad: number, free: (k: number) => boolean) {
    const all = this.map.points, open = all.filter((_, i) => s.p[i][0] !== squad); let best = -1, near = Infinity; if (!open.length) return -1;
    all.forEach((p, i) => { if (!free(i)) return; const d = Math.min(...open.map((q) => Math.hypot(q.x - p.x, q.z - p.z))); if (d < near) { near = d; best = i; } }); return best;
  }
}
