"""Sounds that only the Unity game has, cut from the same CC0 collections as those of the browser game. They go beside what pack.py has taken over from there.
Run: python sounds.py <folder with downloads, see tools/audio/effects.py> [<name> ...]"""
import json, sys, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/audio'))
from parts import *  # noqa: E402

BAKED, RATE = ROOT / 'unity/Assets/Resources/Baked', 32000
made = {}
def new(name, db, n, make): made[name] = (db, n, make)
def fork(name, **o): return kit(f'{FORK}/weapons/{name}.ogg', **o)
def misc(name, **o): return kit(f'{PACK}/100-cc0-sfx-2/sfx100v2_{name}.ogg', **o)
WOOD = f'{PACK}/75-cc0-breaking-falling-hit-sfx'

# --- Shots. Every family has a voice: submachine guns rattle light and dry, machine guns push and clank, launchers thump and hiss ---
new('s1', -12.5, 4, lambda n: shot('P_30P', n, 0.5, 1.16, 0.18, 150, 0.2, lo=110, mech=action(1.6), far='P_16P', mix=0.12))
new('s17', -13, 4, lambda n: layers(shot('G_31P', n, 0.5, 0.92, 0.25, 130, 0.22, lo=90, mech=slide(1.4), far='G_20P', mix=0.12), (part('C_6', secs=0.1, k=1.3), 0.2, 0.05)))
new('s14', -12, 4, lambda n: shot('X_39P', n, 0.42, 1.3, 0.15, 170, 0.18, lo=120, mech=slide(1.5), far='X_31P', mix=0.12))
new('s12', -7.5, 4, lambda n: layers(shot('M_21P', n, 1.3, 0.9, 1.0, 58, 0.42, far='C_31P', mix=0.35), (part('C_1', k=0.8, secs=0.18), 0.3, 0.06), (one(HIT, 'impactMetal_medium_*', n, k=0.8, secs=0.16), 0.16, 0.05)))
new('s20', -8.5, 4, lambda n: layers(shot('T_27P', n, 1.2, 0.8, 0.85, 66, 0.42, far='T_17P', mix=0.35), (part('C_13', k=0.8, secs=0.18), 0.3, 0.05), (one(HIT, 'impactMetal_light_*', n, k=1.1, secs=0.12), 0.14, 0.06)))
new('s7', -11, 4, lambda n: layers(shot('F_47P', n, 0.55, 0.86, 0.5, 90, 0.2, far='F_41P', mix=0.2), (hiss(0.07, 1800, 7000, 0.07), 0.18, 0.03)))
new('s2', -9.5, 3, lambda n: shot('D_32P', n, 1.2, 0.95, 0.5, 88, 0.42, mech=action(1.1), far='D_24P', mix=0.4))
new('s4', -6.5, 3, lambda n: layers(shot('W_29P', n, 2.2, 0.84, 0.85, 60, 0.95, far='W_24P', mix=0.8), (part('W_8', lo=300), 0.17, 0.6), (part('W_11', lo=300), 0.22, 0.9)))
new('s3', -7, 3, lambda n: layers(shot('O_21P', n, 1.6, 0.86, 0.9, 66, 0.6, far='O_17P', mix=0.45), *pump(0.36)))
new('swhisper', -18, 3, lambda n: layers(cut(hushed(n + 2), 0, 0.3, 1.35, lo=350, fall=0.12, dec=0.3), (slide(1.4), 0.55, 0.035)))
new('sjavelin', -8, 2, lambda n: layers((thump(120, 0.16), 1, 0), (one(HIT, 'impactMetal_heavy_*', n, k=0.8, secs=0.3), 0.4, 0), (swell(hiss(1.7, 180, 4200, 1.8), 0.22), 0.9, 0.16), (fork('rocket_fire_strong', k=0.7, secs=1.4, hi=5000), 0.8, 0.14)))
new('scannon', -5, 3, lambda n: layers(cut(gun(['W_29P', 'M_21P', 'O_21P'][n], n), 0, 2.4, 0.42, lo=28, fall=1.3), (sine(62, 21, 1.0, 1.1), 1, 0), (cut(gun('N_30P', n), 0, 0.7, 0.6, fall=0.3, dec=0.7), 0.7, 0), (one(HIT, 'impactPlate_heavy_*', n, k=0.55, secs=0.6), 0.3, 0.5)))
new('sautocannon', -7, 3, lambda n: layers(cut(gun('W_29P', n), 0, 0.9, 0.62, lo=38, fall=0.4, dec=1.1), (thump(70, 0.2), 0.9, 0), (one(HIT, 'impactPlate_medium_*', n, k=0.75, secs=0.25), 0.4, 0.05)))
new('schin', -9, 3, lambda n: layers(cut(gun('T_27P', n), 0, 0.6, 0.66, lo=45, fall=0.3, dec=0.7), (thump(82, 0.14), 0.7, 0), (one(HIT, 'impactMetal_medium_*', n, k=1.2, secs=0.14), 0.25, 0.03)))
new('smounted', -8, 4, lambda n: layers(shot('M_21P', n + 1, 0.9, 1.02, 0.8, 70, 0.34, far='D_24P', mix=0.3), (part('C_1', k=0.95, secs=0.16), 0.28, 0.05)))
new('spods', -10, 3, lambda n: layers((swell(hiss(0.9, 300, 6000, 0.8), 0.02), 1, 0), (fork('rocket_fire_strong', k=1.15 + n * 0.06, secs=0.8), 0.8, 0), (thump(110, 0.12), 0.5, 0)))
new('ssalvo', -7, 3, lambda n: layers((swell(hiss(2.2, 90, 3600, 2.3), 0.06), 1, 0), (fork('rocket_fire_strong', k=0.6 + n * 0.05, secs=1.8), 0.9, 0), (sine(60, 30, 0.8, 0.9), 0.7, 0), (misc('thunder_01', at=3.5, secs=1.5, fall=0.9), 0.3, 0.1)))
new('sflak', -8, 2, lambda n: layers((swell(hiss(1.6, 400, 7000, 1.5), 0.03), 1, 0), (fork('rocket_fire_strong', k=0.95 + n * 0.08, secs=1.2), 0.8, 0), (sine(900, 300, 0.7, 0.7), 0.12, 0.05)))

# --- Taking a weapon out, by family, and lifting it to the eye ---
cloth = lambda n, k=1.0: kit(f'{RPG}/cloth{1 + n % 4}.ogg', k=k, secs=0.35)
new('up_pistol', -21, 2, lambda n: layers((cloth(n, 1.3), 0.5, 0), (part('A_9', secs=0.2, k=1.1), 1, 0.08)))
new('up_smg', -20, 2, lambda n: layers((cloth(n, 1.15), 0.5, 0), (part('C_12', secs=0.2, k=1.25), 1, 0.08)))
new('up_rifle', -19, 2, lambda n: layers((cloth(n), 0.6, 0), (part('C_12', secs=0.3), 0.9, 0.12), (part('C_13', secs=0.2), 0.6, 0.26)))
new('up_sniper', -19, 2, lambda n: layers((cloth(n, 0.9), 0.7, 0), (part('W_9', secs=0.3), 0.8, 0.25), (part('W_12', secs=0.3), 0.8, 0.5)))
new('up_shotgun', -18, 2, lambda n: layers((cloth(n, 0.95), 0.6, 0), (part('N_13', secs=0.3), 0.8, 0.12), (part('N_14', secs=0.3), 0.9, 0.28)))
new('up_lmg', -16, 2, lambda n: layers((cloth(n, 0.75), 0.8, 0), (one(HIT, 'impactPlate_medium_*', n, k=0.7, secs=0.3), 0.6, 0.12), (part('C_0', k=0.75), 0.9, 0.4), (part('C_1', k=0.75), 1, 0.68)))
new('up_launcher', -16, 2, lambda n: layers((cloth(n, 0.75), 0.8, 0), (one(HIT, 'impactPlate_heavy_*', n, k=0.8, secs=0.35), 0.6, 0.2), (part('N_9', k=0.75), 0.6, 0.5)))
new('up_melee', -21, 2, lambda n: layers((swell(hiss(0.2, 900, 5000, 0.25), 0.08), 0.5, 0), (kit(f'{RPG}/drawKnife{1 + n}.ogg', secs=0.4), 0.8, 0)))
new('aim', -28, 3, lambda n: layers((cloth(n, 1.4), 0.7, 0), (part('C_6', secs=0.1, k=1.2), 0.3, 0.07)))

# --- What the player feels ---
new('hurt', -12, 5, lambda n: layers(one(HIT, 'impactPunch_heavy_*', n, secs=0.35, k=0.85), (hiss(0.06, 600, 4500, 0.06), 0.5, 0), (thump(95, 0.18), 0.8, 0)))
new('body', -15, 4, lambda n: layers(cut(RNG.standard_normal(int(0.12 * SR)), 0, lo=250, hi=1500, dec=0.1), (fork(f'blade_hitflsh{1 + n % 3}', secs=0.3, k=0.9, hi=3000), 0.8, 0), (cloth(n), 0.4, 0.03)))
new('heart', -15, 1, lambda n: layers(sine(62, 38, 0.16, 0.2), (sine(54, 34, 0.18, 0.22), 0.75, 0.2)))
def zip_(n):
    """A bullet that passes: a crack, then a falling hiss."""
    f0, f1 = 5200 - n * 420, 1500 + n * 90; m = int(0.2 * SR); x = RNG.standard_normal(m); t = np.arange(m) / m
    tone = np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** t) / SR); y = band(x, 1200, 9000) * 0.5 + tone * band(x, None, 400) * 6
    return layers(swell(cut(y, dec=0.22), 0.012), (hiss(0.02, 2500, 12000, 0.02), 0.9, 0.006))
new('whiz', -17, 5, zip_)
new('ric', -20, 4, lambda n: fork(f'ric{1 + n % 2}', k=[1, 1.12, 0.86, 1.25][n], secs=0.6, fall=0.25))

# --- Where bullets end ---
new('onstone', -20, 5, lambda n: layers((hiss(0.05, 900, 9000, 0.05), 1, 0), (kit(sorted(glob.glob(f'{WOOD}/bfh1_rock_*.ogg'))[n], k=1.5, secs=0.3), 0.6, 0.01)))
new('onsoil', -22, 4, lambda n: layers((one(HIT, 'impactSoft_medium_*', n, k=1.2, secs=0.2), 1, 0), (hiss(0.14, 500, 4200, 0.13), 0.4, 0.01)))
new('onwood', -19, 4, lambda n: layers((one(HIT, 'impactWood_medium_*', n, k=1.25, secs=0.2), 1, 0), (hiss(0.03, 1500, 8000, 0.03), 0.5, 0)))

new('glass', -13, 4, lambda n: layers((one(WOOD, 'bfh1_glass_breaking_*', n, secs=0.9, fall=0.3), 1, 0), (hiss(0.05, 3000, 12000, 0.05), 0.4, 0)))
new('crumble', -12, 3, lambda n: layers((kit(sorted(glob.glob(f'{WOOD}/bfh1_rock_*.ogg'))[n], k=0.7, secs=0.9, fall=0.3), 1, 0), (kit(sorted(glob.glob(f'{WOOD}/bfh1_rock_*.ogg'))[n + 2], k=0.9, secs=0.8, fall=0.3), 0.7, 0.16), (hiss(0.5, 150, 1800, 0.4), 0.5, 0), (thump(75, 0.2), 0.6, 0)))

# --- Grenades, landing, vehicles ---
new('pin', -20, 2, lambda n: layers((part('C_6', secs=0.12, k=1.4), 0.7, 0), (one(HIT, 'impactMetal_light_*', n, k=2, lo=2000, secs=0.2), 0.6, 0.09), (cloth(n), 0.3, 0)))
new('bounce', -19, 3, lambda n: layers((one(HIT, 'impactMetal_light_*', n, k=1.1, secs=0.2), 0.8, 0), (one(HIT, 'impactSoft_medium_*', n, secs=0.15), 0.7, 0)))
new('land', -20, 3, lambda n: layers((one(HIT, 'impactSoft_heavy_*', n, k=1.1, secs=0.25), 0.9, 0), (kit(f'{RPG}/footstep0{n + 1}.ogg', secs=0.2), 0.8, 0), (cloth(n), 0.4, 0.03)))
new('duck', -27, 3, lambda n: cloth(n, 0.9))
new('stomp', -9, 3, lambda n: layers((thump(46, 0.3), 1, 0), (one(HIT, 'impactPlate_heavy_*', n, k=0.42, secs=0.7), 0.6, 0.01), (one(HIT, 'impactMetal_heavy_*', n, k=0.55, secs=0.4), 0.3, 0.03), (hiss(0.35, 200, 1400, 0.3), 0.12, 0.05)))
new('boom', -7.5, 4, lambda n: layers(cut(gun(['W_29P', 'M_21P', 'O_21P', 'K_22P'][n], n), 0, 2.3, [0.38, 0.42, 0.34, 0.46][n], lo=28, fall=1.2), (cut(gun('N_30P', n), 0, 0.9, 0.62 + n * 0.05, lo=60, fall=0.4, dec=0.9), 0.75, 0), (fork(['rocket_strong_explosion', 'gren_strong_explosion1', 'gren_strong_explosion2', 'rocket_strong_explosion'][n], secs=1.6, k=0.85, fall=0.6), 0.6, 0), (sine(70 - n * 5, 23, 0.9, 1.0), 0.8, 0.004)))

# --- The world around. Loops run over themselves at the end, so that nobody hears where they begin ---
def loop(x, secs, over=1.5):
    m, o = int(secs * SR), int(over * SR); x = np.resize(x, m + o) if len(x) < m + o else x[:m + o]; w = np.sin(np.linspace(0, np.pi / 2, o)); y = x[:m].copy(); y[:o] = y[:o] * w + x[m:] * w[::-1]; return y
AIR = f'{SRC}/free-sfx-library/sounds/redeclipse-ambience'
def wind(lo, hi, slow, seed):
    r = np.random.default_rng(seed); m = int(20 * SR); x = band(r.standard_normal(m), lo, hi); t = np.arange(m) / SR; return x * (0.55 + 0.3 * np.sin(t * slow) + 0.15 * np.sin(t * slow * 2.7 + 1))
new('air_wind', -27, 1, lambda n: loop(wind(120, 900, 0.7, 1), 16))
new('air_snow', -25, 1, lambda n: loop(layers(wind(180, 1500, 0.9, 2), (wind(700, 2600, 1.4, 3), 0.25, 0)), 16))
new('air_sea', -26, 1, lambda n: loop(layers(wind(90, 1300, 1.25, 4), (wind(500, 4200, 1.25, 5), 0.3, 0.4)), 16))
new('air_town', -29, 1, lambda n: loop(layers(wind(100, 700, 0.6, 6), (cut(read(f'{AIR}/city_15.ogg'), 0, 18, hi=2500), 0.5, 0)), 16))
new('war', -21, 3, lambda n: cut(read(f'{AIR}/war_distant.ogg'), 2 + n * 9, 6, hi=1400, fall=2.5))
new('fly', -20, 1, lambda n: loop(layers(cut(np.random.default_rng(7).standard_normal(3 * SR), lo=250, hi=3800), (cut(np.random.default_rng(8).standard_normal(3 * SR), lo=40, hi=160), 1.4, 0)), 2, 0.5))

def flyby(secs, peak, lo, hi, drop, seed):
    """Something that comes, passes over and goes: loudest at `peak`, and lower once it has passed."""
    r = np.random.default_rng(seed); m = int(secs * SR); t = np.arange(m) / SR; x = r.standard_normal(m)
    k = 1 / (1 + np.exp(-(t - peak) * 5)); near = 1 / (1 + ((t - peak) / np.where(t < peak, 0.62, 0.95)) ** 2)
    return (band(x, lo, hi) * (1 - k) + band(x, lo * drop, hi * drop) * k) * near, near, t, k
def jet(n):
    x, near, t, k = flyby(6, 3, 420, 6500, 0.4, 21); low = flyby(6, 3.2, 40, 320, 0.7, 22)[0]
    tone = np.sin(2 * np.pi * np.cumsum(2300 - 1100 * k) / SR) * near ** 1.6
    return fade(x / np.abs(x).max() + low / np.abs(low).max() * 1.1 + tone * 0.07, 0.3, 1.2)
def cargo(n):
    x, near, t, k = flyby(8, 3.2, 90, 900, 0.8, 23); near = 1 / (1 + ((t - 3.2) / 1.7) ** 2)
    hum = sum(np.sin(2 * np.pi * np.cumsum((74 - 9 * k) * h * d) / SR) / h for h in (1, 2, 3, 4) for d in (1, 1.013)) * (0.8 + 0.2 * np.sin(2 * np.pi * 17 * t))
    return fade(hum * near * 0.3 + x / np.abs(x).max() * 0.5, 0.5, 1.8)
new('jet', -8, 1, jet)
new('cargo', -12, 1, cargo)
for name, k in (('knife', 1.25), ('spade', 0.85)):
    new(name, -17, 3, lambda n, k=k: layers((swell(hiss(0.22 / k, 700 * k, 5200 * k, 0.2), 0.07), 1, 0), (swell(hiss(0.16, 250, 900, 0.14), 0.05), 0.5, 0.02), (cloth(n, 1.2 * k), 0.35, 0)))

table = json.loads((BAKED / 'sounds.json').read_text()); only = sys.argv[2:]
for name, (db, n, make) in made.items():
    if only and name not in only: continue
    for k in range(n):
        x = make(k)
        if not name.startswith(('air_', 'fly')): x = x[max(0, np.argmax(np.abs(x) > 0.02 * np.abs(x).max()) - 20):]
        x = level(x, db); assert np.isfinite(x).all(), name
        y = resample_poly(x, 320, 441)
        with wave.open(str(BAKED / f'sound/{name}_{k}.wav'), 'wb') as w:
            w.setnchannels(1), w.setsampwidth(2), w.setframerate(RATE), w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    table[name] = n
(BAKED / 'sounds.json').write_text(json.dumps(table)); print(len(made), 'sounds of our own')
