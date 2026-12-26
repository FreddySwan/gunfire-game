"""Turns pictures and sounds of the browser game into files that Unity imports. Run after bake.mjs, from the repository.

    python3 unity/tools/pack.py        needs Pillow, numpy, fonttools, brotli and ffmpeg
"""
import json
import re
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS, OUT = ROOT / 'src/client/assets', ROOT / 'unity/Assets/Resources/Baked'
MAPS = ROOT / 'unity/Assets/StreamingAssets/maps'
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
    own = Path(__file__).parent / 'surf'
    tiles += [Image.open(own / f'{n}.webp' if (own / f'{n}.webp').exists() else ASSETS / f'surf/hi/{n}_a.webp').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS) for n in names[1:]]
    # The cloth of both sides, see SUITS in paint.ts
    tiles += [camo(['#8f7350', '#77603f', '#544630', '#ab9470']), camo(['#4b545c', '#3d464d', '#2a3035', '#68737b'])]
    rows = -(-len(tiles) // COLS)
    sheet = Image.new('RGB', (COLS * SIZE, rows * SIZE))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i % COLS * SIZE, i // COLS * SIZE))
    sheet.save(OUT / 'surfaces.png', compress_level=3)
    print('surfaces', len(tiles), sheet.size)


def sounds():
    rate, table = 32000, json.loads((ASSETS / 'sound/effects.json').read_text())
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', ASSETS / 'sound/effects.mp3', '-ac', '1', '-ar', str(rate), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.int16)
    # The file opens with a click after 0.05 seconds, see sound.ts
    late = np.argmax(np.abs(a[:rate // 5]) > 0.35 * 32768) / rate - 0.05
    (OUT / 'sound').mkdir(exist_ok=True)
    for name, takes in table.items():
        for n, (at, long) in enumerate(takes):
            with wave.open(str(OUT / f'sound/{name}_{n}.wav'), 'wb') as w:
                w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
                w.writeframes(a[int((at + late) * rate):int((at + late + long) * rate)].tobytes())
    (OUT / 'sounds.json').write_text(json.dumps({n: len(q) for n, q in table.items()}))
    print('sounds', len(table), 'late', round(late, 4))


def music():
    # Every loop holds a quarter of a second more on both ends, see music.ts
    for name, long in {'menu': 24 * 240 / 76, 'base': 64, 'drums': 64, 'hook': 64}.items():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ASSETS / f'sound/{name}.mp3', '-af', f'atrim=0.25:{0.25 + long},asetpts=PTS-STARTPTS', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '2', OUT / f'music_{name}.ogg'], check=True)
    for name, ((at, long),) in json.loads((ASSETS / 'sound/stings.json').read_text()).items():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(at), '-t', str(long + 2), '-i', ASSETS / 'sound/stings.mp3', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '2', OUT / f'sting_{name}.ogg'], check=True)


def icons():
    """Icons of classes, skills and badges, all in one picture."""
    read = lambda f: (ROOT / f'src/client/{f}.ts').read_text()
    got = {f'class{k}': svg for k, svg in enumerate(re.findall(r"^  '(<path.*>)',", read('classes'), re.M))}
    got |= dict(re.findall(r"^  (\w+): '(<path.*>)',", read('skill'), re.M))
    got |= {f'badge_{k}': svg for k, svg in re.findall(r"^  (\w+): '(<.*>)',", read('avatar'), re.M)}
    (OUT / 'icons.json').write_text(json.dumps(got))
    print('icons', len(got))


def rest():
    light = {}
    for f in (ASSETS / 'sky/hi').glob('*.webp'):
        i = Image.open(f).convert('RGB')
        i.save(MAPS / f'sky_{f.stem}.jpg', quality=92)
        # How much light the whole sky gives. The top row is straight up, the last one the horizon
        v = (np.asarray(i.resize((256, 64), Image.BOX)) / 255.0) ** 2.2
        up = np.sin((1 - (np.arange(64) + 0.5) / 64) * np.pi / 2)
        w = up * np.sqrt(1 - up ** 2)
        light[f.stem] = [round(float(x), 3) for x in ((np.minimum(v / np.maximum(1 - v, 0.02), 6).mean(1) * w[:, None]).sum(0) / w.sum())]
    (OUT / 'skies.json').write_text(json.dumps(light))
    # Photos of the maps, taken in the game itself with the words demo, card, map= and at=26 in the address
    for f in (ROOT / 'unity/cards').glob('*.jpg'):
        (MAPS / f.name).write_bytes(f.read_bytes())
    # Some of the licences have to go wherever the game goes
    (MAPS.parent / 'credits.txt').write_bytes((ROOT / 'CREDITS.md').read_bytes())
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
            # The Ukrainian apostrophe is missing in one of them
            for t in f['cmap'].tables if part == 'latin' and 0x2BC not in f.getBestCmap() else []:
                if 0x2019 in t.cmap:
                    t.cmap[0x2BC] = t.cmap[0x2019]
            parts.append(Path(tempfile.mkdtemp()) / 'part.ttf')
            f.save(parts[-1])
        Merger().merge([str(p) for p in parts]).save(OUT / f'{name}.ttf')
    res = ROOT / 'android/res/drawable-xxxhdpi'
    back, front = (Image.open(res / f'icon_{n}.png').convert('RGBA').resize((432, 432), Image.LANCZOS) for n in ('back', 'front'))
    icons = ROOT / 'unity/Assets/Icons'
    icons.mkdir(exist_ok=True)
    back.save(icons / 'back.png'), front.save(icons / 'front.png')
    Image.alpha_composite(back, front).crop((72, 72, 360, 360)).resize((192, 192), Image.LANCZOS).save(icons / 'icon.png')


shutil.copyfile(ROOT / 'unity/tools/people/people.jpg', OUT / 'people.jpg')
surfaces(), sounds(), music(), icons(), rest()
# The New Year map has music of its own
subprocess.run(['python3', ROOT / 'unity/tools/yule.py'], check=True)
