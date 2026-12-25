// Classes, a weapon and skills that only the Unity game has so far. The server and the browser game keep to src/sim/config.ts, so everything
// here comes after what they know, and positions in their lists stay as they are.
import { CLASSES, SKILLS, WEAPONS, type Class, type Weapon } from '../../src/sim/config.ts';

const hose = WEAPONS.find((q) => q.id === 'hose')!;
export const TORCH = { ...hose, id: 'torch', name: 'Dragon', blurb: 'A stream of fire that keeps burning', kind: 'flame', dmg: 10, rate: 10, mag: 100, spare: 2, reload: 2.8, range: 11, speed: 0.96, zoom: 1.1, slow: 0, spread: 0.02, run: 1.2, bloom: 0, kick: 0.0012, sway: 0.002,
  about: 'Flamethrower with a tank on the back. Reaches everybody in front of you up to 11 metres away, and they keep burning.' } as unknown as Weapon;
/** The weapon list of the server with ours at the end. */
export const ARMS: Weapon[] = [...WEAPONS, TORCH];

/** `hover` lets a jetpack hang in the air. */
interface More { id: string; name: string; blurb: string; cool: number; time: number; hover?: boolean }
export const TRICKS: More[] = [
  ...SKILLS,
  { id: 'ammo', name: 'Ammo pack', blurb: 'A box that keeps filling the magazines of everybody around it', cool: 24, time: 12 },
  { id: 'plates', name: 'Armor pack', blurb: 'A box that gives armor to everybody around it', cool: 28, time: 10 },
  { id: 'drone', name: 'Drone', blurb: 'Fly a quadcopter that spots enemies and drops bombs. You stand still meanwhile', cool: 18, time: 45 },
  { id: 'wall', name: 'Fire wall', blurb: 'Sets a strip of ground in front of you on fire', cool: 20, time: 5 },
  { id: 'jet', name: 'Jetpack', blurb: 'Hold to rise, let go to hover. Slide brings you down', cool: 4.5, time: 3.2, hover: true },
];
const trick = (id: string) => TRICKS.map((q) => q.id).lastIndexOf(id), was = (id: string) => CLASSES.find((q) => q.id === id)!;

/** `other` is a second skill to choose from. `gone` classes cannot be chosen. */
export type Kind = Omit<Class, 'id'> & { id: string; other?: number; gone?: boolean };
const change: Record<string, Partial<Kind>> = {
  assault: { skill: trick('ammo'), blurb: 'Reloads 25% faster and supplies the team with ammo' },
  engineer: { other: trick('plates') },
  heavy: { price: 500, p: -1, hp: 120, armor: 100, speed: 0.9, blurb: '120 health, 100 armor and a machine gun that pins people down', flaw: 'Slower than the others, without grenades or a second gun' },
  rocketeer: { skill: trick('jet'), blurb: 'Rises above the cover, hangs in the air and fires rockets from there' },
  juggernaut: { gone: true },
};
export const KINDS: Kind[] = [
  ...CLASSES.map((c) => ({ ...c, ...change[c.id] })),
  { ...was('heavy'), id: 'burner', name: 'Flamethrower', blurb: 'Clears rooms and trenches with fire', flaw: 'Reaches only 11 metres. Keep your distance', w: WEAPONS.length, arms: [WEAPONS.length], p: -1, kin: 4, price: 600, hp: 130, armor: 60, speed: 0.98, skill: trick('wall') },
  { ...was('sniper'), id: 'pilot', name: 'Drone pilot', blurb: 'Finds enemies from the air and drops bombs on them', arms: ['labeler', 'popper', 'chugger'].map((id) => WEAPONS.findIndex((q) => q.id === id)), w: WEAPONS.findIndex((q) => q.id === 'labeler'), kin: 3, skill: trick('drone') },
];
