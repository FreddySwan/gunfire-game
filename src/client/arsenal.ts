// How every weapon is held, aimed and loaded. The models come from tools/art/arsenal.py and use the same space:
// grip at the origin, muzzle towards -Z, metres.
import type { Handling, P3 } from './anim.ts';

export type Shell = 'brass' | 'long' | 'red';
export interface Def extends Handling {
  muzzle: number;
  /** Height of the barrel, and of the line through the sights. */
  bore: number; sight: number;
  /** The rounds sit in the body, not in the part that is swapped. */
  fixed?: boolean;
  port?: P3; shell?: Shell;
  /** Bolt or pump worked by hand after each shot. */
  manual?: boolean;
  /** Barrels that spin while firing, around an axis at this height. */
  turns?: number;
  /** Cylinder that moves on by this angle with every shot, around an axis at this height. */
  step?: [height: number, angle: number];
  /** Swung instead of fired: no rounds. */
  melee?: boolean;
  /** Held in one hand and swung from the wrist. */
  light?: boolean;
}

/** A melee weapon for one hand. The free hand stays up as a guard. */
const blade = (): Def => ({ muzzle: -0.35, bore: 0.06, sight: 0.06, hold: [-0.3, -0.03, -0.05], grab: [0, 0, 0], exit: [0, 0, 0], handle: [0, 0, 0], pull: 0, melee: true, light: true });
/** What rifles with a magazine in front of the grip have in common. */
const rifle = (d: Partial<Def> & Pick<Def, 'muzzle' | 'hold' | 'sight'>): Def => ({ bore: 0.068, grab: [0, -0.12, -0.095], exit: [0, -1, -0.12], handle: [-0.02, 0.085, 0.085], pull: 0.07, port: [0.02, 0.068, -0.06], shell: 'brass', ...d });
const PISTOL: P3 = [-0.018, -0.068, 0.018];

export const DEFS: Record<string, Def> = {
  corker: { muzzle: -0.14, bore: 0.075, sight: 0.092, hold: PISTOL, grab: [0, -0.12, 0.03], exit: [0, -1, 0.2], handle: [0, 0.085, 0.02], pull: 0.03, port: [0.012, 0.085, -0.03], shell: 'brass' },
  wrench: { muzzle: -0.4, bore: 0.06, sight: 0.06, hold: [0, -0.2, 0.127], grab: [0, 0, 0], exit: [0, 0, 0], handle: [0, 0, 0], pull: 0, melee: true },
  popper: { muzzle: -0.285, bore: 0.056, sight: 0.121, hold: [0, -0.012, -0.172], grab: [0, -0.15, 0.03], exit: [0, -1, 0.1], handle: [0, 0.078, 0.07], pull: 0.04, port: [0.02, 0.066, -0.06], shell: 'brass' },
  rattler: { muzzle: -0.425, bore: 0.062, sight: 0.126, hold: [0, 0.024, -0.26], grab: [-0.035, -0.045, -0.09], exit: [-0.1, -1, 0], handle: [-0.034, 0.072, -0.055], pull: 0.05, port: [0.02, 0.072, -0.06], shell: 'brass' },
  chugger: rifle({ muzzle: -0.56, hold: [0, 0.028, -0.33], sight: 0.129 }),
  knocker: { muzzle: -0.6, bore: 0.07, sight: 0.121, hold: [0, 0.036, -0.30], grab: [0, 0.012, -0.07], exit: [-0.25, -1, 0], handle: [0, 0.036, -0.30], pull: 0.085, loose: true, manual: true, fixed: true, port: [0.022, 0.07, -0.07], shell: 'red' },
  postcard: { muzzle: -0.914, bore: 0.042, sight: 0.09, hold: [0, 0.006, -0.36], grab: [0, -0.05, -0.09], exit: [0, -1, 0], handle: [0.04, 0.02, -0.03], pull: 0.08, manual: true, port: [0.015, 0.042, -0.1], shell: 'long' },
  lobber: { muzzle: -0.435, bore: 0.084, sight: 0.174, hold: [0, 0.006, -0.3], grab: [-0.07, 0.05, -0.1], exit: [-1, -0.3, 0], handle: [-0.01, 0.11, 0.03], pull: 0.02 },
  honker: { muzzle: -0.41, bore: 0.068, sight: 0.146, hold: [0, -0.016, -0.235], grab: [-0.07, 0.06, -0.05], exit: [-1, -0.2, 0.1], handle: [0.05, 0.088, 0.04], pull: 0.04 },
  popcorn: { muzzle: -0.6, bore: 0.072, sight: 0.16, hold: [0, -0.055, -0.135], grab: [-0.13, 0.0, -0.045], exit: [-1, -0.3, 0.1], handle: [0.05, 0.07, 0.03], pull: 0.03, turns: 0.04, port: [0.06, 0.02, -0.06], shell: 'brass' },
  woofer: { muzzle: -1.03, bore: 0.078, sight: 0.164, hold: [0, 0.03, -0.35], grab: [0, -0.08, -0.12], exit: [0, -1, -0.1], handle: [0.05, 0.084, -0.04], pull: 0.09, port: [0.03, 0.085, -0.1], shell: 'long' },
  labeler: rifle({ muzzle: -0.5, hold: [0, 0.03, -0.25], sight: 0.128, grab: [0, -0.09, -0.09] }),
  hose: { muzzle: -0.486, bore: 0.058, sight: 0.1, hold: [0, -0.008, -0.2], grab: [-0.04, 0.134, 0.0], exit: [-0.35, 1, 0.1], handle: [0.044, 0.07, 0.03], pull: 0.02 },
  washer: rifle({ muzzle: -0.56, hold: [0, 0.002, -0.245], sight: 0.136 }),
  organ: { muzzle: -0.8, bore: 0.072, sight: 0.164, hold: [0, 0.02, -0.3], grab: [-0.13, -0.04, -0.107], exit: [-1, -0.3, 0.1], handle: [0.054, 0.058, -0.02], pull: 0.1, port: [0.03, 0.05, -0.1], shell: 'long' },
  rocket: { muzzle: -0.53, bore: 0.12, sight: 0.22, hold: [0, 0.018, -0.33], grab: [-0.07, 0.12, -0.14], exit: [-1, 0.2, -0.2], handle: [0.052, 0.074, 0.07], pull: 0.04 },
  spearhead: rifle({ muzzle: -0.62, bore: 0.06, hold: [0, 0.004, -0.325], sight: 0.137, grab: [0, -0.12, -0.11], exit: [0, -1, -0.3], handle: [0.042, 0.072, -0.095], pull: 0.08 }),
  lifeline: { muzzle: -0.315, bore: 0.052, sight: 0.188, hold: [0, 0.006, -0.125], grab: [0, 0.095, 0.09], exit: [-0.5, 1, 0], handle: [-0.026, 0.074, -0.14], pull: 0.05, port: [0.02, 0.0, 0.1], shell: 'brass' },
  sapper: { muzzle: -0.59, bore: 0.074, sight: 0.135, hold: [0, 0.002, -0.315], grab: [-0.04, -0.06, -0.108], exit: [-0.1, -1, 0], handle: [0.046, 0.084, -0.052], pull: 0.08, port: [0.03, 0.074, -0.08], shell: 'red' },
  ghost: rifle({ muzzle: -0.865, bore: 0.07, hold: [0, 0.03, -0.36], sight: 0.142, grab: [0, -0.08, -0.09], shell: 'long' }),
  bastion: { muzzle: -0.665, bore: 0.068, sight: 0.142, hold: [0, 0.022, -0.32], grab: [-0.03, -0.05, -0.115], exit: [-0.2, -1, 0], handle: [0.044, 0.066, 0.01], pull: 0.09, port: [0.03, 0.05, -0.07], shell: 'brass' },
  calmer: { muzzle: -0.29, bore: 0.06, sight: 0.114, hold: PISTOL, grab: [-0.03, 0.058, -0.045], exit: [-1, 0.2, 0.1], handle: [0, 0.06, 0.07], pull: 0.03 },
  stub: { muzzle: -0.3, bore: 0.062, sight: 0.08, hold: [0, 0.03, -0.13], grab: [0, 0.07, 0.01], exit: [-0.5, 0.4, 0.8], handle: [0.012, 0.08, 0.055], pull: 0.02, loose: true, fixed: true, port: [0.02, 0.065, 0.0], shell: 'red' },
  judge: { muzzle: -0.245, bore: 0.068, sight: 0.1, hold: PISTOL, grab: [-0.02, 0.055, 0.03], exit: [-0.6, -0.3, 0.8], handle: [0, 0.09, 0.055], pull: 0.015, loose: true, fixed: true, step: [0.0545, Math.PI / 3] },
  flare: { muzzle: -0.215, bore: 0.06, sight: 0.085, hold: PISTOL, grab: [-0.01, 0.06, 0.04], exit: [-0.4, 0.2, 1], handle: [0, 0.085, 0.05], pull: 0.02, loose: true, fixed: true },
  knife: blade(), machete: blade(), axe: blade(), talon: blade(),
};

/** Main and trim colours without a skin. Weapons that are not listed keep the finish they were scanned with. */
export const PAINT: Record<string, [string, string]> = {
  popper: ['#34373a', '#34373a'], rattler: ['#33363a', '#33363a'], chugger: ['#35373a', '#2a2c2e'], knocker: ['#33363a', '#2c2e30'], lobber: ['#4c5140', '#303233'], honker: ['#545b46', '#4d6b6f'], popcorn: ['#474c50', '#33363a'], woofer: ['#7a6c53', '#33363a'], labeler: ['#8a7a5e', '#33363a'],
  hose: ['#5e6e78', '#2f3336'], calmer: ['#3a3f42', '#3f6a58'], stub: ['#4a4d50', '#2c2e30'], judge: ['#a5a8aa', '#33363a'], flare: ['#a8482a', '#2c2e30'], wrench: ['#454b3c', '#2c2e30'], washer: ['#26282b', '#26282b'], organ: ['#40443a', '#2c2e30'], rocket: ['#4a5040', '#33363a'],
  spearhead: ['#33363a', '#33363a'], lifeline: ['#6b6f66', '#33363a'], sapper: ['#5a5746', '#35383a'], ghost: ['#5b5f48', '#6f6750'], bastion: ['#3a3e36', '#33363a'], knife: ['#5c6063', '#2c2e30'], talon: ['#5c6063', '#2c2e30'],
};
