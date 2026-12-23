// Shows what the player's own shots did: a mark around the crosshair, and a number with a health bar beside the target.
import { $ } from './hud.ts';
import { t } from './i18n.ts';

/** From weakest to strongest. A stronger result is not covered by a weaker one that comes right after it. */
export type HitKind = 'metal' | 'guard' | 'armor' | 'plain' | 'head' | 'lucky' | 'ko';
const RANK: HitKind[] = ['metal', 'guard', 'armor', 'plain', 'head', 'lucky', 'ko'];
export interface Shown { x: number; y: number; d: number }
interface Card { e: HTMLElement; num: HTMLElement; hp: HTMLElement; ghost: HTMLElement; arm: HTMLElement; sum: number; t: number; kind: HitKind; at: [number, number, number]; out: boolean }

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Seconds a card stays after the last hit. Hits within that time add up. */
const STAY = 1.25;

export class Hits {
  private cards = new Map<number, Card>(); private markT = 0; private rank = -1;

  /** Four ticks around the crosshair. They open wider the more a hit did. */
  mark(kind: HitKind, d = 20) {
    const r = RANK.indexOf(kind), m = $('mark'); if (this.markT > 0 && r < this.rank) return; this.rank = r; this.markT = kind === 'ko' ? 0.5 : kind === 'lucky' || kind === 'head' ? 0.22 : 0.1;
    m.className = ''; void m.offsetWidth; m.style.setProperty('--s', (kind === 'ko' ? 1.5 : 0.85 + Math.min(0.55, d / 110)).toFixed(2)); m.className = `go ${kind}`;
  }

  /** `id` keeps the cards of targets apart. `hp` and `armor` are what is left, from 0 to 1. */
  add(id: number, d: number, kind: HitKind, at: [number, number, number], hp: number, armor: number) {
    let c = this.cards.get(id);
    if (!c) {
      const e = el('div', 'hit'), num = el('b'), bar = el('i'), arm = el('u', 'arm'), hpE = el('u', 'hp'), ghost = el('u', 'ghost'); bar.append(ghost, hpE); e.append(num, arm, bar); $('pops').append(e);
      c = { e, num, hp: hpE, ghost, arm, sum: 0, t: 0, kind, at, out: false }; this.cards.set(id, c);
    }
    c.sum += d; c.t = STAY; c.at = at; c.kind = kind; c.e.className = `hit ${kind}`; c.num.textContent = String(c.sum); if (kind === 'lucky' || kind === 'guard') c.num.append(el('small', '', t(kind === 'lucky' ? 'critical' : 'Blocked')));
    c.hp.style.width = c.ghost.style.width = `${(hp * 100).toFixed(0)}%`; c.arm.style.width = `${(armor * 100).toFixed(0)}%`;
    c.num.getAnimations().forEach((a) => a.cancel()); c.num.animate([{ transform: `scale(${kind === 'head' || kind === 'lucky' ? 1.7 : 1.35})` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
  }
  ko(id: number) { const c = this.cards.get(id); if (!c) return; c.t = 0.8; c.out = true; c.e.className = 'hit ko'; c.hp.style.width = c.ghost.style.width = c.arm.style.width = '0'; }

  /** `where` gives the place of a target the player can see. Without it the card stays where the hit was. */
  frame(dt: number, where: (id: number) => [number, number, number] | null, show: (x: number, y: number, z: number) => Shown | null) {
    this.markT -= dt;
    for (const [id, c] of this.cards) {
      if ((c.t -= dt) <= 0) { c.e.remove(); this.cards.delete(id); continue; }
      if (!c.out) c.at = where(id) ?? c.at; const p = show(...c.at); c.e.style.visibility = p ? '' : 'hidden'; if (!p) continue;
      // Beside the target, never on top of it. The closer it is, the further to the side.
      const side = Math.min(110, 26 + 210 / Math.max(1, p.d)), x = Math.min(innerWidth - 84, p.x + side), rise = c.out ? (0.8 - c.t) * 26 : 0;
      c.e.style.transform = `translate(${x.toFixed(1)}px,${(Math.max(60, p.y) - rise).toFixed(1)}px)`; c.e.style.opacity = Math.min(1, c.t * 4).toFixed(2);
    }
  }
  clean() { for (const c of this.cards.values()) c.e.remove(); this.cards.clear(); $('mark').className = ''; this.markT = 0; }
}
