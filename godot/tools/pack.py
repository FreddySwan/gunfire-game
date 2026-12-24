"""Turns pictures and sounds of the browser game into files that Godot imports. Run after bake.mjs, from the repository.

    python3 godot/tools/pack.py        needs Pillow, numpy and ffmpeg
"""
import json
import re
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS, OUT = ROOT / 'src/client/assets', ROOT / 'godot/baked'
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
    stack('surfaces', tiles, COLS)


def stack(name, tiles, cols):
    """Several pictures of one size as the layers of one texture."""
    size, rows = tiles[0].size[0], -(-len(tiles) // cols)
    sheet = Image.new('RGB', (cols * size, rows * size))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i % cols * size, i // cols * size))
    sheet.save(OUT / f'{name}.png', compress_level=3)
    (OUT / f'{name}.png.import').write_text(f'''[remap]

importer="2d_array_texture"
type="CompressedTexture2DArray"

[deps]

source_file="res://baked/{name}.png"

[params]

compress/mode=2
compress/high_quality=false
compress/lossy_quality=0.7
compress/hdr_compression=0
compress/channel_pack=1
mipmaps/generate=true
mipmaps/limit=-1
slices/horizontal={cols}
slices/vertical={rows}
''')
    print(name, len(tiles), sheet.size)


def fine():
    """Sharper pictures of the scanned weapons, and the bumps and roughness of everything that gear is made of. Only seen from close by."""
    open_ = lambda name, size: Image.open(ASSETS / f'surf/hi/{name}.webp').convert('RGB').resize((size, size), Image.LANCZOS)
    arms = ['arms1', 'arms2', 'arms0']
    stack('arms', [open_(f'{n}_a', 1024) for n in arms] + [open_(f'{n}_n', 1024) for n in arms], 3)
    stack('bumps', [open_(f'{n}_n', 512) for n in ['cloth', 'polymer', 'leather', 'cordura', 'steel', 'knit', 'walnut']] + [Image.new('RGB', (512, 512), (128, 128, 160))], 4)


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
        (OUT / f'music_{name}.ogg.import').write_text(f'''[remap]

importer="oggvorbisstr"
type="AudioStreamOggVorbis"

[deps]

source_file="res://baked/music_{name}.ogg"

[params]

loop=true
loop_offset=0
''')
    for name, ((at, long),) in json.loads((ASSETS / 'sound/stings.json').read_text()).items():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(at), '-t', str(long + 2), '-i', ASSETS / 'sound/stings.mp3', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '2', OUT / f'sting_{name}.ogg'], check=True)


def icons():
    """Icons of classes, skills and badges. The game draws them into one picture when it starts."""
    read = lambda f: (ROOT / f'src/client/{f}.ts').read_text()
    got = {f'class{k}': svg for k, svg in enumerate(re.findall(r"^  '(<path.*>)',", read('classes'), re.M))}
    got |= dict(re.findall(r"^  (\w+): '(<path.*>)',", read('skill'), re.M))
    got |= {f'badge_{k}': svg for k, svg in re.findall(r"^  (\w+): '(<.*>)',", read('avatar'), re.M)}
    (OUT / 'icons.json').write_text(json.dumps(got))
    (OUT / 'logo.json').write_text(json.dumps({'svg': (ROOT / 'src/client/logo.svg').read_text()}))
    print('icons', len(got))


def rest():
    (OUT / 'sky.webp').unlink(missing_ok=True)
    light = {}
    for f in (ASSETS / 'sky/hi').glob('*.webp'):
        i = Image.open(f).convert('RGB')
        i.save(OUT / f'sky_{f.stem}.webp', quality=92)
        # How much light the whole sky gives. The top row is straight up, the last one the horizon
        v = (np.asarray(i.resize((256, 64), Image.BOX)) / 255.0) ** 2.2
        up = np.sin((1 - (np.arange(64) + 0.5) / 64) * np.pi / 2)
        w = up * np.sqrt(1 - up ** 2)
        light[f.stem] = [round(float(x), 3) for x in ((np.minimum(v / np.maximum(1 - v, 0.02), 6).mean(1) * w[:, None]).sum(0) / w.sum())]
    (OUT / 'skies.json').write_text(json.dumps(light))
    fonts = ROOT / 'node_modules/@fontsource'
    for name, path in {'rubik_latin': 'rubik/files/rubik-latin-700-normal.woff2', 'rubik_cyrillic': 'rubik/files/rubik-cyrillic-700-normal.woff2',
                       'russo_latin': 'russo-one/files/russo-one-latin-400-normal.woff2', 'russo_cyrillic': 'russo-one/files/russo-one-cyrillic-400-normal.woff2'}.items():
        (OUT / f'{name}.woff2').write_bytes((fonts / path).read_bytes())
    res = ROOT / 'android/res/drawable-xxxhdpi'
    back, front = (Image.open(res / f'icon_{n}.png').convert('RGBA').resize((432, 432), Image.LANCZOS) for n in ('back', 'front'))
    back.save(OUT / 'icon_back.png'), front.save(OUT / 'icon_front.png')
    Image.alpha_composite(back, front).crop((72, 72, 360, 360)).resize((192, 192), Image.LANCZOS).save(OUT / 'icon.png')


surfaces(), fine(), sounds(), music(), icons(), rest()
