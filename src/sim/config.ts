// Balance data shared by the server, the bots and the client.

export const TICK = 1 / 30;
export const SQUAD_SIZE = 4;
export const WIN_ROUNDS = 5;
export const SWAP_AFTER = 4;

export const DRAW_TIME = 11;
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

/** Role 0 plants the Boombox, role 1 unplugs it. */
export type Role = 0 | 1;
export const RAIDER = 0;
export const WARDEN = 1;

export const BTN = { fire: 1, jump: 2, reload: 4, use: 8, jar: 16, zoom: 32 } as const;

export interface Weapon {
  id: string; name: string; blurb: string;
  dmg: number; rate: number; mag: number; reload: number;
  spread: number; pellets: number; range: number;
  auto: boolean; speed: number; zoom: number; weight: number;
  kind: 'ray' | 'lob' | 'honk';
}

const w = (o: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'blurb' | 'dmg' | 'rate' | 'mag'>): Weapon => ({
  reload: 1.8, spread: 0.012, pellets: 1, range: 90, auto: false, speed: 1, zoom: 1.25, weight: 3, kind: 'ray', ...o,
});

export const WEAPONS: Weapon[] = [
  w({ id: 'popper', name: 'Popper', blurb: 'Quick, light sidearm', dmg: 27, rate: 5, mag: 12, reload: 1.2, spread: 0.01, speed: 1.08, weight: 2 }),
  w({ id: 'rattler', name: 'Rattler', blurb: 'Sprays a lot, fast', dmg: 15, rate: 12, mag: 32, spread: 0.034, auto: true, speed: 1.04, range: 60 }),
  w({ id: 'chugger', name: 'Chugger', blurb: 'Steady all-round rifle', dmg: 24, rate: 7.5, mag: 24, spread: 0.016, auto: true, zoom: 1.5 }),
  w({ id: 'knocker', name: 'Door Knocker', blurb: 'Huge up close', dmg: 13, rate: 1.3, mag: 6, reload: 2.2, spread: 0.075, pellets: 8, range: 26 }),
  w({ id: 'postcard', name: 'Postcard', blurb: 'One long-range delivery', dmg: 88, rate: 0.8, mag: 4, reload: 2.6, spread: 0.002, speed: 0.92, zoom: 3.2, weight: 1.6 }),
  w({ id: 'lobber', name: 'Jar Lobber', blurb: 'Fires exploding pickle jars', dmg: 70, rate: 1.1, mag: 4, reload: 2.6, spread: 0.01, speed: 0.95, weight: 1.3, kind: 'lob' }),
  w({ id: 'honker', name: 'Honker', blurb: 'Blasts people off their feet', dmg: 34, rate: 1.5, mag: 5, reload: 2, spread: 0, range: 10, speed: 1.06, weight: 1.3, kind: 'honk' }),
];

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
  { id: 'shuffle', name: 'Shuffle', blurb: 'Your weapon changes every 15 seconds' },
];

export const CRATE_LOOT = ['heal', 'armor', 'golden', 'reveal', 'rush', 'jars', 'spring', 'dud'] as const;
export const LOOT_TEXT: Record<string, string> = {
  heal: 'Snack! +50 health', armor: 'Bubble wrap! +50 armor', golden: 'Golden weapon!',
  reveal: 'Your team can see everyone', rush: 'Turbo shoes!', jars: '+2 pickle jars',
  spring: 'It was a spring!', dud: 'Empty. Just confetti.',
};

export interface Card { w: number; k: number; gold: boolean }

export const BOT_NAMES = ['Biscuit', 'Mop', 'Gherkin', 'Waffles', 'Dumpling', 'Socks', 'Turnip', 'Noodle', 'Crumpet', 'Pogo', 'Radish', 'Button'];
