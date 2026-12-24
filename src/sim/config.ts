// Balance data shared by the server, the bots and the client.
import type { Prop } from './map.ts';

export const TICK = 1 / 30;
export const SQUAD_SIZE = 8;

/** Seconds to choose a class before the match, and how long the match itself runs at most. */
export const READY_TIME = 12;
export const MATCH_TIME = 600;
/** The side that gets here first wins. Every knockout is worth one, and so is holding a point for HOLD_EVERY seconds. */
export const SCORE_GOAL = 250;
export const HOLD_EVERY = 10;
/** Seconds until somebody who was knocked out may come back, until they do so by themselves, and how long nothing hurts them then. */
export const RESPAWN_TIME = 5;
export const AUTO_DEPLOY = 20;
export const SAFE_TIME = 2.5;
/** Capture points: radius in metres, seconds one person needs to take a neutral one, and how many people make it faster. */
export const POINT = { r: 8, time: 8, crowd: 3 };

export const BODY_R = 0.45;
export const EYE = 1.5;
export const HEAD_Y = 1.57;
export const HEAD_R = 0.28;
/** Top of the body below the head. */
export const BODY_TOP = 1.36;
export const WALK = 5.4;
export const GRAVITY = 18;
export const JUMP_V = 6.9;

/** Appearance choices. Jackets keep the side's colour so nobody is mistaken for the other side. */
export const LOOK = {
  skin: ['#f2c09a', '#e6aa7c', '#c98a5e', '#a8704a', '#8b5a3c', '#5f3d2c'],
  hat: ['Classic', 'Beret', 'Combat helmet', 'Boonie hat', 'Cap and headset', 'Field cap', 'Bandana', 'No headgear'],
  face: ['Classic', 'Tactical glasses', 'Eyepatch', 'Face paint', 'Moustache', 'Balaclava', 'Plain face'],
  accent: ['', '#e9a92c', '#6a4f7d', '#3f6f94', '#59633f', '#a63a28', '#e6e1d0', '#2b2f33'],
} as const;
export type Look = [skin: number, hat: number, face: number, accent: number];
export const lookSize = [LOOK.skin.length, LOOK.hat.length, LOOK.face.length, LOOK.accent.length];
export const cleanLook = (v: unknown): Look => lookSize.map((n, i) => { const q = Array.isArray(v) ? Number(v[i]) : 0; return Number.isInteger(q) && q >= 0 && q < n ? q : 0; }) as Look;

/** The two sides. */
export const RAIDER = 0;
export const WARDEN = 1;
export type Role = 0 | 1;

export const BTN = { fire: 1, jump: 2, reload: 4, jar: 16, zoom: 32, slide: 64, skill: 2048, crouch: 4096 } as const;
/** The kind of grenade travels in the bits above the buttons. */
export const NADE_BITS = 7;
/** Above those, the weapon to take out: 1 main, 2 pistol, 3 melee, 0 to keep the current one. */
export const SLOT_BITS = 9;

/** Running straight ahead without shooting turns into a sprint after a moment. */
export const SPRINT = { after: 0.5, ramp: 0.35, boost: 0.25 };
export const SLIDE = { time: 0.65, wait: 1.1, speed: 9.4, need: 3.6, low: 0.55 };
/** Crouching: how far the eyes, head and body go down, the share of running speed that is left, seconds to get down, and how much tighter shots are. */
export const CROUCH = { low: 0.55, speed: 0.48, time: 0.16, calm: 0.7 };
/** Fences between two cells. `reach` is how far away a jump turns into a vault, `past` where it ends behind the fence, `rise` how high the feet go. */
export const FENCE = 1.05;
export const VAULT = { time: 0.6, reach: 1.35, past: 0.8, rise: 0.62 };
/** Tallest ledge, measured from the feet, that a jumping player pulls themselves onto. */
export const LEDGE = 1.35;
/** Health slowly comes back after a quiet moment, but never all of it. */
export const REST = { after: 5, rate: 8, upTo: 60 };

export interface Weapon {
  id: string; name: string; blurb: string;
  dmg: number; rate: number; mag: number; reload: number;
  /** Shot spread in radians while standing still, how many times wider it is at full
   * speed, and how much it grows while the trigger is held (1 doubles it). */
  spread: number; run: number; bloom: number;
  /** Recoil per shot in radians: always up, and up to this much to either side. */
  kick: number; sway: number;
  pellets: number; range: number;
  speed: number; zoom: number;
  kind: 'ray' | 'lob' | 'honk' | 'melee';
  /** Spare magazines to start with. */
  spare: number;
  /** For launchers: how fast the shell flies and how far its blast reaches. */
  shell?: number; blast?: number;
  /** Effects: fires faster while held, goes through people, slows, or marks for the whole team. */
  ramp?: boolean; pierce?: boolean; slow?: number; mark?: number;
  /** The signature weapon of this basic class. */
  cls?: number;
  /** Seconds of speed after a hit, share of the damage that comes back as health, damage to props, and full force behind wood. */
  rush?: number; heal?: number; wreck?: number; punch?: boolean;
  /** The second weapon of this class. */
  holster?: number;
  /** Leaves a burning patch where it goes off. */
  burn?: boolean;
  /** Carried as a second or third weapon. */
  carried?: boolean;
  about: string;
}

const w = (o: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'blurb' | 'dmg' | 'rate' | 'mag'>): Weapon => ({
  reload: 1.8, spread: 0.012, run: 2, bloom: 0.5, kick: 0.01, sway: 0.004, pellets: 1, range: 90, speed: 1, zoom: 1.25, kind: 'ray', spare: 2, about: '', ...o,
});

export const WEAPONS: Weapon[] = [
  w({ id: 'popper', name: 'Stinger', blurb: 'Light machine pistol', dmg: 27, rate: 5, mag: 12, spare: 4, reload: 1.2, speed: 1.08, spread: 0.008, run: 2.4, bloom: 0.5, kick: 0.013, sway: 0.004, about: 'Small enough for a holster, quick enough for a doorway. You run faster with it.' }),
  w({ id: 'rattler', name: 'Hornet', blurb: 'Sprays a lot, fast', dmg: 15, rate: 12, mag: 32, speed: 1.04, range: 60, spread: 0.025, run: 1.6, bloom: 0.6, kick: 0.0075, sway: 0.007, about: 'Drum-fed submachine gun. Forgives bad aim up close and wastes ammo far away.' }),
  w({ id: 'chugger', name: 'Ranger', blurb: 'Steady all-round rifle', dmg: 24, rate: 7.5, mag: 24, zoom: 1.5, spread: 0.01, run: 2.8, bloom: 1.1, kick: 0.0115, sway: 0.0045, about: 'Standard issue on both sides. No tricks, just works at any distance.' }),
  w({ id: 'knocker', name: 'Breacher', blurb: 'Huge up close', dmg: 13, rate: 1.3, mag: 6, spare: 3, reload: 2.2, pellets: 8, range: 26, spread: 0.07, run: 1.25, bloom: 0, kick: 0.05, sway: 0.012, about: 'Pump shotgun with eight pellets a shell. Opens doors and ends arguments.' }),
  w({ id: 'postcard', name: 'Longbow', blurb: 'One shot over a long distance', dmg: 88, rate: 0.8, mag: 4, reload: 2.6, spare: 3, speed: 0.92, zoom: 3.2, spread: 0.0015, run: 24, bloom: 0, kick: 0.075, sway: 0.012, about: 'Bolt-action sniper rifle. Aim, breathe, squeeze. It slows you down.' }),
  w({ id: 'lobber', name: 'Thumper', blurb: 'Drum of 40 mm grenades', dmg: 70, rate: 1.1, mag: 4, reload: 2.6, spare: 1, speed: 0.95, kind: 'lob', spread: 0.008, run: 2.2, bloom: 0, kick: 0.03, sway: 0.008, about: 'Lobs grenades in an arc, over crates and even over walls. Mind your own feet.' }),
  w({ id: 'honker', name: 'Concussor', blurb: 'Blasts people off their feet', dmg: 34, rate: 1.5, mag: 5, reload: 2, spare: 3, range: 10, speed: 1.06, kind: 'honk', spread: 0, run: 1, bloom: 0, kick: 0.055, sway: 0.02, about: 'A shock-wave cannon. Little damage, but it throws people off ledges, points and good ideas.' }),
  w({ id: 'popcorn', name: 'Buzzsaw', blurb: 'The longer you fire, the faster it spins', dmg: 17, rate: 6, mag: 40, reload: 2.4, speed: 0.98, range: 55, ramp: true, spread: 0.024, run: 1.7, bloom: 0.7, kick: 0.0075, sway: 0.008, about: 'Hand-held rotary gun. Starts slow, then goes wild if you keep the trigger down.' }),
  w({ id: 'woofer', name: 'Lance', blurb: 'One round, one knockout, through everyone in line', dmg: 130, rate: 1, mag: 1, reload: 2.6, range: 130, zoom: 3.2, spare: 12, pierce: true, speed: 0.95, spread: 0.0012, run: 26, bloom: 0, kick: 0.06, sway: 0.01, about: 'Anti-materiel rifle that is loaded by hand, one round at a time. A hit takes out almost anybody, and the round does not stop there.' }),
  w({ id: 'labeler', name: 'Tracker', blurb: 'Hits show the target to your team', dmg: 20, rate: 6, mag: 18, reload: 1.5, speed: 1.05, spare: 3, mark: 4, spread: 0.009, run: 2.2, bloom: 0.4, kick: 0.0095, sway: 0.003, about: 'Carbine with marker rounds. Whoever you hit is shown to your whole team for 4 seconds.' }),
  w({ id: 'hose', name: 'Cryojet', blurb: 'Short cold jet that slows people down', dmg: 10, rate: 14, mag: 60, reload: 2.2, range: 15, slow: 1.2, spread: 0.025, run: 1.4, bloom: 0.2, kick: 0.0015, sway: 0.003, about: 'Cryo projector. Frozen boots run 40% slower, which is all you need.' }),
  w({ id: 'washer', name: 'Phantom', blurb: 'Fast, exact, easy to hold', dmg: 22, rate: 9, mag: 32, reload: 1.8, zoom: 1.6, range: 80, spread: 0.007, run: 2.2, bloom: 0.8, kick: 0.006, sway: 0.003, about: 'Suppressed rifle for special jobs. Officially it does not exist.' }),
  w({ id: 'organ', name: 'Warhammer', blurb: 'Never stops firing', dmg: 21, rate: 9, mag: 90, spare: 1, reload: 3.4, speed: 0.9, ramp: true, spread: 0.014, run: 1.8, bloom: 0.4, kick: 0.005, sway: 0.005, about: 'Belt-fed heavy machine gun. It needs a moment to get going, and you walk slower while carrying it.' }),
  w({ id: 'rocket', name: 'Bulldog', blurb: 'One shot clears a room', dmg: 125, rate: 1.1, mag: 2, spare: 5, reload: 2.8, speed: 0.92, kind: 'lob', shell: 40, blast: 5, spread: 0.004, run: 2, bloom: 0, kick: 0.06, sway: 0.01, about: 'Rocket launcher. Flies almost straight and goes off on whatever it touches.' }),
  w({ id: 'corker', name: 'Viper', blurb: 'Automatic pistol', dmg: 13, rate: 12, mag: 18, spare: 3, reload: 1.2, speed: 1.08, range: 45, carried: true, holster: 0, spread: 0.018, run: 1.8, bloom: 0.9, kick: 0.01, sway: 0.006, about: 'Empties its magazine in a second and a half. For finishing what the rifle started.' }),
  w({ id: 'wrench', name: 'Trench Shovel', blurb: 'Never runs out', dmg: 50, rate: 1.7, mag: 1, spare: 0, reload: 1, speed: 1.14, range: 2.5, zoom: 1, carried: true, kind: 'melee', spread: 0, run: 1, bloom: 0, kick: 0, sway: 0, about: 'Digs holes and settles close fights. A hit from behind counts double. You run fastest with it.' }),
  // One for each class, in the order of CLASSES
  w({ id: 'spearhead', name: 'Spearhead', blurb: 'Every hit makes you faster', dmg: 25, rate: 9, mag: 30, reload: 1.9, spare: 3, cls: 0, zoom: 1.5, rush: 0.7, spread: 0.011, run: 2, bloom: 0.8, kick: 0.0095, sway: 0.0045, about: 'Assault rifle made for the first one through the door. A hit gives you a short burst of speed.' }),
  w({ id: 'lifeline', name: 'Lifeline', blurb: 'Hits give you health back', dmg: 17, rate: 11, mag: 34, spare: 3, speed: 1.05, range: 60, cls: 1, heal: 0.3, spread: 0.02, run: 1.6, bloom: 0.6, kick: 0.007, sway: 0.005, about: 'Compact submachine gun of the medics. 30% of the damage you do comes back as health.' }),
  w({ id: 'sapper', name: 'Sapper', blurb: 'Tears cover apart', dmg: 10, rate: 2.6, mag: 8, spare: 3, reload: 2.4, pellets: 7, range: 24, cls: 2, wreck: 3, spread: 0.065, run: 1.25, bloom: 0, kick: 0.034, sway: 0.01, about: 'Automatic shotgun. It does three times the damage to crates and barrels.' }),
  w({ id: 'ghost', name: 'Ghost', blurb: 'Shoots through wood without losing force', dmg: 46, rate: 2.6, mag: 10, spare: 3, reload: 2.1, speed: 0.98, zoom: 2.6, cls: 3, punch: true, spread: 0.003, run: 9, bloom: 0.3, kick: 0.03, sway: 0.006, about: 'Quiet marksman rifle. A wooden crate is no cover from it.' }),
  w({ id: 'bastion', name: 'Bastion', blurb: 'Pins people down', dmg: 21, rate: 10, mag: 80, spare: 2, reload: 3.4, speed: 0.92, range: 80, cls: 4, slow: 0.5, spread: 0.017, run: 2, bloom: 0.35, kick: 0.007, sway: 0.006, about: 'Light machine gun with a box of 80. Whoever is hit moves slower for half a second.' }),
  // Second weapons. The first one is further up.
  w({ id: 'calmer', name: 'Sedative', blurb: 'Quiet darts that slow people down', dmg: 27, rate: 3, mag: 7, spare: 4, reload: 1.4, speed: 1.1, range: 50, carried: true, holster: 1, slow: 1.4, spread: 0.007, run: 2, bloom: 0.3, kick: 0.01, sway: 0.003, about: 'Dart pistol from the medical kit. Whoever it hits can barely run for a moment.' }),
  w({ id: 'stub', name: 'Stubby', blurb: 'Two barrels, very close', dmg: 11, rate: 2.6, mag: 2, spare: 8, reload: 1.6, pellets: 9, speed: 1.08, range: 15, carried: true, holster: 2, wreck: 2, spread: 0.095, run: 1.2, bloom: 0, kick: 0.06, sway: 0.016, about: 'Sawn-off shotgun. Two shells, one doorway, no discussion.' }),
  w({ id: 'judge', name: 'Marshal', blurb: 'Heavy revolver', dmg: 47, rate: 2, mag: 6, spare: 3, reload: 2, speed: 1.06, range: 75, zoom: 1.6, carried: true, holster: 3, spread: 0.005, run: 4, bloom: 0.6, kick: 0.045, sway: 0.01, about: 'Six rounds with the force of a rifle. For when somebody finds the sniper.' }),
  w({ id: 'flare', name: 'Flare Gun', blurb: 'Sets fire to whatever it hits', dmg: 38, rate: 1.2, mag: 1, spare: 5, reload: 1.3, speed: 1.02, carried: true, holster: 4, kind: 'lob', shell: 34, blast: 2.4, burn: true, spread: 0.006, run: 2, bloom: 0, kick: 0.035, sway: 0.008, about: 'Signal pistol with one flare at a time. It burns where it lands, so nobody stays there.' }),
  w({ id: 'blade', name: 'Machete', blurb: 'Two cuts, or one from behind', dmg: 75, rate: 2.5, mag: 1, spare: 0, reload: 1, speed: 1.2, range: 3, zoom: 1, kind: 'melee', spread: 0, run: 1, bloom: 0, kick: 0, sway: 0, about: 'All that the infiltrator carries. Useless across a street, final across a table.' }),
];

/** Chosen by the player for every life. `w` is its signature weapon, the first of the main weapons in `arms`; `p` is its second weapon, or -1. */
export interface Class { id: string; name: string; blurb: string; w: number; p: number; arms: number[];
  /** What everybody else can use against a class that costs points. */
  flaw: string;
  /** The free class whose missions and mastery it counts for. */
  kin: number;
  /** Full health, and the share of a hit that armor takes. */
  hp: number; soak: number;
  /** Neither sprints, slides nor jumps, and has no armor on the back. */
  heavy: boolean;
  /** Number in SKILLS. */
  skill: number;
  /** Match points that one life as this class costs, 0 for the basic ones. */
  price: number;
  /** Armor to start with, running speed, jumps in a row, and how long loading and taking a point last compared to others. */
  armor: number; speed: number; jumps: number; load: number; take: number }
const gun = (id: string) => WEAPONS.findIndex((q) => q.id === id);
const second = (n: number) => WEAPONS.findIndex((q) => q.holster === n);
const cls = (o: Pick<Class, 'id' | 'name' | 'blurb' | 'skill'> & Partial<Class>, kin: number, ...arms: string[]): Class => ({ w: gun(arms[0]), p: o.price ? -1 : second(kin), arms: arms.map(gun), flaw: '', kin, hp: 100, soak: 0.7, heavy: false, price: 0, armor: 0, speed: 1, jumps: 1, load: 1, take: 1, ...o });
export const ASSAULT = 0, MEDIC = 1, ENGINEER = 2, SNIPER = 3, HEAVY = 4;
/** The first ones are free and good at everything: a rifle, a second weapon, grenades. The rest cost match points for every life.
 * Each of those does one thing far better than anybody, has nothing else, and pays for it with a weakness. New ones only go to the end: profiles count by position. */
export const CLASSES: Class[] = [
  cls({ id: 'assault', name: 'Assault', blurb: 'Reloads 25% faster', skill: 0, load: 0.75 }, 0, 'spearhead', 'chugger', 'washer', 'knocker'),
  cls({ id: 'medic', name: 'Medic', blurb: 'Heals team-mates within 6 metres', skill: 1 }, 1, 'lifeline', 'popper', 'rattler'),
  cls({ id: 'engineer', name: 'Engineer', blurb: 'Takes points 50% faster', skill: 2, take: 1.5 }, 2, 'sapper', 'lobber', 'hose'),
  cls({ id: 'sniper', name: 'Sniper', blurb: 'Shows whoever they hit to the team', skill: 3 }, 3, 'ghost', 'postcard', 'labeler'),
  cls({ id: 'heavy', name: 'Heavy', blurb: 'Starts with 40 armor, moves 6% slower', skill: 4, armor: 40, speed: 0.94 }, 4, 'bastion', 'popcorn', 'honker'),
  cls({ id: 'commando', name: 'Infiltrator', blurb: 'Runs a third faster than anyone and cuts people down with a blade', flaw: 'No gun at all, no armor. Keep your distance or stand together', skill: 5, price: 400, speed: 1.28, jumps: 2 }, 0, 'blade'),
  cls({ id: 'hunter', name: 'Hunter', blurb: 'Turns invisible and takes out almost anybody with one hit', flaw: '60 health, one round at a time, and every shot gives the place away', skill: 6, price: 500, hp: 60 }, 3, 'woofer'),
  cls({ id: 'rocketeer', name: 'Rocketeer', blurb: 'Flies above the cover and fires rockets from there', flaw: '75 health and no cover in the air. Helpless until the fuel is back', skill: 7, price: 700, hp: 75 }, 2, 'rocket'),
  cls({ id: 'juggernaut', name: 'Juggernaut', blurb: '200 armor in front that takes almost everything, and an endless machine gun', flaw: 'Very slow, cannot jump. No armor on the back, where hits count for more', skill: 8, price: 900, armor: 200, soak: 0.9, speed: 0.66, heavy: true }, 4, 'organ'),
];
/** How many of them are free. */
export const BASIC = 5;
/** What a class can do on a button. The first five belong to the basic classes in their order. `cool` is seconds until it is ready again, `time` how long it lasts. */
export interface Skill { id: 'dash' | 'heal' | 'sentry' | 'scan' | 'guard' | 'blitz' | 'cloak' | 'jet' | 'siege'; name: string; blurb: string; cool: number; time: number }
export const SKILLS: Skill[] = [
  { id: 'dash', name: 'Breakthrough', blurb: 'A quick dash in the direction you move', cool: 7, time: 0.2 },
  { id: 'heal', name: 'Field hospital', blurb: 'A zone that heals you and your team', cool: 26, time: 8 },
  { id: 'sentry', name: 'Sentry gun', blurb: 'A turret that fires at enemies by itself', cool: 32, time: 18 },
  { id: 'scan', name: 'Recon pulse', blurb: 'Shows every enemy within 30 metres to the team', cool: 24, time: 4 },
  { id: 'guard', name: 'Steel wall', blurb: 'You take 60% less damage and cannot be slowed', cool: 24, time: 5 },
  { id: 'blitz', name: 'Blitz', blurb: 'A dash every 2.5 seconds. Nothing hits you during it', cool: 2.5, time: 0.4 },
  { id: 'cloak', name: 'Cloak', blurb: 'Nobody sees you from afar until you shoot or get hit', cool: 14, time: 8 },
  // Here `time` is how long a full tank lasts, and `cool` how long it takes to fill on the ground
  { id: 'jet', name: 'Jetpack', blurb: 'Hold to fly. The tank fills up on the ground', cool: 4.5, time: 3.2 },
  { id: 'siege', name: 'Siege', blurb: 'You cannot move, but take 60% less damage from the front', cool: 16, time: 5 },
];
/** How high a jetpack lifts the feet, just below the roofs, how fast it climbs, and how much faster it is than walking. */
export const JET = { high: 3.3, climb: 4.6, speed: 1.5 };
/** From how close a cloaked enemy can be made out. */
export const CLOAK_NEAR = 7;
/** Damage from behind to a class without armor there, and the angle where that begins. */
export const BACK = { k: 1.6, from: 1.75 };
export const DASH = 17, HEAL_RATE = 14, SCAN_RANGE = 30, GUARD = 0.4;
export const SENTRY = { hp: 110, range: 18, dmg: 7, gap: 0.2, turn: 4.5, r: 0.34, tall: 0.95, eye: 0.72 };
/** What a knockout was made with, when it was no weapon: a sentry gun, or a grenade by its number in NADES. */
export const BY_SENTRY = 99, BY_NADE = 100;
export const AURA = { range: 6, rate: 5 };
/** Seconds that a class needs to load a weapon. */
export const loadTime = (w: number, cls: number) => WEAPONS[w].reload * CLASSES[cls].load;
/** What a prop withstands. Wood lets bullets through with `left` of their force. Barrels go off. */
export const TOUGH: Partial<Record<Prop, { hp: number; left: number; boom?: boolean }>> = { crate: { hp: 170, left: 0.55 }, tall: { hp: 260, left: 0.45 }, barrel: { hp: 45, left: 0, boom: true } };
/** Seconds until a broken prop stands again, once nobody is close. */
export const MEND_TIME = 75;
export const BARREL = { r: 4.2, dmg: 75 };

/** What everybody carries besides the two weapons of the class. */
export const MELEE = WEAPONS.findIndex((q) => q.id === 'wrench');
/** Seconds before a weapon that was just taken out can fire. */
export const SWITCH_TIME = 0.35;

/** Match points, separate from shop coins. Everybody starts at zero and spends them on better classes. */
export const POINTS = { ko: 100, take: 200, free: 100, guard: 50, assist: 50, chain: 50 };
/** Damage counts as help, and knockouts as a chain, within this many seconds. */
export const ASSIST_TIME = 8;
export const CHAIN_TIME = 6;
/** Everybody starts a life with one of each. */
export interface Nade { id: string; name: string; blurb: string; speed: number; fuse: number;
  /** Opens on the first floor it lands on instead of bouncing on. */
  splat?: boolean }
export const NADES: Nade[] = [
  { id: 'jar', name: 'Frag grenade', blurb: 'Blows up after a moment', speed: 16, fuse: 1.6 },
  { id: 'flour', name: 'Smoke grenade', blurb: 'A thick cloud nobody can see through', speed: 16, fuse: 3, splat: true },
  { id: 'glitter', name: 'Flashbang', blurb: 'Blinds everyone who looks at it', speed: 17, fuse: 1.3 },
  { id: 'sauce', name: 'Incendiary', blurb: 'Sets the floor on fire', speed: 15, fuse: 3, splat: true },
];
export const NADE_GRAVITY = 16;
/** Patches that grenades leave behind: radius, seconds, damage per second. */
export const ZONES = { flour: { r: 3.6, time: 10, dps: 0 }, sauce: { r: 2.7, time: 6, dps: 22 }, care: { r: 3.4, time: SKILLS[MEDIC].time, dps: 0 } };
export const DAZZLE = { range: 24, time: 2.4 };

/** Chance of a hit that counts double. */
export const LUCK = 0.08;

export const CRATE_LOOT = ['heal', 'armor', 'golden', 'reveal', 'rush', 'jars', 'spring', 'dud'] as const;
export const AMMO_RESPAWN = 18;
export const LOOT_TEXT: Record<string, string> = {
  heal: 'Field kit! +50 health', armor: 'Armor plates! +50 armor', golden: 'Your weapon turned golden!',
  reveal: 'Your team can see everyone', rush: 'Adrenaline!', jars: 'Grenades! +1 of each kind',
  spring: 'Booby trap!', dud: 'The crate was empty.',
};

