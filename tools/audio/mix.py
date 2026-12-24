"""Small helpers for reading, shaping and writing sound, shared by effects.py and music.py. Needs numpy, scipy and ffmpeg."""
import subprocess, functools
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly
from fractions import Fraction

SR = 44100

@functools.lru_cache(maxsize=400)
def _read(path, ch):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).T.astype(np.float64)

def read(path, ch=1):
    x = _read(path, ch); return x[0].copy() if ch == 1 else x.copy()

def left(path):
    """One microphone of a pair. Adding both would make them cancel each other in places."""
    x = _read(path, 2); return x[int((x[1] ** 2).sum() > (x[0] ** 2).sum())].copy()

def pitch(x, k):
    """Plays faster (k > 1) or slower, which also moves the pitch."""
    if abs(k - 1) < 1e-3: return x
    q = Fraction(1 / k).limit_denominator(160); return resample_poly(x, q.numerator, q.denominator, axis=-1)

def band(x, lo=None, hi=None, order=2):
    if lo: x = sosfilt(butter(order, lo, 'high', fs=SR, output='sos'), x)
    if hi and hi < SR * 0.48: x = sosfilt(butter(order, hi, 'low', fs=SR, output='sos'), x)
    return x

def fade(x, rise=0.001, fall=0.05):
    n = x.shape[-1]; a, b = min(n, int(rise * SR)), min(n, int(fall * SR)); w = np.ones(n)
    if a: w[:a] *= np.linspace(0, 1, a)
    if b: w[n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x * w

def decay(x, time):
    """Falls by 60 dB in this time."""
    return x * np.exp(-6.9 * np.arange(x.shape[-1]) / SR / time)

def layers(*parts):
    """Adds sounds up. Each part is a sound, or (sound, gain, seconds later)."""
    parts = [(p, 1, 0) if isinstance(p, np.ndarray) else (*p, 0)[:3] for p in parts]
    out = np.zeros(max(int(t * SR) + len(x) for x, _, t in parts))
    for x, g, t in parts: i = int(t * SR); out[i:i + len(x)] += x * g
    return out

def loudest(x, secs=0.06):
    """Loudness of the loudest moment."""
    m = np.atleast_2d(x); p = (m ** 2).mean(0); n = min(len(p), int(secs * SR)); c = np.concatenate([[0], np.cumsum(p)])
    return np.sqrt((c[n:] - c[:-n]).max() / n + 1e-12)

def level(x, db, top=0.96):
    """Sets the loudest moment to a level and rounds off whatever goes over the top. Bass hardly counts, because phones cannot play it."""
    x = band(x, 32); x = x * 10 ** (db / 20) / loudest(band(x, 220)); knee = 0.6
    over = np.abs(x) > knee; x[over] = np.sign(x[over]) * (knee + (top - knee) * np.tanh((np.abs(x[over]) - knee) / (top - knee))); return x

def write(path, x, rate, freq=SR):
    x = np.atleast_2d(x); raw = (np.clip(x, -1, 1).T).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-ar', str(freq), '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', path], input=raw, check=True)
