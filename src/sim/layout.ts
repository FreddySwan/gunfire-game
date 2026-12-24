// Turns the compact plan of a map into its full size: everything moves apart, and cover fills the space in between.
import type { MapDef, Prop, Rect, Cell, Fence } from './map.ts';

/** Fighters per squad that need a place to start. */
const SPAWNS = 6;
/** Nobody should have to walk further than this many cells to an ammo box. */
const AMMO_REACH = 24;
/** Sites grow less than the yards around them, so that they can still be held. */
const SITE_SHARE = 0.72;
/** How many cells of free floor have to lie between two groups of cover. */
const APART = 3;

/** One fence for this many cells of floor, at most. */
const FENCE_SHARE = 75;

/** Groups of cover: what stands where, seen from the first cell. */
const GROUPS: [Prop, number, number][][] = [
  [['crate', 0, 0], ['tall', 1, 0], ['crate', 1, 1]], [['counter', 0, 0], ['counter', 1, 0], ['counter', 2, 0]], [['tall', 0, 0], ['crate', 0, 1]],
  [['vat', 0, 0], ['vat', 1, 0]], [['crate', 0, 0], ['crate', 1, 0]], [['counter', 0, 0], ['counter', 0, 1]], [['tall', 0, 0], ['tall', 1, 0], ['crate', 0, 1]],
  [['crate', 0, 0], ['barrel', 1, 0]], [['counter', 0, 0], ['crate', 0, 1], ['counter', 0, 2]], [['tall', 0, 0]], [['barrel', 0, 0], ['barrel', 0, 1]],
];

const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** `size` times as wide and as long. The same plan always gives the same map, on every device. */
export function grow(plan: MapDef, size: number): MapDef {
  const e = (v: number) => Math.round(v * size), rect = ([x, y, w, h]: Rect): Rect => [e(x), e(y), e(x + w) - e(x), e(y + h) - e(y)], middle = ([x, y]: Cell): Cell => [Math.floor((x + 0.5) * size), Math.floor((y + 0.5) * size)];
  const [W, H] = [e(plan.size[0]), e(plan.size[1])], open = [...plan.open, ...(plan.alleys ?? [])].map(rect), blocks = (plan.blocks ?? []).map(rect);
  const raised = (plan.raised ?? []).map(([q, top]): [Rect, number] => [rect(q), top]), stairs = (plan.stairs ?? []).map(([q, way, top]): [Rect, typeof way, number] => [rect(q), way, top]), ice = (plan.ice ?? []).map(rect);

  // What is where: -1 wall, 0 ground, otherwise the number of a raised floor. `kept` stays free of cover.
  const level = new Int8Array(W * H).fill(-1), taken = new Uint8Array(W * H), kept = new Uint8Array(W * H);
  const fill = ([x, y, w, h]: Rect, a: Int8Array | Uint8Array, v: number) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) a[j * W + i] = v; };
  const around = ([x, y]: Cell, r: number) => fill([x - r, y - r, 2 * r + 1, 2 * r + 1], kept, 1);
  for (const q of open) fill(q, level, 0);
  raised.forEach(([q], n) => fill(q, level, q.length ? n + 1 : 0));
  stairs.forEach(([q], n) => { fill(q, level, 60 + n); const [x, y, w, h] = q; fill([x - 2, y - 2, w + 4, h + 4], kept, 1); });
  for (const q of blocks) fill(q, level, -1);
  const free = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && level[y * W + x] >= 0 && !taken[y * W + x];
  /** The free cell closest to where the plan wants something. */
  const near = ([x, y]: Cell, ok: (x: number, y: number) => boolean = free): Cell => { for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && ok(x + i, y + j)) return [x + i, y + j]; return [x, y]; };

  const props: Partial<Record<Prop, Cell[]>> = {};
  const put = (prop: Prop, x: number, y: number) => { if (!free(x, y)) return; (props[prop] ??= []).push([x, y]); taken[y * W + x] = 1; };
  // The bunker keeps its size in the middle of its old place. Rows and tanks grow with the map.
  const rides = plan.props.ride ?? [];
  if (rides.length) { const x0 = Math.min(...rides.map((c) => c[0])), y0 = Math.min(...rides.map((c) => c[1])), w = Math.max(...rides.map((c) => c[0])) - x0 + 1, h = Math.max(...rides.map((c) => c[1])) - y0 + 1, x = Math.round((x0 + w / 2) * size - w / 2), y = Math.round((y0 + h / 2) * size - h / 2); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put('ride', x + i, y + j); }
  const spots = { crates: plan.crates, ammo: plan.ammo };
  for (const c of plan.pads ?? []) around(middle(c), 2);
  for (const q of ice) fill(q, kept, 1);
  const spawns = plan.spawns.map((list) => {
    const out: Cell[] = [];
    for (let n = 0; n < SPAWNS; n++) { const [x, y] = middle(list[n % list.length]); out.push(near([x + (n < list.length ? 0 : 2), y], (i, j) => free(i, j) && out.every(([a, b]) => Math.abs(a - i) + Math.abs(b - j) >= 2))); }
    for (const c of out) around(c, 2); return out;
  });
  for (const [prop, cells] of Object.entries(plan.props) as [Prop, Cell[]][]) {
    if (prop === 'ride') continue;
    for (const c of cells) { const [x, y, w, h] = rect([...c, 1, 1]), [i, j] = middle(c); if (prop === 'vat' || prop === 'counter') for (let n = 0; n < h; n++) for (let m = 0; m < w; m++) { if (prop === 'vat' || !n) put(prop, x + m, y + n); } else if (!kept[j * W + i]) put(prop, i, j); }
  }
  const crates = spots.crates.map((c) => near(middle(c))), ammo = spots.ammo.map((c) => near(middle(c)));
  for (const c of crates) around(c, 1);

  // Steps from the nearest ammo box. A new box goes to the farthest cell until every place is close enough to one.
  const steps = (from: Cell[]) => { const d = new Uint16Array(W * H).fill(65535), q = from.map(([x, y]) => y * W + x); for (const c of q) d[c] = 0; for (let n = 0; n < q.length; n++) for (const k of [-1, 1, -W, W]) { const c = q[n] + k; if (d[c] === 65535 && free(c % W, Math.floor(c / W))) { d[c] = d[q[n]] + 1; q.push(c); } } return d; };
  for (let n = 0; n < 12; n++) { const d = steps(ammo); let far = -1; d.forEach((v, c) => { if (v < 65535 && v > AMMO_REACH && (far < 0 || v > d[far])) far = c; }); if (far < 0) break; ammo.push([far % W, Math.floor(far / W)]); }
  for (const c of ammo) around(c, 1);

  // Cover goes wherever a group fits with free floor on every side, or with its back to a wall.
  const roll = random([...plan.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)), cells = [...level.keys()].filter((c) => level[c] >= 0);
  for (let n = cells.length - 1; n > 0; n--) { const k = Math.floor(roll() * (n + 1)); [cells[n], cells[k]] = [cells[k], cells[n]]; }
  for (const c of cells) {
    const x = c % W, y = Math.floor(c / W), turn = roll() < 0.5, group = GROUPS[Math.floor(roll() * GROUPS.length)].map(([p, i, j]): [Prop, number, number] => (turn ? [p, x + j, y + i] : [p, x + i, y + j]));
    const x0 = Math.min(...group.map((q) => q[1])), x1 = Math.max(...group.map((q) => q[1])), y0 = Math.min(...group.map((q) => q[2])), y1 = Math.max(...group.map((q) => q[2]));
    let ok = true, walls = 0;
    for (let j = y0 - APART; ok && j <= y1 + APART; j++) for (let i = x0 - APART; i <= x1 + APART; i++) {
      const out = Math.max(x0 - i, i - x1, y0 - j, j - y1, 0), k = i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i, wall = k < 0 || level[k] < 0;
      if (!wall && taken[k]) { ok = false; break; }
      if (out > 2) continue;
      if (out <= 0 ? wall || kept[k] || level[k] !== level[c] : !wall && level[k] !== level[c]) { ok = false; break; }
      // One side may touch a wall. A gap of a single cell between cover and a wall would only catch people.
      if (wall) walls |= i < x0 ? 1 : i > x1 ? 2 : j < y0 ? 4 : 8;
      if (wall && out === 2 && (i < x0 ? level[j * W + i + 1] : i > x1 ? level[j * W + i - 1] : j < y0 ? level[(j + 1) * W + i] : level[(j - 1) * W + i]) >= 0) { ok = false; break; }
    }
    if (!ok || (walls & (walls - 1)) !== 0) continue;
    for (const [p, i, j] of group) put(p, i, j);
  }

  // Fences come last, across whatever is still free. There is room on both sides, so they can be vaulted from either.
  const fences: Fence[] = [...(plan.fences ?? [])], most = cells.length / FENCE_SHARE, spot = random([...plan.id].reduce((a, c) => a * 37 + c.charCodeAt(0), 11)), ends: Cell[] = []; let made = 0;
  for (let n = cells.length - 1; n > 0; n--) { const k = Math.floor(spot() * (n + 1)); [cells[n], cells[k]] = [cells[k], cells[n]]; }
  for (const long of [4, 3, 2]) for (const c of cells) {
    if (made >= (most * (7 - long)) / 5) break;
    const x = c % W, y = Math.floor(c / W), wide = ((x * 7 + y * 13) & 1) === 0, at = (n: number, side: number): Cell => (wide ? [x + n, y + side] : [x + side, y + n]);
    if (ends.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 9)) continue;
    let ok = true; for (let n = 0; ok && n < long; n++) for (const side of [-2, -1, 0, 1]) { const [i, j] = at(n, side); if (!free(i, j) || kept[j * W + i] || level[j * W + i] !== level[c]) { ok = false; break; } }
    if (!ok) continue;
    const solid = spot() < 0.5; made++; ends.push([x, y]); for (let n = 0; n < long; n++) { const [i, j] = at(n, 0); fences.push({ x: i, y: j, side: wide ? 'n' : 'w', solid }); }
  }

  const sites = plan.sites.map((q): Rect => { const [x, y, w, h] = rect(q), a = Math.round(w * SITE_SHARE), b = Math.round(h * SITE_SHARE); return [x + ((w - a) >> 1), y + ((h - b) >> 1), a, b]; }) as [Rect, Rect];
  return { ...plan, size: [W, H], grown: size, open, blocks, alleys: [], raised, stairs, ice, props, fences, sites, spawns: spawns as [Cell[], Cell[]], crates, ammo, middle: rect(plan.middle), pads: (plan.pads ?? []).map(middle) };
}
