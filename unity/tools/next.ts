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
];
/** What the infiltrator has instead of a machete. */
const BLADE = { name: 'Energy Blade', blurb: 'Two cuts, or one from behind', about: 'A long blade with a glowing edge. Useless across a street, final across a table.' };
/** How much closer the scopes bring things. The server does not need to know. */
const GLASS: Record<string, number> = { ghost: 3, postcard: 4, woofer: 5 };
/** The weapon list of the server with ours at the end. */
export const ARMS: Weapon[] = [...WEAPONS.map((q) => ({ ...q, zoom: GLASS[q.id] ?? q.zoom, ...(q.id === 'blade' ? BLADE : {}) })), TORCH, ...HEAVY];

/** `hover` lets a jetpack hang in the air. */
interface More { id: string; name: string; blurb: string; cool: number; time: number; hover?: boolean }
export const TRICKS: More[] = [
  ...SKILLS,
  { id: 'ammo', name: 'Ammo pack', blurb: 'A box that keeps filling the magazines of everybody around it', cool: 24, time: 12 },
  { id: 'plates', name: 'Armor pack', blurb: 'A box that gives armor to everybody around it', cool: 28, time: 10 },
  { id: 'drone', name: 'Drone', blurb: 'Fly a quadcopter that spots enemies and drops bombs. You stand still meanwhile', cool: 18, time: 45 },
  { id: 'wall', name: 'Fire wall', blurb: 'Sets a strip of ground in front of you on fire', cool: 20, time: 5 },
  { id: 'jet', name: 'Jetpack', blurb: 'Hold to rise, let go to hover. Slide brings you down', cool: 4.5, time: 3.2, hover: true },
  { id: 'screen', name: 'Smoke launchers', blurb: 'A wall of smoke around the tank that hides it and shakes off missiles', cool: 24, time: 0 },
  { id: 'flares', name: 'Flares', blurb: 'Lead missiles away from the helicopter', cool: 14, time: 2.5 },
  { id: 'strike', name: 'Strike map', blurb: 'Choose an enemy that your team has spotted. Twelve rockets come down there, or missiles go for a helicopter', cool: 26, time: 0 },
  { id: 'shroud', name: 'Black smoke', blurb: 'Thick smoke around you. Only infiltrators see through smoke', cool: 15, time: 0 },
];
const trick = (id: string) => TRICKS.map((q) => q.id).lastIndexOf(id), was = (id: string) => CLASSES.find((q) => q.id === id)!, at = (id: string) => WEAPONS.findIndex((q) => q.id === id);

/** `other` is a second skill to choose from. `gone` classes cannot be chosen, and those with a `ride` start in that vehicle, on open maps only.
 *  A `ninja` sees through smoke, kicks off walls and makes no noise. `bombs` are the grenades of a class that costs something. */
export type Kind = Omit<Class, 'id'> & { id: string; other?: number; gone?: boolean; ride?: string; ninja?: boolean; bombs?: number[] };
const change: Record<string, Partial<Kind>> = {
  assault: { skill: trick('ammo'), blurb: 'Reloads 25% faster and supplies the team with ammo' },
  engineer: { other: trick('plates') },
  commando: { skill: trick('shroud'), other: trick('cloak'), p: ARMS.length - 1, ninja: true, bombs: [2, 1, 0, 1], blurb: 'A ninja with an energy blade, bombs and smoke that only they see through', flaw: 'No armor and only a weak pistol. Keep your distance or stand together' },
  hunter: { gone: true },
  heavy: { price: 500, p: -1, arms: [at('bastion')], w: at('bastion'), hp: 120, armor: 100, speed: 0.9, blurb: '120 health, 100 armor and a machine gun that pins people down', flaw: 'Slower than the others, without grenades or a second gun' },
  rocketeer: { skill: trick('jet'), blurb: 'Rises above the cover, hangs in the air and fires rockets from there' },
  juggernaut: { gone: true },
};
export const KINDS: Kind[] = [
  ...CLASSES.map((c) => ({ ...c, ...change[c.id] })),
  { ...was('heavy'), id: 'burner', name: 'Flamethrower', blurb: 'Clears rooms and trenches with fire', flaw: 'Reaches only 11 metres. Keep your distance', w: WEAPONS.length, arms: [WEAPONS.length], p: -1, kin: 4, price: 600, hp: 130, armor: 60, speed: 0.98, skill: trick('wall') },
  { ...was('sniper'), id: 'pilot', name: 'Drone pilot', blurb: 'Finds enemies from the air and drops bombs on them', flaw: 'Stands still while the drone flies, and carries no grenades', price: 450, armor: 50, arms: ['labeler', 'popper', 'chugger'].map((id) => WEAPONS.findIndex((q) => q.id === id)), w: WEAPONS.findIndex((q) => q.id === 'labeler'), kin: 3, skill: trick('drone') },
  { ...was('heavy'), id: 'tanker', name: 'Tank', blurb: 'Starts in a tank with a cannon. A team-mate can take the machine gun', flaw: 'Slow. Launchers, artillery and helicopters find it easily', price: 800, p: -1, kin: 4, hp: 100, armor: 50, speed: 1, heavy: false, skill: trick('screen'), arms: [at('popper')], w: at('popper'), ride: 'tank' },
  { ...was('assault'), id: 'flyer', name: 'Helicopter', blurb: 'Starts in the air with a chin gun and rockets', flaw: 'Everybody can shoot at it, and missiles bring it down quickly', price: 900, p: -1, kin: 4, hp: 100, armor: 50, skill: trick('flares'), arms: [at('popper')], w: at('popper'), ride: 'heli' },
  { ...was('engineer'), id: 'battery', name: 'Artillery', blurb: 'Drives a rocket launcher and strikes places on the map from far away', flaw: 'Has no gun for close range. Drones and helicopters destroy it quickly', price: 700, p: -1, kin: 4, hp: 100, armor: 50, skill: trick('strike'), arms: [at('popper')], w: at('popper'), ride: 'battery' },
];
