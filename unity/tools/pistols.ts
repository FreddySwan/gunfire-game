// Pistols after real ones, with their real sizes. Everything is in millimetres here: `u` counts from the back of the slide towards the muzzle and
// `v` from the middle of the barrel upwards, so that numbers can be compared with a drawing. Lengths, heights and widths are those the makers publish.
import * as THREE from 'three';
import { across, along, block, both, of, pipe, type Piece } from './arms.ts';
import { bar, cut, text, type P2 } from './guns.ts';
import type { Surface } from './fit.ts';

const NIGHT = '#272829', SLATE = '#393b3c', GRAPHITE = '#474a4b', CHROME = '#8d9192', DULL = '#74787a', HOLE = '#050505', WALNUT = '#a06a45', BRASS = '#b58a3c', PAPER = '#e6e6de';
interface Look { on?: Surface; bevel?: number; round?: number; x?: number; holes?: P2[][]; paint?: 1 | 2; glow?: number }

/** The bench for one pistol. The middle of its barrel lies at the height `bore`, in metres, and `u0` is the place above the middle of the hand. */
function bench(u0: number, bore: number) {
  const z = (u: number) => (u0 - u) / 1000, y = (v: number) => bore + v / 1000, dye = (q: Piece, paint?: 1 | 2): Piece => ({ ...q, paint });
  const it = {
    z, y,
    /** Cut out as seen from the side, `w` wide: corners are [u, v]. */
    side: (p: P2[], w: number, c: string, o: Look = {}) => dye(cut(p.map(([u, v]): P2 => [z(u), y(v)]), w / 1000, c, o.on ?? 'steel', { bevel: (o.bevel ?? 1.2) / 1000, round: (o.round ?? 2.5) / 1000, x: (o.x ?? 0) / 1000, holes: (o.holes ?? []).map((h) => h.map(([u, v]): P2 => [z(u), y(v)])) }), o.paint),
    /** Cut out as seen from the front, from `a` to `b` along the barrel: corners are [x, v]. */
    front: (p: P2[], a: number, b: number, c: string, o: Look = {}) => dye(bar(p.map(([x, v]): P2 => [x / 1000, y(v)]), z(b), z(a), c, o.on ?? 'steel', (o.bevel ?? 0.6) / 1000, (o.round ?? 0.8) / 1000), o.paint),
    box: (w: number, h: number, d: number, x: number, v: number, u: number, c: string, o: Look & { tip?: number } = {}) => dye(block(w / 1000, h / 1000, d / 1000, x / 1000, y(v), z(u), c, o.on ?? 'steel', o.round ?? 0.15, o.tip ?? 0, 0, o.glow ?? 0), o.paint),
    rod: (r0: number, r1: number, a: number, b: number, v: number, c: string, o: Look & { n?: number } = {}) => dye(along(r1 / 1000, r0 / 1000, z(b), z(a), (o.x ?? 0) / 1000, y(v), c, o.on ?? 'steel', o.n ?? 26, o.glow ?? 0), o.paint),
    tube: (r: number, wall: number, a: number, b: number, v: number, c: string, o: Look = {}) => dye(pipe(r / 1000, wall / 1000, z(b), z(a), (o.x ?? 0) / 1000, y(v), c, o.on ?? 'steel', 28), o.paint),
    disc: (r: number, h: number, x: number, u: number, v: number, c: string, on: Surface = 'steel') => across(r / 1000, h / 1000, x / 1000, y(v), z(u), c, on, 18),
    dot: (r: number, x: number, u: number, v: number, c: string, glow = 1) => of(new THREE.SphereGeometry(r / 1000, 10, 8).scale(1, 1, 0.4).translate(x / 1000, y(v), z(u)), c, 'plain', glow),
    words: (w: string, s: number, x: number, u: number, v: number, h: number, c: string) => text(w, s, x / 1000, y(v), z(u), h / 1000, c),
    /** Grooves for the fingers, on both sides. */
    ribs: (n: number, u: number, step: number, x: number, low: number, high: number, c: string, tip = 0) => both((s) => Array.from({ length: n }, (_, k) => it.box(0.9, high - low, step * 0.42, s * x, (low + high) / 2, u + k * step, c, { on: 'plain', tip }))),
    /** A rough skin made of many small points, `rows` of them between two lines down the grip. */
    rough: (x: number, from: [P2, P2], to: [P2, P2], across_: number, rows: number, c: string) => both((s) => Array.from({ length: rows * across_ }, (_, k) => { const a = (k % across_ + 0.5) / across_, b = (Math.floor(k / across_) + 0.5) / rows, at = (i: 0 | 1) => (from[0][i] * (1 - a) + from[1][i] * a) * (1 - b) + (to[0][i] * (1 - a) + to[1][i] * a) * b; return of(new THREE.ConeGeometry(0.0016, 0.0011, 4, 1, true).rotateZ(-s * Math.PI / 2).translate((s * (x + 0.25)) / 1000, y(at(1)), z(at(0))), c, 'polymer'); })),
    /** The two halves of a rear sight with white points, and the blade in front with one. */
    sights: (rear: number, front_: number, v: number, h: number, w: number, mark: string, glow = 1) => [it.box(w, 2.4, 8, 0, v + 1, rear, NIGHT), ...both((s) => [it.box((w - 4.4) / 2, h, 7, s * (w + 4.4) / 4, v + h / 2, rear, NIGHT, { round: 0.1 }), it.dot(1, s * (w + 4) / 4, rear - 3.6, v + h * 0.62, mark, glow)]), it.side([[front_ + 5, v - 0.5], [front_ - 5, v - 0.5], [front_ - 4, v + h], [front_ - 0.5, v + h]], 3.4, NIGHT, { bevel: 0.3, round: 0.5 }), it.dot(1.1, 0, front_ - 4.4, v + h * 0.62, mark, glow)],
  };
  return it;
}
type Bench = ReturnType<typeof bench>;
/** A slide seen from the front: `w` wide, from `low` to `high`, its upper edges cut off by `ch`. The side with the port is lower. */
const box = (w: number, low: number, high: number, ch: number): P2[] => [[-w / 2, low], [w / 2, low], [w / 2, high - ch], [w / 2 - ch, high], [-w / 2 + ch, high], [-w / 2, high - ch]];
/** A slide with an opening on its right side between `a` and `b`, and the barrel inside of it. */
const slide = (t: Bench, long: number, w: number, low: number, high: number, ch: number, [a, b]: P2, c: string, inside: string, paint?: 1 | 2): Piece[] => [
  t.front(box(w, low, high, ch), 0, a + 0.4, c, { paint, bevel: 0.8 }), t.front(box(w, low, high, ch), b - 0.4, long, c, { paint, bevel: 0.8 }),
  t.front([[-w / 2, low], [w / 2, low], [w / 2, 0.5], [w * 0.22, 0.5], [-w * 0.2, high], [-w / 2 + ch, high], [-w / 2, high - ch]], a, b, c, { paint, bevel: 0, round: 0.3 }), t.box(w * 0.62, high - 1.5, b - a - 1, w * 0.13, high / 2, (a + b) / 2, inside, { round: 0.12 }),
];

/** Stinger, after the Glock 17 and 18: 204 mm long, 139 high, the slide 186 by 25.5. */
export const popper = (): Piece[] => {
  const t = bench(36, 0.05);
  return [
    ...slide(t, 186, 25.5, -12.5, 10.2, 2.2, [84, 114], GRAPHITE, DULL, 1), t.box(20, 17, 1, 0, -1.5, -0.4, NIGHT), ...t.ribs(6, 9, 4.4, 12.7, -11, 7, HOLE),
    // The frame with the grip, leaning by 22 degrees, and the narrower part below the barrel with the guard
    t.side([[66, -12.8], [-3, -12.8], [-9, -16], [-7, -21], [5, -27], [6, -44], [1, -66], [-8, -92], [-15, -113], [-14, -118], [38, -118], [42, -112], [47, -96], [52, -78], [60, -57], [68, -40]], 29.5, SLATE, { on: 'polymer', bevel: 4, round: 6, paint: 2 }),
    t.side([[60, -12.8], [181, -12.8], [181, -22], [177, -25], [123, -26], [119, -32], [119, -44], [113, -54], [104, -58], [64, -57], [58, -46]], 24.5, SLATE, { on: 'polymer', bevel: 1.8, round: 4, paint: 2, holes: [[[73, -29], [109, -29], [112, -38], [109, -48], [101, -52.5], [72, -52.5], [68, -42]]] }),
    t.side([[94, -27], [87, -27], [87.5, -36], [82, -46], [84, -49], [88.5, -47], [93, -38]], 7.5, NIGHT, { on: 'polymer', bevel: 1, round: 2 }), t.side([[92, -30], [89, -30], [88, -42], [90, -42]], 2.4, GRAPHITE, { bevel: 0.3, round: 1, x: 0 }),
    // The rail below, the foot of the magazine, the skin of the grip with its three grooves in front
    ...both((s) => [t.box(1.2, 3, 44, s * 12.2, -19.5, 156, NIGHT, { on: 'polymer' }), t.disc(1.9, 1, s * 14.6, 62, -20, DULL), t.disc(1.9, 1, s * 14.6, 14, -21, DULL)]), t.box(26, 4, 5, 0, -25, 150, NIGHT, { on: 'polymer' }),
    t.side([[-16, -117.5], [43, -117.5], [45, -121], [42, -125], [-14, -124.5], [-17, -121]], 28, NIGHT, { on: 'polymer', bevel: 2, round: 2 }), ...t.rough(14.7, [[10, -46], [50, -56]], [[-6, -108], [38, -110]], 11, 15, NIGHT), ...[-70, -86, -101].map((v, k) => t.box(18, 4, 3, 0, v, 54.5 - k * 4.8, NIGHT, { on: 'polymer', tip: -0.35, round: 0.4 })),
    // Levers, the barrel, the rod below it and the sights
    t.side([[86, -13], [58, -13], [57, -16], [70, -17], [86, -15.5]], 1.6, NIGHT, { bevel: 0.4, round: 0.8, x: -14.4 }), t.side([[98, -17], [92, -17], [92, -21], [98, -21]], 27, NIGHT, { bevel: 0.4, round: 0.8 }), t.disc(4, 2, -14.8, 63, -46, NIGHT, 'polymer'), t.disc(3.6, 1.6, -13, 12, 3, NIGHT), t.box(1, 5.5, 1.4, -14, 3.8, 12, DULL),
    t.tube(7, 2.4, 184, 188.5, 0, DULL), t.rod(4.7, 4.7, 186, 186.6, 0, HOLE, { on: 'plain' }), t.rod(4, 4, 184, 186.9, -9, NIGHT), ...t.sights(9, 176, 10, 6, 20, PAPER), ...t.words('STINGER 9', -1, 13, 146, -4, 5, DULL),
  ];
};

/** Eagle, after the Desert Eagle Mark XIX with a barrel of 6 inches: 273 mm long, 159 high, 32 wide. */
export const eagle = (): Piece[] => {
  const t = bench(40, 0.058), body: P2[] = [[-13, -15], [13, -15], [16, -10], [16, 2], [9.5, 16.5], [-9.5, 16.5], [-16, 2], [-16, -10]], wide = body.map(([x, v]): P2 => [x * 1.05, v]);
  return [
    // The heavy barrel with its rail, and the slide behind it
    t.front(body, 118, 259, CHROME, { bevel: 1.2 }), t.front([[-6.5, 16], [6.5, 16], [6.5, 18.5], [-6.5, 18.5]], 122, 236, CHROME, { bevel: 0.3 }), ...Array.from({ length: 11 }, (_, k) => t.box(13.4, 2.6, 4.6, 0, 19, 127 + k * 9.6, CHROME)), t.tube(9.6, 2.6, 257, 260.4, 0, DULL), t.rod(6.6, 6.6, 258, 259.6, 0, HOLE, { on: 'plain' }), t.rod(3.2, 3.2, 258, 260, -11, NIGHT),
    t.front(wide, 0, 62, CHROME, { bevel: 1.2 }), t.front([[-13.6, -15], [13.6, -15], [16.8, -10], [16.8, 1], [6, 2], [-3, 16.5], [-10, 16.5], [-16.8, 2], [-16.8, -10]], 61, 106, CHROME, { bevel: 0 }), t.front(wide, 105, 116.5, CHROME, { bevel: 0.8 }), t.rod(9, 9, 62, 105, 3.5, DULL, { x: 2 }), t.box(9, 6, 20, 6, 8, 73, NIGHT), t.side([[118.4, 8], [116.2, 8], [116.2, -15], [118.4, -15]], 30.4, HOLE, { on: 'plain', bevel: 0 }),
    ...t.ribs(8, 6, 4, 16.3, -11, 1, HOLE), t.side([[108, -4], [180, -4], [176, -8], [108, -9]], 32.8, DULL, { bevel: 0.4, round: 1.5 }),
    // The frame reaches far forward below the barrel. The guard has a flat front for the other hand
    t.side([[200, -15], [-2, -15], [-13, -19], [-12, -25], [8, -32], [12, -44], [78, -44], [82, -30], [138, -28], [150, -25], [194, -24], [200, -21]], 27, CHROME, { bevel: 2, round: 3 }), ...both((s) => [t.box(0.8, 1.6, 82, s * 13.6, -19.5, 156, NIGHT, { on: 'plain' })]),
    t.side([[70, -28], [144, -27], [143, -36], [137, -46], [139, -58], [134, -63], [84, -64], [68, -56]], 13, CHROME, { bevel: 2, round: 4, holes: [[[84, -33], [133, -32], [130, -46], [131, -55], [127, -57.5], [90, -58], [80, -52]]] }),
    t.side([[112, -29], [104, -29], [104, -38], [97, -49], [99, -53], [104, -51], [111, -41]], 9, DULL, { bevel: 1.2, round: 2.5 }),
    // One piece of black rubber around the grip, with a medal
    t.side([[8, -25], [22, -24], [66, -34], [80, -40], [76, -56], [71, -76], [66, -100], [64, -124], [8, -127], [1, -122], [0, -104], [5, -84], [12, -64], [13, -48]], 33, NIGHT, { on: 'polymer', bevel: 6, round: 9, paint: 2 }), ...t.rough(16.4, [[24, -52], [66, -56]], [[13, -116], [56, -114]], 10, 14, SLATE), ...both((s) => [t.disc(6.4, 1.6, s * 16.7, 41, -76, BRASS), t.disc(5, 1.8, s * 16.8, 41, -76, NIGHT, 'plain'), t.disc(2, 2.2, s * 16.8, 41, -76, BRASS)]),
    t.side([[6, -125.5], [66, -123], [69, -127], [66, -131], [7, -133], [3, -129]], 28, NIGHT, { bevel: 1.6, round: 2 }),
    // Safety on both sides of the slide, the catch of the slide, the button for the magazine, pins and hammer
    ...both((s) => [t.disc(5, 2.6, s * 17.4, 26, -4, DULL), t.side([[26, -1], [44, 1], [45, -3], [26, -8]], 2, DULL, { bevel: 0.6, round: 1.5, x: s * 17.8 }), t.disc(2.2, 1, s * 13.6, 86, -24, DULL), t.disc(2.2, 1, s * 13.6, 22, -24, DULL)]), t.side([[108, -19], [76, -19], [76, -24], [94, -23], [108, -22]], 2, DULL, { bevel: 0.5, round: 1, x: -14.2 }), t.disc(4.4, 2.6, -14.6, 80, -39, DULL),
    t.side([[2, -14], [-6, -12], [-16, 2], [-21, 6], [-17, 11], [-8, 6], [2, 4]], 9, DULL, { bevel: 1, round: 2.5 }),
    ...t.sights(10, 250, 16.5, 6.5, 19, PAPER), ...t.words('EAGLE .50', -1, 16.4, 190, -11, 6.4, NIGHT), ...t.words('EAGLE .50', 1, 16.4, 190, -11, 6.4, NIGHT),
  ].map((q) => (q.color.getHexString() === new THREE.Color(CHROME).getHexString() ? { ...q, paint: 1 as const } : q));
};

/** Whisper, after the USP Tactical with its silencer: the pistol is 194 mm long, 136 high and the slide 29 wide. The silencer adds 180. */
export const whisper = (): Piece[] => {
  const t = bench(38, 0.053);
  return [
    ...slide(t, 180, 28, -13.5, 12.5, 3.4, [78, 108], SLATE, DULL), t.side([[180, -13.5], [180, 9], [172, 12.8], [168, 12.8], [168, -13.5]], 26, SLATE, { bevel: 1.4, round: 1.5 }), t.box(22, 20, 1, 0, -1, -0.3, NIGHT), ...t.ribs(9, 7, 3.4, 14, -12, 8, HOLE),
    t.side([[70, -13.8], [-2, -13.8], [-10, -16.5], [-10, -21], [-1, -28], [5, -40], [4, -60], [0, -82], [-7, -106], [-8, -118], [42, -121], [46, -112], [48, -92], [54, -72], [62, -56], [70, -42]], 31, NIGHT, { on: 'polymer', bevel: 4.5, round: 6 }),
    t.side([[60, -13.8], [172, -13.8], [172, -24], [168, -27.5], [128, -28], [125, -36], [126, -52], [120, -59], [66, -58], [58, -46]], 25, NIGHT, { on: 'polymer', bevel: 2, round: 4, holes: [[[74, -31], [115, -31], [118, -40], [118, -50], [114, -53.5], [74, -53], [68, -43]]] }),
    t.side([[98, -29], [90, -29], [91, -38], [85, -48], [87, -51], [92, -49], [97, -40]], 8, SLATE, { on: 'polymer', bevel: 1.2, round: 2.4 }),
    ...[136, 145, 154, 163].map((u) => t.box(26, 2.4, 4, 0, -27.6, u, SLATE, { on: 'polymer' })), ...both((s) => [t.box(1.2, 3.4, 40, s * 12.4, -20.5, 150, SLATE, { on: 'polymer' })]), ...t.rough(15.4, [[13, -44], [54, -56]], [[1, -108], [38, -110]], 10, 14, SLATE),
    t.side([[-11, -118], [45, -121], [48, -125], [44, -128.5], [-8, -126], [-13, -122]], 30, NIGHT, { on: 'polymer', bevel: 2, round: 2 }),
    // Lever, catches, hammer
    t.disc(6, 3, -16, 24, -20, SLATE), t.side([[22, -17], [48, -18], [50, -22], [22, -24]], 3, SLATE, { bevel: 0.8, round: 2, x: -16.6 }), t.side([[100, -14.5], [64, -14.5], [64, -20], [84, -20], [100, -18]], 2.2, SLATE, { bevel: 0.6, round: 1.4, x: -14.6 }), t.side([[3, -13], [-4, -11], [-10, 2], [-15, 6], [-11, 10], [-4, 6], [2, 4]], 8, GRAPHITE, { bevel: 0.8, round: 2 }), ...both((s) => [t.disc(2, 1, s * 13, 104, -21, DULL)]),
    // The barrel with its thread, and the silencer: a long smooth tube with a knurled ring, grooves and a flat front
    t.rod(7.5, 7.5, 178, 188, 0, DULL), t.rod(15.2, 16.6, 183, 188, 0, NIGHT), t.rod(16.6, 16.6, 188, 366, 0, SLATE, { n: 36 }), t.rod(16.6, 14.6, 366, 371, 0, NIGHT, { n: 36 }), ...[191, 195, 199, 203].map((u) => t.rod(17, 17, u, u + 2.2, 0, NIGHT, { n: 36 })), ...[348, 356].map((u) => t.rod(16.9, 16.9, u, u + 2.4, 0, NIGHT, { n: 36 })), t.rod(7, 7, 370, 371.6, 0, HOLE, { on: 'plain' }), t.rod(16.8, 16.8, 209, 212, 0, '#1f8fe0', { on: 'plain', glow: 1.5, n: 36 }),
    // Sights high enough to look over the silencer
    ...t.sights(9, 168, 12.4, 8.5, 20, '#4fc3ff', 2), ...t.words('WHISPER', -1, 16.9, 290, -2.5, 6, DULL),
  ];
};

/** Marshal, after the Model 629 Classic with a barrel of 6 inches: 295 mm long, 150 high, the drum 43 wide. */
export const judge = (): Piece[] => {
  const t = bench(24, 0.062), R = 21.7, mid = -11, n = 48, drum: P2[] = Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2, f = Math.abs((((k / n) * 6 + 0.5) % 1) - 0.5), r = R - (f < 0.17 ? 4.2 * Math.cos((f / 0.17) * Math.PI / 2) : 0); return [Math.sin(a + Math.PI / 6) * r, mid + Math.cos(a + Math.PI / 6) * r]; }), chamber = (k: number, u: number, d: number, r: number, c: string) => { const a = (k * Math.PI) / 3; return t.rod(r, r, u, u + d, mid + Math.cos(a) * 11, c, { x: Math.sin(a) * 11, on: c === HOLE ? 'plain' : 'steel' }); };
  return [
    // The frame around the drum, with the arm that lets it swing out
    t.side([[92, 17.5], [16, 17.5], [6, 13], [-1, 4], [-7, -10], [-8, -20], [2, -32], [10, -46], [40, -46], [46, -41], [80, -41], [92, -34]], 17, CHROME, { bevel: 2, round: 4, paint: 1, holes: [[[37, 12], [83, 12], [83, -33.5], [37, -33.5]]] }), t.side([[92, -20], [83, -20], [83, -39], [92, -34]], 14, DULL, { bevel: 1, round: 2 }),
    t.front(drum, 48, 81.5, CHROME, { bevel: 0.8, round: 0.6, paint: 1 }), t.rod(R, R, 39, 48.4, mid, CHROME, { n: 40, paint: 1 }), ...[0, 1, 2, 3, 4, 5].flatMap((k) => [chamber(k, 81.2, 1.2, 5.9, HOLE), chamber(k, 37.6, 1.6, 6.6, BRASS), t.box(3, 1.4, 6, Math.sin(k * Math.PI / 3 + 0.52) * (R + 0.1), mid + Math.cos(k * Math.PI / 3 + 0.52) * (R + 0.1), 43, HOLE, { on: 'plain' })]),
    // The barrel with the weight below and the rib above
    t.front([[-9.5, 2], [-7, 8], [-4.6, 12], [4.6, 12], [7, 8], [9.5, 2], [9.5, -3], [7.6, -10], [7.6, -23], [5, -26], [-5, -26], [-7.6, -23], [-7.6, -10], [-9.5, -3]], 90, 241, CHROME, { bevel: 1.2, round: 2.4, paint: 1 }), t.front([[-4, 11], [4, 11], [4, 15], [-4, 15]], 90, 239, CHROME, { bevel: 0.4, paint: 1 }), ...Array.from({ length: 26 }, (_, k) => t.box(7, 0.9, 1.6, 0, 15.3, 98 + k * 4.6, DULL)),
    t.tube(8, 2.4, 239, 243, 0, DULL), t.rod(5.5, 5.5, 240, 242.6, 0, HOLE, { on: 'plain' }), ...both((s) => [t.box(1, 5, 52, s * 7.6, -19, 122, NIGHT, { on: 'plain' })]), t.rod(3.4, 3.4, 96, 148, -19, CHROME),
    // Guard, trigger and hammer
    t.side([[90, -34], [88, -50], [80, -62], [66, -68], [48, -66], [36, -56], [32, -42], [42, -38], [86, -36]], 9, CHROME, { bevel: 1.8, round: 6, paint: 1, holes: [[[82, -41], [80, -50], [73, -59], [63, -62.5], [50, -60.5], [42, -52], [42, -42]]] }), t.side([[72, -39], [62, -39], [62, -47], [56, -56], [58, -60], [63, -58], [70, -49]], 9, DULL, { bevel: 1.4, round: 2.5 }),
    t.side([[14, 8], [2, 10], [-7, 20], [-17, 23], [-17, 28], [-7, 28], [2, 22], [12, 18]], 7.5, DULL, { bevel: 1, round: 2.5 }), ...[0, 1, 2, 3].map((k) => t.box(8, 1, 1.2, 0, 28, -8 - k * 2.4, NIGHT)),
    // The wooden grip, wider at its foot
    t.side([[6, -20], [30, -40], [38, -48], [36, -60], [26, -70], [20, -84], [12, -104], [6, -122], [-2, -127], [-38, -118], [-42, -110], [-36, -94], [-26, -74], [-14, -54], [-9, -38], [-8, -24]], 32, WALNUT, { on: 'walnut' as Surface, bevel: 7, round: 9 }), ...t.rough(15.6, [[-6, -52], [18, -58]], [[-31, -104], [2, -104]], 9, 13, '#432717'), ...both((s) => [t.disc(4.2, 1.6, s * 15.8, 6, -46, CHROME), t.disc(3.4, 1.4, s * 16, -10, -88, BRASS), t.disc(2.2, 1, s * 8.6, 26, -38, DULL), t.disc(2.2, 1, s * 8.6, 88, -8, DULL)]), t.side([[24, -8], [10, -8], [8, -13], [24, -15]], 4, DULL, { bevel: 1, round: 1.5, x: -10 }),
    // The rear sight can be moved, the front one has a red foot
    t.box(8, 3.4, 34, 0, 18.4, 28, NIGHT), t.box(13, 6, 3, 0, 21, 12, NIGHT), t.box(3.4, 3.2, 3.4, 0, 23.2, 12, HOLE, { on: 'plain' }), t.side([[238, 14.5], [214, 14.5], [216, 23], [222, 23]], 3.2, NIGHT, { bevel: 0.3, round: 0.8 }), t.side([[221, 22.6], [217, 22.6], [215.4, 17], [217, 17]], 3.4, '#d8401f', { on: 'plain', bevel: 0.2, round: 0.5 }), ...t.words('MARSHAL', -1, 9.2, 196, -2.6, 6, NIGHT), ...t.words('44 MAGNUM', 1, 9.2, 196, -2.6, 6, NIGHT),
  ];
};

/** Sedative, after the small target pistols with a barrel inside of a silencer: a round body of steel on a light frame. It fires darts. */
export const calmer = (): Piece[] => {
  const t = bench(34, 0.052), GREEN = '#3f6a58';
  return [
    t.rod(12.6, 12.6, 2, 132, 0, DULL, { n: 32 }), t.rod(9, 12.6, -1, 2, 0, GRAPHITE, { n: 32 }), t.rod(14.6, 14.6, 132, 268, 0, SLATE, { n: 36, paint: 1 }), t.rod(14.6, 12.6, 268, 273, 0, NIGHT, { n: 36 }), t.rod(5, 5, 272, 273.6, 0, HOLE, { on: 'plain' }), t.rod(15, 15, 134, 142, 0, GREEN, { n: 36, paint: 2 }), t.rod(14.9, 14.9, 250, 253, 0, GREEN, { n: 36, paint: 2 }), ...[146, 149, 152].map((u) => t.rod(14.9, 14.9, u, u + 1.4, 0, NIGHT, { n: 36 })),
    // The bolt with its two ears, and the port with a dart in it
    t.side([[4, 8], [-9, 8], [-11, 0], [-9, -7], [4, -7]], 17, NIGHT, { bevel: 1.2, round: 2 }), ...both((s) => [t.side([[2, 6], [-10, 7], [-10, -4], [2, -4]], 5, SLATE, { bevel: 1, round: 2, x: s * 12 })]), t.box(5, 9, 34, 10.4, 3, 84, HOLE, { on: 'plain' }), t.rod(2.8, 2.8, 72, 90, 3, GREEN, { x: 11.4, on: 'plain' }), t.rod(3.2, 1.6, 68, 73, 3, '#c23b2a', { x: 11.4, on: 'plain' }),
    // The frame, a grip of rubber, the guard
    t.side([[128, -9], [0, -9], [-10, -15], [-10, -20], [4, -27], [9, -40], [66, -44], [72, -27], [122, -25], [128, -21]], 23, SLATE, { on: 'polymer', bevel: 2.4, round: 4, paint: 1 }),
    t.side([[60, -24], [124, -24], [121, -40], [116, -52], [106, -57], [66, -57], [58, -46]], 14, SLATE, { on: 'polymer', bevel: 2.4, round: 5, paint: 1, holes: [[[74, -28], [112, -28], [112, -40], [108, -49], [101, -52], [74, -52], [68, -42]]] }), t.side([[94, -26], [87, -26], [88, -35], [82, -45], [84, -48], [89, -46], [93, -37]], 7, DULL, { bevel: 1, round: 2 }),
    t.side([[2, -24], [66, -38], [63, -54], [56, -72], [50, -94], [46, -117], [-8, -119], [-11, -108], [-5, -86], [3, -64], [6, -44]], 29, NIGHT, { on: 'polymer', bevel: 5, round: 7 }), ...t.rough(14.4, [[14, -48], [54, -54]], [[-2, -110], [38, -108]], 10, 14, SLATE), t.side([[-10, -118], [48, -116], [51, -120], [48, -125], [-8, -126], [-13, -122]], 24, GREEN, { on: 'polymer', bevel: 2, round: 2, paint: 2 }),
    t.disc(4, 2.4, -14, 70, -36, DULL), t.disc(3.4, 2.4, -12, 20, -18, DULL), t.box(2, 3, 12, -12.6, -17.6, 27, DULL), ...both((s) => [t.disc(2, 1, s * 11.8, 100, -17, DULL)]),
    // White bands with a cross, as on everything from the medical kit, and a rail for the sight
    ...both((s) => [t.disc(6.4, 0.8, s * 14.4, 196, 0, PAPER, 'plain'), t.box(1, 8, 2.6, s * 14.6, 0, 196, GREEN, { on: 'plain' }), t.box(1, 2.6, 8, s * 14.6, 0, 196, GREEN, { on: 'plain' })]), t.box(13, 5, 84, 0, 13.6, 66, NIGHT), ...Array.from({ length: 9 }, (_, k) => t.box(15, 2.6, 4.8, 0, 16.6, 29 + k * 9.4, NIGHT)),
  ];
};

/** The flare gun, after the P2A1: a barrel of 26.5 mm that folds down, 200 mm long and 155 high. */
export const flare = (): Piece[] => {
  const t = bench(30, 0.056), RUST = '#b4502c';
  return [
    t.tube(17.4, 3.6, 44, 190, 0, RUST, { paint: 1 }), t.rod(13.6, 13.6, 60, 176, 0, HOLE, { on: 'plain' }), t.tube(19.4, 5, 180, 190.5, 0, RUST, { paint: 1 }), t.tube(18.6, 4, 44, 54, 0, NIGHT), t.rod(13, 13, 45, 47, 0, BRASS), ...[172, 175].map((u) => t.tube(18.2, 4, u, u + 1.6, 0, NIGHT)),
    // The body with the breech, and the hinge below the barrel
    t.side([[44, 19], [12, 19], [2, 12], [-6, 0], [-9, -14], [-4, -22], [8, -30], [10, -42], [58, -42], [64, -30], [104, -28], [110, -20], [106, -14], [44, -13]], 30, SLATE, { on: 'polymer', bevel: 3.5, round: 6, paint: 2 }), t.disc(5.4, 33, 0, 100, -21, DULL), t.disc(2.4, 34, 0, 100, -21, NIGHT), t.side([[44, 16], [44, -13], [47, -13], [47, 16]], 33, DULL, { bevel: 1, round: 1 }),
    t.side([[58, -26], [106, -26], [104, -42], [98, -54], [88, -60], [58, -60], [50, -46]], 13, SLATE, { on: 'polymer', bevel: 2.4, round: 6, paint: 2, holes: [[[64, -31], [96, -31], [96, -42], [92, -50], [85, -54], [64, -54], [59, -44]]] }), t.side([[80, -29], [72, -29], [73, -38], [67, -47], [69, -50], [74, -48], [79, -39]], 8, DULL, { bevel: 1.2, round: 2.4 }),
    t.side([[0, -24], [58, -36], [55, -54], [49, -74], [43, -96], [40, -121], [-14, -124], [-17, -112], [-10, -90], [-2, -68], [3, -46]], 31, NIGHT, { on: 'polymer', bevel: 6, round: 8 }), ...Array.from({ length: 11 }, (_, k) => both((s) => [t.box(1.4, 2.6, 34 - k * 0.2, s * 15.2, -52 - k * 5.8, 28 - k * 1.7, SLATE, { on: 'polymer', round: 0.3 })])).flat(),
    // Hammer, the catch of the barrel, the ring for a cord and simple sights
    t.side([[12, 12], [2, 14], [-6, 22], [-13, 23], [-13, 28], [-3, 28], [6, 23], [16, 20]], 9, DULL, { bevel: 1.2, round: 2.5 }), t.side([[34, 6], [16, 6], [15, 1], [30, -1], [34, 2]], 3, DULL, { bevel: 0.8, round: 1.5, x: -16 }), of(new THREE.TorusGeometry(0.007, 0.0013, 8, 20).rotateY(Math.PI / 2).translate(0, t.y(-131), t.z(-4)), DULL, 'steel'),
    ...both((s) => [t.box(3.4, 5, 5, s * 3.8, 20.6, 36, NIGHT)]), t.side([[186, 18.5], [176, 18.5], [178, 25], [182, 25]], 3.2, NIGHT, { bevel: 0.3, round: 0.8 }), t.dot(1.1, 0, 177.4, 23, '#ff7a2a', 2), ...t.words('26.5', -1, 17.6, 120, -3, 7, PAPER),
  ];
};
