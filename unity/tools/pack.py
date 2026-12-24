"""Turns pictures and sounds of the browser game into files that Unity imports. Run after bake.mjs, from the repository.

    python3 unity/tools/pack.py        needs Pillow, numpy, fonttools, brotli and ffmpeg
"""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS, OUT = ROOT / 'src/client/assets', ROOT / 'unity/Assets/Resources/Baked'
SIZE, COLS = 512, 8


def camo(colors):
    """Printed camouflage as in paint.ts, one metre wide, without a seam."""
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n
    lin = [np.array([((c / 255 + 0.055) / 1.055) ** 2.4 for c in bytes.fromhex(h[1:])]) for h in colors]

    def noise(fx, fy, seed):
        g = np.random.default_rng(seed).random((fy, fx))
        u, v = x * fx, y * fy
        i, j = u.astype(int), v.astype(int)
        f, h = u - i, v - j
        f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
        at = lambda a, b: g[(j + b) % fy, (i + a) % fx]
        return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - h) + (at(0, 1) * (1 - f) + at(1, 1) * f) * h

    step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))[..., None]
    e = noise(90, 112, 1) * 0.16 - 0.08
    c = lin[0] + (lin[1] - lin[0]) * step(0.44, 0.60, noise(13, 24, 2) + e)
    c = c + (lin[2] - c) * step(0.62, 0.68, noise(17, 31, 3) + e) * 0.85
    c = c + (lin[3] - c) * step(0.70, 0.74, noise(24, 42, 4) + e) * 0.7
    return Image.fromarray((np.where(c < 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255).round().astype(np.uint8))


def surfaces():
    names = json.loads((OUT / 'surfaces.json').read_text())
    tiles = [Image.new('RGB', (SIZE, SIZE), 'white')]
    tiles += [Image.open(ASSETS / f'surf/hi/{n}_a.webp').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS) for n in names[1:]]
    # The cloth of both sides, see SUITS in paint.ts
    tiles += [camo(['#8f7350', '#77603f', '#544630', '#ab9470']), camo(['#4b545c', '#3d464d', '#2a3035', '#68737b'])]
    rows = -(-len(tiles) // COLS)
    sheet = Image.new('RGB', (COLS * SIZE, rows * SIZE))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i % COLS * SIZE, i // COLS * SIZE))
    sheet.save(OUT / 'surfaces.png', compress_level=3)
    print('surfaces', len(tiles), sheet.size)


SOUNDS = ('s16 s14 f0 f1 out0 in0 act0 out1 in1 act1 empty ammo hit head hurt kill ko boom toss step jump slide dash '
          'live win lose tick click').split()


def sounds():
    rate, table = 32000, json.loads((ASSETS / 'sound/effects.json').read_text())
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', ASSETS / 'sound/effects.mp3', '-ac', '1', '-ar', str(rate), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.int16)
    # The file opens with a click after 0.05 seconds, see sound.ts
    late = np.argmax(np.abs(a[:rate // 5]) > 0.35 * 32768) / rate - 0.05
    (OUT / 'sound').mkdir(exist_ok=True)
    for name in SOUNDS:
        for n, (at, long) in enumerate(table[name]):
            with wave.open(str(OUT / f'sound/{name}_{n}.wav'), 'wb') as w:
                w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
                w.writeframes(a[int((at + late) * rate):int((at + late + long) * rate)].tobytes())
    (OUT / 'sounds.json').write_text(json.dumps({n: len(table[n]) for n in SOUNDS}))
    print('sounds', len(SOUNDS), 'late', round(late, 4))


def rest():
    Image.open(ASSETS / 'sky/hi/fair.webp').convert('RGB').save(OUT / 'sky.png')
    fonts = ROOT / 'node_modules/@fontsource'
    for name, path in {'rubik': 'rubik/files/rubik-{}-700-normal.woff2', 'russo': 'russo-one/files/russo-one-{}-400-normal.woff2'}.items():
        # Both alphabets go into one file, because the engine takes letters from one font only
        parts = []
        for part in ('latin', 'cyrillic'):
            f = TTFont(fonts / path.format(part))
            f.flavor = None
            for t in ('GSUB', 'GPOS', 'GDEF', 'STAT', 'DSIG'):
                if t in f:
                    del f[t]
            parts.append(Path(tempfile.mkdtemp()) / 'part.ttf')
            f.save(parts[-1])
        Merger().merge([str(p) for p in parts]).save(OUT / f'{name}.ttf')
    res = ROOT / 'android/res/drawable-xxxhdpi'
    back, front = (Image.open(res / f'icon_{n}.png').convert('RGBA').resize((432, 432), Image.LANCZOS) for n in ('back', 'front'))
    icons = ROOT / 'unity/Assets/Icons'
    icons.mkdir(exist_ok=True)
    back.save(icons / 'back.png'), front.save(icons / 'front.png')
    Image.alpha_composite(back, front).crop((72, 72, 360, 360)).resize((192, 192), Image.LANCZOS).save(icons / 'icon.png')


surfaces(), sounds(), rest()
