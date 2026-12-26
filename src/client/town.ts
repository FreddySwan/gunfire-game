// Turns the solid cells of a map into houses, halls, containers and walls.
import { CELL, WALL, type GameMap } from '../sim/map.ts';
import { Grid, type Look, type P3, type Soup } from './soup.ts';

export const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5; return s - Math.floor(s); };
/** How the houses of a map look. */
export interface Style {
  /** Fronts to pick from, the trim along edges, and the plinth. */
  walls: Look[]; trim: Look; base: Look; roof: Look;
  /** Shutters, doors and window frames. */
  paints: P3[]; frame: P3;
  /** Share of houses with one more storey, of windows with light, and of long halls with gates. */
  tall: number; lit: number; halls: number;
  /** Colours of shipping containers, where a map has them. */
  boxes?: P3[]; snow?: boolean;
}
export interface House { x: number; y: number; w: number; h: number; top: number; kind: 'house' | 'hall' | 'box' | 'fence'; n: number; wall: Look }
/** Something ready-made on a wall or beside it: model, place, turn, size and colour. */
export interface Thing { model: string; x: number; y: number; z: number; turn: number; size?: number | P3; tint?: P3 }

/** Cuts the solid part of a map into right-angled plots. */
export function plots(map: GameMap, style: Style): House[] {
  const { w: W, h: H } = map, solid = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && map.heights[j * W + i] === WALL, near = new Uint8Array(W * H), used = new Uint8Array(W * H), out: House[] = [];
  // Only what can be seen from somewhere needs a house.
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!solid(i, j)) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (solid(i + a, j + b)) near[(j + b) * W + i + a] = 1;
  const free = (i: number, j: number) => solid(i, j) && !used[j * W + i];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!free(i, j) || !near[j * W + i]) continue;
    let mw = 1; while (free(i + mw, j) && mw < 40) mw++; let mh = 1; while (free(i, j + mh) && mh < 40) mh++;
    // A block that stands alone stays whole up to a point; long rows are split into houses.
    const n = out.length + 1, cut = (m: number, r: number) => (m <= 7 ? m : Math.min(m, 4 + Math.floor(r * 4)) + (m - (4 + Math.floor(r * 4)) < 3 ? m - (4 + Math.floor(r * 4)) : 0)); let w = cut(mw, rnd(n * 3.1)), h = 1;
    const row = (y: number) => { for (let a = 0; a < w; a++) if (!free(i + a, y)) return false; return true; }; while (h < cut(mh, rnd(n * 5.7)) && row(j + h)) h++;
    const thin = Math.min(w, h), long = Math.max(w, h), alone = [...Array(w)].every((_, a) => !solid(i + a, j - 1) && !solid(i + a, j + h)) && [...Array(h)].every((_, b) => !solid(i - 1, j + b) && !solid(i + w, j + b));
    const kind = style.boxes && alone && ((thin <= 3 && long >= 3 && long <= 9) || (thin === 4 && long <= 6)) ? 'box' : thin === 1 ? 'fence' : long >= 5 && thin >= 4 && rnd(n * 9.3) < style.halls ? 'hall' : 'house';
    const top = kind === 'fence' ? WALL + 0.02 : kind === 'box' ? 4.24 : kind === 'hall' ? 5.6 + rnd(n) * 1.6 : rnd(n * 7.9) < style.tall && thin > 2 ? 7.1 + rnd(n) * 0.5 : 4.15 + rnd(n) * 0.5;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) used[(j + b) * W + i + a] = 1;
    out.push({ x: i, y: j, w, h, top, kind, n, wall: style.walls[Math.floor(rnd(n * 2.3 + W) * style.walls.length)] });
  }
  return out;
}

const mul = (a: P3 | undefined, k: number): P3 => { const c = a ?? [1, 1, 1]; return [c[0] * k, c[1] * k, c[2] * k]; };
const IRON: Look = { s: 'rust_coarse_01', size: 1.2, c: [0.5, 0.48, 0.46], metal: 0.35 }, GLASS: Look = { s: 'plain', c: [0.05, 0.06, 0.07], metal: 0.25 }, LIT: Look = { s: 'plain', c: [1, 0.72, 0.38], glow: 0.13 }, DARK: Look = { s: 'plain', c: [0.025, 0.024, 0.022] };

/** One side of a cell that people can see. `u` runs along the wall to the right as seen from outside. */
export interface Face { x: number; z: number; ux: number; uz: number; nx: number; nz: number; turn: number; floor: number; left: boolean; right: boolean; blocked: boolean }

/** What is in a piece of wall one cell wide. */
export type Bay = 'gate' | 'door' | 'window' | 'bare';
/** A window or door made elsewhere: the hole it needs in the wall, half its width and from where to where. */
export interface Fit { half: number; v0: number; v1: number; deep: number }
/** What a piece of wall is about to get. `free` says that nothing is planned there. */
export interface Ask { what: 'window' | 'upper' | 'door'; free: boolean; lit: boolean; k: number; i: number; n: number }
/** `more` is told about every side of a house once it stands, to add to it. `own` may put windows and doors of its own in. */
export function town(map: GameMap, style: Style, houses: House[], big: Grid, small: Grid, things: Thing[], more?: (q: House, run: Face[], bays: Bay[]) => void, own?: (q: House, f: Face, ask: Ask) => Fit | null) {
  const { w: W, h: H } = map, owner = new Int32Array(W * H).fill(-1); houses.forEach((q, n) => { for (let b = 0; b < q.h; b++) for (let a = 0; a < q.w; a++) owner[(q.y + b) * W + q.x + a] = n; });
  const solid = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || map.heights[j * W + i] === WALL, roofAt = (i: number, j: number) => { const k = i < 0 || j < 0 || i >= W || j >= H ? -1 : owner[j * W + i]; return k < 0 ? WALL : houses[k].top; };
  for (const q of houses) {
    if (q.kind === 'box') { stack(q); continue; }
    const S = big.at((q.x + q.w / 2) * CELL, (q.y + q.h / 2) * CELL), x0 = q.x * CELL, x1 = x0 + q.w * CELL, z0 = q.y * CELL, z1 = z0 + q.h * CELL;
    S.quad([[x0, q.top, z1], [x1, q.top, z1], [x1, q.top, z0], [x0, q.top, z0]], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], style.roof);
    for (const [di, dj] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const n = di ? q.h : q.w; let run: Face[] = [];
      for (let k = 0; k <= n; k++) {
        // Walk so that the wall runs to the right as seen from outside.
        const t = dj === 1 || di === -1 ? k : n - 1 - k, i = di ? (di > 0 ? q.x + q.w - 1 : q.x) : q.x + t, j = di ? q.y + t : dj > 0 ? q.y + q.h - 1 : q.y, ni = i + di, nj = j + dj, here = k < n && !solid(ni, nj);
        if (here) { const ux = dj, uz = -di, c = nj * W + ni; run.push({ x: (i + 0.5 + di / 2) * CELL, z: (j + 0.5 + dj / 2) * CELL, ux, uz, nx: di, nz: dj, turn: Math.atan2(di, dj), floor: map.floor[c], left: solid(ni - ux, nj - uz), right: solid(ni + ux, nj + uz), blocked: map.heights[c] > map.floor[c] }); }
        else {
          if (run.length) { front(q, run); run = []; }
          // A lower neighbour leaves the upper part of this side bare.
          if (k < n) { const low = roofAt(ni, nj); if (low < q.top - 0.05 && owner[Math.max(0, nj) * W + Math.max(0, ni)] >= 0) { const f: Face = { x: (i + 0.5 + di / 2) * CELL, z: (j + 0.5 + dj / 2) * CELL, ux: dj, uz: -di, nx: di, nz: dj, turn: 0, floor: low, left: false, right: false, blocked: true }; piece(big.at(f.x, f.z), f, -1, 1, low, q.top, q.wall, 0.9, 1, 0.3, 0); } }
        }
      }
    }
  }

  function place(f: Face, u: number, y: number, o: number): P3 { return [f.x + f.ux * u + f.nx * o, y, f.z + f.uz * u + f.nz * o]; }
  /** Flat bit of wall between two places along the face. Light fades towards the floor and in inner corners. */
  function piece(S: Soup, f: Face, u0: number, u1: number, y0: number, y1: number, look: Look, a0: number, a1: number, d0 = 0, d1 = 0, out = 0) {
    if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return; const w = f.x * f.ux + f.z * f.uz, side = (u: number) => (f.left && u < -0.99 ? 0.62 : 1) * (f.right && u > 0.99 ? 0.62 : 1);
    S.quad([place(f, u0, y0, out), place(f, u1, y0, out), place(f, u1, y1, out), place(f, u0, y1, out)], [f.nx, 0, f.nz], [[w + u0, -y0], [w + u1, -y0], [w + u1, -y1], [w + u0, -y1]], look, [a0 * side(u0), a0 * side(u1), a1 * side(u1), a1 * side(u0)], [d0, d0, d1, d1]);
  }
  /** Wall with a hole. The sides of the hole go in by `deep`; what fills it is up to the caller. */
  function hole(S: Soup, f: Face, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, look: Look, deep: number, d0: number) {
    const a = (y: number) => 0.62 + 0.38 * Math.min(1, (y - f.floor) / 1.3), d = (y: number) => d0 * Math.max(0, 1 - (y - f.floor) / 2.2) + 0.08;
    piece(S, f, -1, 1, y0, v0, look, a(y0), a(v0), d(y0), d(v0) + 0.25); piece(S, f, -1, 1, v1, y1, look, a(v1), a(y1), d(v1), d(y1) + 0.2); piece(S, f, -1, u0, v0, v1, look, a(v0), a(v1), d(v0), d(v1)); piece(S, f, u1, 1, v0, v1, look, a(v0), a(v1), d(v0), d(v1));
    const P = (u: number, y: number, o: number) => place(f, u, y, o), R: Look = { ...look, c: mul(look.c, 0.9) };
    S.quad([P(u0, v0, 0), P(u0, v0, -deep), P(u0, v1, -deep), P(u0, v1, 0)], [f.ux, 0, f.uz], [[0, -v0], [deep, -v0], [deep, -v1], [0, -v1]], R, [0.8, 0.5, 0.45, 0.75]); S.quad([P(u1, v0, -deep), P(u1, v0, 0), P(u1, v1, 0), P(u1, v1, -deep)], [-f.ux, 0, -f.uz], [[0, -v0], [deep, -v0], [deep, -v1], [0, -v1]], R, [0.5, 0.8, 0.75, 0.45]);
    S.quad([P(u0, v1, 0), P(u0, v1, -deep), P(u1, v1, -deep), P(u1, v1, 0)].reverse() as P3[], [0, -1, 0], [[u1, 0], [u1, deep], [u0, deep], [u0, 0]], R, [0.6, 0.4, 0.4, 0.6]); S.quad([P(u0, v0, 0), P(u1, v0, 0), P(u1, v0, -deep), P(u0, v0, -deep)], [0, 1, 0], [[u0, 0], [u1, 0], [u1, -deep], [u0, -deep]], R, [0.95, 0.95, 0.6, 0.6], [0.4, 0.4, 0.4, 0.4]);
  }
  function pane(S: Soup, f: Face, u0: number, u1: number, v0: number, v1: number, o: number, look: Look, ao = 0.7) { S.quad([place(f, u0, v0, o), place(f, u1, v0, o), place(f, u1, v1, o), place(f, u0, v1, o)], [f.nx, 0, f.nz], [[u0, -v0], [u1, -v0], [u1, -v1], [u0, -v1]], look, [ao, ao, ao * 0.75, ao * 0.75]); }

  /** Everything on one side of a house, planned as a whole so that windows line up. */
  function front(q: House, run: Face[]) {
    const n = run.length, k = rnd(q.n * 3.7 + run[0].nx * 5 + run[0].nz * 11), S = (f: Face) => big.at(f.x, f.z), D = (f: Face) => small.at(f.x, f.z), wall = q.wall, paint = style.paints[Math.floor(rnd(q.n * 8.8) * style.paints.length)], off = Math.floor(k * 2), bays: Bay[] = run.map(() => 'bare'), door = n > 1 && k < 0.8 ? 1 + Math.floor(rnd(q.n + k * 9) * (n - 2)) : -1, gate = q.kind === 'hall' && n >= 4 ? 1 + Math.floor(k * (n - 3)) : -1;
    run.forEach((f, i) => {
      const s = S(f), y0 = f.floor, r = rnd(f.x * 3.3 + f.z * 7.1), P = (u: number, y: number, o: number) => place(f, u, y, o), box = (to: Soup, u: number, y: number, o: number, w: number, h: number, d: number, look: Look, x: { ao?: number; dirt?: number; open?: string } = {}) => to.box(P(u, y, o), w, h, d, f.turn, look, x);
      if (q.kind === 'fence') {
        // Concrete slabs between posts, with wire on top
        piece(s, f, -1, 1, y0, q.top, wall, 0.6, 1, 0.8, 0.15); box(s, -1, y0, 0.03, 0.2, q.top - y0 + 0.08, 0.1, style.base, { open: 'bd', dirt: 0.4 }); for (const y of [1.35, 2.7]) box(D(f), 0, y, 0.008, 2, 0.04, 0.02, { ...style.base, c: mul(style.base.c, 0.55) }, { open: 'blrd' });
        if (r < 0.5) for (let m = 0; m < 6; m++) coil(D(f), P(-0.83 + m * 0.333, q.top + 0.24, -0.08), f.turn, m); return;
      }
      const y1 = q.top, top_ = q.top > 6.6 ? 3.55 : q.top, storey = 3.55, upper = y1 > 6.6, win = !f.blocked && top_ - y0 > 2.9 && (i + off) % 2 === 0 && n > 1 && r < 0.86, dirt = 0.75;
      const window = (v0: number, v1: number, lit: boolean, shut: number) => {
        const u = 0.56; box(D(f), 0, v0 - 0.09, 0.05, 1.36, 0.09, 0.2, style.trim, { open: 'b' }); pane(s, f, -u, u, v0, v1, -0.13, lit ? LIT : GLASS);
        const fr: Look = { s: 'plain', c: style.frame }; for (const x of [-u + 0.03, 0, u - 0.03]) box(D(f), x, v0, -0.1, 0.06, v1 - v0, 0.05, fr, { open: 'bud', ao: 0.7 }); for (const y of [v0, v0 + (v1 - v0) * 0.62, v1 - 0.06]) box(D(f), 0, y, -0.1, 2 * u, 0.055, 0.05, fr, { open: 'blr', ao: 0.7 });
        if (shut < 0.3) { for (const e of [-1, 1]) { box(D(f), e * 0.87, v0, 0.03, 0.56, v1 - v0, 0.045, { s: 'brown_planks_09', size: 1, c: paint }, { open: 'b', dirt: 0.35 }); for (let m = 0; m < 3; m++) box(D(f), e * 0.87, v0 + 0.12 + m * ((v1 - v0 - 0.3) / 2), 0.06, 0.5, 0.05, 0.02, IRON, { open: 'bd' }); } }
        else if (shut < 0.42) for (let m = 0; m < 4; m++) box(D(f), (rnd(m + r) - 0.5) * 0.08, v0 + 0.08 + m * 0.33, 0.025, 1.4, 0.17, 0.03, { s: 'brown_planks_09', size: 1.3, c: [0.8, 0.74, 0.66] }, { open: 'b', dirt: 0.3 });
        else if (shut < 0.66) { for (let m = 0; m < 6; m++) D(f).bar(P(-0.46 + m * 0.184, v0, 0.03), P(-0.46 + m * 0.184, v1, 0.03), 0.012, IRON, 4); for (const y of [v0 + 0.2, v1 - 0.2]) box(D(f), 0, y, 0.03, 1.1, 0.03, 0.012, IRON, { open: 'b' }); }
      };
      const ask = (what: Ask['what'], free: boolean, lit: boolean) => own?.(q, f, { what, free, lit, k, i, n }) ?? null; let made = false, fit: Fit | null = null;
      // Ground floor
      const top = upper ? storey : y1;
      if (gate >= 0 && i >= gate && i < gate + 2 && y0 < 0.4 && !run[gate].blocked && !run[gate + 1].blocked) {
        // Roller gate across two cells
        bays[i] = 'gate';
        const l = i === gate, h = 3.1, u0 = l ? -0.62 : -1, u1 = l ? 1 : 0.62; hole(s, f, y0, top, u0, u1, y0 + 0.01, h, wall, 0.16, dirt); s.quad([P(u0, y0, -0.15), P(u1, y0, -0.15), P(u1, h, -0.15), P(u0, h, -0.15)], [f.nx, 0, f.nz], [[-y0, u0], [-y0, u1], [-h, u1], [-h, u0]], { s: 'worn_corrugated_iron', size: 1.8, c: mul(paint, 1.35), metal: 0.1 }, [0.55, 0.55, 0.5, 0.5], [0.8, 0.8, 0.1, 0.1]);
        box(D(f), l ? 0.19 : -0.19, h, 0.04, 1.66, 0.2, 0.14, IRON, { open: 'b' }); box(D(f), l ? -0.7 : 0.7, y0, 0.03, 0.14, h, 0.08, IRON, { open: 'b' }); if (l) things.push({ model: 'lamp', x: P(1, 0, 0.14)[0], y: h + 0.42, z: P(1, 0, 0.14)[2], turn: f.turn });
      } else if (i === door && !f.blocked && top_ - y0 > 2.6 && gate < 0) {
        bays[i] = 'door'; fit = ask('door', false, false); if (fit) { made = true; hole(s, f, y0, top, -fit.half, fit.half, fit.v0, fit.v1, wall, fit.deep, dirt); } else { const h = y0 + 2.2; hole(s, f, y0, top, -0.52, 0.52, y0 + 0.01, h, wall, 0.14, dirt); pane(s, f, -0.52, 0.52, y0, h, -0.12, { s: 'green_metal_rust', size: 1.7, c: mul(paint, 1.5) }, 0.72); const to = D(f);
        for (const y of [0.25, 1.25]) box(to, 0, y0 + y, -0.112, 0.78, 0.8, 0.02, { s: 'green_metal_rust', size: 1.3, c: mul(paint, 1.35) }, { open: 'bd', ao: 0.75 }); box(to, 0.4, y0 + 1.02, -0.07, 0.035, 0.16, 0.05, IRON, { open: 'b' }); for (const e of [-1, 1]) box(to, e * 0.56, y0, 0.01, 0.1, 2.25, 0.05, style.trim, { open: 'bd' }); box(to, 0, h, 0.01, 1.22, 0.12, 0.06, style.trim, { open: 'b' });
        if (k < 0.45) { const a = 0.62; to.quad([P(-0.8, h + 0.16, a), P(0.8, h + 0.16, a), P(0.8, h + 0.42, 0), P(-0.8, h + 0.42, 0)], [f.nx * 0.4, 0.92, f.nz * 0.4], [[0, 0], [0, 1.6], [0.7, 1.6], [0.7, 0]], { s: 'worn_corrugated_iron', size: 1.8, c: [0.8, 0.8, 0.8] }); to.quad([P(-0.8, h + 0.41, 0), P(0.8, h + 0.41, 0), P(0.8, h + 0.15, a), P(-0.8, h + 0.15, a)], [0, -1, 0], [[0, 0], [0, 1.6], [0.7, 1.6], [0.7, 0]], { s: 'worn_corrugated_iron', size: 1.8, c: [0.5, 0.5, 0.5] }, [0.5, 0.5, 0.5, 0.5]); }
        } if (k > 0.3) things.push({ model: 'lamp', x: P(0.82, 0, 0.14)[0], y: y0 + 2.45, z: P(0.82, 0, 0.14)[2], turn: f.turn });
      } else if (win && r > 0.74) { bays[i] = 'window'; piece(s, f, -1, 1, y0, y0 + 1.4, wall, 0.62, 0.95, dirt, 0.3); piece(s, f, -1, 1, y0 + 1.4, top, wall, 0.95, 1, 0.3, 0.2); const p = P(0, 0, 0.1); things.push({ model: r > 0.8 ? 'tagged' : 'shutter', x: p[0], y: y0 + 1.02, z: p[2], turn: f.turn, size: [0.86, 0.92, 0.6] }); }
      else if (win && (fit = ask('window', false, r < style.lit * 0.8))) { bays[i] = 'window'; hole(s, f, y0, top, -fit.half, fit.half, fit.v0, fit.v1, wall, fit.deep, dirt); }
      else if (win) { bays[i] = 'window'; hole(s, f, y0, top, -0.56, 0.56, y0 + 1.05, y0 + 2.5, wall, 0.14, dirt); window(y0 + 1.05, y0 + 2.5, r < style.lit * 0.8, rnd(q.n * 4.4)); }
      else { const m = Math.min(top, y0 + 1.3); piece(s, f, -1, 1, y0, m, wall, 0.62, 1, dirt, 0.25); piece(s, f, -1, 1, m, top, wall, 1, 1, 0.25, 0.25); extra(f, r, y0, top, q, D(f)); }
      // Upper floor and what runs along the front
      if (upper) { const free = !((i + off) % 2 === 0 && n > 1), up = ask('upper', free, rnd(r * 99) < style.lit); if (up) hole(s, f, storey, y1, -up.half, up.half, up.v0, up.v1, wall, up.deep, 0); else if (!free) { hole(s, f, storey, y1, -0.56, 0.56, 4.55, 6, wall, 0.14, 0); window(4.55, 6, rnd(r * 99) < style.lit, rnd(q.n * 4.4)); if (r > 0.45 && r < 0.6) { const p = P(0, 0, 0.3); things.push({ model: 'aircon', x: p[0], y: 3.72, z: p[2], turn: f.turn, size: 0.8 }); } } else piece(s, f, -1, 1, storey, y1, wall, 1, 1, 0.1, 0.35); box(s, 0, storey - 0.08, 0.03, 2, 0.16, 0.07, style.trim, { open: 'blr' }); }
      if (y0 < 3 && !made) box(s, 0, y0, 0.02, 2, 0.34, 0.05, style.base, { open: 'blrd', ao: 0.72, dirt: 0.75 });
      box(s, 0, y1 - 0.1, 0.05, 2 + (f.left ? 0 : 0.1) + (f.right ? 0 : 0.1), 0.26, 0.14, style.trim, { open: 'blr', dirt: 0.2 }); s.box(P(0, y1 - 0.1, -0.12), 2, 0.26, 0.24, f.turn, style.trim, { open: 'flr' });
      if (i === 0 && k > 0.35 && !f.left) { const g: Look = { ...IRON, c: [0.62, 0.6, 0.56] }; D(f).bar(P(-0.86, y0 + 0.15, 0.09), P(-0.86, y1 - 0.1, 0.09), 0.055, g, 7); for (const y of [y0 + 0.6, y0 + 2.1, y1 - 0.5]) box(D(f), -0.86, y, 0.05, 0.16, 0.05, 0.1, IRON, { open: 'b' }); D(f).bar(P(-0.86, y0 + 0.16, 0.09), P(-0.86, y0 + 0.04, 0.24), 0.055, g, 7); }
    });
    more?.(q, run, bays);
  }
  /** Small things on a bare piece of wall. */
  function extra(f: Face, r: number, y0: number, top: number, q: House, to: Soup) {
    const put = (model: string, u: number, y: number, o: number, turn = 0, size?: Thing['size'], tint?: P3) => { const p = place(f, u, y, o); things.push({ model, x: p[0], y: p[1], z: p[2], turn: f.turn + turn, size, tint }); }, s = rnd(r * 77);
    if (r < 0.07) put('cabinet', 0, y0, 0.12, 0, [1, 1, 0.55]); else if (r < 0.15 && top > 3.4) put('aircon', 0, 2.7, 0.24, 0, 0.8);
    else if (r < 0.22) for (const [u, w] of [[0.45, 0.06], [0.62, 0.035]]) { to.bar(place(f, u, y0, 0.1), place(f, u, top - 0.1, 0.1), w, { ...IRON, c: s < 0.5 ? [0.62, 0.36, 0.26] : [0.6, 0.6, 0.58] }, 8); for (const y of [0.5, 1.9, 3.2]) to.box(place(f, u, y0 + y, 0.06), 0.18, 0.05, 0.12, f.turn, IRON, { open: 'bd' }); }
    else if (r < 0.28 && y0 < 0.1 && !f.blocked) put('bin', (s - 0.5) * 1.1, y0, 0.24, s * 3, 0.82); else if (r < 0.33 && y0 < 0.1 && !f.blocked) put('gas', (s - 0.5) * 1.2, y0, 0.2, s * 5, 0.85); else if (r < 0.38 && y0 < 0.1 && !f.blocked) { put('can', s - 0.6, y0, 0.12, 0.2, 0.9); put('can', s - 0.18, y0, 0.12, -0.15, 0.9); }
    else if (r < 0.43 && y0 < 0.1) { const p = place(f, s - 0.5, y0 + 0.3, 0.13); things.push({ model: 'tyre', x: p[0], y: p[1] - 0.3, z: p[2], turn: f.turn }); } else if (r < 0.5) put('lamp', 0, 2.9, 0.14); else if (r < 0.56 && y0 < 0.1 && !f.blocked) put('box', 0, y0, 0.25, Math.PI / 2 + (s - 0.5) * 0.1, [0.8, 0.95, 0.9]);
    // Bare bricks where plaster fell off, cables and junction boxes
    if (r > 0.62 && r < 0.74) { const h = y0 + 1.9 + s; to.box(place(f, 0.2, h, 0.05), 0.3, 0.4, 0.1, f.turn, { s: 'plain', c: [0.36, 0.37, 0.36] }, { open: 'b', dirt: 0.5 }); to.bar(place(f, 0.13, h + 0.4, 0.03), place(f, 0.13, top, 0.03), 0.014, { s: 'plain', c: [0.03, 0.03, 0.03] }, 4); to.bar(place(f, -1, h + 0.12, 0.025), place(f, 0.05, h + 0.12, 0.025), 0.012, { s: 'plain', c: [0.03, 0.03, 0.03] }, 4); }
  }
  function coil(to: Soup, p: P3, turn: number, m: number) {
    let last: P3 | null = null; for (let a = 0; a <= 9; a++) { const t = (a / 9) * 6.283, c = Math.cos(turn), s = Math.sin(turn), u = (a / 9) * 0.34, v = Math.sin(t) * 0.2, q: P3 = [p[0] + u * c + v * s, p[1] + Math.cos(t) * 0.21, p[2] - u * s + v * c]; if (last) to.bar(last, q, 0.008, { s: 'plain', c: [0.42, 0.42, 0.41], metal: 0.7 }, 3); last = q; } void m;
  }
  /** Two layers of shipping containers. */
  function stack(q: House) {
    const wide = q.w >= q.h, long = wide ? q.w : q.h, thin = wide ? q.h : q.w, parts = Math.max(1, Math.round(long / 3)), L = (long * CELL) / parts;
    for (let level = 0; level < 2; level++) for (let t = 0; t < thin; t++) for (let p = 0; p < parts; p++) {
      const u = (p + 0.5) * L, v = (t + 0.5) * CELL, x = q.x * CELL + (wide ? u : v), z = q.y * CELL + (wide ? v : u), c = style.boxes![Math.floor(rnd(q.n * 5 + level * 3.3 + t * 1.7 + p * 2.9) * style.boxes!.length)];
      container(big.at(x, z), small.at(x, z), x, level * 2.12, z, L - 0.05, 1.96, 2.1, wide ? 0 : Math.PI / 2, c);
    }
  }
}

/** A container with ribbed walls, a frame and doors at one end. */
export function container(S: Soup, D: Soup, x: number, y: number, z: number, L: number, W: number, H: number, turn: number, c: P3) {
  const cs = Math.cos(turn), sn = Math.sin(turn), P = (u: number, h: number, v: number): P3 => [x + u * cs + v * sn, y + h, z - u * sn + v * cs], N = (u: number, v: number): P3 => [u * cs + v * sn, 0, -u * sn + v * cs], skin: Look = { s: 'container_side', size: 1.94, c }, frame: Look = { s: 'rusty_painted_metal', size: 2.2, c: mul(c, 0.8) }, low = y < 1 ? 0.62 : 0.8;
  const lot = Math.max(8, Math.round(L / 0.28)), step = (L - 0.24) / lot;
  for (const e of [-1, 1]) {
    // Ribs: out, slope, in, slope
    for (let k = 0; k < lot; k++) {
      const a = -L / 2 + 0.12 + k * step, w = [a, a + step * 0.34, a + step * 0.5, a + step * 0.84, a + step], o = [0, 0, 0.045, 0.045, 0].map((d) => W / 2 - 0.02 - d);
      for (let m = 0; m < 4; m++) { const s = o[m + 1] - o[m], l = Math.hypot(w[m + 1] - w[m], s), nu = (-s / l) * 1, nv = (w[m + 1] - w[m]) / l, q = [P(w[m], 0.12, e * o[m]), P(w[m + 1], 0.12, e * o[m + 1]), P(w[m + 1], H - 0.1, e * o[m + 1]), P(w[m], H - 0.1, e * o[m])] as P3[], st = [[w[m], 0], [w[m + 1], 0], [w[m + 1], -H], [w[m], -H]] as [number, number][], ao = m === 2 ? 0.86 : 1, A = [low * ao, low * ao, ao, ao], g = [0.55, 0.55, 0.1, 0.1]; if (e > 0) S.quad(q, N(nu, nv), st, skin, A, g); else S.quad([q[1], q[0], q[3], q[2]], N(nu, -nv), [st[1], st[0], st[3], st[2]], skin, A, g); }
    }
  }
  S.box(P(-L / 2 + 0.03, 0.1, 0), 0.06, H - 0.2, W - 0.2, turn, skin, { ao: 0.9, dirt: 0.4, open: 'fbud' }); S.box(P(L / 2 - 0.05, 0.1, 0), 0.06, H - 0.2, W - 0.2, turn, skin, { ao: 0.9, dirt: 0.4, open: 'fbud' }); S.box(P(0, H - 0.06, 0), L - 0.1, 0.04, W - 0.1, turn, skin, { open: 'fblrd' });
  for (const a of [-1, 1]) { for (const b of [-1, 1]) S.box(P(a * (L / 2 - 0.06), 0, b * (W / 2 - 0.05)), 0.14, H, 0.12, turn, frame, { ao: 0.9, dirt: 0.3 }); S.box(P(0, 0, a * (W / 2 - 0.04)), L, 0.14, 0.09, turn, frame, { ao: 0.8, dirt: 0.6 }); S.box(P(0, H - 0.12, a * (W / 2 - 0.04)), L, 0.12, 0.09, turn, frame); S.box(P(a * (L / 2 - 0.05), 0, 0), 0.1, 0.14, W, turn, frame, { ao: 0.8, dirt: 0.6 }); S.box(P(a * (L / 2 - 0.05), H - 0.12, 0), 0.1, 0.12, W, turn, frame); }
  for (const v of [-0.62, -0.28, 0.28, 0.62]) { D.bar(P(L / 2 + 0.01, 0.14, v), P(L / 2 + 0.01, H - 0.14, v), 0.018, { s: 'plain', c: [0.5, 0.5, 0.48], metal: 0.6 }, 5); D.box(P(L / 2 + 0.03, 0.9, v + 0.09), 0.03, 0.05, 0.2, turn, IRON, { open: 'l' }); } D.box(P(L / 2 - 0.015, 0.15, 0), 0.01, H - 0.3, 0.025, turn, { s: 'plain', c: [0.02, 0.02, 0.02] }, { open: 'l' });
}
