"""Recordings and the ways to cut them, shared by effects.py and the sounds of the Unity game in unity/tools/sounds.py. The first argument of either is the folder with the downloads."""
import glob, json, os, sys
import numpy as np
from mix import *

SRC = sys.argv[1]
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
