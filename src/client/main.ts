import '@fontsource/russo-one/latin-400.css';
import '@fontsource/russo-one/cyrillic-400.css';
import '@fontsource/rubik/latin-500.css';
import '@fontsource/rubik/latin-700.css';
import '@fontsource/rubik/cyrillic-500.css';
import '@fontsource/rubik/cyrillic-700.css';
import './style.css';
import './menu.css';
import './hud.css';
import './classes.css';
import './hits.css';
import './progress.css';
import './skill.css';
import './deploy.css';
import './phone.css';
import { drawSkill } from './skill.ts';
import { loadMen } from './body.ts';
import { paintWith, watchLoading } from './kit.ts';
import { loadScenery } from './level.ts';
import * as THREE from 'three';
import logo from './logo.svg?raw';
import { LITE, TOUCH } from './look.ts';
import { SQUAD_SIZE, SKILLS, CLASSES, ASSAULT, BY_NADE, BY_SENTRY, BODY_TOP, CLOAK_NEAR, HEAVY, MEDIC, SENTRY, SNIPER, loadTime, BTN, EYE, GRAVITY, HEAD_R, NADES, NADE_BITS, SLOT_BITS, SWITCH_TIME, HEAD_Y, LOOK, MATCH_TIME, SCORE_GOAL, TICK, WEAPONS, cleanLook, lookSize, ZONES, type Look, type Role } from '../sim/config.ts';
import { dress, ITEMS, readProfile, type Gear, type Profile, type Reward, type Tally } from '../sim/items.ts';
import { CELL, LARGEST, MAPS, RANDOM_MAP, type GameMap } from '../sim/map.ts';
import { moveBody, sprintOf, type Body, type Cmd } from '../sim/move.ts';
import { FLAG, type FighterRow, type Self, type ServerMsg, type Snap } from '../sim/protocol.ts';
import { angDiff, dirOf, lowOf, rampOf, gearOf, spreadOf, tossFrom, veiled, type GameEvent } from '../sim/world.ts';
import { me as account, setupAccount } from './account.ts';
import * as audio from './audio.ts';
import { drawClass, hideClasses, myArm, myClass, setupClasses } from './classes.ts';
import { $, Hud, drawMap, nextSlot, toast } from './hud.ts';
import { Deploy } from './deploy.ts';
import { Hits, type HitKind } from './hits.ts';
import { collect, detect, getLang, setLang, t as tr, type Lang } from './i18n.ts';
import { Input, saveSettings, settings } from './input.ts';
import { setMood, setMusic, sting } from './music.ts';
import { strideOf } from './gait.ts';
import { lookForUpdate, outdated, version } from './fresh.ts';
import { onlineLink, soloLink, type Link } from './net.ts';
import { drawMe, drawProfile, hideLevelUp, myPerson, openCard, setupProfile } from './profile.ts';
import { Preview } from './preview.ts';
import { did, drawMissionCount, drawProgress, matchStart, setupProgress } from './progress.ts';
import { fell, inMatch, watchCard } from './rescue.ts';
import { ease } from './rig.ts';
import { Steady, nextSeat } from './spectate.ts';
import { heft } from './sway.ts';
import { drawWallet, setupVault, showReward } from './vault.ts';
import { SEATED } from './anim.ts';
import { Gadgets } from './skills.ts';
import { Turn, hold } from './turn.ts';
import { FighterView, STAND, Stage, Thumbs, makeRenderer, type Pose } from './view.ts';
import { beginBots, doAct, endBots, myGear, owned, setWallet, wallet } from './wallet.ts';

const loading = $('load'); let far = 0; watchLoading((k) => { far = Math.max(far, k); loading.querySelector('i')!.style.width = `${far * 100}%`; });
const renderer = makeRenderer($<HTMLCanvasElement>('view')); paintWith(renderer);
try { await Promise.all([loadScenery(), loadMen()]); } catch (e) { loading.querySelector('p')!.textContent = tr('Please reload the page.'); throw e; }
const stage = new Stage(renderer), hud = new Hud(), input = new Input($('view')), hits = new Hits(), deploy = new Deploy(), gadgets = new Gadgets(stage.scene, stage.fx);
let link: Link | null = null, you = -1, humans: boolean[] = [], looks: Look[] = [], gears: Gear[] = [], pay: { r: Reward | null; p: Profile | null } | null = null, every = 2, playing = false, isHost = false;
let snaps: { at: number; s: Snap }[] = [], snap: Snap | null = null, offset = -Infinity, late = 0.02, paying = false;
let views: (FighterView | null)[] = Array(SQUAD_SIZE * 2).fill(null);
const body: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, jumps: 0, held: false, slide: 0, run: 0, crouch: 0, vault: 0, cool: 0, dash: 0 };
let prev = { x: 0, y: 0, z: 0 }, err = { x: 0, y: 0, z: 0 }, pending: Cmd[] = [], seq = 0, acc = 0;
let map: GameMap = MAPS[0], clock = 0, assistK = 0, spYaw = 0, spPitch = 0;
/** `yaw`/`pitch` ease towards these, which follow the thumb or mouse directly. */
let yawTo = 0, pitchTo = 0, softYaw = 0, softPitch = 0;
/** Recoil on top of the player's own aim: where the view kicks to, and how far it has got. */
const kick = { y: 0, p: 0, toY: 0, toP: 0, rest: 9 };
const steps: number[] = Array(SQUAD_SIZE * 2).fill(0); let gap = 4;
const face = (y: number, p: number) => { yaw = yawTo = softYaw = spYaw = y; pitch = pitchTo = softPitch = spPitch = p; Object.assign(kick, { y: 0, p: 0, toY: 0, toP: 0 }); };
let prevPhase = '';
let yaw = 0, pitch = 0, aimYaw = 0, aimPitch = 0, fireT = 0, fireHeld = false, heat = 0, reloadLeft = 0, reloadOf = -1, onFoe = 0, camBack = 3, watch = -1, stepD = 0, minutes = 0, showScore = false, wasAlive = true;
const now = () => performance.now() / 1000;
const muzzleTmp = new THREE.Vector3();
/** After a knockout: the view of whoever is watched, whose eyes the picture shows (-1 for nobody's), and where that is. */
const steady = new Steady(), scene = { x: 0, z: 0 };
let eyes = -1, watching = false, outAt = 0, watchLoad = 0;

// --- Messages ---------------------------------------------------------------

function onMsg(m: ServerMsg) {
  if (m.t === 'lobby') {
    isHost = m.you === m.host;
    if (!link?.solo) {
      $('roomcode').textContent = m.code; hud.lobby(m.players, m.you, m.host, (n) => link?.send({ t: 'squad', squad: n }));
      ($('start') as HTMLButtonElement).disabled = !isHost; $('start').textContent = tr(isHost ? 'Start game' : 'Waiting for the host');
      seg('level2', m.level, (v) => link?.send({ t: 'bots', level: v }), isHost);
      const ms = $<HTMLSelectElement>('mapsel2'); ms.value = String(m.map); ms.disabled = !isHost;
      if (!m.playing) { stopPlay(); show('lobby'); }
      $('again').textContent = tr(isHost ? 'Play again' : 'Waiting for the host'); ($('again') as HTMLButtonElement).disabled = !isHost;
    }
  } else if (m.t === 'go') {
    const fresh = !playing || you !== m.you; you = hud.you = m.you; every = m.every; humans = m.humans; looks = m.looks; gears = m.gear; 
    map = MAPS[m.map].fork(); audio.setGround(map.id); stage.setMap(map); hud.setMap(map); deploy.setMap(map);
    hud.cast(m.names, m.people, looks.map((l, i) => thumbs.face(l, i < SQUAD_SIZE ? 0 : 1)), humans);
    matchStart(); if (fresh) startPlay(); else { thumbs.rest(); dropViews(); }
    link?.send({ t: 'class', i: myClass(), arm: myArm() });
  } else if (m.t === 'reward') { pay = m; if (m.p) setWallet(readProfile(m.p)); }
  else if (m.t === 'pong') hud.ping(performance.now() - m.n);
  else if (m.t === 'snap') onSnap(m.s);
  else if (m.t === 'error') { link = null; show('menu'); $('err').textContent = tr(m.m); }
}

/** What the player's own movement depends on, the same as in World.envOf. */
const envOf = (me: Self) => ({ speed: me.speed, gravity: GRAVITY, jumps: me.mj, frozen: me.frozen, ...gearOf(me.cls) });

function onSnap(s: Snap) {
  if (!playing) return;
  const at = now(), o = s.t - at; offset = o > offset ? o : offset + (o - offset) * 0.03;
  // How late updates tend to be. Rises fast after a bad moment and falls slowly.
  const slip = Math.min(0.25, offset - o); late += (slip - late) * (slip > late ? 0.2 : 0.012);
  const first = !snap, back = s.ev.some((e) => e.e === 'spawn' && e.i === you), fresh = first || back || (s.ph === 'ready' && prevPhase !== 'ready');
  prevPhase = s.ph;
  snaps.push({ at, s }); if (snaps.length > 30) snaps.shift();
  snap = s; map.setBroken(s.bk); if (stage.breakage()) hud.setMap(map);
  const ox = body.x, oy = body.y, oz = body.z, me = s.me;
  Object.assign(body, { x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, ground: me.ground, jumps: me.jumps, held: me.held, slide: me.slide, run: me.run, crouch: me.crouch, vault: me.vault, cool: me.cool, dash: me.dash });
  pending = pending.filter((c) => c.seq > me.ack);
  const env = envOf(me);
  if (!pending.length) { prev.x += body.x - ox; prev.y += body.y - oy; prev.z += body.z - oz; }
  for (const c of pending) { prev = { x: body.x, y: body.y, z: body.z }; moveBody(map, body, c, env, TICK); }
  if (fresh || Math.hypot(ox - body.x, oz - body.z) > 4) {
    prev = { x: body.x, y: body.y, z: body.z }; err = { x: 0, y: 0, z: 0 };
  } else { err.x += ox - body.x; err.y += oy - body.y; err.z += oz - body.z; }
  if (fresh) { face(s.f[you][4], 0); stage.rig.reset(me.y); watch = -1; input.zoom = false; }
  if (fresh && !back) { clock = 0; dropViews(); snaps = [{ at, s }]; $('board').hidden = true; }
  const m = s.ph === 'live' ? Math.floor((MATCH_TIME - s.pt) / 60) : 0; if (m > minutes) did('min', me.cls); minutes = m;
  for (const e of s.ev) onEvent(e, s);
}

const at = (i: number) => ({ x: snap!.f[i][1], z: snap!.f[i][3] });
const roleOf = (i: number): Role => (i < SQUAD_SIZE ? 0 : 1);

/** Cards of sentry guns are numbered from here, after the fighters. */
const GUNS = 1000;
/** Where the shot that hit came from: a fighter, their sentry gun, or unknown for an explosion. */
function origin(by: number, w: number, s: Snap) {
  if (by < 0 || w >= BY_NADE) return null; const q = w === BY_SENTRY ? s.tu.find((o) => o[1] === by) : undefined;
  return q ? { x: q[2], z: q[4] } : w === BY_SENTRY ? null : { x: s.f[by][1], z: s.f[by][3] };
}
/** Dust or sparks where a bullet hit somebody. They fly back towards the shooter. */
function struck(x: number, y: number, z: number, kind: HitKind, src: { x: number; z: number } | null) {
  const hard = kind !== 'plain', dx = src ? src.x - x : 0, dz = src ? src.z - z : 0, d = Math.hypot(dx, dz) || 1;
  if (hard) stage.fx.spray(x + (dx / d) * 0.25, y, z + (dz / d) * 0.25, dx / d, 0.35, dz / d, kind === 'lucky' ? 16 : 8, 4.5); else stage.fx.bitsOf(x + (dx / d) * 0.25, y, z + (dz / d) * 0.25, 5, 2, ['#6f6a55', '#8f8870', '#4f5736'], 0.7);
  stage.fx.puff(x + (dx / d) * 0.3, y, z + (dz / d) * 0.3, (dx / d) * 0.9, 0.3, (dz / d) * 0.9, kind === 'plain' ? 0.12 : 0.08, 0.35, kind === 'guard' ? '#bfe6ff' : '#b8ad98');
}
/** Dust behind somebody who dashes. */
function rushed(x: number, y: number, z: number, yaw: number) { for (let k = 0; k < 8; k++) { const o = (k - 3.5) * 0.14; stage.fx.puff(x + Math.cos(yaw) * o, y + 0.15 + (k % 3) * 0.3, z - Math.sin(yaw) * o, Math.sin(yaw) * (1 + (k % 3)), 0.4, Math.cos(yaw) * (1 + (k % 3)), 0.2, 0.5, '#cfc6b2'); } }

function onEvent(e: GameEvent, s: Snap) {
  const n = (k: string) => e[k] as number, mine = n('i') === you;
  switch (e.e) {
    case 'shot': case 'honk': {
      const i = n('i'), v = views[i], p = (e.p as number[]) ?? [];
      const m = (mine && firstPerson()) || i === eyes ? stage.handMuzzleWorld() : v ? v.muzzleAt() : muzzleTmp.set(s.f[i][1], s.f[i][2] + EYE, s.f[i][3]).clone();
      if (!mine) { audio.shot(n('w'), at(i)); v?.recoil(); if (i === eyes) stage.handsFire(heft(WEAPONS[n('w')].kick)); stage.fx.flash(m); }
      let flown = 0;
      for (let k = 0; k < p.length; k += 6) {
        // A piece that starts elsewhere belongs to a bullet that bounced or went through something.
        const own = k === 0 || Math.hypot(p[k] - p[0], p[k + 2] - p[2]) < 0.01, start = own ? m : new THREE.Vector3(p[k], p[k + 1], p[k + 2]), end = new THREE.Vector3(p[k + 3], p[k + 4], p[k + 5]); if (own) flown = 0;
        stage.fx.bullet(start, end, n('w'), flown); flown += start.distanceTo(end);
      }
      if (e.e === 'honk') { const d = dirOf(n('yaw'), n('pitch')); for (let k = 1; k < 5; k++) stage.fx.confetti(m.x + d[0] * k * 1.6, m.y + d[1] * k * 1.6, m.z + d[2] * k * 1.6, 5, 2.5); }
      break;
    }
    case 'hit': {
      const x = n('x'), y = n('y'), z = n('z'), by = n('by'), to = n('to'), d = n('d'), w = n('w'), soak = n('a') >= d * 0.6, t = s.f[to];
      const kind: HitKind = e.l ? 'lucky' : e.h ? 'head' : n('g') ? 'guard' : soak ? 'armor' : 'plain', src = origin(by, w, s); struck(x, y, z, kind, src);
      views[to]?.flinch(kind === 'head', src ? Math.atan2(src.x - t[1], src.z - t[3]) : undefined);
      if (by === you && to !== you) {
        const own = (to < SQUAD_SIZE) === (you < SQUAD_SIZE); if (own) break; if (w !== BY_SENTRY) hits.mark(kind, d); hits.add(to, d, kind, [t[1], t[2] + 1.45, t[3]], t[6] / CLASSES[t[14]].hp, t[7] / Math.max(100, CLASSES[t[14]].armor));
        if (w !== BY_SENTRY) audio.play(kind === 'lucky' ? 'lucky' : kind === 'plain' ? 'hit' : kind);
      }
      if (to === you) { hud.hurt(d - n('a')); if (src && by !== you) hud.from(src.x, src.z, d, soak); audio.play(n('g') ? 'guard' : soak ? 'armor' : 'hurt'); stage.shake = Math.min(1, stage.shake + 0.12 + d / 130); }
      break;
    }
    case 'ko': {
      const t = s.f[n('to')], by = n('by'), to = n('to'), w = n('w'); stage.fx.out(t[1], t[2] + 1, t[3]); audio.play('ko', at(to)); hud.feed(by, to, w, !!e.l, !!e.h);
      if (to === you) { hud.banner(tr('Knocked out'), '', 2.2); deploy.outBy(by >= 0 && by !== you ? hud.names[by] : ''); if (by >= 0 && by !== you) hud.outBy(by, Math.max(0, w), Math.max(0, s.f[by][6])); input.clear(); }
      else if (by === you) { hits.mark('ko'); hits.ko(to); audio.play('kill'); did('ko', s.me.cls); hud.banner(tr('Knockout!'), e.l ? tr('Critical hit') : hud.names[to], 1.1); }
      break;
    }
    case 'skill': {
      const i = n('i'), k = n('k'), f = s.f[i], own = (i < SQUAD_SIZE) === (you < SQUAD_SIZE), here = mine ? null : at(i), dash = k === ASSAULT || SKILLS[k].id === 'blitz', id = SKILLS[k].id; if (dash && mine) break;
      audio.play(dash ? 'dash' : k === MEDIC ? 'heal' : k === SNIPER || id === 'cloak' ? 'scan' : k === HEAVY || id === 'siege' ? 'shield' : 'deploy', here); if (mine || i === eyes) stage.handsCast(k > HEAVY ? 0 : k);
      if (dash) rushed(f[1], f[2], f[3], f[4]);
      if (k === SNIPER) { gadgets.pulse(f[1], f[2], f[3], own); const seen = (e.hit as number[]) ?? []; if (mine) toast(tr('Enemies shown: {n}', { n: seen.length })); else if (!own && seen.includes(you)) toast(tr('Enemy recon sees you')); }
      break;
    }
    case 'sentry': {
      const p = e.p as number[], m = gadgets.fired(n('i')) ?? new THREE.Vector3(p[0], p[1], p[2]); stage.fx.flash(m, 0.7); stage.fx.bullet(m, new THREE.Vector3(p[3], p[4], p[5]), 0); audio.play('sentry', { x: p[0], z: p[2] }); break;
    }
    case 'clank': {
      const x = n('x'), y = n('y'), z = n('z'), q = s.tu.find((o) => o[0] === n('i')); struck(x, y, z, 'metal', null); audio.play('metal', n('by') === you ? null : { x, z });
      if (n('by') === you) { hits.mark('metal', n('d')); hits.add(GUNS + n('i'), n('d'), 'metal', [x, y + 0.3, z], (q?.[6] ?? 0) / SENTRY.hp, 0); }
      break;
    }
    case 'scrap': {
      const x = n('x'), y = n('y'), z = n('z'); stage.fx.bitsOf(x, y, z, 34, 4.5, ['#4f5736', '#2b2e29', '#8a8f86', '#ffb45c'], 1.5); stage.fx.flash(new THREE.Vector3(x, y, z), 2.4); for (let k = 0; k < 9; k++) stage.fx.puff(x, y, z, Math.cos(k * 0.7) * 1.3, 0.9, Math.sin(k * 0.7) * 1.3, 0.3, 0.9, k % 3 ? '#4a4541' : '#ff9a2e'); audio.play('scrap', { x, z });
      if (n('by') === you) { hits.mark('ko'); toast(tr('Sentry gun destroyed')); } else if (n('of') === you) toast(tr('Your sentry gun was destroyed')); break;
    }
    case 'chain': if (mine) hud.banner(tr(n('n') === 2 ? 'Double knockout!' : n('n') === 3 ? 'Triple knockout!' : 'Unstoppable!'), tr('Bonus points'), 1.6); break;
    case 'assist': if (mine) toast(tr('You helped knock out {n}', { n: hud.names[n('to')] })); break;
    case 'dazzled': if (n('by') === you) { hits.mark('plain'); toast(tr('{n} is dazzled', { n: hud.names[n('to')] })); } break;
    case 'throw': if (!mine) audio.play('toss', at(n('i'))); if (n('i') === eyes && e.k !== undefined) stage.handsToss(n('k')); break;
    case 'pop': { const x = n('x'), y = n('y'), z = n('z'), k = n('k'); if (k === 2) stage.fx.sparkle(x, y, z); audio.play(k === 1 ? 'flour' : k === 2 ? 'glitter' : 'burn', { x, z }); break; }
    case 'boom': stage.fx.boom(n('x'), n('y'), n('z'), n('r')); audio.play('boom', { x: n('x'), z: n('z') }); stage.shake = Math.max(stage.shake, 1.2 - Math.hypot(n('x') - scene.x, n('z') - scene.z) / 14); break;
    case 'break': {
      const q = map.props[n('n')], x = (q.x + 0.5) * CELL, z = (q.y + 0.5) * CELL; stage.fx.release(x, z, q.base);
      if (q.prop !== 'barrel') { stage.fx.bitsOf(x, q.base + 0.7, z, q.prop === 'tall' ? 70 : 45, 3.4, ['#94794a', '#6f5a35', '#b5986a', '#4f5736'], 2.4); for (let k = 0; k < 7; k++) stage.fx.puff(x + Math.cos(k) * 0.6, q.base + 0.4, z + Math.sin(k) * 0.6, Math.cos(k), 0.9, Math.sin(k), 0.45, 1, '#c9b48c'); audio.play('smash', { x, z }); }
      break;
    }
    case 'crate': stage.fx.confetti(n('x'), map.floorAt(n('x'), n('z')) + 0.8, n('z'), 26, 4); audio.play(e.loot === 'dud' ? 'dud' : e.loot === 'spring' ? 'spring' : 'crate', at(n('i'))); if (mine) hud.loot(e.loot as string); break;
    case 'spawn': if (mine) { hud.outBy(-1); $('banner').textContent = ''; audio.play('deploy'); } break;
    case 'take': case 'free': {
      const k = n('k'), own = n('squad') === (you < SQUAD_SIZE ? 0 : 1), full = e.e === 'take', here = (e.who as number[]).includes(you), name = map.points[k].name;
      if (full && here) did('goal', s.me.cls); if (full) hud.banner(tr(own ? 'Point {s} taken' : 'Point {s} lost', { s: name }), here ? tr('Well done') : '', 1.8); else if (!own && !deploy.open) toast(tr('They are taking point {s}', { s: name }));
      if (full) audio.play(own ? 'plant' : 'dud'); break;
    }
    case 'ammo': if (mine) { toast(tr('Ammo refilled')); audio.play('ammo'); } else audio.play('ammo', at(n('i'))); break;
    case 'points': if (mine) { hud.gain(n('n')); if (s.ph === 'live') audio.play('coin'); } break;
    case 'bonk': if (!mine) { audio.shot(s.f[n('i')][9], at(n('i'))); views[n('i')]?.recoil(); if (n('i') === eyes) stage.handsFire(heft(WEAPONS[s.f[eyes][9]].kick)); } break;
    case 'reload': if (mine) { const w = s.f[you][9], long = loadTime(w, s.me.cls) * 1000, later = (k: number, step: 'in' | 'act') => setTimeout(() => { if (playing && snap && snap.me.reload > 0) audio.reload(step, w); }, long * k); audio.reload('out', w); later(SEATED, 'in'); later(0.83, 'act'); } break;
    case 'live': audio.play('live'); sting('go'); hud.banner(tr('Go!'), tr('Take and hold the points'), 2.2); break;
    case 'done': { const w = n('squad') === (you < SQUAD_SIZE ? 0 : 1); input.active = false; deploy.close(); $('toast').classList.remove('on'); $('banner').textContent = ''; document.exitPointerLock?.(); hud.board(s, `${tr(w ? 'Your squad wins!' : 'The other squad wins.')} ${tr(e.reason as string)}.`, true); showReward(pay?.r ?? null, pay?.p ?? null, paying ? 'Counting your reward' : ''); pay = null; paying = false; sting(w ? 'victory' : 'defeat'); if (w) for (let k = 0; k < 5; k++) stage.fx.confetti(body.x, body.y + 2, body.z, 60, 7); break; }
  }
}

// --- Aiming -----------------------------------------------------------------

const firstPerson = () => settings.first || camBack < 0.7;

/** Where the crosshair points, and which enemy is on or near it. */
/** Whether an enemy is cloaked and too far away to be made out. */
const veil = (f: FighterRow, x: number, z: number) => (f[8] & FLAG.cloak) !== 0 && !(f[8] & FLAG.marked) && (f[0] < SQUAD_SIZE) !== (you < SQUAD_SIZE) && Math.hypot(f[1] - x, f[3] - z) > CLOAK_NEAR;
function aim(rows: FighterRow[], eye: { x: number; y: number; z: number }) {
  const c = stage.cam.position, [dx, dy, dz] = dirOf(yaw, pitch), skip = settings.first ? 0 : Math.max(0, (eye.x - c.x) * dx + (eye.y - c.y) * dy + (eye.z - c.z) * dz);
  const sx = c.x + dx * skip, sy = c.y + dy * skip, sz = c.z + dz * skip, wall = map.raycast(sx, sy, sz, dx, dy, dz, 90);
  let t = wall ? wall.t : 90, foe = -1, near = -1, bestA = 0.12, dYaw = 0, dPitch = 0; const clouds = snap!.z.filter((z) => !z[1]).map((z) => [z[2], z[3], z[4], z[5]]);
  for (const f of rows) {
    if (!(f[8] & FLAG.alive) || (f[0] < SQUAD_SIZE) === (you < SQUAD_SIZE)) continue;
    if (veil(f, eye.x, eye.z)) continue;
    const low = lowRow(f); if (clouds.length && veiled(clouds, eye.x, eye.y, eye.z, f[1], f[2] + 1, f[3])) continue;
    const lx = f[1] - sx, lz = f[3] - sz, ly = f[2] + 1 - low * 0.6 - sy, d = Math.hypot(lx, ly, lz) || 1; if (d > 60 || lx * dx + lz * dz < 0) continue;
    const a = angDiff(Math.atan2(-lx, -lz), yaw), b = Math.atan2(ly, Math.hypot(lx, lz)) - pitch, gap = Math.hypot(a, b * 0.7);
    if (gap < bestA + 0.5 / d && map.canSee(eye.x, eye.y, eye.z, f[1], f[2] + 1.1, f[3])) { bestA = gap; near = f[0]; dYaw = a; dPitch = b; }
    const m = lx * dx + ly * dy + lz * dz, px = sx + dx * m - f[1], py = sy + dy * m - f[2], pz = sz + dz * m - f[3], r = Math.hypot(px, pz);
    if (m < t && ((py > 0 && py < BODY_TOP - low && r < 0.5) || Math.hypot(r, py - HEAD_Y + low) < HEAD_R)) { t = m; foe = f[0]; }
  }
  const ex = sx + dx * t - eye.x, ey = sy + dy * t - eye.y, ez = sz + dz * t - eye.z;
  if (Math.hypot(ex, ey, ez) > 0.8) { aimYaw = Math.atan2(-ex, -ez); aimPitch = Math.atan2(ey, Math.hypot(ex, ez)); } else { aimYaw = yaw; aimPitch = pitch; }
  return { foe, near, dYaw, dPitch, dist: t };
}

// --- Frame ------------------------------------------------------------------

/** Seconds a figure may be drawn past its last known spot. */
const AHEAD = 0.1;
function sample(rt: number): FighterRow[] {
  const s1 = snaps[snaps.length - 1].s; let a = s1, b = s1;
  for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].s.t <= rt) { a = snaps[i - 1].s; b = snaps[i].s; break; }
  // When the next update is late, everyone keeps walking for a moment instead of freezing.
  const gapT = b.t - a.t, raw = gapT > 0 ? Math.max(0, (rt - a.t) / gapT) : 1, k = Math.min(1, raw), on = gapT > 0 ? Math.min(raw, 1 + AHEAD / gapT) : 1;
  return b.f.map((q, i) => { const p = a.f[i], r = q.slice(); for (const j of [2, 5]) r[j] = p[j] + (q[j] - p[j]) * k; const m = q[8] & FLAG.alive && Math.hypot(q[1] - p[1], q[3] - p[3]) < 2 ? on : k; r[1] = p[1] + (q[1] - p[1]) * m; r[3] = p[3] + (q[3] - p[3]) * m; r[4] = p[4] + angDiff(q[4], p[4]) * k; return r; });
}

function pump(rt: number, fire: boolean) {
  const s = snap!, d = input.down, alive = (s.f[you][8] & FLAG.alive) !== 0;
  const c: Cmd = {
    seq: ++seq, mx: +input.mx.toFixed(2), mz: +input.mz.toFixed(2), yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4), ay: +aimYaw.toFixed(4), ap: +aimPitch.toFixed(4), rt: +rt.toFixed(3),
    b: (fire ? BTN.fire : 0) | (d.jump ? BTN.jump : 0) | (d.reload ? BTN.reload : 0) | (input.toss ? BTN.jar | (input.nade << NADE_BITS) : 0) | (d.slide ? BTN.slide : 0) | (d.crouch ? BTN.crouch : 0) | (d.skill ? BTN.skill : 0) | (input.zoom ? BTN.zoom : 0) | ((input.slot + 1) << SLOT_BITS),
  };
  if (alive) {
    prev = { x: body.x, y: body.y, z: body.z }; const g = body.ground, was = body.slide, rush = body.dash, over = body.vault, flew = body.lift;
    moveBody(map, body, c, envOf(s.me), TICK);
    if (body.slide > 0 && was <= 0) audio.play('slide'); if (body.lift && !flew) audio.play('dash');
    if (body.vault > 0 && over <= 0) audio.play('jump');
    if (over > 0) fire = false;
    // The own dash is felt at once, not when the server confirms it.
    if (body.dash > rush) { audio.play('dash'); rushed(body.x, body.y, body.z, Math.atan2(-body.vx, -body.vz)); stage.handsCast(ASSAULT); }
    if (input.toss && s.me.nades[input.nade] > 0 && s.ph === 'live') { audio.play('toss'); stage.handsToss(input.nade); }
    if (g && !body.ground && body.vy > 2) audio.play('jump');
    stepD += body.ground && body.slide <= 0 ? Math.hypot(body.x - prev.x, body.z - prev.z) : 0; if (stepD > strideOf(Math.hypot(body.vx, body.vz)) / 2) { stepD = 0; audio.play('step'); }
    pending.push(c); if (pending.length > 60) pending.shift();
    // Own shots look and sound immediately; the server decides what they hit.
    const w = WEAPONS[s.f[you][9]]; fireT = Math.max(0, fireT - TICK);
    if (fire && fireT <= 0 && s.me.ammo > 0 && s.me.reload <= 0 && s.ph === 'live') {
      fireT = 1 / (w.rate * rampOf(w, heat)); audio.shot(s.f[you][9], null); views[you]?.recoil(); stage.handsFire(heft(w.kick)); if (w.kind !== 'melee') stage.fx.flash(firstPerson() ? stage.handMuzzleWorld() : views[you]!.muzzleAt());
      // Thumbs correct slower than a mouse, so touch gets a little less.
      const k = (input.zoom ? 0.7 : 1) * (input.touch ? 0.8 : 1) * (Math.hypot(body.vx, body.vz) > 3 ? 1.2 : 1) * (1 - 0.2 * body.crouch);
      kick.toP = Math.min(0.32, kick.toP + w.kick * k); kick.toY += (Math.random() * 2 - 1) * w.sway * k; kick.rest = 0;
    }
    heat = Math.max(0, Math.min(1, heat + (fire && s.me.ammo > 0 && s.me.reload <= 0 ? TICK / 1.6 : -TICK * 1.5)));
    if (fire && !fireHeld && s.me.ammo <= 0 && s.me.spare <= 0 && s.ph === 'live') audio.play('empty');
    fireHeld = fire;
  }
  input.toss = false; input.slot = -1;
  link!.send({ t: 'cmd', c: [c] }); link!.tick();
}

/** The music follows the match: calm at first, louder in the last minute or when a side has nearly won. */
function mood(s: Snap) { return s.ph === 'done' ? 'menu' : s.ph === 'ready' ? 'draw' : s.pt < 60 || Math.max(...s.sc) > SCORE_GOAL * 0.88 ? 'hot' : 'live'; }

/** How far somebody is lowered, and the top of the fence that a vaulting one goes over. */
const lowRow = (r: FighterRow) => lowOf({ slide: r[8] & FLAG.slide ? 1 : 0, crouch: r[8] & FLAG.crouch ? 1 : 0 });
const railOf = (r: FighterRow): [number, number, number] | undefined => { const f = r[8] & FLAG.vault ? map.fenceNear(r[1], r[3], 1.5) : null; return f ? [f.x, f.top, f.z] : undefined; };
const pose = (r: FighterRow): Pose => ({ x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5], alive: (r[8] & 1) !== 0, ground: (r[8] & 2) !== 0, gold: (r[8] & 16) !== 0, weapon: r[9], load: loadTime(r[9], r[14]), reloading: (r[8] & 8) !== 0, slide: (r[8] & FLAG.slide) !== 0, sprint: (r[8] & FLAG.sprint) !== 0, blind: (r[8] & FLAG.blind) !== 0, guard: (r[8] & FLAG.guard) !== 0, dash: (r[8] & FLAG.dash) !== 0, crouch: (r[8] & FLAG.crouch) !== 0, vault: (r[8] & FLAG.vault) !== 0, rail: railOf(r), cls: r[14], ammo: r[0] === you && snap ? snap.me.ammo / snap.me.mag : r[13] / 10, floor: groundBelow(r[1], r[2], r[3]) });
/** Top of whatever is under somebody: a prop they stand on, or the floor. */
function groundBelow(x: number, y: number, z: number) { const h = map.heightAt(x, z); return h <= y + 0.3 ? h : map.floorAt(x, z); }
function dropViews() { stage.fx.clean(); gadgets.clean(); hits.clean(); stage.patches([], PATCH); stage.aimArc(null, 0, false); for (const v of views) v?.dispose(); views = Array(SQUAD_SIZE * 2).fill(null); }

stage.onTired = () => toast(tr('This device is slow, so the next match will use simple graphics.'));
stage.fx.onClink = (x, z) => { if (playing) audio.play('shell', { x, z }); };
let last = now(), frames = 0, hudWait = 0; const walled: boolean[] = [];
/** Milliseconds that a frame takes to prepare. A weak device that needs too long for 60 a second shows an even 30, which looks smoother than a rate that jumps. */
let work = 8, half = false, shownAt = 0, counted = 0, since = 0, busy = 0, worst = 0;
function frame(ts = performance.now()) {
  requestAnimationFrame(frame);
  if (half && playing && ts - shownAt < 30) return; shownAt = ts;
  const began = performance.now(); draw(ts); const took = performance.now() - began; busy += took; worst = Math.max(worst, took); if (!LITE || !playing || !snap) return;
  work += (took - work) * 0.04; if (half ? work < 8 : work > 13) stage.half = half = !half;
}
/** Counts the frames of a second for the corner of the screen, with the usual and the longest time in milliseconds that the processor needed for one. Few frames with short times mean that the graphics card is what holds a device back. */
function count(ts: number) { counted++; if (ts - since < 1000) return; if (ts - since < 3000) hud.rate(settings.stats ? Math.round((counted * 1000) / (ts - since)) : 0, Math.round(busy / counted), Math.round(worst)); counted = busy = worst = 0; since = ts; }
function draw(ts: number) {
  // The browser's frame time is steadier than reading the clock here.
  const t = ts / 1000, dt = Math.max(0, Math.min(0.1, t - last)); last = t;
  if (playing && !snap && link?.solo) link.tick();
  // Between the start of a match and its first update the match's map is already in place. The menu scene would swap it out.
  if (playing && !snap) return;
  if (!playing || !snap) { setMood('menu'); menuScene(t, dt); return; }
  stage.pace(dt); count(ts);

  setMood(mood(snap));
  // The playback clock runs at an even pace and is only nudged towards the server's.
  const want = t + offset - (!link!.far ? TICK : every * TICK + Math.max(0.02, Math.min(0.16, late * 1.3 + 0.01))); clock += dt;
  clock = Math.abs(want - clock) > 0.25 ? want : clock + (want - clock) * ease(2.5, dt);
  const rt = clock, rows = sample(rt), s = snap, alive = (s.f[you][8] & FLAG.alive) !== 0;
  if (wasAlive && !alive) { watch = you; outAt = t; } wasAlive = alive;
  const zoom = input.zoom && alive ? WEAPONS[s.f[you][9]].zoom : 1;

  // Look, slowed down near a target on touch screens.
  const assist = input.touch && alive && s.ph === 'live', near = lastAim?.near ?? -1;
  assistK += ((assist && near >= 0 ? 1 : 0) - assistK) * ease(9, dt);
  const speed = (settings.sens / zoom) * (1 - 0.4 * assistK), turn = input.lookX * speed;
  yawTo -= turn; pitchTo -= input.lookY * speed; input.lookX = input.lookY = 0;
  if (assist && near >= 0 && lastAim && (input.mx || input.mz || Math.abs(turn) > 0.0005)) { yawTo += lastAim.dYaw * ease(3, dt) * assistK; pitchTo += lastAim.dPitch * ease(2, dt) * assistK; }
  pitchTo = Math.max(-1.4, Math.min(1.4, pitchTo));
  // Small movements are smoothed most, quick turns follow at once. Thumbs report
  // unevenly, so touch gets more of it than a mouse.
  const far = Math.min(1, Math.hypot(yawTo - softYaw, pitchTo - softPitch) / 0.12), follow = ease((input.touch ? 15 : 34) + (input.touch ? 24 : 50) * far, dt);
  softYaw += (yawTo - softYaw) * follow; softPitch += (pitchTo - softPitch) * follow;
  // The view climbs while shooting and settles back once the trigger is released.
  kick.rest += dt; const settle = Math.exp(-dt * (kick.rest > 0.14 ? 6.5 : 1.4)); kick.toP *= settle; kick.toY *= settle;
  kick.p += (kick.toP - kick.p) * ease(26, dt); kick.y += (kick.toY - kick.y) * ease(26, dt);
  yaw = softYaw + kick.y; pitch = Math.min(1.45, softPitch + kick.p);

  // Runs on its own and is only nudged towards the server's, whose updates arrive unevenly. The last moment plays to its end.
  const w0 = WEAPONS[s.f[you][9]]; if (s.f[you][9] !== reloadOf) { reloadOf = s.f[you][9]; reloadLeft = 0; fireT = SWITCH_TIME; heat = 0; if (w0.kind === 'melee') input.zoom = false; }
  if (s.me.reload <= 0) reloadLeft = reloadLeft > 0.3 ? 0 : Math.max(0, reloadLeft - dt);
  else { const gone = reloadLeft - dt; reloadLeft = reloadLeft <= 0 || Math.abs(gone - s.me.reload) > 0.4 ? s.me.reload : Math.max(0.01, gone + (s.me.reload - gone) * ease(3, dt)); }
  const w = WEAPONS[s.f[you][9]], loaded = alive && reloadLeft > 0 ? 1 - reloadLeft / loadTime(s.f[you][9], s.me.cls) : 0, reach = w.kind === 'honk' ? 8 : w.range * 0.8;
  onFoe = assist && settings.auto && lastAim && lastAim.foe >= 0 && lastAim.dist < reach && w.kind !== 'lob' && s.me.ammo > 0 ? onFoe + dt : 0;
  const fire = input.down.fire || onFoe > 0.13;
  acc += dt; while (acc >= TICK) { acc -= TICK; pump(rt, fire); if (!playing) return; }

  const k = acc / TICK, fade = Math.exp(-dt * 12); err.x *= fade; err.y *= fade; err.z *= fade;
  const own = rows[you];
  if (alive) { own[1] = prev.x + (body.x - prev.x) * k + err.x; own[2] = prev.y + (body.y - prev.y) * k + err.y; own[3] = prev.z + (body.z - prev.z) * k + err.z; own[4] = yaw; own[5] = pitch; own[8] = (own[8] & ~2) | (body.ground ? 2 : 0); own[8] = (own[8] & ~(FLAG.slide | FLAG.sprint | FLAG.crouch | FLAG.vault | FLAG.lift)) | (body.lift ? FLAG.lift : 0) | (body.crouch > 0.5 ? FLAG.crouch : 0) | (body.vault > 0 ? FLAG.vault : 0) | (body.slide > 0 ? FLAG.slide : 0) | (sprintOf(body) > 0.5 ? FLAG.sprint : 0); }

  // Watch a team-mate after a knockout.
  let focus = you;
  if (!alive) {
    if ((watch === you || watch < 0 || !(s.f[watch][8] & 1)) && s.ph === 'live') { const m = mate(1); if (m >= 0) watch = m; }
    if (watch >= 0) focus = watch;
  }
  const other = focus !== you, cut = other && steady.follow(rows[focus], dt); if (!other) steady.drop();
  if (watching !== other) { watching = input.watching = other; viewLabel(); }
  const f = rows[focus], low = lowRow(f), eye = { x: f[1], y: f[2] + EYE - low, z: f[3] }, live = alive || focus === you;
  spYaw = live ? yaw : cut ? f[4] : spYaw + angDiff(f[4], spYaw) * ease(5, dt); spPitch = live ? pitch : cut ? f[5] : spPitch + (f[5] - spPitch) * ease(5, dt);
  // Somebody else's eyes: the hands start anew, whoever they belong to.
  const seen = other && watchFirst() && (f[8] & FLAG.alive) !== 0 ? focus : -1; if (seen !== eyes || cut) { eyes = seen; stage.handsCut(); watchLoad = 0; }
  scene.x = f[1]; scene.z = f[3];
  // How the watched one moves, as seen on the figure.
  const vx = views[focus]?.moving.x ?? 0, vz = views[focus]?.moving.z ?? 0, up = views[focus]?.moving.y ?? 0, onGround = (f[8] & FLAG.ground) !== 0, rushing = (f[8] & FLAG.dash) !== 0;
  if (cut) stage.rig.reset(f[2]); stage.rig.duck(low, cut ? 1 : dt); stage.vaulting(alive || eyes >= 0 ? views[focus]?.vaulting ?? null : null, dt);
  const hurry = alive ? (body.dash > 0 ? 3 : body.slide > 0 ? 1.3 : sprintOf(body)) : eyes >= 0 ? (rushing ? 3 : f[8] & FLAG.slide ? 1.3 : f[8] & FLAG.sprint ? 1 : 0) : 0;
  stage.rush += (hurry - stage.rush) * ease(body.dash > 0 || (eyes >= 0 && rushing) ? 26 : 9, dt);
  if (settings.first && alive) { camBack = 0; stage.stepping(body.vx * Math.cos(yaw) - body.vz * Math.sin(yaw), Math.hypot(body.vx, body.vz), body.ground, body.vy, dt); stage.first(f[1], f[2], f[3], yaw, pitch, zoom, dt); }
  else if (eyes >= 0) { camBack = 0; stage.stepping(vx * Math.cos(f[4]) - vz * Math.sin(f[4]), Math.hypot(vx, vz), onGround, up, dt); stage.first(f[1], f[2], f[3], f[4], f[5], 1, dt); }
  // A camera that has just moved to somebody else settles at once instead of flying there.
  else camBack = stage.third(f[1], f[2], f[3], spYaw, spPitch, zoom, cut ? 1 : dt);
  hud.watching(!alive && s.ph === 'live' && focus !== you && !deploy.open ? focus : -1, s.f[focus][6]);
  stage.cam.updateMatrixWorld();
  lastAim = alive ? aim(rows, eye) : null;

  const mine = you < SQUAD_SIZE, viewYaw = eyes >= 0 ? f[4] : spYaw; frames++;
  for (const r of rows) {
    const i = r[0]; let v = views[i];
    if (!v) { v = views[i] = new FighterView(roleOf(i), looks[i], stage.blob, gears[i]); v.fx = stage.fx; v.simple = LITE; stage.scene.add(v.group); if ((i < SQUAD_SIZE) === mine && i !== you) v.setTag(hud.names[i], humans[i] ? '#ffe27a' : '#b9ffd0'); }
    // Phones move the joints of others less often: every third frame out of sight, every second one further away.
    if (LITE || TOUCH) { const c = stage.cam.position, x = r[1] - c.x, z = r[3] - c.z, behind = x * -Math.sin(viewYaw) + z * -Math.cos(viewYaw) < -2; v.every = i === you || i === focus ? 1 : behind || walled[i] ? 3 : LITE && v.detail > 1 ? 2 : 1; }
    v.update({ ...pose(r), even: other && i === focus }, dt);
    // Zooming in brings the details back.
    const away = Math.hypot(r[1] - stage.cam.position.x, r[3] - stage.cam.position.z) / zoom; v.detail = away > (LITE ? 14 : 30) ? 2 : away > (LITE ? 5 : 9) ? 1 : 0;
    v.group.visible = !(i === you && alive && firstPerson()) && i !== eyes && !(r[8] & FLAG.cloak && (i < SQUAD_SIZE) !== mine);
    if (!(LITE || TOUCH) || (i + frames) % 3 === 0) walled[i] = i !== you && stage.covered(r[1], r[2], r[3]);
    v.hidden = walled[i];
    // Running can be heard. Walking slowly cannot.
    if (i !== you && r[8] & FLAG.alive && r[8] & FLAG.ground && s.ph === 'live') { if (steps[i] !== v.footfalls) { steps[i] = v.footfalls; if (v.pace > 3.4 && !(r[8] & FLAG.cloak)) audio.play('foot', at(i)); } }
  }
  stage.items(s.bx, s.c, s.j, s.p, dt); stage.patches(s.z.filter((q) => q[1] < 2), PATCH); gadgets.update(s, rows, dt, mine ? 0 : 1, you, alive && firstPerson() ? you : eyes);
  const toss = NADES[input.nade], aiming = alive && input.down.jar && s.ph === 'live' && s.me.nades[input.nade] > 0;
  stage.aimArc(aiming ? tossFrom({ x: f[1], y: f[2], z: f[3], vx: body.vx, vz: body.vz, slide: body.slide, crouch: body.crouch }, aimYaw, aimPitch, toss.speed) : null, toss.fuse, !!toss.splat);
  audio.setEar(f[1], f[3], other ? (eyes >= 0 ? f[4] : spYaw) : yaw);
  const showHands = alive && firstPerson() && zoom < 2;
  if (showHands) stage.handsUpdate(roleOf(you), looks[you], gears[you] ?? [], s.f[you][9], s.f[you][8] & FLAG.gold ? -1 : gears[you]?.[3 + s.f[you][9]] ?? 0, dt, { yaw: softYaw, pitch: softPitch, pace: Math.min(1, Math.hypot(body.vx, body.vz) / 5), ground: body.ground, up: body.vy }, loaded, s.me.ammo / s.me.mag, zoom);
  else if (eyes >= 0) {
    watchLoad = f[8] & FLAG.reloading ? Math.min(0.99, watchLoad + dt / loadTime(f[9], f[14])) : 0;
    stage.handsUpdate(roleOf(eyes), looks[eyes], gears[eyes] ?? [], f[9], f[8] & FLAG.gold ? -1 : gears[eyes]?.[3 + f[9]] ?? 0, dt, { yaw: f[4], pitch: f[5], pace: Math.min(1, Math.hypot(vx, vz) / 5), ground: onGround, up }, watchLoad, f[13] / 10, 1);
  }
  // The picture loses its colour while the player is out, and the edges redden when little health is left.
  stage.grey += ((alive || s.ph !== 'live' ? 0 : 0.75) - stage.grey) * ease(4, dt); stage.hurt += ((alive ? Math.max(0, 1 - s.f[you][6] / (CLASSES[s.me.cls].hp * 0.35)) : 0) - stage.hurt) * ease(6, dt);
  stage.render(showHands || eyes >= 0, dt); deploy.frame(s, you); drawSkill(s.me, alive);
  if ((hudWait += dt) > (LITE ? 0.06 : TOUCH ? 0.03 : 0)) { hud.frame(s, hudWait, other ? f[4] : yaw, { x: f[1], z: f[3] }, you); hudWait = 0; }
  hud.ring(s.ph === 'ready' ? 0 : loaded, reloadLeft);
  // The gap in the crosshair is the real shot spread, projected onto the screen.
  const wide = eyes >= 0 ? spreadOf(WEAPONS[f[9]], Math.hypot(vx, vz), onGround, false, 0, f[8] & FLAG.crouch ? 1 : 0) : spreadOf(w, Math.hypot(body.vx, body.vz), body.ground, input.zoom, heat, body.crouch); gap += (3 + (Math.tan(wide) / Math.tan((stage.cam.fov * Math.PI) / 360)) * innerHeight * 0.5 - gap) * ease(16, dt);
  cross(((alive && !loaded) || (eyes >= 0 && !watchLoad)) && s.ph === 'live', Math.round(gap));
  hud.signs(s, you, alive, onScreen);
  hits.frame(dt, (id) => spot(id, rows, eye), onView);
  const cl = document.body.classList; cl.toggle('guarding', alive && (s.f[you][8] & FLAG.guard) !== 0); cl.toggle('dashing', alive && body.dash > 0); cl.toggle('cloaked', alive && (s.f[you][8] & FLAG.cloak) !== 0);
  cl.toggle('healing', alive && s.f[you][6] < CLASSES[s.me.cls].hp && s.z.some((q) => q[1] === 2 && (q[7] < SQUAD_SIZE) === mine && Math.hypot(q[2] - f[1], q[4] - f[3]) < q[5]));
  if (showScore && $('board').hidden && s.ph !== 'done') hud.board(s, tr('Scores'), false);
}
/** The next team-mate who is still standing, or -1. */
const mate = (step: 1 | -1) => nextSeat(watch === you ? -1 : watch, step, you < SQUAD_SIZE ? 0 : SQUAD_SIZE, SQUAD_SIZE, (i) => i !== you && (snap!.f[i][8] & FLAG.alive) !== 0);
function switchMate(step: 1 | -1) { if (!watching || deploy.open || snap?.ph !== 'live') return; const m = mate(step); if (m >= 0 && m !== watch) { watch = m; audio.play('click'); } }
/** Whether team-mates are seen through their own eyes. The same as the player's own view until chosen. */
const watchFirst = () => settings.watchFirst ?? settings.first;
/** Where a target stands, as long as the player can see it. */
function spot(id: number, rows: FighterRow[], eye: { x: number; y: number; z: number }): [number, number, number] | null {
  if (id >= GUNS) return null; const r = rows[id], y = r[2] + 1.45 - lowRow(r);
  return !veil(r, eye.x, eye.z) && map.canSee(eye.x, eye.y, eye.z, r[1], y, r[3]) && !veiled(snap!.z.filter((q) => !q[1]).map((q) => [q[2], q[3], q[4], q[5]]), eye.x, eye.y, eye.z, r[1], y, r[3]) ? [r[1], y, r[3]] : null;
}
const viewTmp = new THREE.Vector3();
/** A point of the world on the screen, or null when it is behind the player. */
function onView(x: number, y: number, z: number) { const d = viewTmp.set(x, y, z).distanceTo(stage.cam.position); viewTmp.project(stage.cam); return viewTmp.z < 1 ? { x: ((viewTmp.x + 1) / 2) * innerWidth, y: ((1 - viewTmp.y) / 2) * innerHeight, d } : null; }
let crossWas = '';
function cross(on: boolean, g: number) { const k = `${on}${g}`; if (k === crossWas) return; crossWas = k; $('cross').style.display = on ? '' : 'none'; $('cross').style.setProperty('--g', `${g}px`); }
/** How long a flour cloud and burning sauce last. */
const PATCH = [ZONES.flour.time, ZONES.sauce.time];
const point = new THREE.Vector3();
function onScreen(x: number, y: number, z: number) {
  const d = Math.hypot(x - scene.x, z - scene.z); point.set(x, y, z).applyMatrix4(stage.cam.matrixWorldInverse);
  const behind = point.z > -0.1, side = Math.sign(point.x || 1);
  point.applyMatrix4(stage.cam.projectionMatrix);
  // Behind the camera: park the sign at the edge to turn towards.
  const nx = behind ? side * 2 : point.x, ny = behind ? 0.1 : point.y;
  const pad = 34, right = input.touch ? 142 : pad, tall = innerHeight > innerWidth, low = innerHeight * 0.62;
  const px = Math.max(pad, Math.min(innerWidth - right, ((nx + 1) / 2) * innerWidth));
  // Lower at the left on a phone, below the map and the match points.
  const top = !input.touch ? 128 : tall ? 190 : px < 110 ? 172 : 128;
  return { x: px, y: Math.max(top, Math.min(low, ((1 - ny) / 2) * innerHeight)), d };
}
let lastAim: ReturnType<typeof aim> | null = null;

// --- Menu scene ---------------------------------------------------------------

const CAST_LOOKS: Look[] = [[0, 0, 0, 0], [2, 0, 0, 0], [4, 2, 1, 4], [1, 5, 3, 7]];
const cast = [[-1.4, -0.6, 0, 0, 2, -0.35], [0.5, -1, 1, 1, 6, 0.3], [-3, -2.3, 0, 1, 3, -0.6], [2.3, -2.2, 1, 0, 5, 0.55]].map(([x, z, role, v, weapon, turn]) => ({ v: new FighterView(role as Role, CAST_LOOKS[role ? v + 1 : v ? 3 : 0], stage.blob), p: { x: STAND.x + x, y: 0, z: STAND.z + z, yaw: Math.PI + turn, pitch: 0, alive: true, ground: true, gold: false, weapon, calm: true } }));
let castIn = false, dressing = false, dressSide: Role = 0, model: FighterView | null = null, modelKey = '';
const spin = new Turn(matchMedia('(prefers-reduced-motion:reduce)').matches); hold($('wardrobe'), spin);
function undress() { model?.dispose(); model = null; modelKey = ''; for (const c of cast) c.v.group.visible = true; }
function menuScene(t: number, dt: number) {
  stage.hurt = stage.grey = 0;
  if (preview.frame(dt)) return;
  // These screens cover everything, so drawing the scene behind them would only cost battery.
  if (covered) return;
  if (!castIn) { castIn = true; map = MAPS[0]; stage.setMap(map); hud.setMap(map); stage.shake = 0; for (const c of cast) stage.scene.add(c.v.group); }
  if (dressing) {
    const gear = myGear(), key = `${dressSide}${settings.look}${gear}`;
    if (key !== modelKey) { undress(); modelKey = key; model = new FighterView(dressSide, dress(settings.look, gear), stage.blob, gear); stage.scene.add(model.group); }
    for (const c of cast) c.v.group.visible = false;
    model!.update({ x: STAND.x, y: 0, z: STAND.z, yaw: Math.PI, pitch: 0, alive: true, ground: true, gold: false, weapon: dressSide ? 9 : 7, calm: true }, dt);
    spin.update(dt); model!.group.rotation.y = spin.angle;
    stage.items([], [], [], [], dt); stage.mirror(); stage.render(false, dt); return;
  }
  if (model) undress();
  cast.forEach((c, i) => { c.p.pitch = Math.sin(t * 1.3 + i) * 0.06; c.p.yaw += Math.sin(t * 0.8 + i * 2) * 0.0006; c.v.update(c.p, dt); });
  stage.items([], [], [], [], dt); stage.orbit(t); stage.render(false, dt);
}

// --- Screens ------------------------------------------------------------------

function show(id: string) { hideClasses(); for (const s of ['menu', 'lobby', 'board', 'pause', 'help', 'arsenal', 'wardrobe', 'account', 'inventory', 'shop', 'casev', 'profile', 'progress']) $(s).hidden = s !== id; if (id !== 'menu') $('err').textContent = ''; covered = ['inventory', 'shop', 'casev', 'profile', 'progress'].includes(id); }
let covered = false;
function startPlay() { stage.warm(); inMatch(true, map.name, LITE);
  dressing = false; undress(); $('detail').hidden = true; preview.close();
  WEAPONS.forEach((_, i) => { thumbs.gun(i); thumbs.gun(i, hud.skinOf(i)); thumbs.gun(i, -1); }); thumbs.rest();
  playing = true; snap = null; snaps = []; offset = -Infinity; late = 0.02; paying = false; hud.ping(0); pending = []; seq = 0; acc = 0; minutes = 0; wasAlive = true; lastAim = null; gap = 4; watching = input.watching = false; eyes = -1; steady.drop(); crossWas = ''; dropViews();
  for (const c of cast) stage.scene.remove(c.v.group); castIn = false;
  hideLevelUp(); hud.outBy(-1); hud.watching(-1);
  show(''); $('hud').hidden = false; $('feed').replaceChildren(); input.clear(); input.active = true; viewLabel();
}
function stopPlay() { playing = false; inMatch(false); snap = null; input.active = false; input.clear(); dropViews(); $('hud').hidden = true; deploy.close(); document.exitPointerLock?.(); }
function toMenu() { if (settings.lite !== LITE || outdated()) return location.reload(); link?.close(); link = null; stopPlay(); hideLevelUp(); $('detail').hidden = true; drawMe(); show('menu'); try { history.replaceState(null, '', location.pathname); } catch { /* framed page */ } }
const viewLabel = () => { const first = watching ? watchFirst() : settings.first; $('b-view').textContent = tr(first ? '3rd' : '1st'); $('b-view').setAttribute('aria-label', tr(first ? 'Switch to third person' : 'Switch to first person')); hud.watchView(watchFirst()); };
function seg(id: string, v: number, on: (v: number) => void, enabled = true) { for (const b of $(id).querySelectorAll('button')) { b.classList.toggle('on', +b.dataset.v! === v); b.setAttribute('aria-pressed', String(+b.dataset.v! === v)); b.disabled = !enabled; b.onclick = () => on(+b.dataset.v!); } }
const pickLevel = (v: number) => { settings.level = v; saveSettings(); seg('level', v, pickLevel); };
pickLevel(settings.level);

const nameBox = $<HTMLInputElement>('name'), nameBox2 = $<HTMLInputElement>('name2'); nameBox.value = nameBox2.value = settings.name;
for (const [a, b] of [[nameBox, nameBox2], [nameBox2, nameBox]]) a.oninput = () => { b.value = a.value; settings.name = a.value.trim(); saveSettings(); drawMe(); };
const myName = () => { if (account.name) return account.name; settings.name = nameBox.value.trim(); saveSettings(); return settings.name || tr('Player'); };
function full() { audio.wake(); if (input.touch) document.documentElement.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {}); }
function solo(squad: 0 | 1) {
  full(); link?.close(); link = null; beginBots();
  const paid = async (m: Tally) => { paying = true; const from = link, q = await endBots(m); if (link === from && !$('board').hidden) showReward(q.r, q.p, q.error ? 'The reward could not be saved.' : ''); }; const l: ServerMsg[] = []; let ready = false; const k = soloLink({ name: myName(), squad, level: settings.level, map: settings.map, look: settings.look, gear: myGear(), person: myPerson() }, LITE, (m) => (ready ? onMsg(m) : l.push(m)), paid); link = k; ready = true; l.forEach(onMsg); }
function online(code: string | null) {
  full(); $('err').textContent = tr('Connecting'); link?.close();
  link = onlineLink(myName(), code, settings.look, myPerson().badge, onMsg, (s) => { if (s === 'retry') toast(tr('Connection lost. Reconnecting')); if (s === 'lost') { toMenu(); $('err').textContent = tr('Could not reach the server.'); } });
}
const pickSide = (v: 0 | 1) => { settings.side = v; saveSettings(); for (const [id, k] of [['soloR', 0], ['soloW', 1]] as const) { $(id).classList.toggle('on', k === v); $(id).setAttribute('aria-pressed', String(k === v)); } };
$('soloR').onclick = () => { audio.play('click'); pickSide(0); drawMe(); }; $('soloW').onclick = () => { audio.play('click'); pickSide(1); drawMe(); }; pickSide(settings.side); $('go').onclick = () => solo(settings.side);
const pickMode = (v: number) => { seg('mode', v, pickMode); $('solo').hidden = v === 1; $('online').hidden = v !== 1 || __SOLO__; $('nonet').hidden = v !== 1 || !__SOLO__; $('err').textContent = ''; };
pickMode(0);
/** The largest map comes first. */
const ORDER = [LARGEST, RANDOM_MAP, ...[...MAPS.keys()].filter((i) => i !== LARGEST)], plans = new Map<number, HTMLCanvasElement>();
function drawMapPick() {
  const i = settings.map; $('mapname').textContent = tr(MAPS[i]?.name ?? 'Random'); $('mapkind').textContent = tr(MAPS[i]?.blurb ?? 'a different map every match');
  let c = plans.get(i); if (!c && MAPS[i]) { c = document.createElement('canvas'); drawMap(c, MAPS[i]); plans.set(i, c); }
  if (c) $('mappic').replaceChildren(c); else $('mappic').textContent = '?';
}
const stepMap = (by: number) => { audio.wake(); audio.play('click'); const k = ORDER.indexOf(settings.map); settings.map = ORDER[((k < 0 ? 0 : k) + by + ORDER.length) % ORDER.length]; saveSettings(); drawMapPick(); };
$('mapprev').onclick = () => stepMap(-1); $('mapnext').onclick = () => stepMap(1);
$('create').onclick = () => online(null);
$('joinform').onsubmit = (e) => { e.preventDefault(); const c = $<HTMLInputElement>('code').value.trim().toUpperCase(); if (c.length === 5) online(c); else $('err').textContent = tr('Room codes have 5 letters.'); };
$('invite').onclick = async () => {
  const url = `${location.origin}/?g=${$('roomcode').textContent}`;
  if (input.touch && navigator.share) { try { await navigator.share({ title: 'Gunfire', text: tr('Join my Gunfire game'), url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(tr('Invite link copied')); } catch { toast(url); }
};
$('start').onclick = () => { audio.wake(); link?.send({ t: 'start' }); }; $('leave').onclick = toMenu; $('quit').onclick = toMenu; $('pquit').onclick = toMenu;
$('again').onclick = () => { stopPlay(); hideLevelUp(); if (link?.solo) beginBots(); link?.send({ t: 'again' }); };
$('arms').onclick = () => { hud.arsenal(); show('arsenal'); $('arsenal').scrollTop = 0; }; $('armsx').onclick = () => show('menu');
function outfit() {
  seg('side', dressSide, (v) => { dressSide = v as Role; outfit(); });
  const set = (i: number, v: number) => { settings.look[i] = (v + lookSize[i]) % lookSize[i]; saveSettings(); audio.wake(); audio.play('click'); outfit(); };
  const row = (name: string, body: HTMLElement) => { const d = document.createElement('div'), l = document.createElement('span'); l.textContent = tr(name); d.append(l, body); return d; };
  const swatches = (i: number, colors: readonly string[], label: string) => {
    const d = document.createElement('div'); d.className = 'sw';
    colors.forEach((c, k) => {
      const b = document.createElement('button'), on = settings.look[i] === k; b.style.background = c || 'linear-gradient(135deg,#a08a60 50%,#46525b 50%)'; b.className = on ? 'on' : '';
      b.setAttribute('aria-label', `${tr(label)} ${k + 1}`); b.setAttribute('aria-pressed', String(on)); b.onclick = () => set(i, k); d.append(b);
    });
    return d;
  };
  // Free choices first, then whatever the player owns.
  const stepper = (i: number, names: readonly string[], label: string, kind: 'hat' | 'face' | 'suit') => {
    const mine = owned(kind), slot = { hat: 0, face: 1, suit: 2 }[kind], worn = ITEMS[myGear()[slot] - 1], all = names.length + mine.length, now = worn ? names.length + mine.indexOf(worn) : i < 0 ? 0 : settings.look[i];
    const go = async (v: number) => {
      const k = (v + all) % all; audio.wake(); audio.play('click');
      if (k >= names.length) await doAct({ a: 'wear', id: mine[k - names.length].id }); else { if (worn) await doAct({ a: 'off', id: worn.id }); if (i >= 0) { settings.look[i] = k; saveSettings(); } }
      outfit();
    };
    const d = document.createElement('div'), n = document.createElement('span'); d.className = 'step'; n.textContent = tr(worn ? worn.name : names[now]);
    const mk = (s: string, by: number, a: string) => { const b = document.createElement('button'); b.textContent = s; b.setAttribute('aria-label', `${tr(label)}: ${tr(a)}`); b.onclick = () => void go(now + by); return b; };
    d.append(mk('‹', -1, 'previous'), n, mk('›', 1, 'next')); return d;
  };
  $('opts').replaceChildren(row('Headgear', stepper(1, LOOK.hat, 'Headgear', 'hat')), row('Face', stepper(2, LOOK.face, 'Face', 'face')), row('Suit', stepper(-1, ['Work clothes'], 'Suit', 'suit')), row('Skin', swatches(0, LOOK.skin, 'Skin')), row('Details', swatches(3, LOOK.accent, 'Details')));
}
settings.look = cleanLook(settings.look);
$('dress').onclick = () => { dressing = true; spin.reset({ yaw: 0, pitch: 0, zoom: 1, low: 0, high: 0, near: 1 }); outfit(); show('wardrobe'); }; $('dressx').onclick = () => { dressing = false; drawMe(); show('menu'); login?.saveLook(); };
$('mix').onclick = () => { settings.look = lookSize.map((n) => Math.floor(Math.random() * n)) as Look; saveSettings(); outfit(); };
const login = __SOLO__ ? null : setupAccount(() => nameBox.value.trim(), () => settings.look, (m) => {
  setWallet(m.profile ? readProfile(m.profile) : null, m.day);
  nameBox.value = nameBox2.value = account.name ?? settings.name; nameBox.readOnly = !!account.name; $('guest').hidden = !!account.name;
  if (account.look) { settings.look = cleanLook(account.look); saveSettings(); }
  drawMe(); if (!$('profile').hidden) drawProfile();
}, () => show('account'), () => { drawMe(); show('menu'); });
$('acc').hidden = __SOLO__;
$('how').onclick = () => { show('help'); $('help').scrollTop = 0; }; $('helpx').onclick = () => show('menu');
const openSettings = () => { $('pquit').hidden = !playing; $('resume').textContent = tr(playing ? 'Resume' : 'Done'); $('pause').hidden = false; };
$('b-menu').onclick = () => { input.clear(); input.active = false; openSettings(); }; $('gear').onclick = () => { audio.wake(); openSettings(); }; $('resume').onclick = () => { $('pause').hidden = true; input.active = playing && snap?.ph !== 'done'; };
$('top').onclick = () => { if (playing && snap && snap.ph !== 'done') { showScore = !!$('board').hidden; if (!showScore) $('board').hidden = true; } };
$('board').onclick = (e) => { if (playing && snap?.ph !== 'done' && !(e.target as HTMLElement).closest('button')) { showScore = false; $('board').hidden = true; } };
hud.onPerson = (i) => { audio.play('click'); if (hud.people[i]) openCard(hud.people[i], hud.names[i], hud.faces[i], hud.humans[i] === false); };
const sens = $<HTMLInputElement>('sens'), auto = $<HTMLInputElement>('auto'), mute = $<HTMLInputElement>('mute'), musicV = $<HTMLInputElement>('musicv'), sfxV = $<HTMLInputElement>('sfxv');
const sound = () => { audio.setVolume(settings.sfx, settings.mute); setMusic(settings.mute ? 0 : settings.music); };
musicV.value = String(settings.music); sfxV.value = String(settings.sfx); musicV.oninput = () => { settings.music = +musicV.value; saveSettings(); audio.wake(); sound(); }; sfxV.oninput = () => { settings.sfx = +sfxV.value; saveSettings(); sound(); }; sfxV.onchange = () => { audio.wake(); audio.play('coin'); };
sens.value = String(settings.sens); auto.checked = settings.auto; mute.checked = settings.mute; const stats = $<HTMLInputElement>('fpson'); stats.checked = settings.stats; stats.onchange = () => { settings.stats = stats.checked; saveSettings(); if (!settings.stats) hud.rate(0); }; const lite = $<HTMLInputElement>('lite'); lite.checked = settings.lite; lite.onchange = () => { settings.lite = lite.checked; settings.fancy = true; saveSettings(); if (!playing) location.reload(); }; sound();
sens.oninput = () => { settings.sens = +sens.value; saveSettings(); }; auto.onchange = () => { settings.auto = auto.checked; saveSettings(); }; mute.onchange = () => { settings.mute = mute.checked; saveSettings(); sound(); };
input.onDigit = (i) => { if (deploy.open) deploy.digit(i); else if (i < 3) input.slot = i; else hud.pickNade(i - 3); }; input.onDeploy = () => deploy.go(); deploy.onGo = (at) => { link?.send({ t: 'deploy', at }); if (!input.touch) input.lock(); }; input.onLook = () => stage.handsLook(); input.onSwap = () => { if (snap) input.slot = nextSlot(snap.me); }; input.onNade = (i) => hud.pickNade(i); hud.onNade = (i) => { input.nade = i; }; hud.onSlot = (i) => { input.slot = i; };
input.onView = hud.onWatchView = () => { if (watching) settings.watchFirst = !watchFirst(); else settings.first = !settings.first; saveSettings(); viewLabel(); };
// Whoever was shooting or running a moment ago does not mean to switch.
input.onWatch = (step) => { if (now() - outAt > 0.8) switchMate(step); }; hud.onWatch = switchMate;
input.onScore = (on) => { showScore = on; if (!on && playing && snap?.ph !== 'done') $('board').hidden = true; };
document.addEventListener('visibilitychange', () => { if (document.hidden) input.clear(); audio.rest(document.hidden); if (!document.hidden) renew(); });
/** Loads a newer version of the game, but never in the middle of something. A match in progress waits for the way back to the menu. */
const renew = () => void lookForUpdate().then((on) => { if (on && !playing && !link && !$('menu').hidden && document.activeElement?.tagName !== 'INPUT') location.reload(); });
setInterval(() => { if (!document.hidden) renew(); }, 5 * 60_000);
// Browsers allow sound only after the first touch, so the music starts with it.
for (const k of ['pointerup', 'keydown']) addEventListener(k, () => audio.wake(), { capture: true, passive: true });
for (const k of ['touchmove', 'gesturestart', 'dblclick']) document.addEventListener(k, (e) => { if (!(e.target as HTMLElement).closest?.('.screen')) e.preventDefault(); }, { passive: false });

watchCard(renderer.domElement);
const thumbs = hud.thumbs = new Thumbs(stage.renderer); hud.skinOf = (w) => myGear()[3 + w]; const preview = new Preview(stage, thumbs);
setupClasses(thumbs, (i, arm) => { if (playing) link?.send({ t: 'class', i, arm }); }, () => playing); setupVault(thumbs, preview, show); setupProgress(thumbs, show); setupProfile(thumbs, () => thumbs.face(dress(settings.look, myGear()), settings.side), show); wallet.changed = () => { drawWallet(); drawMe(); drawMissionCount(); if (!$('progress').hidden) drawProgress(); };
for (const b of document.querySelectorAll<HTMLElement>('.gate button')) b.onclick = () => login?.open();

function fillMaps() {
  const s = $<HTMLSelectElement>('mapsel2'), v = s.value || String(settings.map);
  s.replaceChildren(...ORDER.map((i) => new Option(MAPS[i] ? tr(MAPS[i].name) : tr('Random map'), String(i)))); s.value = v; drawMapPick();
}
$<HTMLSelectElement>('mapsel2').onchange = (e) => link?.send({ t: 'map', map: +(e.target as HTMLSelectElement).value });
function language(l: Lang) { setLang(l); $('lang').textContent = l === 'uk' ? 'EN' : 'УК'; $('lang').setAttribute('aria-label', l === 'uk' ? 'English' : 'Українська'); $('lang').lang = l === 'uk' ? 'en' : 'uk'; $('version').textContent = version ? tr('Version {s}', { s: version }) : ''; fillMaps(); viewLabel(); drawClass(); login?.relabel(); drawWallet(); drawMe(); }
collect(document.body); language(settings.lang || detect());
$('logo').innerHTML = logo;
$('lang').onclick = () => { settings.lang = getLang() === 'uk' ? 'en' : 'uk'; saveSettings(); $('err').textContent = ''; language(settings.lang); };

const invited = new URLSearchParams(location.search).get('g');
if (invited && !__SOLO__) { $<HTMLInputElement>('code').value = invited.slice(0, 5).toUpperCase(); pickMode(1); $('create').hidden = true; $('orjoin').hidden = true; $('joinform').querySelector('button')!.classList.add('big'); $('err').textContent = tr('You were invited. Enter a name and tap Join.'); }
if (fell) $('err').textContent = tr('The last match broke off, so simple graphics are on now. You can change this in the settings.') + ` (${tr(fell.map)}, ${Math.floor(fell.s / 60)}:${String(fell.s % 60).padStart(2, '0')}, ${tr(fell.lite ? 'simple graphics' : 'full graphics')}, ${tr(fell.card ? 'graphics card' : 'page')})`;
void document.fonts?.ready.then(() => frame()); if (!document.fonts) frame();
/** The Android app calls this for its back button. It answers whether there was something to go back from. */
const BACK = [['levelup', 'lvgo'], ['cls', 'clsx'], ['pause', 'resume'], ['detail', 'detail'], ['wardrobe', 'dressx'], ['account', 'accx'], ['progress', 'progx'], ['inventory', 'invx'], ['shop', 'shopx'], ['profile', 'profx'], ['arsenal', 'armsx'], ['help', 'helpx'], ['board', 'quit'], ['lobby', 'leave'], ['hud', 'b-menu']];
Object.assign(window, { gunfireBack: () => {
  for (const [id, back] of BACK) if (!$(id).hidden) { $(back).click(); return true; }
  if (!$('casev').hidden) { ($('casebtns').lastElementChild as HTMLElement | null)?.click(); return true; } return false;
} });

if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { dbg: { stage, did, input, views: () => views, you: () => you, get link() { return link; }, get snap() { return snap; }, get aim() { return lastAim; }, get watch() { return watch; }, look: face, kick, wallet, hud, showReward, get gap() { return gap; }, get late() { return late; }, get lead() { return clock - (snap?.t ?? 0); } } });
// The first picture shows once its surfaces are there, or after a while without them.
void Promise.race([stage.ready, new Promise((r) => setTimeout(r, 12000))]).catch(() => {}).then(() => { loading.classList.add('off'); setTimeout(() => loading.remove(), 600); });
