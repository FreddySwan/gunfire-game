// Crates and barrels that can break. Each leaves scraps behind.
import type { GameMap } from '../sim/map.ts';
import type { Props } from './props.ts';

export class Cover {
  private seen = '';
  constructor(map: GameMap, private props: Props) { void map; }
  /** Shows what stands and what is broken. True when something changed. */
  sync(map: GameMap) { if (map.broken === this.seen) return false; this.seen = map.broken; for (const n of this.props.standing.keys()) this.props.swap(n, !map.standing(n)); return true; }
}
