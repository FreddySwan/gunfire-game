"""Plays the music of the game with recorded orchestra samples and writes it as loops.
Run: python music.py <folder with downloads> <src/client/assets/sound> [names of pieces]

The notes are original. The instruments come from two CC0 collections by Versilian Studios, cloned into the
downloads folder: sgossner/VSCO-2-CE and sgossner/VCSL.

Pitches are MIDI numbers, a bar has 16 steps. The match theme has three layers of the same length that the game
mixes by how tense the round is."""
import glob, json, os, re, sys
from multiprocessing import Pool
import numpy as np
from scipy.signal import fftconvolve
from mix import *

SRC, OUT = sys.argv[1:3]
VS, VC = f'{SRC}/VSCO-2-CE', f'{SRC}/VCSL'
NAMES = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
TAIL = 3.0

# --- Instruments -------------------------------------------------------------------
# Folder, seat from left to right, how far back, players, loudness, darkest and brightest.
BOWED = {
    'cello.s': ('Strings/Cello Section/spic', 0.35, 0.3, 1, 1.0, 14000), 'cello.l': ('Strings/Cello Section/susvib', 0.35, 0.4, 1, 0.9, 9000), 'cello.t': ('Strings/Cello Section/trem', 0.35, 0.4, 1, 0.9, 9000),
    'viola.s': ('Strings/Viola Section/spic', 0.12, 0.3, 1, 0.9, 14000), 'violin.s': ('Strings/Violin Section/Spic', -0.4, 0.3, 1, 0.8, 14000), 'violin.l': ('Strings/Violin Section/susVib', -0.4, 0.45, 1, 0.75, 9000), 'violin.t': ('Strings/Violin Section/Trem', -0.4, 0.45, 1, 0.7, 9000),
    'bass.s': ('Strings/Solo Contrabass/Spic', 0.5, 0.25, 3, 1.0, 9000), 'bass.l': ('Strings/Solo Contrabass/SusVib', 0.5, 0.3, 3, 0.9, 5000),
    'horn.s': ('Brass/F Horn/stac', -0.25, 0.55, 3, 0.9, 9000), 'horn.l': ('Brass/F Horn/sus', -0.25, 0.6, 3, 0.9, 8000), 'bone.s': ('Brass/Tenor Trombone/stac', 0.25, 0.5, 3, 0.9, 10000), 'bone.l': ('Brass/Tenor Trombone/sus', 0.25, 0.55, 3, 0.8, 8000),
    'tuba.s': ('Brass/Tuba/stac', 0.3, 0.45, 2, 1.0, 6000), 'trumpet.s': ('Brass/Trumpet/stac', 0.05, 0.6, 2, 0.6, 11000), 'trumpet.l': ('Brass/Trumpet/sus', 0.05, 0.65, 2, 0.55, 9000),
}
P1, GIANT = f'{VS}/VSCO 1 Percussion', f'{VS}/VSCO 1 Percussion/drums/other/ethnic/giant'
CV = f'{VC}/Idiophones/Struck Idiophones'; MV = f'{VC}/Membranophones/Struck Membranophones'
# Files from soft to loud, seat, how far back, loudness, speed, lowest and highest frequency, seconds.
DRUMS = {
    'giant': ([f'{GIANT}/mallet/*_pp_*', f'{GIANT}/mallet/*_mf_*', f'{GIANT}/mallet/*_f_*', f'{GIANT}/mallet/*_ff_*'], 0, 0.5, 1.0, 0.86, 28, 9000, 3),
    'sticks': ([f'{GIANT}/sticks/*_p_*', f'{GIANT}/sticks/*_mf_*', f'{GIANT}/sticks/*_f_*', f'{GIANT}/sticks/*_fff_*'], -0.35, 0.35, 1.25, 1.05, 90, 13000, 1.6),
    'low': ([f'{MV}/Bass Drum 2/bassdrum_hit_mp*', f'{MV}/Bass Drum 2/bassdrum_hit_mf*', f'{MV}/Bass Drum 2/bassdrum_hit_f.wav', f'{MV}/Bass Drum 2/bassdrum_hit_ff.wav'], 0.1, 0.45, 1.0, 0.92, 28, 5000, 3),
    'tenor': ([f'{P1}/drums/tenor/tenor_lower/*'], 0.4, 0.35, 1.0, 0.8, 80, 10000, 1.5),
    'snare': ([f'{P1}/drums/snare/drum3_marching/snare3_pp_*', f'{P1}/drums/snare/drum3_marching/snare3_p_*', f'{P1}/drums/snare/drum3_marching/snare3_f_*', f'{P1}/drums/snare/drum3_marching/snare3_rimshot_f_*'], 0.15, 0.35, 0.95, 0.95, 160, 14000, 0.9),
    'roll': ([f'{MV}/Bass Drum 2/bassdrum_cresc_med.wav'], 0, 0.6, 1.0, 1, 28, 6000, 8),
    'anvil': ([f'{CV}/Anvil/Anvil_Hit1_v2*', f'{CV}/Anvil/Anvil_Hit2_v3*'], -0.5, 0.6, 0.28, 0.75, 200, 9000, 1.6),
    'iron': ([f'{CV}/Brake Drum/BrakeDrum1_Hammer_v3*'], 0.55, 0.5, 0.25, 0.7, 200, 9000, 1.0),
    'crash': ([f'{VS}/Percussion/cymbal-crash1_mf_rr1.wav', f'{VS}/Percussion/cymbal-crash1_ff_rr*'], -0.1, 0.6, 0.5, 0.95, 200, 12000, 4),
    'rise': ([f'{VS}/Percussion/susCymb1-cresc-Median_v1.wav'], 0.1, 0.6, 0.5, 1, 200, 12000, 9),
    'gong': ([f'{VS}/Percussion/gongHit_mf.wav'], 0.2, 0.7, 0.7, 0.8, 40, 6000, 6),
    'tick': ([f'{VS}/Percussion/Claves1_Hit_v1_rr*'], 0.45, 0.3, 0.12, 0.55, 200, 5000, 0.3),
}
_zones, _turn = {}, {}
def trimmed(x):
    """Without the silence in front, at an even loudness."""
    p = np.abs(x); i = int(np.argmax(p > 0.05 * p.max())); x = x[max(0, i - int(0.004 * SR)):]; return x / (loudest(x, 0.15) + 1e-9) * 0.2
def zones(name):
    if name not in _zones:
        z = {}
        for f in sorted(glob.glob(f'{VS}/{BOWED[name][0]}/*.wav')):
            # These files name their octaves one lower than usual.
            m = re.search(r'_([A-G]#?)(\d)_v(\d)', f)
            if m: z.setdefault(NAMES[m[1]] + 12 * (int(m[2]) + 2), {}).setdefault(int(m[3]), []).append(f)
        _zones[name] = z
    return _zones[name]
def turn(key, n): _turn[key] = _turn.get(key, -1) + 1; return _turn[key] % n

def tone(name, midi, secs, vel, player=0):
    """One player's note. Players take different recordings, so that three of them sound like three."""
    z = zones(name); near = sorted(z, key=lambda k: abs(k - midi)); base = near[min(player, len(near) - 1)] if abs(near[min(player, len(near) - 1)] - midi) <= 5 else near[0]
    lv = z[base]; keys = sorted(lv); fs = lv[keys[min(len(keys) - 1, int(vel * len(keys)))]]; x = trimmed(read(fs[turn((name, base), len(fs))]))
    x = pitch(x, 2 ** ((midi - base + [0, 0.06, -0.05][player]) / 12)); n = int(secs * SR)
    if name.endswith('.s'): return fade(x[:int(max(0.5, secs * 1.6) * SR)], 0.001, 0.12)
    # A held note longer than its recording goes on with the middle of the recording again.
    rel, lap = int(0.28 * SR), int(0.35 * SR); body = x[:max(lap * 3, int(len(x) * 0.82))]; out = body
    while len(out) < n + rel:
        more = body[int(0.5 * SR):] if len(body) > 1.6 * SR else body[lap:]; w = np.sin(np.linspace(0, np.pi / 2, lap)); a = out.copy(); a[-lap:] *= w[::-1]; b = more.copy(); b[:lap] *= w; out = np.concatenate([a, np.zeros(len(b) - lap)]); out[-len(b):] += b
    return fade(out[:n + rel], 0.03, 0.28)

def hall(seed=3, secs=2.3):
    """The answer of a large dark hall: noise that dies away, the highs first."""
    r = np.random.default_rng(seed); n = int(secs * SR); t = np.arange(n) / SR; out = []
    for _ in range(2): w = r.standard_normal(n); lo, hi = band(w, 120, 1800), band(w, 1800, 7500); x = lo * np.exp(-6.9 * t / secs) + 0.7 * hi * np.exp(-6.9 * t / (secs * 0.55)); x[:int(0.018 * SR)] *= 0.15; out.append(x / np.sqrt((x ** 2).sum()))
    return out

class Score:
    def __init__(self, bpm, bars): self.step = 15 / bpm; self.len = bars * 16 * self.step; n = int((self.len + TAIL + 4) * SR); self.dry = np.zeros((2, n)); self.wet = np.zeros((2, n)); self.rng = np.random.default_rng(11)
    def lay(self, x, at, seat, back, gain):
        i = max(0, int(at * SR)); n = min(len(x), self.dry.shape[1] - i); a = (seat * 0.8 + 1) * np.pi / 4
        for ch, k in enumerate((np.cos(a), np.sin(a))): self.dry[ch, i:i + n] += x[:n] * gain * k * (1 - back * 0.45); self.wet[ch, i:i + n] += x[:n] * gain * (0.5 + k * 0.3) * back
    def play(self, name, bar, s, midi, steps, vel):
        _, seat, back, players, gain, top = BOWED[name]
        for p in range(players):
            late = self.rng.random() * (0.012 if name.endswith('.s') else 0.03) if p or players == 1 else 0
            x = band(tone(name, midi, steps * self.step, vel, p), 30, 1500 + (top - 1500) * vel); self.lay(x, (bar * 16 + s) * self.step + late - (0.06 if name.endswith('.l') else 0), seat + (p - (players - 1) / 2) * 0.14, back, gain * (0.25 + 0.75 * vel) / np.sqrt(players))
    def chord(self, name, bar, s, notes, steps, vel):
        for n in notes: self.play(name, bar, s, n, steps, vel / len(notes) ** 0.25)
    def line(self, name, bar, notes, vel, up=0):
        for s, n, steps in notes: self.play(name, bar, s, n + up, steps, vel)
    def hit(self, name, bar, s, vel):
        files, seat, back, gain, k, lo, hi, secs = DRUMS[name]; f = sorted(glob.glob(files[min(len(files) - 1, int(vel * len(files)))])); x = pitch(trimmed(read(f[turn(name, len(f))])), k)[:int(secs * SR)]
        if name in ('rise', 'roll'):  # ends on the beat instead of starting there
            x = x[:int(np.argmax(np.convolve(np.abs(x), np.ones(2000) / 2000, 'same'))) + 2000]; self.lay(fade(band(x, lo, hi), 0.5, 0.05), max(0, (bar * 16 + s) * self.step - len(x) / SR), seat, back, gain * vel); return
        self.lay(fade(band(x, lo, hi), 0.0005, 0.3), (bar * 16 + s) * self.step + self.rng.random() * 0.005, seat, back, gain * (0.2 + 0.8 * vel) * 1.5)
    def beat(self, name, bar, line, vel):
        """x is loud, o is soft, - is hardly there."""
        for s, c in enumerate(line):
            if c != '.': self.hit(name, bar, s, vel * {'x': 1, 'o': 0.6, '-': 0.32}[c] * (0.94 + self.rng.random() * 0.06))
    def engine(self, bar, s, midi, steps, vel, open=500):
        """A low synthetic growl under the orchestra."""
        n = int(steps * self.step * SR); t = np.arange(n) / SR; f = 440 * 2 ** ((midi - 69) / 12)
        x = sum(2 * ((f * d * t + i * 0.31) % 1) - 1 for i, d in enumerate((1, 1.006, 0.995))) / 3; x = band(np.tanh(band(x, None, open) * 2.2), 30, open * 1.6) + 0.7 * np.sin(2 * np.pi * f * t)
        self.lay(fade(x, 0.01, min(0.08, n / SR / 3)) * 0.16, (bar * 16 + s) * self.step, 0, 0.08, vel)
    def mix(self, loop, db, room=0.4):
        ir = hall(); w = [fftconvolve(self.wet[ch], ir[ch])[:self.wet.shape[1]] * 1.0 for ch in (0, 1)]; x = np.stack([band(self.dry[ch] + w[ch] * room, 30) for ch in (0, 1)]); n = int(round(self.len * SR))
        # Less mud, more edge: phones play little below 300 Hz.
        x = np.stack([c - 0.35 * band(c, 130, 420, 1) + 1.1 * band(c, 1500, None, 1) for c in x])
        if loop: rest = x[:, n:]; x = x[:, :n]; x[:, :rest.shape[1]] += rest
        else: x = fade(x[:, :n + int(TAIL * SR)], 0, 1.5)
        x = x * 10 ** (db / 20) / np.sqrt((x ** 2).mean() + 1e-12); top = np.abs(x).max()
        # Slow hand on the loudest moments, then a round top.
        e = np.convolve(np.abs(x).max(0), np.ones(4410) / 4410, 'same'); return np.tanh(x / np.maximum(1, e / 0.32) ** 0.45) * 0.93

# --- Menu: a slow theme in D minor that grows from one horn to the whole orchestra --
DM, BB, FF, GM, AA, CC, EB = [38, 57, 62, 65], [34, 58, 62, 65], [41, 57, 60, 65], [31, 58, 62, 67], [33, 57, 61, 64], [36, 55, 60, 64], [39, 58, 63, 67]
THEME = [[(0, 62, 6), (6, 65, 2), (8, 64, 4), (12, 62, 4)], [(0, 69, 12), (12, 67, 4)], [(0, 65, 6), (6, 62, 2), (8, 70, 8)], [(0, 69, 8), (8, 72, 8)], [(0, 70, 6), (6, 69, 2), (8, 67, 8)], [(0, 65, 6), (6, 64, 2), (8, 62, 8)], [(0, 62, 4), (4, 65, 4), (8, 70, 8)], [(0, 69, 10), (10, 64, 6)]]
OVER = [[(0, 74, 16)], [(0, 77, 8), (8, 76, 8)], [(0, 74, 16)], [(0, 72, 8), (8, 77, 8)], [(0, 79, 12), (12, 77, 4)], [(0, 77, 8), (8, 74, 8)], [(0, 77, 8), (8, 82, 8)], [(0, 81, 8), (8, 76, 8)]]
def menu():
    s = Score(76, 24); song = [DM, DM, BB, FF, GM, DM, BB, AA]
    for b in range(24):
        root, *c = song[b % 8]; part, i = b // 8, b % 8; last = i == 7
        s.play('bass.l', b, 0, root if root > 32 else root + 12, 16, 0.4 + part * 0.18); s.engine(b, 0, root - 12 if root > 36 else root, 15.5, 0.25 + part * 0.14, 260)
        s.beat('giant', b, ['x...............', 'x.........o.....', 'x.....o...x...o.'][part], 0.5 + part * 0.2)
        if part or b % 2: s.beat('low', b, 'x.......o.......', 0.35 + part * 0.2)
        # Cellos that never stop, like an engine far away
        for st in range(0, 16, 2 if part < 1 else 1):
            if part == 0 and b < 2 and st % 4: continue
            k = [0, 1, 2, 1][(st // (2 if part < 1 else 1)) % 4]; s.play('cello.s', b, st, c[k] - 12, 1, (0.5 if st % 4 == 0 else 0.3) + part * 0.13)
        if part == 0:
            if b >= 2: s.chord('cello.l', b, 0, [c[0] - 12, c[2] - 12], 16, 0.3)
            if b >= 2: s.line('horn.l', b, THEME[i], 0.42)
        else:
            s.chord('violin.l' if part == 2 else 'cello.l', b, 0, c, 16, 0.42 + part * 0.08); s.line('horn.l', b, THEME[i], 0.55 + part * 0.15)
            s.beat('snare', b, ['x..-x.--x..-x---', 'x..-x.--x.-ox-oo'][b % 2] if not last else 'x..ox.oox.ooxxxx', 0.32 + part * 0.16)
            for st in (0, 4, 8, 12): s.play('viola.s', b, st, c[1], 2, 0.5)
        if part == 2:
            s.chord('bone.l', b, 0, [c[0] - 12, c[1] - 12, c[2] - 12], 15, 0.6); s.line('violin.l', b, OVER[i], 0.75); s.line('trumpet.l', b, OVER[i], 0.45, -12); s.play('tuba.s', b, 0, root if root > 32 else root + 12, 4, 0.7)
        if last and part < 2: s.hit('rise', b + 1, 0, 0.5 + part * 0.25); s.hit('roll', b + 1, 0, 0.5 + part * 0.2)
        if b in (8, 16): s.hit('crash', b, 0, 0.4 + part * 0.25)
        if b in (0, 16): s.hit('gong', b, 0, 0.45)
    return s.mix(True, -19.5)

# --- Match: three layers over the same chords ----------------------------------------
FIGHT = [DM] * 4 + [BB, BB, GM, AA] + [DM, DM, CC, CC, BB, BB, AA, AA] + [DM, DM, EB, EB, GM, GM, AA, AA] + [DM, DM, BB, CC, DM, GM, EB, AA]
CALL = [[(0, 62, 6), (6, 65, 2), (8, 69, 8)], [(0, 68, 6), (6, 69, 2), (8, 65, 8)], [(0, 70, 8), (8, 74, 8)], [(0, 72, 8), (8, 67, 8)], [(0, 74, 6), (6, 72, 2), (8, 69, 8)], [(0, 70, 8), (8, 67, 8)], [(0, 75, 6), (6, 74, 2), (8, 70, 8)], [(0, 73, 10), (10, 76, 6)]]
def fight(layer):
    s = Score(120, 32)
    for b in range(32):
        root, *c = FIGHT[b]; low = root if root > 33 else root + 12; i, last = b % 8, b % 8 == 7; part = b // 8
        if layer == 'base':
            # A heartbeat, a low string figure with holes in it and a tick, so that steps stay easy to hear
            s.beat('giant', b, 'x.o.............' if b % 2 == 0 else 'x.o.......-.....', 0.5)
            line = [(0, 0), (3, 0), (6, 12), (8, 0), (11, 0), (14, 1 if b % 4 == 3 else 7)] if part % 2 == 0 else [(0, 0), (2, 0), (3, 0), (6, 7), (8, 0), (10, 0), (11, 0), (14, 12)]
            for st, up in line: s.play('bass.s', b, st, low + up, 1, 0.55 if st % 8 == 0 else 0.38); s.play('cello.s', b, st, low + 12 + up, 1, 0.5 if st % 8 == 0 else 0.33)
            s.engine(b, 0, low - 12, 6, 0.32, 200); s.engine(b, 8, low - 12, 5, 0.24, 200)
            if b % 2 == 0: s.chord('cello.t', b, 0, [low + 12, c[1] - 12], 32 if FIGHT[b] is FIGHT[b + 1] else 16, 0.26)
            if part in (1, 3) and b % 2 == 0: s.play('violin.t', b, 0, c[2] + 12, 30, 0.2)
            s.beat('tick', b, ['x...o...x...o...', 'x...o...x..oo.o.'][b % 2], 0.8)
        elif layer == 'drums':
            s.beat('giant', b, ['x.....x...x.....', 'x.....x..x..x...'][b % 2] if not last else 'x..x..x..x..x.x.', 0.85); s.beat('low', b, 'x.........x.....', 0.8)
            s.beat('sticks', b, ['..oo..o.x.oo..oo', '..oo..o.x.oox.xo'][b % 2] if not last else 'x.oox.oox.ooxxxx', 0.7); s.beat('tenor', b, ['....x.......x...', '....x.....o.x..o'][b % 2], 0.8)
            if part: s.beat('snare', b, ['--o-x---o--ox-o-', '--o-x--oo--ox-oo'][b % 2] if not last else 'x-ooxoooxoooxxxx', 0.55 + part * 0.07)
            if part in (1, 3): s.beat('iron', b, '....x.......x...', 0.7)
            if i == 0: s.hit('crash', b, 0, 0.7 if part else 0.4)
            if i in (0, 4): s.hit('anvil', b, 0, 0.8)
        else:
            for st in range(16): s.play('violin.s', b, st, c[[0, 1, 2, 1, 0, 2, 1, 2][st % 8]] + 12, 1, 0.62 if st % 4 == 0 else 0.4); s.play('viola.s', b, st, c[[0, 2, 1, 2][st % 4]], 1, 0.5 if st % 4 == 0 else 0.33)
            for st in ([0, 3, 6] if b % 2 == 0 else [0, 6, 10, 12]):
                s.chord('bone.s', b, st, [low, c[0] - 12 if c[0] - 12 != low else c[1] - 12, c[2] - 12], 1.5, 0.8); s.play('tuba.s', b, st, low - (12 if low > 40 else 0), 1.5, 0.75); s.play('horn.s', b, st, c[1] - 12, 1.5, 0.7)
            if part in (1, 3): s.line('horn.l', b, CALL[i], 0.8)
            if part == 3: s.line('trumpet.l', b, CALL[i], 0.6); s.chord('violin.l', b, 0, [n + 12 for n in c], 16, 0.5)
            if last: s.hit('rise', (b + 1) % 32, 0, 0.7) if b < 31 else s.hit('rise', 32, 0, 0.7)
    return s.mix(True, {'base': -20, 'drums': -18.5, 'hook': -19.5}[layer])

# --- Short pieces ----------------------------------------------------------------------
def sting(k):
    s = Score({'defeat': 66, 'roundlose': 90}.get(k, 104), {'go': 1, 'roundwin': 1.75, 'roundlose': 1.5, 'victory': 4.5, 'defeat': 3, 'levelup': 2}[k])
    def blow(b, st, root, c, steps, vel=0.9):
        s.hit('giant', b, st, vel); s.hit('low', b, st, vel); s.chord('bone.l', b, st, [n - 12 for n in c], steps, vel); s.chord('horn.l', b, st, c, steps, vel * 0.9); s.play('bass.l', b, st, root, steps, vel); s.play('tuba.s', b, st, root, 3, vel); s.engine(b, st, root - 12, steps, 0.5, 400)
    if k == 'go': s.beat('snare', 0, 'x.xx............', 0.6); blow(0, 0, 38, [57, 62, 65], 5, 0.95); s.hit('anvil', 0, 0, 0.8); s.hit('crash', 0, 0, 0.7); s.chord('violin.s', 0, 0, [74, 81], 2, 0.8); s.chord('cello.s', 0, 0, [38, 50], 2, 0.9)
    elif k == 'roundwin':
        s.beat('snare', 0, 'x.xxx.xxx.......', 0.55); s.beat('giant', 0, 'x...x...x.......', 0.8)
        for st, c in ((0, [58, 62, 65]), (4, [60, 64, 67])): s.chord('bone.s', 0, st, [n - 12 for n in c], 3, 0.8); s.chord('trumpet.s', 0, st, c, 3, 0.75); s.chord('horn.s', 0, st, c, 3, 0.8)
        blow(0, 8, 38, [57, 62, 66], 12, 0.9); s.chord('trumpet.l', 0, 8, [69, 74], 12, 0.7); s.chord('violin.l', 0, 8, [74, 78, 81], 13, 0.7); s.hit('crash', 0, 8, 0.75)
    elif k == 'roundlose': s.line('horn.l', 0, [(0, 65, 4), (4, 64, 4), (8, 62, 4), (12, 57, 10)], 0.6); s.line('cello.l', 0, [(0, 53, 4), (4, 52, 4), (8, 50, 4), (12, 45, 10)], 0.6); s.chord('bone.l', 0, 12, [45, 50, 53], 10, 0.5); s.play('bass.l', 0, 12, 38, 10, 0.7); s.hit('giant', 0, 0, 0.4); s.hit('giant', 0, 12, 0.7); s.hit('gong', 0, 12, 0.5)
    elif k == 'levelup': s.hit('rise', 0, 8, 0.7); s.beat('snare', 0, 'ooooxoxxx.......', 0.55); s.line('horn.s', 0, [(0, 57, 2), (2, 62, 2), (4, 66, 2), (6, 69, 2)], 0.8); blow(0, 8, 38, [57, 62, 66], 7); s.chord('trumpet.l', 0, 8, [69, 74], 7, 0.75); s.hit('crash', 0, 8, 0.7); blow(1, 0, 31, [59, 62, 67], 4, 0.8); blow(1, 4, 38, [57, 62, 66], 12, 0.95); s.chord('trumpet.l', 1, 4, [74, 78], 12, 0.8); s.chord('violin.l', 1, 4, [78, 81, 86], 12, 0.8); s.hit('crash', 1, 4, 0.85)
    elif k == 'victory':
        song = [(38, [57, 62, 66]), (34, [58, 62, 65]), (36, [60, 64, 67]), (38, [57, 62, 66])]; top = [[(0, 74, 3), (3, 78, 3), (6, 81, 7), (13, 79, 3)], [(0, 77, 3), (3, 74, 3), (6, 82, 10)], [(0, 79, 3), (3, 76, 3), (6, 84, 6), (12, 83, 4)], [(0, 86, 20)]]
        for b, (root, c) in enumerate(song):
            end = b == 3; blow(b, 0, root, c, 20 if end else 15, 0.85 if not end else 1); s.line('violin.l', b, top[b], 0.85); s.line('trumpet.l', b, top[b], 0.7, -12)
            s.beat('snare', b, 'x..xx.xxx.xxxxxx' if not end else 'x...............', 0.6); s.beat('giant', b, 'x..x..x...x.x...' if not end else 'x.......x.......', 0.85); s.hit('crash', b, 0, 0.85 if end else 0.5)
            if not end:
                for st in range(16): s.play('cello.s', b, st, c[[0, 1, 2, 1][st % 4]] - 12, 1, 0.65); s.play('violin.s', b, st, c[[0, 1, 2, 1][st % 4]] + 12, 1, 0.45)
    elif k == 'defeat':
        for b, (root, c) in enumerate([(38, [57, 62, 65]), (34, [58, 62, 65]), (33, [57, 62, 64])]): s.chord('cello.l', b, 0, [n - 12 for n in c], 15, 0.5); s.play('bass.l', b, 0, root, 15, 0.6); s.play('violin.l', b, 0, c[2] + 12, 15, 0.35); s.hit('giant', b, 0, 0.45)
        s.line('horn.l', 0, [(0, 69, 6), (6, 67, 4), (10, 65, 6)], 0.55); s.line('horn.l', 1, [(0, 65, 6), (6, 64, 4), (10, 62, 6)], 0.55); s.line('horn.l', 2, [(0, 61, 12)], 0.5); s.hit('gong', 0, 0, 0.4)
    return s.mix(False, -18)

STINGS = ['go', 'roundwin', 'roundlose', 'victory', 'defeat', 'levelup']; LOOPS = ['menu', 'base', 'drums', 'hook']
def make(k): return menu() if k == 'menu' else fight(k) if k in LOOPS else sting(k)

if __name__ == '__main__':
    todo = sys.argv[3:] or LOOPS + ['stings']; os.makedirs(OUT, exist_ok=True); names = [k for k in LOOPS if k in todo] + (STINGS if 'stings' in todo else [])
    with Pool(4) as pool: made = dict(zip(names, pool.map(make, names, 1)))
    for k in LOOPS:
        # A little of the end stands in front and a little of the start behind, because encoders blur both edges of a file.
        if k in made: x = made[k]; e = int(0.25 * SR); write(f'{OUT}/{k}.mp3', np.concatenate([x[:, -e:], x, x[:, :e]], 1), '80k', 32000); print(k, round(x.shape[1] / SR, 6), 's')
    if 'stings' in todo:
        index, at, out = {}, 0.25, [np.zeros((2, int(0.25 * SR)))]; out[0][:, int(0.05 * SR):int(0.05 * SR) + 40] = 0.9
        for k in STINGS: x = made[k]; index[k] = [[round(at, 4), round(x.shape[1] / SR, 4)]]; out += [x, np.zeros((2, 2205))]; at += x.shape[1] / SR + 0.05
        write(f'{OUT}/stings.mp3', np.concatenate(out, 1), '80k', 32000); json.dump(index, open(f'{OUT}/stings.json', 'w'), separators=(',', ':')); print('stings', index)
