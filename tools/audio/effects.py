"""Cuts and layers every sound effect of the game into one file with a table of contents.
Run: python effects.py <folder with downloads> <src/client/assets/sound>

The downloads folder holds clones of these CC0 collections:
  buddingmonkey/FreeFirearmsSFXLibrary   real weapons recorded outdoors, by Ben Jaszczak and others
  Robj1925/free-sfx-library              Kenney, rubberduck, Warfork and garsipal among others
  sgossner/VSCO-2-CE, sgossner/VCSL      drums and metal by Versilian Studios"""
import glob, json, os, sys
import numpy as np
from mix import *

SRC, OUT = sys.argv[1:3]
GUNS = f'{SRC}/FreeFirearmsSFXLibrary'; PACK = f'{SRC}/free-sfx-library/sounds/lavender-cc0-sounds'
HIT = f'{PACK}/kenney_impactsounds/Audio'; RPG = f'{PACK}/kenney_rpgaudio/Audio'; FORK = f'{PACK}/warfork-cc0/sounds'; BOOM = f'{PACK}/sci-fi-sounds/Audio'
DRUM = f'{SRC}/VSCO-2-CE'; RNG = np.random.default_rng(5)

def cut(x, at=0.0, secs=None, k=1.0, lo=None, hi=None, fall=0.05, dec=None):
    """A piece from `at`, played `k` times faster, between two frequencies."""
    x = x[int(at * SR):]; x = x[:int(secs * k * SR)] if secs else x
    x = band(pitch(x, k), lo, hi); x = x / (np.abs(x).max() + 1e-9)
    return fade(decay(x, dec) if dec else x, 0.0008, fall)

def starts(x, gap=1.6, floor=0.25):
    """Where the shots of a recording begin, a hair early."""
    e = np.abs(x); top = e.max() * floor; out, i = [], 0
    while True:
        j = np.argmax(e[i:] > top)
        if e[i + j] <= top: return out
        out.append(max(0, (i + j) / SR - 0.004)); i += j + int(gap * SR)
        if i >= len(e): return out

shots_of = {}
def gun(name, n=0):
    """One shot of a prepared recording: the sound from there on, and nothing of the next one."""
    if name not in shots_of:
        x = left(glob.glob(f'{GUNS}/Prepared SFX/*/{name}.wav')[0]); s = starts(x); shots_of[name] = [x[int(a * SR):int((b - 0.05) * SR)] for a, b in zip(s, s[1:] + [len(x) / SR])]
    s = shots_of[name]; return s[n % len(s)]
quiet = None
def hushed(n):
    """A pistol with a suppressor."""
    global quiet
    if quiet is None: x = left(glob.glob(f'{GUNS}/Master Tracks/Marvel*/J_2.wav')[0]); quiet = (x, starts(x))
    x, s = quiet; return x[int(s[n % len(s)] * SR):]
def part(name, n=0, **o):
    """Moving parts of a weapon, recorded close up. `n` picks one of the movements."""
    x = left(glob.glob(f'{GUNS}/Master Tracks/*/{name}.wav')[0]); s = starts(x, 0.5, 0.12); a = max(0, s[min(n, len(s) - 1)] - 0.002); return cut(x, a, o.pop('secs', 0.35), **o)
def kit(path, **o): return cut(read(path), o.pop('at', 0), **o)
def one(folder, name, n=0, **o): f = sorted(glob.glob(f'{folder}/{name}')); return kit(f[n % len(f)], **o)
def hiss(secs, lo, hi, dec=None): return cut(RNG.standard_normal(int(secs * SR)), 0, lo=lo, hi=hi, dec=dec)
def sine(f0, f1, secs, dec=None):
    n = int(secs * SR); f = f0 * (f1 / f0) ** (np.arange(n) / n); return cut(np.sin(2 * np.pi * np.cumsum(f) / SR), dec=dec)
def thump(f, secs=0.16): return sine(f, f * 0.45, secs, secs * 1.3)
def swell(x, up): n = int(up * SR); x[:n] *= np.linspace(0, 1, n) ** 1.5; return x

bank = {}
def add(name, db, *takes):
    """Files a sound under a name. Several takes are played in turn, so that nothing repeats exactly."""
    bank[name] = [level(x[max(0, np.argmax(np.abs(x) > 0.02 * np.abs(x).max()) - 20):], db) for x in takes]

# --- Shots, by weapon number ----------------------------------------------------
def shot(name, n, secs=1.0, k=1.0, body=0.0, f=95, dry=0.55, lo=45, mech=None, far=None, mix=0.35):
    """The crack from near by, a little of the same weapon from further away for the echo, a low push and the action."""
    x = cut(gun(name, n), 0, secs, k, lo=lo, fall=0.3, dec=dry * 3.2); p = [x]
    if far: p.append((cut(gun(far, n), 0, secs, k, lo=90, fall=0.3), mix, 0))
    if body: p.append((thump(f), body * 0.5, 0.001))
    if mech is not None: p.append((mech, 0.1, 0.045))
    return layers(*p)
slide = lambda k=1.0: part('A_15', k=k, lo=900, secs=0.2)
action = lambda k=1.0: part('C_13', k=k, lo=700, secs=0.2)
def soft(n, k, secs=0.55, body=0.5, f=120): return layers(cut(hushed(n), 0, secs, k, lo=80, hi=9000, fall=0.2, dec=0.7), (thump(f, 0.09), body * 0.6, 0), (hiss(0.09, 500, 5000, 0.09), 0.25, 0), (action(1.15), 0.22, 0.03), (cut(gun('X_31P', n), 0.02, 0.6, k, lo=150, hi=1600, fall=0.4), 0.1, 0.01))
def rotor(n): return layers(shot('G_31P', n, 0.7, 1.12, 0.35, 120, 0.3, far='G_20P', mix=0.2), (hiss(0.06, 2500, 9000, 0.06), 0.1, 0))
def air(secs, lo, hi, n): return swell(cut(read(f'{PACK}/100-cc0-sfx-2/sfx100v2_air_01.ogg'), 0.4 + n * 0.45, secs, lo=lo, hi=hi, fall=secs * 0.5), 0.015)
def pump(at): return (part('N_13', lo=300, secs=0.3), 0.26, at), (part('N_14', lo=300, secs=0.3), 0.3, at + 0.17)
SHOTS = [
    (-11, 2, lambda n: shot('X_39P', n, 0.9, 1.08, 0.3, 120, 0.4, mech=slide(1.1), far='X_31P', mix=0.22)),
    (-12, 3, lambda n: shot('P_30P', n, 0.7, 1.0, 0.35, 115, 0.3, mech=action(1.3), far='P_16P', mix=0.2)),
    (-10, 2, lambda n: shot('D_32P', n, 1.1, 1.0, 0.4, 100, 0.42, mech=action(1.1), far='D_24P')),
    (-8, 2, lambda n: layers(shot('O_21P', n, 1.5, 0.95, 0.6, 80, 0.6, far='O_17P'), *pump(0.34))),
    (-7.5, 2, lambda n: layers(shot('W_29P', n, 1.9, 0.95, 0.6, 75, 0.8, far='W_24P', mix=0.6), (part('W_8', lo=300), 0.17, 0.55), (part('W_11', lo=300), 0.2, 0.82))),
    (-10, 2, lambda n: layers(cut(gun('H_21P', n), 0, 0.5, 0.62, hi=900, fall=0.2, dec=0.5), (thump(150, 0.12), 0.9, 0), (one(HIT, 'impactPlate_medium_*', n, hi=5000), 0.22, 0.004), (part('N_9', lo=400), 0.18, 0.22))),
    (-8, 2, lambda n: layers(sine(74, 26, 0.7, 0.8), (one(BOOM, 'lowFrequency_explosion_00*', 1, secs=0.9), 0.8, 0), (hiss(0.35, 200, 2600, 0.25), 0.5, 0), (one(HIT, 'impactMetal_heavy_*', n), 0.35, 0))),
    (-12, 3, rotor),
    (-7, 2, lambda n: layers(shot('M_21P', n, 2.0, 0.78, 0.8, 62, 0.9, far='B_16P', mix=0.7), (part('W_7', lo=250, k=0.85), 0.2, 0.42))),
    (-11, 2, lambda n: shot('U_14P', n, 1.0, 1.14, 0.3, 115, 0.38, mech=action(1.2), far='U_19P', mix=0.25)),
    (-19, 4, lambda n: layers(air(0.2, 700, 11000, n), (hiss(0.2, 300, 1400, 0.25), 0.35, 0))),
    (-15, 3, lambda n: soft(n, 0.88)),
    (-8.5, 3, lambda n: shot('C_28P', n, 1.1, 0.8, 0.7, 78, 0.45, mech=action(0.8), far='C_31P')),
    (-8, 2, lambda n: layers(cut(gun('N_30P', n), 0, 0.8, 0.6, hi=1500, fall=0.4, dec=0.8), (swell(hiss(1.0, 250, 5200, 0.9), 0.03), 0.7, 0.01), (one(FORK, 'weapons/rocket_fire_strong.ogg', secs=0.9, hi=6000), 0.6, 0), (thump(90, 0.25), 0.8, 0))),
    (-12, 3, lambda n: shot('F_47P', n, 0.7, 1.12, 0.3, 130, 0.3, mech=slide(1.25), far='F_41P', mix=0.2)),
    (-20, 2, lambda n: layers(swell(hiss(0.24, 350, 2600, 0.35), 0.09), (swell(kit(f'{RPG}/knifeSlice2.ogg', k=0.7, lo=300, secs=0.3), 0.05), 0.25, 0.02))),
    (-9.5, 3, lambda n: shot('C_28P', n, 1.1, 1.0, 0.45, 95, 0.42, mech=action(), far='C_31P', mix=0.25)),
    (-12, 3, lambda n: shot('G_31P', n, 0.7, 1.0, 0.35, 120, 0.3, mech=action(1.25), far='G_20P', mix=0.2)),
    (-8.5, 2, lambda n: shot('H_21P', n, 1.2, 1.04, 0.55, 85, 0.45, mech=part('N_14', lo=500, secs=0.2, k=1.2), far='H_16P')),
    (-13, 3, lambda n: soft(n + 2, 0.68, 0.8, 0.8, 95)),
    (-9.5, 3, lambda n: shot('T_27P', n, 1.0, 0.92, 0.55, 88, 0.4, mech=action(0.9), far='T_17P', mix=0.25)),
    (-17, 2, lambda n: layers(cut(hushed(n + 4), 0, 0.35, 1.2, lo=300, fall=0.15, dec=0.4), (hiss(0.08, 1200, 7000, 0.09), 0.5, 0), (slide(1.3), 0.4, 0.03))),
    (-7.5, 2, lambda n: shot('K_22P', n, 1.4, 0.86, 0.8, 72, 0.6, far='K_17P', mix=0.5)),
    (-8, 2, lambda n: shot('V_27P', n, 1.5, 0.88, 0.6, 82, 0.65, far='L_17P', mix=0.5)),
    (-10, 2, lambda n: layers(cut(gun('K_22P', n), 0, 0.5, 0.75, hi=1800, fall=0.2, dec=0.4), (swell(hiss(0.8, 900, 7500, 0.7), 0.04), 0.55, 0.02), (thump(130, 0.12), 0.6, 0))),
]
for i, (db, n, make) in enumerate(SHOTS): add(f's{i}', db, *[make(j) for j in range(n)])
# The same from far away: little crack, much echo.
def distant(name, n, k, hi): return cut(gun(name, n), 0, 1.7, k, lo=70, hi=hi, fall=0.9)
add('f0', -13, *[distant('X_31P', n, 1, 2200) for n in range(2)], distant('G_20P', 0, 1, 2200))
add('f1', -12, *[distant('C_31P', n, 1, 1900) for n in range(2)], distant('D_24P', 0, 1, 1900))
add('f2', -11, *[distant('W_24P', n, 0.85, 1500) for n in range(2)])
add('f3', -11, distant('O_17P', 0, 0.95, 1500), distant('N_26P', 1, 0.95, 1500))

# --- Loading: magazine out, magazine in, action ----------------------------------
for fam, (off, on, act, db) in enumerate([
        ([part('A_3'), part('A_5', secs=0.45)], [part('A_2'), part('A_4')], [part('A_9'), part('A_10')], -18),
        ([part('C_11', secs=0.5)], [part('C_10', secs=0.45)], [layers(part('C_12', secs=0.3), (part('C_13'), 1, 0.17))], -17),
        ([part('W_5')], [part('W_4', secs=0.5)], [layers(part('W_9'), (part('W_12'), 1, 0.2))], -17),
        ([part('N_0', 0), part('N_0', 3)], [part('N_12')], [layers(part('N_13'), (part('N_14'), 1, 0.19))], -17),
        ([layers(part('N_11', k=0.8), (one(HIT, 'impactPlate_heavy_*', 1), 0.4, 0.05))], [layers(part('N_10', k=0.75), (one(HIT, 'impactPlate_heavy_*', 2), 0.5, 0.02))], [layers(part('C_0', k=0.8), (part('C_1', k=0.8), 1, 0.24))], -16)]):
    add(f'out{fam}', db, *off); add(f'in{fam}', db + 1, *on); add(f'act{fam}', db + 1, *act)
add('empty', -20, part('C_7', secs=0.2), part('W_13', secs=0.2))
add('ammo', -18, layers(kit(f'{RPG}/clothBelt.ogg'), (part('C_15', 0), 0.9, 0.12), (part('C_10'), 1, 0.38)))
add('shell', -27, *[layers(one(HIT, 'impactMetal_light_*', n, k=2.1, lo=2500, secs=0.13), (one(HIT, 'impactMetal_light_*', n + 1, k=2.3, lo=2500, secs=0.1), 0.45, 0.09 + n * 0.012), (one(HIT, 'impactMetal_light_*', n + 2, k=2.4, lo=2500, secs=0.08), 0.25, 0.16)) for n in range(4)])

# --- Hits ------------------------------------------------------------------------
# A dull blow for a body, a crack with a ring for a helmet, a plate for armour.
flesh = lambda n, k=1.0: one(HIT, 'impactPunch_medium_*', n, k=k)
add('hit', -16, *[layers(flesh(n, 1.25), (hiss(0.03, 1500, 6000, 0.04), 0.35, 0)) for n in range(4)])
add('head', -13, *[layers(flesh(n), (one(HIT, 'impactMetal_medium_*', n, k=1.35, secs=0.3), 0.8, 0.002), (kit(f'{FORK}/weapons/ric2.ogg', at=0.03, k=1.15, secs=0.25), 0.3, 0.01)) for n in range(3)])
add('armor', -16, *[layers(one(HIT, 'impactPlate_medium_*', n, k=1.3, secs=0.25), (flesh(n), 0.6, 0)) for n in range(3)])
add('metal', -17, *[layers(one(HIT, 'impactPlate_light_*', n, k=1.2, secs=0.3), (kit(f'{FORK}/weapons/ric{1 + n % 2}.ogg', at=0.02, secs=0.3), 0.35, 0)) for n in range(4)])
add('guard', -17, *[layers(one(HIT, 'impactPlate_heavy_*', n, k=0.9, secs=0.4), (one(HIT, 'impactSoft_heavy_*', n), 0.6, 0)) for n in range(3)])
add('hurt', -14, *[layers(one(HIT, 'impactPunch_heavy_*', n, secs=0.35), (hiss(0.05, 700, 4000, 0.06), 0.25, 0)) for n in range(4)])
add('kill', -13, layers(one(HIT, 'impactPunch_heavy_*', 1), (one(HIT, 'impactMetal_medium_*', 2, k=0.9), 0.55, 0.01), (kit(f'{DRUM}/Percussion/Anvil_Hit1_v2_Sum.wav', k=0.8, secs=0.55, dec=0.5), 0.3, 0.03)))
add('lucky', -13, layers(flesh(2), (kit(f'{DRUM}/Percussion/Anvil_Hit1_v3_Sum.wav', k=1.2, secs=0.7, dec=0.7), 0.6, 0), (one(HIT, 'impactMetal_medium_*', 0, k=1.5), 0.6, 0)))
add('ko', -15, *[layers((kit(f'{RPG}/cloth{1 + n}.ogg'), 0.4, 0), (kit(f'{RPG}/dropLeather.ogg'), 0.6, 0.1), (one(HIT, 'impactSoft_heavy_*', n), 1, 0.2), (kit(f'{RPG}/clothBelt{"2" if n else ""}.ogg', secs=0.5), 0.35, 0.18)) for n in range(2)])
add('bonk', -16, *[one(HIT, 'impactWood_medium_*', n) for n in range(2)])

# --- Blasts ----------------------------------------------------------------------
def debris(n, secs=1.4):
    f = sorted(glob.glob(f'{PACK}/75-cc0-breaking-falling-hit-sfx/bfh1_rock_*.ogg')); return layers(*[(kit(f[(n * 5 + i * 3) % len(f)], k=0.8 + RNG.random() * 0.4), 0.9 * 0.75 ** i, 0.02 + secs * (i / 7) ** 1.3 + RNG.random() * 0.05) for i in range(7)])
def blast(n, k=0.38, secs=2.2):
    """A slowed rifle shot has the crack and the rolling echo of a real charge."""
    return layers(cut(gun(['W_29P', 'M_21P', 'O_21P'][n % 3], n), 0, secs, k, lo=28, fall=secs * 0.5), (cut(gun('N_30P', n), 0, 0.9, 0.7, lo=60, fall=0.4, dec=0.9), 0.75, 0), (kit(f'{FORK}/weapons/rocket_strong_explosion.ogg', secs=1.6, k=0.85, fall=0.6), 0.6, 0), (sine(70, 24, 0.9, 1.0), 0.8, 0.004), (debris(n), 0.3, 0.25))
add('boom', -7.5, *[blast(n) for n in range(3)])
add('finale', -6, layers(blast(0, 0.26, 3.4), (blast(1, 0.4), 0.6, 0.38), (blast(2, 0.33, 2.8), 0.6, 0.85), (kit(f'{PACK}/100-cc0-sfx-2/sfx100v2_thunder_01.ogg', at=3.5, secs=1.7, fall=1), 0.5, 1.2)))
add('flour', -14, layers(part('W_13', secs=0.2), (thump(140, 0.1), 0.5, 0.02), (swell(hiss(1.8, 350, 5200, 2.2), 0.1), 0.75, 0.03)))
add('glitter', -7, layers(cut(gun('D_32P', 0), 0, 1.0, 1.25, lo=150, fall=0.5), (cut(gun('X_39P', 1), 0, 0.6, 1.3), 0.7, 0.002), (sine(3400, 3380, 1.5, 1.7), 0.09, 0.03)))
fire = kit(f'{SRC}/free-sfx-library/sounds/redeclipse-ambience/fire_loop.ogg', secs=2.6, fall=1.2)
add('burn', -13, layers(one(f'{PACK}/75-cc0-breaking-falling-hit-sfx', 'bfh1_glass_breaking_*', 1), (swell(hiss(0.9, 120, 1600, 0.9), 0.12), 0.7, 0.05), (fire, 0.8, 0.1)))
wood = f'{PACK}/75-cc0-breaking-falling-hit-sfx'
add('smash', -11, *[layers(one(wood, 'bfh1_wood_breaking_*', n), (one(HIT, 'impactPlank_medium_*', n, k=0.8), 0.8, 0), (one(wood, 'bfh1_wood_falling_*', n), 0.6, 0.22), (one(wood, 'bfh1_wood_breaking_*', n + 2, k=0.8), 0.5, 0.05)) for n in range(2)])
add('scrap', -10, layers(blast(1, 0.6, 1.1), (one(wood, 'bfh1_metal_falling_*', 2), 0.7, 0.18), (one(wood, 'bfh1_metal_falling_*', 4), 0.5, 0.45)))
add('toss', -21, *[layers(swell(hiss(0.2, 300, 1800, 0.35), 0.07), (kit(f'{RPG}/cloth{n + 1}.ogg', secs=0.35), 0.5, 0), (part('C_6', secs=0.15), 0.25, 0)) for n in range(2)])
add('sentry', -12, *[shot('G_31P', n, 0.6, 1.22, 0.2, 140, 0.25, mech=action(1.4)) for n in range(3)])

# --- Movement --------------------------------------------------------------------
gear = lambda n: (one(RPG, 'handleSmallLeather*', n), 0.1, 0.01)
boots = {'': lambda n: layers((kit(f'{RPG}/footstep0{n}.ogg', secs=0.22), 1, 0), (one(HIT, 'footstep_concrete_*', n), 0.6, 0), gear(n)),
         'sand': lambda n: layers((one(HIT, 'footstep_grass_*', n, secs=0.28), 1, 0), (kit(f'{RPG}/footstep0{n}.ogg', secs=0.2, hi=2500), 0.4, 0), (hiss(0.13, 900, 6000, 0.14), 0.09, 0.015), gear(n)),
         'snow': lambda n: layers((one(HIT, 'footstep_snow_*', n), 1, 0), (kit(f'{RPG}/footstep0{n}.ogg', secs=0.2, hi=1800), 0.3, 0), gear(n))}
for ground, make in boots.items(): add(f'step{ground}', -20, *[make(n) for n in range(5)])
add('jump', -23, layers(kit(f'{RPG}/cloth1.ogg', secs=0.4), (kit(f'{RPG}/footstep04.ogg'), 0.8, 0), gear(1)))
add('slide', -17, layers(swell(hiss(0.55, 250, 2600, 0.8), 0.05), (kit(f'{RPG}/clothBelt2.ogg'), 0.35, 0), (one(HIT, 'impactSoft_medium_*', 0), 0.6, 0)))
add('dash', -14, layers(swell(hiss(0.34, 200, 3200, 0.45), 0.06), (kit(f'{RPG}/cloth1.ogg', k=1.2), 0.5, 0), (one(HIT, 'impactSoft_heavy_*', 1), 0.7, 0)))
add('spring', -14, layers(one(HIT, 'impactMetal_heavy_*', 1), (kit(f'{PACK}/100-CC0-wood-metal-SFX/metal_spring_02.ogg'), 0.7, 0), (swell(hiss(0.45, 250, 2400, 0.6), 0.1), 0.6, 0.02)))

# --- Equipment -------------------------------------------------------------------
glock = lambda n: f'{sorted(glob.glob(f"{DRUM}/Percussion/Glock/*.wav"))[n]}'
beep = lambda f, secs=0.07: fade(np.sign(np.sin(2 * np.pi * f * np.arange(int(secs * SR)) / SR)) * 0.25 + np.sin(2 * np.pi * f * np.arange(int(secs * SR)) / SR), 0.003, 0.01)
add('heal', -17, layers(kit(f'{RPG}/clothBelt.ogg'), (kit(f'{RPG}/bookFlip3.ogg', k=0.8), 0.6, 0.1), (part('C_3', secs=0.2), 0.5, 0.28), (swell(hiss(0.8, 1400, 7000, 0.9), 0.2), 0.3, 0.3)))
add('deploy', -13, layers(one(HIT, 'impactMetal_heavy_*', 0), (part('N_5'), 0.7, 0.14), (part('N_9'), 0.8, 0.3), (part('C_1'), 0.7, 0.44), (beep(1320), 0.14, 0.62)))
add('scan', -16, layers(sine(1450, 1380, 0.9, 1.1), (sine(1450, 1380, 0.8, 0.9), 0.35, 0.3), (thump(90, 0.3), 0.6, 0)))
add('shield', -13, layers(one(HIT, 'impactPlate_heavy_*', 3, k=0.7), (one(HIT, 'impactMetal_heavy_*', 2, k=0.8), 0.7, 0.09), (part('N_9', k=0.8), 0.5, 0.2), (swell(sine(70, 110, 0.5), 0.2), 0.3, 0.05)))
add('plant', -17, layers(part('C_10'), (beep(990), 0.35, 0.22), (beep(990), 0.35, 0.36), (beep(1320, 0.16), 0.4, 0.5)))
add('live', -20, layers((hiss(0.05, 900, 3800, 0.08), 0.8, 0), (beep(1050, 0.09), 0.5, 0.05), (hiss(0.13, 900, 3800, 0.18), 0.6, 0.15)))
add('crate', -16, layers(kit(f'{PACK}/100-CC0-SFX/wooded_box_open.ogg'), (part('A_0', 1), 0.5, 0.15), (one(HIT, 'impactWood_medium_*', 1), 0.7, 0), (part('C_10'), 0.6, 0.3)))
add('dud', -18, layers(kit(f'{PACK}/100-CC0-SFX/wooded_box_open.ogg'), (one(HIT, 'impactWood_heavy_*', 1), 0.7, 0.25)))

# --- Menus -----------------------------------------------------------------------
add('click', -25, *[part(f, secs=0.12, lo=300) for f in ('C_3', 'C_6')])
add('spin', -27, *[part('C_8', secs=0.09, k=1.3), part('C_9', secs=0.09, k=1.3)])
add('reel', -25, *[part('A_12', secs=0.09, k=1.3, lo=500), part('C_4', 1, secs=0.09, k=1.2)])
add('tick', -18, *[layers(kit(f'{DRUM}/Percussion/Claves1_Hit_v2_rr{n}_Sum.wav', k=0.7, secs=0.16), (one(HIT, 'impactSoft_medium_*', n), 0.7, 0)) for n in (1, 2)])
add('coin', -23, one(HIT, 'impactMetal_light_*', 3, k=1.3), kit(f'{PACK}/80-CC0-RPG-SFX/item_coins_01.ogg', at=0.1, secs=0.3))
timp = lambda n, v=3: f'{DRUM}/Percussion/Timpani/Timpani{n}_Hit_v{v}_rr1_Sum.wav'
add('win', -13, layers(kit(timp(1), secs=1.6, fall=0.8), (kit(glob.glob(f'{DRUM}/Percussion/cymbal-crash1_mf_rr1.wav')[0], secs=1.8, fall=1), 0.4, 0), (kit(glock(0), secs=1.2), 0.25, 0.02), (kit(f'{DRUM}/Percussion/Anvil_Hit1_v2_Sum.wav', secs=0.9), 0.25, 0)))
add('lose', -16, layers(kit(timp(1, 1), k=0.8, secs=1.4, fall=0.8), (kit(f'{DRUM}/Percussion/gongHit_p.wav', secs=1.6, fall=1), 0.4, 0)))

# --- One file --------------------------------------------------------------------
# It opens with a click. Decoders add a different bit of silence in front, and the click tells how much.
GAP, LEAD = 0.05, 0.25; at = LEAD; index, out = {}, [np.zeros(int(LEAD * SR))]; out[0][int(0.05 * SR):int(0.05 * SR) + 40] = 0.9
for name, takes in bank.items():
    index[name] = []
    for x in takes:
        assert np.isfinite(x).all() and np.abs(x).max() <= 0.97, name
        # Whatever has become too quiet to hear only takes up room.
        e = np.abs(x); end = len(x) - np.argmax(e[::-1] > 0.0012); x = fade(x[:end], 0, min(0.04, end / SR / 3)); n = len(x) + int(GAP * SR)
        index[name].append([round(at, 4), round(len(x) / SR, 4)]); out.append(np.concatenate([x, np.zeros(n - len(x))])); at += n / SR
os.makedirs(OUT, exist_ok=True); write(f'{OUT}/effects.mp3', np.concatenate(out), '96k')
json.dump(index, open(f'{OUT}/effects.json', 'w'), separators=(',', ':')); print(f'{len(bank)} sounds, {sum(map(len, bank.values()))} takes, {at:.0f} s')
