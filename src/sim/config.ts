// Balance data shared by the server, the bots and the client.

export const TICK = 1 / 30;
export const SQUAD_SIZE = 4;
export const WIN_ROUNDS = 5;
export const SWAP_AFTER = 4;

export const DRAW_TIME = 5;
export const LIVE_TIME = 100;
export const OVER_TIME = 5;
export const BOOM_TIME = 28;
export const PLANT_TIME = 3;
export const UNPLUG_TIME = 5;

export const BODY_R = 0.45;
export const EYE = 1.5;
export const HEAD_Y = 1.5;
export const HEAD_R = 0.34;
export const WALK = 5.4;
export const GRAVITY = 18;
export const JUMP_V = 6.9;

/** Appearance choices. Jackets keep the side's colour so nobody is mistaken for the other side. */
export const LOOK = {
  skin: ['#f2c09a', '#e6aa7c', '#c98a5e', '#a8704a', '#8b5a3c', '#5f3d2c'],
  hat: ['Classic', 'Party hat', 'Bucket', 'Fried egg', 'Flowerpot', 'Propeller cap', 'Pickle', 'No hat'],
  face: ['Classic', 'Round glasses', 'Eyepatch', 'Red nose', 'Big moustache', 'Sleepy mask', 'Plain face'],
  accent: ['', '#f6c945', '#7b3fa0', '#2f7fb8', '#6fae3a', '#f28aa5', '#f4ead0', '#2b2b3a'],
} as const;
export type Look = [skin: number, hat: number, face: number, accent: number];
export const lookSize = [LOOK.skin.length, LOOK.hat.length, LOOK.face.length, LOOK.accent.length];
export const cleanLook = (v: unknown): Look => lookSize.map((n, i) => { const q = Array.isArray(v) ? Number(v[i]) : 0; return Number.isInteger(q) && q >= 0 && q < n ? q : 0; }) as Look;

/** Role 0 plants the Boombox, role 1 unplugs it. */
export type Role = 0 | 1;
export const RAIDER = 0;
export const WARDEN = 1;

export const BTN = { fire: 1, jump: 2, reload: 4, use: 8, jar: 16, zoom: 32, slide: 64 } as const;
/** The kind of grenade travels in the bits above the buttons. */
export const NADE_BITS = 7;
/** Above those, the weapon to take out: 1 main, 2 pistol, 3 melee, 0 to keep the current one. */
export const SLOT_BITS = 9;

/** Running straight ahead without shooting turns into a sprint after a moment. */
export const SPRINT = { after: 0.5, ramp: 0.35, boost: 0.25 };
export const SLIDE = { time: 0.65, wait: 1.1, speed: 9.4, need: 3.6, low: 0.55 };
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
  speed: number; zoom: number; weight: number;
  kind: 'ray' | 'lob' | 'honk' | 'melee';
  /** Spare magazines at the start of a round. */
  spare: number;
  /** Only this side finds it. */
  side?: Role;
  /** Effects: fires faster while held, goes through people, slows, or marks for the whole team. */
  /** For launchers: how fast the shell flies and how far its blast reaches. */
  shell?: number; blast?: number;
  ramp?: boolean; pierce?: boolean; slow?: number; mark?: number;
  /** Everybody carries it as a second or third weapon. It never shows up on a card. */
  carried?: boolean;
  /** Match points it costs. Such a weapon never shows up on a card. */
  price?: number;
  about: string;
}

const w = (o: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'blurb' | 'dmg' | 'rate' | 'mag'>): Weapon => ({
  reload: 1.8, spread: 0.012, run: 2, bloom: 0.5, kick: 0.01, sway: 0.004, pellets: 1, range: 90, speed: 1, zoom: 1.25, weight: 3, kind: 'ray', spare: 2, about: '', ...o,
});

export const WEAPONS: Weapon[] = [
  w({ id: 'popper', name: 'Popper', blurb: 'Quick, light sidearm', dmg: 27, rate: 5, mag: 12, spare: 4, reload: 1.2, speed: 1.08, weight: 2, spread: 0.008, run: 2.4, bloom: 0.5, kick: 0.013, sway: 0.004, about: 'The factory door alarm, rebuilt to be useful. Light enough that you run faster with it.' }),
  w({ id: 'rattler', name: 'Rattler', blurb: 'Sprays a lot, fast', dmg: 15, rate: 12, mag: 32, speed: 1.04, range: 60, spread: 0.025, run: 1.6, bloom: 0.6, kick: 0.0075, sway: 0.007, about: 'Shakes like a jar of loose bolts. Forgives bad aim up close and wastes ammo far away.' }),
  w({ id: 'chugger', name: 'Chugger', blurb: 'Steady all-round rifle', dmg: 24, rate: 7.5, mag: 24, zoom: 1.5, spread: 0.01, run: 2.8, bloom: 1.1, kick: 0.0115, sway: 0.0045, about: 'Built from a bottling pump. No tricks, just works at any distance.' }),
  w({ id: 'knocker', name: 'Door Knocker', blurb: 'Huge up close', dmg: 13, rate: 1.3, mag: 6, spare: 3, reload: 2.2, pellets: 8, range: 26, spread: 0.07, run: 1.25, bloom: 0, kick: 0.05, sway: 0.012, about: 'Eight pellets at once. Knock first, ask who is there later.' }),
  w({ id: 'postcard', name: 'Postcard', blurb: 'One long-range delivery', dmg: 88, rate: 0.8, mag: 4, reload: 2.6, spare: 3, speed: 0.92, zoom: 3.2, weight: 1.6, spread: 0.0015, run: 24, bloom: 0, kick: 0.075, sway: 0.012, about: 'Greetings from very far away. Aim, breathe, send. It slows you down.' }),
  w({ id: 'lobber', name: 'Jar Lobber', blurb: 'Fires exploding pickle jars', dmg: 70, rate: 1.1, mag: 4, reload: 2.6, spare: 1, speed: 0.95, weight: 1.3, kind: 'lob', spread: 0.008, run: 2.2, bloom: 0, kick: 0.03, sway: 0.008, about: 'Lobs jars in an arc, over crates and even over walls. Mind your own feet.' }),
  w({ id: 'honker', name: 'Honker', blurb: 'Blasts people off their feet', dmg: 34, rate: 1.5, mag: 5, reload: 2, spare: 3, range: 10, speed: 1.06, weight: 1.3, kind: 'honk', spread: 0, run: 1, bloom: 0, kick: 0.055, sway: 0.02, about: 'A ship horn on a handle. Little damage, but it throws people off ledges, sites and good ideas.' }),
  w({ id: 'popcorn', name: 'Popcorn Maker', blurb: 'The longer you fire, the faster it pops', dmg: 17, rate: 6, mag: 40, reload: 2.4, speed: 0.98, range: 55, weight: 2.4, side: 0, ramp: true, spread: 0.024, run: 1.7, bloom: 0.7, kick: 0.0075, sway: 0.008, about: 'Stolen from a cinema that asked for quiet. Starts slow, then goes wild if you keep the button down.' }),
  w({ id: 'woofer', name: 'Subwoofer', blurb: 'One bass note goes through everyone', dmg: 52, rate: 1.4, mag: 5, reload: 2.4, range: 70, zoom: 1.7, weight: 2, side: 0, spare: 3, pierce: true, spread: 0.003, run: 9, bloom: 0, kick: 0.06, sway: 0.01, about: 'The spare speaker of the Boombox. The bass does not stop at the first person in line.' }),
  w({ id: 'labeler', name: 'Label Gun', blurb: 'Hits stick a label your team can see', dmg: 20, rate: 6, mag: 18, reload: 1.5, speed: 1.05, weight: 2.4, side: 1, spare: 3, mark: 4, spread: 0.009, run: 2.2, bloom: 0.4, kick: 0.0095, sway: 0.003, about: 'Every jar needs a label, and so does every Raider. Whoever you hit is shown to your whole team for 4 seconds.' }),
  w({ id: 'hose', name: 'Brine Hose', blurb: 'Short stream that slows people down', dmg: 10, rate: 14, mag: 60, reload: 2.2, range: 15, weight: 2.4, side: 1, slow: 1.2, spread: 0.025, run: 1.4, bloom: 0.2, kick: 0.0015, sway: 0.003, about: 'Standard cleaning equipment. Soaked shoes run 40% slower, which is all a Warden needs.' }),
  w({ id: 'washer', name: 'Pressure Washer', blurb: 'Fast, exact, easy to hold', dmg: 25, rate: 10, mag: 40, reload: 1.6, zoom: 1.6, range: 80, weight: 0, price: 300, spread: 0.007, run: 2.2, bloom: 0.8, kick: 0.006, sway: 0.003, about: 'Takes paint off ships. The Wardens borrowed it, the Raiders borrowed it back.' }),
  w({ id: 'organ', name: 'Street Organ', blurb: 'Never stops playing', dmg: 32, rate: 9, mag: 90, spare: 1, reload: 3.4, speed: 0.9, weight: 0, price: 500, ramp: true, spread: 0.014, run: 1.8, bloom: 0.4, kick: 0.005, sway: 0.005, about: 'Turn the handle and every pipe joins in. It needs a moment to get going, and you walk slower while carrying it.' }),
  w({ id: 'rocket', name: 'Firework Tube', blurb: 'One shot clears a room', dmg: 150, rate: 1.1, mag: 4, spare: 3, reload: 2.6, speed: 1, weight: 0, price: 700, kind: 'lob', shell: 38, blast: 5.5, spread: 0.004, run: 2, bloom: 0, kick: 0.06, sway: 0.01, about: 'Saved for the town festival that never happened. Flies almost straight and goes off on whatever it touches.' }),
  w({ id: 'corker', name: 'Corker', blurb: 'Everybody has one in a pocket', dmg: 22, rate: 4.5, mag: 10, spare: 2, reload: 1.1, speed: 1.08, range: 60, weight: 0, carried: true, spread: 0.01, run: 2.2, bloom: 0.5, kick: 0.012, sway: 0.004, about: 'Shoots corks from the bottling line. It comes out by itself once your main weapon is empty.' }),
  w({ id: 'wrench', name: 'Big Wrench', blurb: 'Never runs out', dmg: 50, rate: 1.7, mag: 1, spare: 0, reload: 1, speed: 1.14, range: 2.5, zoom: 1, weight: 0, carried: true, kind: 'melee', spread: 0, run: 1, bloom: 0, kick: 0, sway: 0, about: 'For stuck valves and stubborn people. A hit from behind counts double. You run fastest with it.' }),
];
/** What everybody carries besides the weapon from the card. */
export const PISTOL = WEAPONS.findIndex((q) => q.id === 'corker'), MELEE = WEAPONS.findIndex((q) => q.id === 'wrench');
/** Seconds before a weapon that was just taken out can fire. */
export const SWITCH_TIME = 0.35;

/** Points for a match, separate from shop coins. Everybody starts at zero and spends them before a round. */
export const POINTS = { ko: 100, goal: 100, win: 50, loss: 75, assist: 50, chain: 50 };
/** Damage counts as help, and knockouts as a chain, within this many seconds. */
export const ASSIST_TIME = 8;
export const CHAIN_TIME = 6;
/** What points buy for one round: gold for the weapon on the card (`w` -1), or a stronger weapon. */
export const OFFERS = [{ w: -1, price: 200 }, ...WEAPONS.flatMap((q, w) => (q.price ? [{ w, price: q.price }] : []))];

/** Everybody starts a round with one of each. */
export interface Nade { id: string; name: string; blurb: string; speed: number; fuse: number;
  /** Opens on the first floor it lands on instead of bouncing on. */
  splat?: boolean }
export const NADES: Nade[] = [
  { id: 'jar', name: 'Pickle jar', blurb: 'Blows up after a moment', speed: 16, fuse: 1.6 },
  { id: 'flour', name: 'Flour bag', blurb: 'A thick cloud nobody can see through', speed: 16, fuse: 3, splat: true },
  { id: 'glitter', name: 'Glitter ball', blurb: 'Dazzles everyone who looks at it', speed: 17, fuse: 1.3 },
  { id: 'sauce', name: 'Hot sauce', blurb: 'Sets the floor on fire', speed: 15, fuse: 3, splat: true },
];
export const NADE_GRAVITY = 16;
/** Patches that grenades leave behind: radius, seconds, damage per second. */
export const ZONES = { flour: { r: 3.6, time: 10, dps: 0 }, sauce: { r: 2.7, time: 6, dps: 22 } };
export const DAZZLE = { range: 24, time: 2.4 };

export interface Perk { id: string; name: string; blurb: string }
export const PERKS: Perk[] = [
  { id: 'springy', name: 'Springy Socks', blurb: 'Jump again in mid-air' },
  { id: 'clover', name: 'Pocket Clover', blurb: '+15% lucky hits' },
  { id: 'padded', name: 'Extra Padding', blurb: 'Start with 45 armor' },
  { id: 'hands', name: 'Fast Fingers', blurb: 'Plant and unplug twice as fast' },
  { id: 'wobble', name: 'Wobble Toy', blurb: '50% chance to survive a knockout' },
  { id: 'snack', name: 'Victory Snack', blurb: 'Knockouts heal 40' },
  { id: 'slippers', name: 'Fast Slippers', blurb: 'Move 15% faster' },
  { id: 'party', name: 'Party Popper', blurb: 'You explode when knocked out' },
];

export interface Twist { id: string; name: string; blurb: string }
export const TWISTS: Twist[] = [
  { id: 'plain', name: 'Plain Day', blurb: 'Nothing weird. Suspicious.' },
  { id: 'moon', name: 'Moon Shoes', blurb: 'Gravity is on a break' },
  { id: 'noggin', name: 'Big Noggins', blurb: 'Heads are twice the size' },
  { id: 'bouncy', name: 'Bouncy Bullets', blurb: 'Shots ricochet off walls' },
  { id: 'luck', name: 'Lucky Hour', blurb: 'Lucky hits happen three times as often' },
  { id: 'sugar', name: 'Sugar Rush', blurb: 'Everybody runs faster' },
  { id: 'crates', name: 'Crate Rain', blurb: 'Mystery crates keep falling' },
  { id: 'brine', name: 'Brine Fog', blurb: 'You can barely see' },
];

export const CRATE_LOOT = ['heal', 'armor', 'golden', 'reveal', 'rush', 'jars', 'spring', 'dud'] as const;
export const AMMO_RESPAWN = 18;
export const LOOT_TEXT: Record<string, string> = {
  heal: 'Snack! +50 health', armor: 'Bubble wrap! +50 armor', golden: 'Your weapon turned golden!',
  reveal: 'Your team can see everyone', rush: 'Turbo shoes!', jars: 'Grenades! +1 of each kind',
  spring: 'It was a spring!', dud: 'Empty. Just confetti.',
};

export interface Card { w: number; k: number; gold: boolean }

export const BOT_NAMES = ['Biscuit', 'Mop', 'Gherkin', 'Waffles', 'Dumpling', 'Socks', 'Turnip', 'Noodle', 'Crumpet', 'Pogo', 'Radish', 'Button'];
