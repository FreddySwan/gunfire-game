// Classes, a weapon and skills that only the Unity game has so far. The server and the browser game keep to src/sim/config.ts, so everything
// here comes after what they know, and positions in their lists stay as they are.
import { CLASSES, SKILLS, WEAPONS, type Class, type Weapon } from '../../src/sim/config.ts';

const hose = WEAPONS.find((q) => q.id === 'hose')!;
export const TORCH = { ...hose, id: 'torch', name: 'Dragon', blurb: 'A stream of fire that keeps burning', kind: 'flame', dmg: 10, rate: 10, mag: 100, spare: 2, reload: 2.8, range: 11, speed: 0.96, zoom: 1.1, slow: 0, spread: 0.02, run: 1.2, bloom: 0, kick: 0.0012, sway: 0.002,
  about: 'Flamethrower with a tank on the back. Reaches everybody in front of you up to 11 metres away, and they keep burning.' } as unknown as Weapon;
const as = (id: string, o: object) => ({ ...WEAPONS.find((q) => q.id === id)!, ...o }) as unknown as Weapon;
/** What lies on the map for whoever has to stop a vehicle, and the guns that belong to vehicles. `hunts` follows a vehicle that was aimed at long enough, `pen` gets through armour. */
export const HEAVY: Weapon[] = [
  as('rocket', { id: 'javelin', name: 'Harpoon', blurb: 'Missile that finds vehicles by itself', hunts: true, dmg: 95, rate: 0.8, mag: 1, spare: 1, reload: 3.4, range: 120, speed: 0.86, zoom: 2.2, shell: 34, blast: 3.6, about: 'Missile launcher from a rack on the map. Keep a vehicle in the middle of the sight until it locks on, then fire.' }),
  as('organ', { id: 'mounted', name: 'Machine gun', blurb: 'Gun on the roof of a vehicle', ramp: false, dmg: 17, rate: 11, mag: 100, spare: 60, reload: 4, range: 90, zoom: 1.6, spread: 0.009, run: 1.1, bloom: 0.8, kick: 0.004, sway: 0.003 }),
  as('organ', { id: 'autocannon', name: 'Autocannon', blurb: '30 mm gun of the fighting vehicle', ramp: false, pen: true, dmg: 40, rate: 4, mag: 20, spare: 60, reload: 3.6, range: 120, zoom: 2.2, wreck: 2, spread: 0.005, run: 1.2, bloom: 0.7, kick: 0.01, sway: 0.003 }),
  as('rocket', { id: 'cannon', name: 'Cannon', blurb: 'Main gun of the tank', dmg: 140, rate: 1, mag: 1, spare: 90, reload: 4.2, range: 120, zoom: 2.6, shell: 95, blast: 5.5, spread: 0.002, run: 1.4, kick: 0.05, sway: 0.004 }),
  as('organ', { id: 'chin', name: 'Chin gun', blurb: '30 mm gun below the nose of the helicopter', ramp: false, pen: true, dmg: 22, rate: 7, mag: 60, spare: 60, reload: 3.4, range: 130, zoom: 1.8, wreck: 1.5, spread: 0.011, run: 1, bloom: 0.9, kick: 0.005, sway: 0.004 }),
  as('rocket', { id: 'pods', name: 'Rocket pods', blurb: 'Rockets that fly straight ahead', dmg: 55, rate: 5, mag: 12, spare: 60, reload: 7, range: 130, zoom: 1.6, shell: 70, blast: 3.6, spread: 0.022, run: 1, kick: 0.012, sway: 0.006 }),
  as('rocket', { id: 'salvo', name: 'Rocket salvo', blurb: 'Twelve rockets that come down on a place on the map', dmg: 42, rate: 4, mag: 12, spare: 1, reload: 26, range: 400, zoom: 1, shell: 60, blast: 5, kick: 0, sway: 0 }),
  as('rocket', { id: 'flak', name: 'Interceptor', blurb: 'Missiles against helicopters', dmg: 30, rate: 2, mag: 3, spare: 1, reload: 18, range: 170, zoom: 1, shell: 40, blast: 3, kick: 0, sway: 0 }),
  as('popper', { id: 'whisper', name: 'Whisper', blurb: 'Silenced pistol, only good across a room', dmg: 14, rate: 4.5, mag: 12, spare: 4, reload: 1.3, range: 15, speed: 1.14, zoom: 1.3, spread: 0.014, run: 1.5, bloom: 0.5, kick: 0.01, sway: 0.003, about: 'Silenced pistol of the infiltrator. It is weak and reaches only 15 metres, but hardly anybody hears it.' }),
  // What an engineer carries, and a launcher for everybody who has to stop a vehicle with one shot
  as('rattler', { id: 'volt', name: 'Volt', blurb: 'Fifty rounds in a tiny gun', dmg: 14, rate: 14.5, mag: 50, spare: 3, reload: 2.1, about: 'Personal defence weapon. The magazine lies on top and holds fifty rounds, so there is no need to reload in the middle of a fight. Weak beyond 25 metres.' }),
  as('chugger', { id: 'girder', name: 'Girder', blurb: 'Short carbine for work and for the way there', dmg: 22, rate: 9.5, mag: 30, spare: 3, reload: 1.9, range: 60, zoom: 1.5, about: 'Compact carbine with a sliding stock. Quicker in the hands than a rifle, and still good across a street.' }),
  as('chugger', { id: 'riveter', name: 'Riveter', blurb: 'Heavy slugs that go through light armour', dmg: 42, rate: 3.2, mag: 12, spare: 3, reload: 2.5, range: 70, wreck: 3, pen: true, zoom: 1.6, about: 'Rifle for slugs. Slow, but it hurts light vehicles and helicopters and takes cover apart three times as fast.' }),
  as('rocket', { id: 'spike', name: 'Spike', blurb: 'One light rocket against vehicles', dmg: 80, rate: 1, mag: 1, spare: 2, reload: 2.8, range: 120, shell: 62, blast: 3.2, zoom: 1.8, about: 'Light launcher that flies straight. One hit takes most of a car, and two or three stop heavy armour. It does not follow anybody.' }),
  // The big pistol of the Commander
  as('judge', { id: 'eagle', name: 'Eagle', blurb: 'Large pistol that hits like a rifle', dmg: 56, rate: 2.7, mag: 7, spare: 4, reload: 1.8, range: 80, zoom: 1.6, about: 'Seven rounds of the largest calibre that a pistol can fire. Two hits in the chest are enough for almost anybody, but it kicks hard.' }),
];
/** What the infiltrator has instead of a machete. */
const BLADE = { name: 'Energy Blade', blurb: 'Two cuts, or one from behind', about: 'A long blade with a glowing edge. Useless across a street, final across a table.' };
/** How much closer the scopes bring things. The server does not need to know. */
const GLASS: Record<string, number> = { ghost: 3, postcard: 4, woofer: 5 };
/** What sort of weapon each one is. Weapons of vehicles have no family. */
const FAMILY: Record<string, string[]> = {
  pistol: ['popper', 'calmer', 'judge', 'whisper', 'eagle'], smg: ['rattler', 'lifeline', 'corker', 'volt'], rifle: ['chugger', 'spearhead', 'washer', 'labeler', 'girder', 'riveter'], marksman: ['ghost'], sniper: ['postcard', 'woofer'],
  shotgun: ['knocker', 'sapper', 'stub'], lmg: ['organ', 'bastion', 'popcorn'], launcher: ['lobber', 'rocket', 'javelin', 'flare', 'spike'], special: ['honker', 'hose', 'torch'], melee: ['wrench', 'blade'],
};
/** What every family has in common. `crouch` is how much of the spread goes away when somebody crouches, `steady` what is left of it behind the sights, `near` the share of the
 *  range at which bullets begin to lose force, `least` what they still do at the end of it, `draw` the seconds until the weapon is ready, and `walk` the pace while shooting or aiming. */
const HABITS: Record<string, object> = {
  pistol: { crouch: 0.2, steady: 0.55, near: 0.3, least: 0.45, draw: 0.18, walk: 1 },
  smg: { crouch: 0.12, steady: 0.7, near: 0.28, least: 0.35, draw: 0.22, walk: 0.97 },
  rifle: { crouch: 0.35, steady: 0.4, near: 0.5, least: 0.7, draw: 0.4, walk: 0.8 },
  marksman: { crouch: 0.4, steady: 0.12, near: 0.8, least: 0.85, draw: 0.5, walk: 0.65 },
  sniper: { crouch: 0.45, steady: 0.03, near: 1, least: 1, draw: 0.75, walk: 0.5 },
  shotgun: { crouch: 0.1, steady: 0.85, near: 0.25, least: 0.2, draw: 0.45, walk: 0.88 },
  lmg: { crouch: 0.68, steady: 0.7, near: 0.6, least: 0.8, draw: 0.95, walk: 0.58 },
  launcher: { crouch: 0.4, steady: 0.4, draw: 0.8, walk: 0.7 }, special: { draw: 0.45, walk: 0.85 }, melee: { draw: 0.15, walk: 1 },
};
/** Numbers of single weapons that make their family plain: submachine guns are light, quick and short, machine guns heavy and wild until somebody crouches, scopes useless from the hip. */
const TUNED: Record<string, object> = {
  popper: { speed: 1.12, range: 55, run: 1.6 }, calmer: { speed: 1.12, run: 1.6 }, judge: { dmg: 52, kick: 0.055, speed: 1.08, run: 2.4 }, eagle: { kick: 0.06, speed: 1.08, run: 2.2 }, whisper: { speed: 1.16 },
  rattler: { dmg: 15, rate: 14, mag: 36, range: 38, speed: 1.12, spread: 0.028, run: 1.15, bloom: 0.8, kick: 0.0055, sway: 0.009 },
  lifeline: { dmg: 16, rate: 12.5, range: 40, speed: 1.12, spread: 0.022, run: 1.15, bloom: 0.7, kick: 0.005, sway: 0.006 },
  corker: { dmg: 12, rate: 15, range: 30, speed: 1.14, spread: 0.024, run: 1.2, bloom: 1.1, kick: 0.009, sway: 0.009 },
  chugger: { dmg: 25, spread: 0.012 }, spearhead: { spread: 0.013 }, washer: { spread: 0.009, kick: 0.005 }, labeler: { spread: 0.011, speed: 1.04 },
  ghost: { dmg: 48, spread: 0.022, run: 2.2, kick: 0.034, speed: 0.96 },
  postcard: { dmg: 95, rate: 0.75, spread: 0.05, run: 1.6, kick: 0.085, speed: 0.9 }, woofer: { dmg: 135, spread: 0.055, run: 1.6, kick: 0.095, speed: 0.86 },
  knocker: { dmg: 16, range: 24, kick: 0.062 }, sapper: { dmg: 11, kick: 0.036 }, stub: { dmg: 13, range: 14, kick: 0.075, speed: 1.06 },
  organ: { dmg: 22, rate: 9, mag: 100, reload: 5, spread: 0.034, run: 2.1, bloom: 0.5, kick: 0.0095, sway: 0.01, speed: 0.82, zoom: 1.5 },
  bastion: { dmg: 21, rate: 9.5, reload: 4.6, spread: 0.032, run: 2.1, bloom: 0.45, kick: 0.0095, sway: 0.009, speed: 0.86, zoom: 1.5 },
  popcorn: { dmg: 18, rate: 8, mag: 70, reload: 4.2, spread: 0.036, run: 1.6, bloom: 0.3, kick: 0.006, sway: 0.008, speed: 0.82 },
  volt: { speed: 1.12, range: 38, spread: 0.024, run: 1.15, bloom: 0.75, kick: 0.0048, sway: 0.007 }, girder: { spread: 0.013, run: 2, bloom: 0.9, kick: 0.0085, sway: 0.005, speed: 1.04, draw: 0.3, walk: 0.9 }, riveter: { spread: 0.012, run: 3, bloom: 0.8, kick: 0.03, sway: 0.007, speed: 0.98 },
  spike: { speed: 0.96, draw: 0.6 }, rocket: { speed: 0.86, reload: 3.2 }, lobber: { speed: 0.92 }, javelin: { speed: 0.82 },
};
const family = (id: string) => Object.keys(FAMILY).find((k) => FAMILY[k].includes(id));
/** The weapon list of the server with ours at the end, first the way the classic server plays it. */
export const PLAIN: Weapon[] = [...WEAPONS.map((q) => ({ ...q, zoom: GLASS[q.id] ?? q.zoom, ...(q.id === 'blade' ? BLADE : {}) })), TORCH, ...HEAVY];
export const ARMS: Weapon[] = PLAIN.map((q) => { const f = family(q.id); return f ? { ...q, family: f, ...HABITS[f], ...TUNED[q.id] } as unknown as Weapon : q; });

/** `hover` lets a jetpack hang in the air. */
interface More { id: string; name: string; blurb: string; cool: number; time: number; hover?: boolean }
export const TRICKS: More[] = [
  ...SKILLS,
  { id: 'ammo', name: 'Ammo pack', blurb: 'A box that keeps filling the magazines of everybody around it', cool: 24, time: 12 },
  { id: 'plates', name: 'Armor pack', blurb: 'A box that gives armor to everybody around it', cool: 28, time: 10 },
  { id: 'drone', name: 'Drone', blurb: 'Fly a quadcopter that spots enemies and drops bombs. You stand still meanwhile', cool: 18, time: 45 },
  { id: 'rover', name: 'Ground drone', blurb: 'Drive a small tracked drone with a machine gun that heals everybody of the team around it. You stand still meanwhile', cool: 24, time: 50 },
  { id: 'wall', name: 'Fire wall', blurb: 'Sets a strip of ground in front of you on fire', cool: 20, time: 5 },
  { id: 'jet', name: 'Jetpack', blurb: 'Hold to rise, let go to hover, hold slide to sink', cool: 5, time: 4, hover: true },
  { id: 'screen', name: 'Smoke launchers', blurb: 'A wall of smoke around the tank that hides it and shakes off missiles', cool: 24, time: 0 },
  { id: 'flares', name: 'Flares', blurb: 'Lead missiles away from the helicopter', cool: 14, time: 2.5 },
  { id: 'strike', name: 'Strike map', blurb: 'Choose an enemy that your team has spotted. Twelve rockets come down there, or missiles go for a helicopter', cool: 26, time: 0 },
  { id: 'shroud', name: 'Black smoke', blurb: 'Thick smoke around you. Infiltrators see through smoke with night vision', cool: 15, time: 0 },
  { id: 'command', name: 'Command tablet', blurb: 'Choose a place on the map: a plane drops bombs there, or three crates with supplies', cool: 40, time: 0 },
];
const trick = (id: string) => TRICKS.map((q) => q.id).lastIndexOf(id), was = (id: string) => CLASSES.find((q) => q.id === id)!, at = (id: string) => ARMS.findIndex((q) => q.id === id);

/** `other` is a second skill to choose from. `gone` classes cannot be chosen, and those with a `ride` start in that vehicle, on open maps only.
 *  A `ninja` sees through smoke, kicks off walls and makes no noise. `bombs` are the grenades of a class that costs something. */
export type Kind = Omit<Class, 'id'> & { id: string; other?: number; gone?: boolean; ride?: string; ninja?: boolean; charges?: number; bombs?: number[] };
const change: Record<string, Partial<Kind>> = {
  assault: { p: at('stub'), skill: trick('ammo'), blurb: 'Reloads 25% faster and supplies the team with ammo' },
  engineer: { other: trick('plates'), arms: ['volt', 'girder', 'riveter', 'lobber'].map(at), w: at('volt'), p: at('spike'), blurb: 'Takes points 50% faster, repairs vehicles and carries a light launcher against them' },
  sniper: { p: at('corker') },
  commando: { skill: trick('shroud'), other: trick('cloak'), p: at('whisper'), ninja: true, charges: 2, bombs: [2, 1, 0, 1], blurb: 'A ninja with an energy blade, bombs, smoke, and night vision that sees through any smoke', flaw: 'No armor and only a weak pistol. Keep your distance or stand together' },
  hunter: { gone: true },
  heavy: { price: 500, p: at('judge'), arms: [at('bastion')], w: at('bastion'), hp: 120, armor: 100, speed: 0.9, blurb: '120 health, 100 armor and a machine gun that pins people down', flaw: 'Slower than the others and without grenades' },
  rocketeer: { skill: trick('jet'), p: at('rattler'), blurb: 'Rises above the cover, hangs in the air and fires rockets from there' },
  juggernaut: { gone: true },
};
export const KINDS: Kind[] = [
  ...CLASSES.map((c) => ({ ...c, ...change[c.id] })),
  { ...was('heavy'), id: 'burner', name: 'Flamethrower', blurb: 'Clears rooms and trenches with fire', flaw: 'Reaches only 11 metres. Keep your distance', w: at('torch'), arms: [at('torch')], p: at('popper'), kin: 4, price: 600, hp: 130, armor: 60, speed: 0.98, skill: trick('wall') },
  { ...was('sniper'), id: 'pilot', name: 'Drone pilot', blurb: 'Bombs enemies from the air, or sends a machine gun on tracks', flaw: 'Stands still while the drone flies, and carries no grenades', price: 450, armor: 50, arms: ['labeler', 'popper', 'chugger'].map(at), w: at('labeler'), p: at('flare'), kin: 3, skill: trick('drone'), other: trick('rover') },
  { ...was('heavy'), id: 'tanker', name: 'Tank', blurb: 'Starts in a tank with a cannon. A team-mate can take the machine gun', flaw: 'Slow. Launchers, artillery and helicopters find it easily', price: 800, p: -1, kin: 4, hp: 100, armor: 50, speed: 1, heavy: false, skill: trick('screen'), arms: [at('popper')], w: at('popper'), ride: 'tank' },
  { ...was('assault'), id: 'flyer', name: 'Helicopter', blurb: 'Starts in the air with a chin gun and rockets', flaw: 'Everybody can shoot at it, and missiles bring it down quickly', price: 900, p: -1, kin: 4, hp: 100, armor: 50, skill: trick('flares'), arms: [at('popper')], w: at('popper'), ride: 'heli' },
  { ...was('engineer'), id: 'battery', name: 'Artillery', blurb: 'Drives a rocket launcher and strikes places on the map from far away', flaw: 'Has no gun for close range. Drones and helicopters destroy it quickly', price: 700, p: -1, kin: 4, hp: 100, armor: 50, skill: trick('strike'), arms: [at('popper')], w: at('popper'), ride: 'battery' },
  { ...was('assault'), id: 'commander', name: 'Commander', blurb: 'Calls in air strikes and supplies. Everybody close by heals and hits harder', flaw: 'Only one in a team, with a pistol, a knife and explosives', price: 600, p: -1, kin: 0, hp: 110, armor: 60, speed: 1.03, skill: trick('command'), arms: ['eagle', 'judge', 'popper'].map(at), w: at('eagle'), charges: 3 },
];
