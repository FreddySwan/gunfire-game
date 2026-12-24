// Scenery for every map: houses, ground, everything that stands on it, light and sky.
import * as THREE from 'three';
import { CELL, WALL, type GameMap } from '../sim/map.ts';
import propsUrl from './assets/props.gz?url';
import { Cover } from './cover.ts';
import { FENCE } from '../sim/config.ts';
import { Surfaces, readPack, skyPicture, type Pack } from './kit.ts';
import { LITE, SUN, TOUCH } from './look.ts';
import { AMBER, INK } from './palette.ts';
import { Props } from './props.ts';
import { Grid, sent, type Look, type P3 } from './soup.ts';
import { NOISE, groundMaterial, surfaceMaterial, type Floor } from './surface.ts';
import { container, plots, rnd, town, type Style, type Thing } from './town.ts';

/** Models that stand on the maps. Loaded once, before the first map is built. */
export let kit: Pack;
export const loadScenery = async () => { kit = await readPack(propsUrl); };

export interface Theme {
  kind: 'works' | 'fair' | 'snow'; floor: Floor; style: Style;
  /** Direction and height of the sun in degrees, its colour and strength. */
  sun: [number, number, string, number];
  /** Strength of light from the sky, colour of far things, where haze begins and ends, and the land around. */
  sky: number; fog: string; haze: [number, number]; land: [string, P3];
  /** Hills around the map: height and whether snow lies on them. */
  hills?: [number, boolean];
  /** Another map whose sky it shares. */
  photo?: string; extra?: (map: GameMap, big: Grid, small: Grid, things: Thing[]) => void;
}
const T = (s: string, size: number, k = 1, c: P3 = [1, 1, 1]): Look => ({ s, size, c: [c[0] * k, c[1] * k, c[2] * k] });
const edge = (map: GameMap) => (v: number) => Math.round((v / CELL) * map.k) * CELL;

/** Crane over the quay, seen above the roofs. */
function crane(S: Grid, x: number, z: number, turn: number, c: P3) {
  const q = S.at(x, z), steel: Look = { s: 'rusty_painted_metal', size: 2.2, c }, cs = Math.cos(turn), sn = Math.sin(turn), P = (u: number, y: number, v: number): P3 => [x + u * cs + v * sn, y, z - u * sn + v * cs];
  for (const a of [-3, 3]) for (const b of [-4, 4]) { q.box(P(a, -1, b), 0.8, 23, 0.8, turn, steel); q.bar(P(a, 6, b), P(-a, 14, b), 0.22, steel, 5); } for (const y of [6, 14, 21]) { for (const b of [-4, 4]) q.box(P(0, y, b), 7, 0.7, 0.6, turn, steel); for (const a of [-3, 3]) q.box(P(a, y, 0), 0.6, 0.7, 8.6, turn, steel); }
  for (const b of [-1.6, 1.6]) { q.box(P(-9, 23, b), 38, 1.1, 0.7, turn, steel); for (let k = 0; k < 12; k++) q.bar(P(-27 + k * 3, 24, b), P(-25.5 + k * 3, 26, b), 0.09, steel, 4); q.bar(P(-28, 26, b), P(9, 26, b), 0.12, steel, 4); } q.box(P(2, 22, 0), 4, 3, 5, turn, { ...steel, c: [0.75, 0.75, 0.72] }); q.bar(P(2, 31, 0), P(-22, 26, 0), 0.09, steel, 4); q.bar(P(2, 31, 0), P(9, 26, 0), 0.09, steel, 4); q.box(P(2, 25, 0), 0.8, 6, 0.8, turn, steel);
  for (const b of [-0.6, 0.6]) q.bar(P(-15, 23, b), P(-15, 13, b), 0.05, { s: 'plain', c: [0.05, 0.05, 0.05] }, 4); container(q, q, P(-15, 10.5, 0)[0], 10.5, P(-15, 10.5, 0)[2], 6, 2.4, 2.5, turn + Math.PI / 2, [0.5, 0.16, 0.12]);
}
/** Round store with a ladder of rings, or a chimney. */
function silo(S: Grid, x: number, z: number, r: number, h: number, look: Look) { const q = S.at(x, z), seg = 28, pos: number[] = [], nor: number[] = [], uv: number[] = []; for (let k = 0; k < seg; k++) { const a = (k / seg) * 6.2832, b = ((k + 1) / seg) * 6.2832, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)], v = (d: number[], y: number, u: number) => { pos.push(x + d[0] * r, y, z + d[1] * r); nor.push(d[0], 0, d[1]); uv.push(u * r, -y); }; v(B, -1, b); v(A, -1, a); v(A, h, a); v(B, -1, b); v(A, h, a); v(B, h, b); for (const d of [A, B]) { pos.push(x + d[0] * r, h, z + d[1] * r); nor.push(d[0] * 0.4, 0.9, d[1] * 0.4); uv.push(d[0] * r, d[1] * r); } pos.push(x, h + r * 0.18, z); nor.push(0, 1, 0); uv.push(0, 0); const n = pos.length; for (let c = 0; c < 3; c++) { const t = pos[n - 9 + c]; pos[n - 9 + c] = pos[n - 6 + c]; pos[n - 6 + c] = t; } } q.tris(pos, nor, uv, look); for (let y = 2; y < h; y += 2.4) q.box([x, y, z + r], 0.6, 0.1, 0.12, 0, { ...look, c: [0.3, 0.3, 0.3] }); }
/** Cloth stretched across a street between two walls. */
function cloth(S: Grid, x: number, z: number, w: number, d: number, y: number, c: P3) { const n = 5, pos: number[] = [], nor: number[] = [], uv: number[] = [], P = (i: number, j: number): P3 => { const a = i / n, b = j / n; return [x + (a - 0.5) * w, y - Math.sin(a * Math.PI) * Math.sin(b * Math.PI) * 0.5 + Math.sin(b * 9) * 0.04, z + (b - 0.5) * d]; }; for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)]; for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]) { pos.push(...q[k]); nor.push(0, s, 0); uv.push(q[k][0], q[k][2]); } } S.at(x, z).tris(pos, nor, uv, { s: 'hessian_230', size: 0.5, c }, 0.8); }
/** Cloths over the streets, wherever a street is narrow enough. */
function cloths(map: GameMap, S: Grid, share: number, colors: P3[]) {
  const wall = (i: number, j: number) => map.heights[j * map.w + i] === WALL; let last = 0;
  for (let j = 2; j < map.h - 2; j++) for (let i = 2; i < map.w - 2; i++) for (const a of [1, 0]) { const [x, y] = a ? [1, 0] : [0, 1]; if (!wall(i, j) || wall(i + x, j + y) || rnd(i * 7 + j * 13 + a) > share || i * 100 + j - last < 3) continue; for (let n = 2; n <= 5; n++) if (wall(i + x * n, j + y * n)) { const c = colors[(i + j) % colors.length], L = (n - 1) * CELL; if (map.heights[(j + y) * map.w + i + x] < 1.2) cloth(S, a ? (i + 1) * CELL + L / 2 : (i + 0.5) * CELL, a ? (j + 0.5) * CELL : (j + 1) * CELL + L / 2, a ? L : 2.6, a ? 2.6 : L, 3.7, c); last = i * 100 + j; break; } }
}
/** Wires with lamps, or bare cables, between houses across a street. */
function wires(map: GameMap, S: Grid, share: number, lamps: P3 | null) {
  const wall = (i: number, j: number) => map.heights[j * map.w + i] === WALL, black: Look = { s: 'plain', c: [0.02, 0.02, 0.02] };
  for (let j = 2; j < map.h - 2; j++) for (let i = 2; i < map.w - 2; i++) for (const a of [1, 0]) { const [x, y] = a ? [1, 0] : [0, 1]; if (!wall(i, j) || wall(i + x, j + y) || rnd(i * 17 + j * 5 + a * 3) > share) continue; for (let n = 3; n <= 9; n++) if (wall(i + x * n, j + y * n)) {
    const L = (n - 1) * CELL, x0 = a ? (i + 1) * CELL : (i + 0.5) * CELL, z0 = a ? (j + 0.5) * CELL : (j + 1) * CELL, q = S.at(x0 + (a ? L / 2 : 0), z0 + (a ? 0 : L / 2)), P = (t: number): P3 => [x0 + (a ? t * L : (t - 0.5) * 0.7), 3.95 - Math.sin(t * Math.PI) * L * 0.045, z0 + (a ? (t - 0.5) * 0.7 : t * L)]; for (let k = 0; k < 6; k++) q.bar(P(k / 6), P((k + 1) / 6), 0.012, black, 3);
    if (lamps) for (let k = 1; k < L / 1.6; k++) { const p = P((k * 1.6) / L); q.box([p[0], p[1] - 0.15, p[2]], 0.07, 0.1, 0.07, 0.6, { s: 'plain', c: lamps, glow: 0.7 }); q.bar([p[0], p[1] - 0.06, p[2]], p, 0.02, black, 4); } break; } }
}

const CONCRETE = T('concrete_wall_008', 2.7, 1.12, [1.02, 1, 1.02]), GREYWALL = T('concrete_wall_006', 2.4, 2.5, [1, 1.05, 1.1]), TRIM = T('concrete_wall_008', 2.2, 0.95, [1.02, 1, 1.02]), BASE = T('concrete_wall_006', 2, 1.8), ROOF = T('gravel_concrete_03', 3, 0.9);
const BOXES: P3[] = [[0.55, 0.14, 0.1], [0.12, 0.27, 0.42], [0.2, 0.33, 0.2], [0.72, 0.36, 0.1], [0.62, 0.62, 0.6], [0.3, 0.12, 0.1]];
export const THEMES: Record<string, Theme> = {
  harbour: {
    kind: 'works', floor: { base: ['asphalt_02', 3.4, 1.05], dirt: ['gravel_concrete_03', 2.1, 1.1], slab: ['concrete_pavement', 1.8, 0.95], wet: 0.2 },
    style: { walls: [CONCRETE, T('factory_brick', 1.7, 1.05), T('worn_corrugated_iron', 1.8, 1.05), T('plastered_wall_04', 3.2, 1.05), T('mixed_brick_wall', 1.8, 1.35), T('concrete_wall_008', 2.7, 1.05, [1.1, 1, 0.9])], trim: TRIM, base: BASE, roof: ROOF, paints: [[0.36, 0.42, 0.42], [0.5, 0.24, 0.16], [0.3, 0.4, 0.3], [0.55, 0.55, 0.52]], frame: [0.2, 0.21, 0.2], tall: 0.5, lit: 0.06, halls: 0.6, boxes: BOXES },
    sun: [128, 34, '#ffe0b8', 4.6], sky: 0.75, fog: '#b9c6cf', haze: [40, 520], land: ['asphalt_02', [0.5, 0.52, 0.54]],
    extra: (map, S, D) => { const e = edge(map), g = map.k; crane(S, map.w * 2 - 2, e(30), 0, [0.62, 0.3, 0.1]); crane(S, map.w * 2 + 2, e(72), 0, [0.16, 0.3, 0.46]); crane(S, e(40), map.h * 2 + 4, Math.PI / 2, [0.62, 0.3, 0.1]); for (let k = 0; k < 6; k++) silo(S, -14 - (k % 2) * 16, (20 + k * 22) * g, 7, 13, T('concrete_wall_008', 2.7, 1.1)); wires(map, D, 0.05, null); },
  },
  bazaar: {
    kind: 'fair', floor: { base: ['cobblestone_04', 2, 0.95], dirt: ['dry_ground_rocks', 4, 0.8], slab: ['concrete_pavement', 1.8, 0.8], wet: 0.1 },
    style: { walls: [T('damaged_plaster', 2.2, 1.05), T('rough_plaster_broken', 1.8, 1.1), T('cracked_concrete_wall', 1.5, 0.95), T('sandstone_blocks_05', 3, 0.95), T('blue_plaster_weathered', 2.2, 1.05), T('damaged_plaster', 2.2, 1.1, [1.15, 1, 0.82])], trim: T('sandstone_blocks_05', 3, 0.85), base: T('sandstone_blocks_05', 3, 0.7), roof: T('dry_ground_rocks', 4, 0.8), paints: [[0.2, 0.36, 0.4], [0.42, 0.24, 0.14], [0.24, 0.34, 0.24], [0.5, 0.38, 0.22]], frame: [0.26, 0.2, 0.15], tall: 0.62, lit: 0.55, halls: 0.15 },
    sun: [152, 26, '#ff9f66', 2.6], sky: 0.86, fog: '#b49a98', haze: [30, 380], land: ['dry_ground_rocks', [0.6, 0.55, 0.5]],
    extra: (map, S, D) => { cloths(map, D, 0.1, [[0.8, 0.32, 0.22], [0.95, 0.8, 0.5], [0.3, 0.46, 0.5], [0.9, 0.86, 0.76]]); wires(map, D, 0.16, [1, 0.62, 0.26]); for (const [x, z] of [[-10, 30], [map.w * 2 + 12, 90], [80, -14]]) { silo(S, x, z, 2.6, 24, T('sandstone_blocks_05', 3)); silo(S, x, z, 3.3, 17, T('sandstone_blocks_05', 3)); } },
  },
  glacier: {
    kind: 'snow', floor: { base: ['snow_02', 2.4, 1.6], dirt: ['asphalt_snow', 2.2, 1.4], slab: ['concrete_pavement', 1.8, 0.95], wet: 0, snow: true },
    style: { walls: [GREYWALL, T('worn_corrugated_iron', 1.8, 1.1), T('factory_brick', 1.7, 0.95), CONCRETE, T('weathered_planks', 2.2, 1.9)], trim: TRIM, base: BASE, roof: T('snow_02', 2.4, 1.15), paints: [[0.4, 0.18, 0.12], [0.24, 0.32, 0.38], [0.32, 0.36, 0.28]], frame: [0.26, 0.26, 0.25], tall: 0.4, lit: 0.3, halls: 0.6, boxes: [[0.55, 0.14, 0.1], [0.62, 0.62, 0.6], [0.14, 0.27, 0.4], [0.72, 0.36, 0.1]], snow: true },
    sun: [135, 30, '#fff0e0', 1.7], sky: 1, fog: '#b9bcbe', haze: [16, 260], land: ['snow_02', [1, 1.02, 1.05]], hills: [46, true], extra: (map, S, D) => { wires(map, D, 0.05, null); for (let k = 0; k < 4; k++) silo(S, -16, 30 + k * 34, 8, 12, GREYWALL); },
  },
  brine: {
    kind: 'works', floor: { base: ['damaged_concrete_floor', 4.5, 2.1], dirt: ['sandy_gravel', 2.1, 0.75], slab: ['concrete_pavement', 1.8, 0.95], wet: 0.22 },
    style: { walls: [T('worn_corrugated_iron', 1.8, 1), { s: 'rusty_painted_metal', size: 2.2, c: [0.6, 0.66, 0.52] }, CONCRETE, T('mixed_brick_wall', 1.8, 1.35), GREYWALL, { s: 'rusty_painted_metal', size: 2.2, c: [0.62, 0.52, 0.36] }], trim: { s: 'rust_coarse_01', size: 1.6, c: [0.75, 0.72, 0.7], metal: 0.2 }, base: BASE, roof: ROOF, paints: [[0.5, 0.26, 0.12], [0.3, 0.36, 0.38], [0.5, 0.45, 0.2]], frame: [0.22, 0.22, 0.22], tall: 0.5, lit: 0.2, halls: 0.85, boxes: BOXES },
    sun: [118, 24, '#ffbd7c', 5], sky: 0.7, fog: '#d0b494', haze: [30, 420], land: ['damaged_concrete_floor', [1, 0.95, 0.85]],
    extra: (map, S, D) => { const W = map.w * 2, H = map.h * 2, white = T('rusty_painted_metal', 2.2, 1, [0.72, 0.7, 0.66]); for (const [x, z, r, h] of [[-14, 30, 10, 13], [-15, 62, 11, 12], [-14, 96, 10, 14], [W + 14, 40, 11, 13], [W + 15, 80, 10, 12], [40, -14, 10, 13], [80, -15, 11, 14], [50, H + 14, 11, 13]]) silo(S, x, z, r, h, white); for (const [x, z] of [[-26, 48], [W + 28, 60], [66, -28]]) { silo(S, x, z, 1.5, 40, T('concrete_wall_008', 2.7, 1.1)); silo(S, x, z, 1.62, 6, T('rusty_painted_metal', 2, 1, [0.6, 0.15, 0.1])); } wires(map, D, 0.06, null); },
  },
  fair: {
    kind: 'fair', floor: { base: ['dry_ground_rocks', 4, 1], dirt: ['coast_sand_01', 5, 1.15], slab: ['sandstone_blocks_05', 3.2, 0.95], wet: 0 },
    style: { walls: [T('rough_plaster_broken', 1.8, 1.2), T('sandstone_blocks_05', 3, 1.05), T('cracked_concrete_wall', 1.5, 0.95), T('white_sandstone_bricks', 2.2, 1.15, [1.12, 1, 0.86]), T('concrete_wall_008', 2.7, 1.15, [1.18, 1.02, 0.86])], trim: T('sandstone_blocks_05', 3, 0.95), base: T('sandstone_blocks_05', 3, 0.8), roof: T('dry_ground_rocks', 4), paints: [[0.26, 0.4, 0.44], [0.46, 0.3, 0.17], [0.34, 0.38, 0.26]], frame: [0.36, 0.28, 0.2], tall: 0.36, lit: 0, halls: 0.2 },
    sun: [125, 46, '#fff0d8', 5], sky: 0.62, fog: '#d9ccb4', haze: [40, 560], land: ['coast_sand_01', [1.15, 1.1, 1]], hills: [70, false],
    extra: (map, S, D) => { cloths(map, D, 0.07, [[0.95, 0.86, 0.66], [0.72, 0.62, 0.44], [0.5, 0.52, 0.4]]); wires(map, D, 0.05, null); void S; },
  },
  valley: {
    kind: 'works', photo: 'fair', floor: { base: ['asphalt_02', 3.4, 1.1], dirt: ['dry_ground_rocks', 4, 0.85], slab: ['concrete_pavement', 1.8, 0.95], wet: 0.08 },
    style: { walls: [T('factory_brick', 1.7, 1.1), T('mixed_brick_wall', 1.8, 1.35), T('red_brick_plaster_patch_02', 1.7, 1), CONCRETE, T('plastered_wall_04', 3.2, 1.05), T('worn_corrugated_iron', 1.8, 1.05)], trim: TRIM, base: BASE, roof: ROOF, paints: [[0.24, 0.34, 0.26], [0.46, 0.22, 0.14], [0.52, 0.5, 0.44], [0.24, 0.32, 0.4]], frame: [0.22, 0.21, 0.19], tall: 0.55, lit: 0.04, halls: 0.55, boxes: BOXES },
    sun: [132, 38, '#ffe9c8', 4.9], sky: 0.66, fog: '#cfcdb9', haze: [50, 620], land: ['dry_ground_rocks', [0.72, 0.76, 0.5]], hills: [85, false],
    extra: (map, S, D) => { const W = map.w * 2, H = map.h * 2, brick = T('factory_brick', 1.7, 0.95); for (const [x, z, h] of [[-16, W * 0.3, 34], [-18, W * 0.42, 28], [W + 16, H * 0.7, 34], [W + 18, H * 0.58, 28]]) { silo(S, x, z, 1.7, h, brick); silo(S, x, z, 2.3, 7, brick); } for (const [x, z] of [[W * 0.62, -14], [W * 0.38, H + 14]]) silo(S, x, z, 9, 13, T('concrete_wall_008', 2.7, 1.1)); crane(S, -2, H * 0.6, 0, [0.62, 0.3, 0.1]); wires(map, D, 0.05, null); },
  },
  peak: {
    kind: 'snow', floor: { base: ['snow_02', 2.4, 1.65], dirt: ['asphalt_snow', 2.2, 1.5], slab: ['concrete_pavement', 1.8, 1], wet: 0, snow: true },
    style: { walls: [CONCRETE, T('weathered_planks', 2.2, 2.1), T('red_brick_plaster_patch_02', 1.7, 0.95), GREYWALL, T('plastered_wall_04', 3.2, 1.15)], trim: T('weathered_planks', 2.2, 1.8), base: BASE, roof: T('snow_02', 2.4, 1.2), paints: [[0.44, 0.18, 0.12], [0.2, 0.32, 0.26], [0.36, 0.26, 0.17]], frame: [0.3, 0.27, 0.22], tall: 0.45, lit: 0.12, halls: 0.3, snow: true },
    sun: [140, 42, '#fff4e2', 4.6], sky: 0.8, fog: '#c3d2e4', haze: [50, 620], land: ['snow_02', [1.15, 1.16, 1.2]], hills: [95, true], extra: (map, S, D) => { wires(map, D, 0.04, null); void S; },
  },
};

/** Sky of a map: a photo of a real one, turned so that its sun stands where the light comes from. */
export function skyMaterial(id: string, raw = false) {
  const t = THEMES[id], f = new THREE.Color(t.fog);
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: skyPicture(t.photo ?? id) }, turn: { value: (t.sun[0] - TURNS[t.photo ?? id]) / 360 }, k: { value: t.sky }, haze: { value: f }, low: { value: t.hills || raw ? 0.02 : 0.05 } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D t; uniform float turn; uniform float k; uniform vec3 haze; uniform float low; varying vec3 p;
      void main(){ vec3 d = normalize(p); float a = atan(d.z, d.x) / 6.2831853; vec2 u = vec2(a - turn, clamp(asin(d.y) / 1.5707963, .002, .998)); vec3 v = pow(texture2D(t, u).rgb, vec3(2.2)); vec3 c = v / max(1. - v, vec3(.02)) * k;
        c = mix(haze, c, smoothstep(-.01, low + .1, d.y)); gl_FragColor = vec4(c, 1.);
        ${raw ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
      }`,
  });
}
/** Where the sun stands in each photo, in degrees from its left edge. */
const TURNS: Record<string, number> = { harbour: 229.5, bazaar: 217.7, glacier: 222.9, brine: 216, fair: 215, peak: 214.2 };

/** Turns the light of the game to the sun of a map. */
export function aimSun(id: string) { const [a, h] = THEMES[id].sun, r = Math.PI / 180; SUN.set(Math.cos(a * r) * Math.cos(h * r), Math.sin(h * r), Math.sin(a * r) * Math.cos(h * r)); }

/** The surroundings as models reflect them: the sky above, sunlit ground below. */
export function reflections(renderer: THREE.WebGLRenderer, id: string, done: () => void) {
  const theme = THEMES[id], s = new THREE.Scene(), mat = skyMaterial(id, true), dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), mat), tone = new THREE.Color(theme.sun[2]).multiplyScalar(theme.sun[3] * SUN.y * 0.32).addScalar(theme.sky * 0.42).multiply(new THREE.Color(...({ works: [0.24, 0.23, 0.22], fair: [0.42, 0.33, 0.23], snow: [0.62, 0.66, 0.72] } as Record<string, P3>)[theme.kind]));
  const floor = new THREE.Mesh(new THREE.SphereGeometry(39, 24, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: tone, side: THREE.BackSide, toneMapped: false })); s.add(dome, floor);
  const p = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping, bake = (to?: THREE.WebGLRenderTarget) => { renderer.toneMapping = THREE.NoToneMapping; const t = p.fromScene(s, 0.02, 0.1, 100, to ? { renderTarget: to } as never : undefined); renderer.toneMapping = was; return t; };
  const first = bake(), pic = mat.uniforms.t.value as THREE.Texture, timer = setInterval(() => { if (!(pic.image as HTMLImageElement | null)?.complete) return; clearInterval(timer); const t = bake(); done.call(t); p.dispose(); dome.geometry.dispose(); mat.dispose(); pic.dispose(); floor.geometry.dispose(); floor.material.dispose(); }, 60);
  return { first, stop: () => clearInterval(timer) };
}

/** Dirt, slabs, wetness and open sky for every spot of the floor, eight to a cell. */
function plan(map: GameMap, wide: boolean) {
  const n = 6, { w: W, h: H } = map, X = W * n, Y = H * n, d = new Uint8Array(X * Y * 4), top = (x: number, y: number) => { const i = Math.floor(x / n), j = Math.floor(y / n); return i < 0 || j < 0 || i >= W || j >= H ? WALL : map.heights[j * W + i]; };
  // How far the next wall is, for slabs and dirt along houses
  const far = new Float32Array(X * Y).fill(99); for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (top(x, y) === WALL) far[y * X + x] = 0;
  for (const s of [1, -1]) for (let q = 0; q < X * Y; q++) { const k = s > 0 ? q : X * Y - 1 - q, x = k % X, y = (k / X) | 0; let v = far[k]; if (x - s >= 0 && x - s < X) v = Math.min(v, far[k - s] + 1); if (y - s >= 0 && y - s < Y) { v = Math.min(v, far[k - s * X] + 1); if (x - s >= 0 && x - s < X) v = Math.min(v, far[k - s * X - s] + 1.41); if (x + s >= 0 && x + s < X) v = Math.min(v, far[k - s * X + s] + 1.41); } far[k] = v; }
  const disc: [number, number, number][] = []; for (let j = -7; j <= 7; j += 1) for (let i = -7; i <= 7; i += 1) { const l = Math.hypot(i, j); if (l <= 7.2 && (i + j) % 2 === 0) disc.push([i, j, 1 / (1 + l * 0.55)]); } const all = disc.reduce((a, q) => a + q[2], 0);
  for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const k = y * X + x, c = Math.floor(y / n) * W + Math.floor(x / n), f = map.floor[c]; if (!far[k]) { d[k * 4 + 3] = 90; continue; }
    let a = 0; if (map.heights[c] !== f || far[k] < 9 || near(c, f)) for (const [i, j, w] of disc) a += w * Math.min(1, Math.max(0, top(x + i, y + j) - f - 0.1) / 1.6);
    const m = far[k] / n * CELL, post = map.pointAt((x + 0.5) / n * CELL, (y + 0.5) / n * CELL) >= 0; d[k * 4] = 255 * Math.min(1, 0.36 + 0.4 * Math.max(0, 1 - m / (wide ? 1.1 : 0.8)) + (map.heights[c] !== f ? 0.16 : 0)); d[k * 4 + 1] = post || (wide && m < 1.5 && m > 0) ? 255 : 0; d[k * 4 + 2] = 128; d[k * 4 + 3] = 255 * Math.max(0.16, 1 - 1.25 * (a / all));
  }
  function near(c: number, f: number) { for (const q of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if ((map.heights[c + q] ?? WALL) > f + 0.1) return true; return false; }
  const t = new THREE.DataTexture(d, X, Y); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** Land beyond the last houses, with hills where a map has them. */
function land(map: GameMap, theme: Theme, S: Surfaces) {
  const W = map.w * CELL, H = map.h * CELL, R = Math.hypot(W, H) / 2 + 30, rings = LITE ? 22 : 40, seg = LITE ? 112 : 220, pos: number[] = [], ix: number[] = [], uv: number[] = [], tint: number[] = [], mat: number[] = [], [hh, white] = theme.hills ?? [0, false], base = S.layer(theme.land[0]), c = theme.land[1];
  const bump = (x: number, z: number) => { let a = 1, f = 0.007, n = 0; for (let o = 0; o < 4; o++) { n += a * (1 - Math.abs(2 * soft(x * f, z * f) - 1)); a *= 0.5; f *= 2.1; } return n / 1.8; };
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, l = r / rings, d = r === 0 ? 0 : 0.92 * R + l ** 1.8 * 640, x = W / 2 + Math.cos(a) * d, z = H / 2 + Math.sin(a) * d, up = hh ? Math.max(0, Math.min(1, (d - R - 60) / 240)) ** 1.3 : 0, y = -0.35 + up * bump(x, z) ** 1.6 * hh * 2.4; pos.push(x, y, z); uv.push(x / 9, z / 9); tint.push(c[0] * 100, c[1] * 100, c[2] * 100, 0); mat.push(base, 0, 255, 0); }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  // Steep sides show rock
  if (hh) { const rock = S.layer('rock_face'), n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < (white ? 0.72 : 0.9) + (rnd(i) - 0.5) * 0.08) { mat[i * 4] = rock; const k = white ? 85 : 110; tint[i * 4] = k * (white ? 0.95 : 1.1); tint[i * 4 + 1] = k; tint[i * 4 + 2] = k * (white ? 1.08 : 0.82); } }
  g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(tint.map((v) => Math.min(255, v))), 4)); g.setAttribute('mat', new THREE.BufferAttribute(new Uint8Array(mat), 4)); return g;
}
const soft = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a: number, b: number) => rnd(a * 12.7 + b * 57.3); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

/** The scanned barrier, stretched to one cell and to the height of a fence. */
const BARRIER: P3 = [CELL / 1.56, FENCE / 1.11, 1];
/** Barriers of concrete, and rails between posts: steel pipes in works, planks everywhere else. */
function fences(map: GameMap, kind: Theme['kind'], S: Grid, things: Thing[]) {
  const posts = new Set<string>(), steel: Look = { s: 'rusty_painted_metal', size: 2.2, c: [0.72, 0.56, 0.2], metal: 0.3 }, wood = T('weathered_planks', 2.2, kind === 'snow' ? 1.5 : 1.2, [1, 0.93, 0.84]);
  for (const f of map.fences) {
    const flat = f.side === 'n', x = f.x * CELL, z = f.y * CELL, X = x + (flat ? 1 : 0), Z = z + (flat ? 0 : 1), y = map.floor[f.y * map.w + f.x], r = rnd(f.x * 13 + f.y * 7);
    if (f.solid) { things.push({ model: 'barrier', x: X, y, z: Z, turn: (flat ? 0 : Math.PI / 2) + (r < 0.5 ? Math.PI : 0), size: BARRIER }); continue; }
    const q = S.at(X, Z), end = (k: number): P3 => [flat ? x + k * CELL : x, y, flat ? z : z + k * CELL];
    for (const k of [0, 1]) { const p = end(k), id = `${p[0]},${p[2]}`; if (posts.has(id)) continue; posts.add(id); if (kind === 'works') { q.bar(p, [p[0], y + FENCE, p[2]], 0.035, steel, 8); q.box(p, 0.2, 0.02, 0.2, 0, steel); } else q.box(p, 0.12, FENCE + 0.02, 0.12, r * 0.1, wood, { dirt: 0.5 }); }
    const a = end(0), b = end(1), up = (p: P3, h: number): P3 => [p[0], p[1] + h, p[2]];
    if (kind === 'works') { q.bar(up(a, FENCE), up(b, FENCE), 0.035, steel, 8); for (const h of [0.36, 0.7]) q.bar(up(a, h), up(b, h), 0.022, steel, 6); }
    else for (const h of [0.24, 0.55, 0.86]) q.box([X, y + h + (r - 0.5) * 0.03, Z], 2.02, 0.15, 0.035, (flat ? 0 : Math.PI / 2), { ...wood, c: wood.c!.map((v) => v * (0.88 + 0.24 * rnd(f.x + h * 50 + f.y))) as P3 }, { dirt: 0.3 });
  }
}

export function buildLevel(map: GameMap) {
  const scene = new THREE.Group(), theme = THEMES[map.id], { w: W, h: H } = map, { style, floor } = theme; aimSun(map.id);
  const used = [...style.walls, style.trim, style.base, style.roof].map((l) => l.s), S = new Surfaces([floor.base[0], floor.dirt[0], floor.slab[0], theme.land[0], ...used, 'weathered_planks', 'worn_corrugated_iron', 'container_side', 'rusty_painted_metal', ...(theme.hills ? ['rock_face'] : []), ...kit.surfaces]);
  const mat = surfaceMaterial(S, { snow: style.snow ? 1 : 0 }), step0 = (LITE || TOUCH ? 6 : 13) * CELL, big = new Grid(S, step0), small = new Grid(S, 13 * CELL), things: Thing[] = [], houses = plots(map, style);
  town(map, style, houses, big, small, things); theme.extra?.(map, big, small, things); fences(map, theme.kind, small, things);

  // Ground, raised floors and their sides
  const spots = plan(map, theme.kind !== 'snow'), size = new THREE.Vector2(W * CELL, H * CELL), ground = groundMaterial(S, floor, spots, size), solid = (i: number, j: number) => i < 0 || j < 0 || i >= W || j >= H || map.heights[j * W + i] === WALL, at: number[] = [], ix: number[] = [], lip: Look = { ...style.trim, c: [0.85, 0.85, 0.85] };
  const step = 8; for (let j = 0; j < H; j += step) for (let i = 0; i < W; i += step) flat(i, j, Math.min(W, i + step), Math.min(H, j + step), 0);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = map.floor[j * W + i]; if (!y || solid(i, j)) continue; flat(i, j, i + 1, j + 1, y); const x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL, q = big.at(x0 + 1, z0 + 1);
    for (const [di, dj, a, b] of [[-1, 0, [x0, z0], [x0, z1]], [1, 0, [x1, z1], [x1, z0]], [0, -1, [x1, z0], [x0, z0]], [0, 1, [x0, z1], [x1, z1]]] as [number, number, number[], number[]][]) {
      const low = solid(i + di, j + dj) ? y : map.floor[(j + dj) * W + i + di]; if (low >= y - 0.01) continue; const s = a[0] + a[1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      q.quad([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], [di, 0, dj], [[s, -low], [s + l, -low], [s + l, -y], [s, -y]], style.base, [0.6, 0.6, 1, 1], [0.8, 0.8, 0.2, 0.2]);
      q.box([(a[0] + b[0]) / 2 + di * 0.03, y - 0.13, (a[1] + b[1]) / 2 + dj * 0.03], l, 0.135, 0.1, Math.atan2(di, dj), lip, { open: 'b', dirt: 0.2 });
    }
  }
  function flat(i0: number, j0: number, i1: number, j1: number, y: number) { const k = at.length / 3; at.push(i0 * CELL, y, j1 * CELL, i1 * CELL, y, j1 * CELL, i1 * CELL, y, j0 * CELL, i0 * CELL, y, j0 * CELL); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); const earth = new THREE.Mesh(sent(g), ground); earth.receiveShadow = true; earth.matrixAutoUpdate = false; scene.add(earth);
  const rim = new THREE.Mesh(sent(land(map, theme, S)), surfaceMaterial(S)); rim.matrixAutoUpdate = false; scene.add(rim);

  // Slippery ice
  for (const [i, j, w, h] of map.ice) { const ice = new THREE.Mesh(new THREE.PlaneGeometry(w * CELL, h * CELL), LITE ? new THREE.MeshPhongMaterial({ color: '#8fb4c4', shininess: 160, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }) : iceMaterial()); ice.rotation.x = -Math.PI / 2; ice.position.set((i + w / 2) * CELL, 0.015, (j + h / 2) * CELL); ice.receiveShadow = true; scene.add(ice); }
  // Bounce pads: a steel plate with a painted ring
  for (const [i, j] of map.pads) { const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, q = small.at(x, z); q.box([x, 0, z], 1.7, 0.05, 1.7, 0, { s: 'rust_coarse_01', size: 1.4, c: [0.6, 0.6, 0.6], metal: 0.4 }); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; q.box([x + Math.sin(a) * 0.72, 0.05, z + Math.cos(a) * 0.72], 1.5, 0.012, 0.12, a, { s: 'plain', c: [0.85, 0.5, 0.05], glow: 0.06 }); } for (const r of [0.5, 0.25]) for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; q.box([x + Math.sin(a) * r, 0.05, z + Math.cos(a) * r], r * 1.6, 0.016, 0.07, a, { s: 'plain', c: [0.95, 0.6, 0.1], glow: 0.1 }); } }

  const walls = big.mesh(mat), bits = small.mesh(mat, !TOUCH), details = bits.parts; scene.add(walls.mesh, bits.mesh);
  const props = new Props(kit, S, mat, map, theme.kind, things); scene.add(props.mesh); const cover = new Cover(map, props);

  // Letters of the points, sprayed on the slabs next to the flags
  map.points.forEach((p) => { const l = 5, x = p.x, z = p.z + 3.4, m = new THREE.Mesh(new THREE.PlaneGeometry(l, l), stencil(p.name)); m.rotation.x = -Math.PI / 2; m.position.set(x, map.floorAt(p.x, p.z) + 0.02, z); m.receiveShadow = true; scene.add(m);
    if (LITE || TOUCH) details.push({ x, z, r: l / 2, box: new THREE.Box3().setFromObject(m), show: (v) => { m.visible = v; } }); });

  const [, , warm, power] = theme.sun; if (LITE) scene.add(new THREE.HemisphereLight('#dfe8f0', '#8a8070', 2.1));
  const sun = new THREE.DirectionalLight(warm, power * (LITE ? 0.8 : 1)); sun.castShadow = true; const span = TOUCH ? 42 : 60, res = TOUCH ? 2048 : 4096; sun.shadow.mapSize.set(res, res);
  // The shadows cover the surroundings of the player and move along, see Stage.shadowsAt.
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 150 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2; scene.add(sun, sun.target);
  // The library would take 8 bytes for every point of the shadows. Half of that is a colour nobody reads, and 16 bits of depth are 2 mm here.
  const dark = sun.shadow.map = new THREE.WebGLRenderTarget(res, res, { format: THREE.RedFormat, generateMipmaps: false, depthTexture: new THREE.DepthTexture(res, res, THREE.UnsignedShortType) }), depth = dark.depthTexture!; depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter; sun.shadow.camera.updateProjectionMatrix();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), skyMaterial(map.id)); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  return { group: scene, fog: theme.fog, cover, theme, sun, sky, details, houses: walls.parts, props, surfaces: S };
}

/** Paint that has worn off in places. */
function stencil(name: string) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.strokeStyle = g.fillStyle = AMBER; g.lineWidth = 26; g.beginPath(); g.arc(256, 256, 226, 0, 7); g.stroke(); g.font = "330px 'Russo One', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 278);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; void INK;
  const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; ${NOISE}`).replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= .72 * smoothstep(.22, .55, noise2(vAt.xz * 2.1) * .45 + noise2(vAt.xz * 9.) * .35 + noise2(vAt.xz * 31.) * .25);'); }; return m;
}
function iceMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#7f9fb0', roughness: 0.06, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; ${NOISE}`).replace('#include <map_fragment>', 'float cr = abs(noise2(vAt.xz * .9 + noise2(vAt.xz * 3.) * .6) - .5), fr = noise2(vAt.xz * .5) * .6 + noise2(vAt.xz * 2.7) * .4; diffuseColor.rgb *= .55 + .5 * fr; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .84, .9), smoothstep(.03, .0, cr) * .6); float powder = smoothstep(.55, .75, fr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .9), powder * .8); diffuseColor.a = .93;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.05, .75, powder);'); }; return m;
}
