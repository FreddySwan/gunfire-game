"""Makes one file with shapes and one picture out of what people.mjs wrote down about the Rocketbox people.

    python3 unity/tools/people.py <Rocketbox>/Assets/Avatars <folder with the raw shapes>        needs Pillow and numpy

Cloth and webbing lose their colour, because the game dyes them for each side. Names, flags and badges are painted over.
"""
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FROM, RAW = Path(sys.argv[1]), Path(sys.argv[2])
OUT = Path(__file__).resolve().parent / 'people'
NAMES = ['Military_Male_01', 'Medical_Female_03', 'Military_Male_04', 'Military_Male_05', 'Military_Male_03', 'Police_Male_02', 'Hunter', 'Military_Female_01', 'Infiltrator', 'Fire_Male_07', 'Pilot']
WIDE, HIGH = 1024, 2048
# Where the pictures of one person lie: left, top, width, height
CELLS = {'body': (0, 0, 1024, 1024), 'head': (0, 1024, 640, 640), 'helmet': (640, 1024, 384, 640), 'equipment': (0, 1664, 1024, 384), 'mask': (0, 1664, 1024, 384)}
# Some are put together. From whom, which part, where its picture goes, which heights are taken, and what the whole part is sewn from if it gets a new suit
CAST = {
    'Hunter': [('Sports_Male_01', 'body', CELLS['body'], (.15, 9), 'weave'), ('Sports_Male_01', 'head', CELLS['helmet'], (0, 1.56), 'weave'), ('Police_Male_02', 'body', CELLS['head'], (0, .19), None)],
    'Infiltrator': [('Sports_Female_02', 'body', CELLS['body'], (0, 9), 'leather'), ('Sports_Female_02', 'head', CELLS['helmet'], (0, 1.47), 'leather'), ('Female_Adult_05', 'head', CELLS['head'], (1.43, 9), None)],
    'Pilot': [('Military_Male_06', 'body', CELLS['body'], (0, 9), None), ('Military_Male_06', 'head', CELLS['helmet'], (0, 1.5), None), ('Sports_Male_04', 'head', CELLS['head'], (1.46, 9), None)],
}
HAND, HANDS = [9, 17], 0.5
SKIN, CLOTH, WEB, RAWS = 0, 1, 2, 3

# Places with names, flags and badges, in parts of the picture. The last two numbers say from how far away a clean piece is taken; without them the middle colour of the place is.
SLEEVES = [(.115, .50, .215, .64, 0, .135), (.785, .50, .89, .64, 0, .135), (.465, .35, .53, .38), (.55, .92, .59, .96), (.462, .57, .482, .645)]
HIDE = {
    'Military_Male_03': [(.12, .485, .222, .605, -.095, 0), (.78, .485, .88, .605, .085, 0), *SLEEVES[2:]],
    'Military': SLEEVES,
    'Medical_Female_03': [(.38, .275, .625, .355, 0, -.075), (.55, .485, .61, .545), (.82, .505, .89, .575)],
    'Sports': [],
    'Female_Adult_05': [],
    'Fire_Male_07': [(.12, .57, .19, .65), (.82, .57, .88, .65), (.41, .08, .53, .27)],
    'Police_Male_02': [(.425, .25, .565, .315), (.39, .42, .485, .47)],
    'Police_Male_04': [(.12, .455, .175, .485), (.835, .455, .885, .485), (.38, .5, .46, .535), (.33, .52, .38, .57), (.615, .52, .665, .57), (.555, .56, .605, .615)],
    'Police_Male_06': [(.145, 0, .2, .065), (.435, .32, .565, .355), (.43, .58, .565, .625)],
}


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def spread(img, on):
    """Lets the colours at the edge of what is used run into the empty places, so that nothing dark shines through from far away."""
    img, w = img * on[..., None], on.astype(np.float32)
    out, full = img.copy(), on.copy()
    small, sw, levels = img, w, []
    while min(small.shape[:2]) > 1:
        a = small[0::2, 0::2] + small[1::2, 0::2] + small[0::2, 1::2] + small[1::2, 1::2]
        b = sw[0::2, 0::2] + sw[1::2, 0::2] + sw[0::2, 1::2] + sw[1::2, 1::2]
        small, sw = a, b
        levels.append(a / np.maximum(b, 1e-6)[..., None] * (b > 0)[..., None])
        k = 2 ** len(levels)
        up = np.repeat(np.repeat(levels[-1], k, 0), k, 1)
        ok = np.repeat(np.repeat(b > 0, k, 0), k, 1) & ~full
        out[ok] = up[ok]
        full |= ok
    return out


def read(folder, part, kind):
    folder = FROM / ('Adults' if '_Adult_' in folder else 'Professions') / folder
    f = [q for q in (folder / 'Textures').glob(f'*_{part}_{kind}*.tga')]
    return Image.open(f[0]).convert('RGB') if f else None


def sewn(how, pos, nor, on, a):
    """A new suit: how much light each spot gives back, from where it is on the body. `a` is the old cloth, whose folds stay."""
    x, y, z = np.moveaxis(pos, 2, 0)
    side = abs(x)
    rng = np.random.default_rng(4)
    grain = 1 + 0.10 * np.asarray(Image.fromarray((rng.random((on.shape[0] // 4, on.shape[1] // 4)) * 255).astype(np.uint8)).resize(on.shape[::-1], Image.BICUBIC), np.float32) / 255 + 0.05 * rng.random(on.shape)
    old = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    near = np.asarray(Image.fromarray((old * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24)), np.float32) / 255
    out = grain * (np.clip(old / np.maximum(near, 0.02), 0.6, 1.5) if how == 'leather' else 1)
    legs, trunk = y < 0.93, (side < 0.17) & (y > 0.93)

    def seam(d, wide=0.0022):
        """A line of thread in a groove, with light on its lower lip."""
        nonlocal out
        out = out * (1 - 0.72 * np.exp(-(d / wide) ** 2)) * (1 + 0.35 * np.exp(-((d - wide * 2.2) / wide) ** 2))

    front = nor[..., 2] < 0
    if how == 'leather':
        # Panels of soft leather: quilted at the sides and knees, smooth elsewhere
        quilt = trunk & (side > 0.075) & (y < 1.32) | (abs(y - 0.55) < 0.10) & front & legs
        d = abs((y * 1.0 + z * 0.4) / 0.026 % 1 - 0.5) * 0.026
        out = np.where(quilt, out * (0.82 + 0.5 * np.sqrt(np.clip(1 - (d / 0.013) ** 2, 0, 1)) - 0.25), out)
        for h in (0.97, 1.055, 0.66, 0.44):
            seam(np.where(trunk | legs, y - h, 1))
        seam(np.where(trunk & front, side - 0.075 - (y - 1.1) * 0.12, 1))
        seam(np.where(trunk & front & (y < 1.5), x, 1), 0.004)
        seam(np.where(legs, (side - 0.135) if how else 1, 1))
        seam(np.where((side > 0.2), (y + side * 1.12) - 1.62, 1))
    else:
        # A tight mesh of small triangles, with darker flexible parts between the plates
        k = 1 / 0.011
        u, v = (np.where(abs(nor[..., 0]) > 0.7, z, x)) * k, y * k
        lines = np.minimum(np.minimum(abs(v % 1 - .5), abs((u * .866 + v * .5) % 1 - .5)), abs((u * .866 - v * .5) % 1 - .5))
        out = out * (0.72 + 0.5 * np.clip(lines * 5, 0, 1))
        rib = (trunk & (abs(side - 0.125 + (y - 1.1) * 0.05) < 0.03)) | (legs & (nor[..., 2] > 0.35) & (abs(y - 0.55) < 0.14)) | trunk & (abs(y - 1.03) < 0.035)
        out = np.where(rib, grain * (0.45 + 0.4 * abs(np.sin(y * 420))), out)
        for h in (0.95, 1.075, 0.74, 0.40):
            seam(np.where(trunk | legs, y - h - side * 0.25, 1), 0.003)
        seam(np.where(trunk, side - 0.055 - abs(y - 1.2) * 0.25, 1), 0.003)
    return np.repeat((np.where(on, out, 1) * 0.4)[..., None], 3, 2).astype(np.float32)


def places(px, val, W, H):
    """What the corners of the triangles say, for every spot of the picture between them."""
    out, on = np.zeros((H, W, val.shape[2]), np.float32), np.zeros((H, W), bool)
    for q, v in zip(px, val):
        x0, y0 = np.floor(q.min(0)).astype(int).clip(0)
        x1, y1 = np.ceil(q.max(0)).astype(int) + 1
        gx, gy = np.meshgrid(np.arange(x0, min(x1, W)) + .5, np.arange(y0, min(y1, H)) + .5)
        (ax, ay), (bx, by), (cx, cy) = q
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-6 or not gx.size:
            continue
        s, t = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d, ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        r = 1 - s - t
        ok = (s > -.08) & (t > -.08) & (r > -.08)
        m = s[..., None] * v[0] + t[..., None] * v[1] + r[..., None] * v[2]
        part, seen = out[y0:y0 + gx.shape[0], x0:x0 + gx.shape[1]], on[y0:y0 + gx.shape[0], x0:x0 + gx.shape[1]]
        part[ok], seen[ok] = m[ok], True
    return out, on


def person(whole):
    layers = CAST.get(whole) or [(whole, p, box, (-9, 9), None) for p, box in CELLS.items()]
    raws, got = [], {}
    for who in dict.fromkeys(q[0] for q in layers):
        head = json.loads((RAW / f'{who}.json').read_text())
        n, mats, raw = head['n'], head['mats'], (RAW / f'{who}.bin').read_bytes()
        f, of = np.frombuffer(raw, np.float32, n * 30), np.frombuffer(raw, np.uint8, n, n * 120)
        got[who] = sum(len(q[0]) for q in raws) // 3
        raws.append((f[:n * 3].reshape(-1, 3), f[n * 3:n * 6].reshape(-1, 3), f[n * 6:n * 8].reshape(-1, 2), f[n * 8:].reshape(-1, 22), np.array([f'{who} {mats[k]}' for k in of[::3]])))
    pos, nor, uv, pull, part = (np.concatenate(q) for q in zip(*raws))
    n, uv, high = len(pos), uv.copy(), pos.reshape(-1, 3, 3).mean(1)[:, 1]
    # The hands come from the game's own figures, because those already hold weapons
    far, keep = ~(pull[:, HAND].sum(1).reshape(-1, 3).min(1) > HANDS), np.zeros(n // 3, bool)
    kind, sheet = np.full(n // 3, RAWS), Image.new('RGB', (WIDE, HIGH))
    t = uv.reshape(-1, 3, 2)
    t -= np.floor(t.mean(1, keepdims=True))
    for name, p, (x, y, w, h), (least, most), suit in layers:
        mine = np.nonzero(far & (part == f'{name} {p}') & (high > least) & (high < most))[0]
        img = read(name, p, 'color') if len(mine) else None
        if img is None:
            continue
        keep[mine] = True
        W, H = w * 2, h * 2
        a = np.asarray(img.resize((W, H), Image.LANCZOS), np.float32) / 255
        if p == 'body':
            for box in next(v for k, v in HIDE.items() if name.startswith(k)):
                x0, y0, x1, y1 = (int(v * W) for v in box[:4])
                if len(box) > 4:
                    dx, dy = int(box[4] * W), int(box[5] * H)
                    soft = Image.new('L', (x1 - x0, y1 - y0))
                    ImageDraw.Draw(soft).rounded_rectangle((8, 8, x1 - x0 - 8, y1 - y0 - 8), 14, 255)
                    s = np.asarray(soft.filter(ImageFilter.GaussianBlur(5)), np.float32)[..., None] / 255
                    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - s) + a[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy() * s
                else:
                    q = a[y0:y1, x0:x1]
                    a[y0:y1, x0:x1] = np.median(q.reshape(-1, 3), 0) * (1 + np.random.default_rng(1).normal(0, 0.05, q.shape[:2])[..., None])
        if name == 'Fire_Male_07':
            # Nothing on this suit is there to be seen: yellow and orange turn into worn steel
            loud = np.clip((a.max(2) - a.min(2) - 0.22) / 0.12, 0, 1)[..., None] * (p != 'head')
            a = a * (1 - loud) + (a.mean(2, keepdims=True) * [0.62, 0.62, 0.58] + 0.03) * loud
        shine = np.clip((a.min(2) - .45) / .15, 0, 1)[..., None] * (name == 'Medical_Female_03' and p == 'body')
        # Folds and seams from the picture of bumps
        b = read(name, p, 'normal') if suit != 'weave' else None
        if b is not None:
            m = np.asarray(b.resize((W, H), Image.LANCZOS), np.float32) / 127.5 - 1
            a = a * np.clip(0.62 + 0.38 * m[..., 2:] / np.maximum(1e-3, np.linalg.norm(m, axis=2, keepdims=True)), 0, 1)
        px = t[mine] * [W, H]
        px[..., 1] = H - px[..., 1]
        # What each triangle is made of, by the colour in its middle and where it is on the body
        soft = np.asarray(Image.fromarray((a * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(16 if p == 'body' else 6)), np.float32) / 255
        c = px.mean(1).astype(int)
        col = soft[c[:, 1].clip(0, H - 1), c[:, 0].clip(0, W - 1)]
        r, g, bl = col.T
        low = pos.reshape(-1, 3, 3)[mine].mean(1)[:, 1]
        skin = (r - bl > 0.13) & (r - g > 0.045) & (r > 0.22)
        dark = col.max(1) < 0.24
        u, v = c[:, 0] / W, c[:, 1] / H
        if suit:
            k = np.full(len(mine), WEB)
        elif name == 'Medical_Female_03':
            # Only the boots stay as they are. The bands that shine become much lighter than the cloth
            k = np.where((low < 0.13) & (col.max(1) < .22) | (p != 'body'), RAWS, CLOTH)
        elif whole == 'Hunter':
            k = np.full(len(mine), RAWS)
        elif p == 'head' and name == 'Military_Male_06':
            k = np.where((v > .47) & (u > .12) & (bl > r - .1), CLOTH, RAWS)
        elif p == 'head':
            k = np.where((v > .47) & (u > .12) & ~(skin & (v < .62)) & ((u > .33) | (v < .8)), CLOTH, RAWS) if name == 'Military_Male_05' else np.full(len(mine), RAWS)
        elif p != 'body' and name == 'Fire_Male_07':
            k = np.full(len(mine), RAWS)
        elif p != 'body':
            k = np.where((bl > r - (0.03 if name.startswith('Police') else 0.12)) & ~dark, CLOTH, RAWS)
        elif name.startswith('Military'):
            k = np.where(skin, SKIN, np.where((low < 0.24) & ((v > .42) | (abs(u - .5) < .2)), RAWS, np.where((bl > r - 0.045) | (abs(u - .5) > .23) | (name == 'Military_Male_05'), CLOTH, WEB)))
        elif name == 'Fire_Male_07':
            # The bottle on the back and the straps stay as they are
            k = np.where(((v < .47) & (abs(u - .5) < .235)) | ((low < 0.2) & (v > .68)), RAWS, CLOTH)
        elif name == 'Police_Male_02':
            k = np.where(skin, SKIN, np.where((abs(u - .5) < .21), WEB, CLOTH))
            k[(v > (np.where(abs(u - .5) > .21, .835, .74))) | ((low < 0.2) & (v > .42))] = RAWS
        else:
            jeans = name == 'Police_Male_06'
            k = np.where(skin, SKIN, np.where((low < 0.2) & (v > .44), RAWS, CLOTH))
            if jeans:
                k = np.where(skin, SKIN, np.where((low < 0.97) | (v < .035), RAWS, np.where((abs(u - .5) < .22) & (col.max(1) < 0.3), WEB, CLOTH)))
        kind[mine] = k
        # The same stuff gets the same brightness on everybody
        a, on = lin(a), Image.new('L', (W, H), 255)
        if suit:
            there, used = places(px, np.concatenate([pos.reshape(-1, 3, 3)[mine], nor.reshape(-1, 3, 3)[mine]], 2), W, H)
            a = sewn(suit, there[..., :3], there[..., 3:], used, a)
        d = ImageDraw.Draw(on)
        for q, z in sorted(zip(px, k), key=lambda e: e[1]):
            d.polygon([tuple(e) for e in q], fill=int(z), outline=int(z))
        on = np.asarray(on)
        lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        for z, want in ((CLOTH, 0.40), (WEB, 0.40)):
            s = on == z
            if s.any() and not suit:
                gain = want / np.average(lum[s])
                x1 = lum[s] * gain
                a[s] = np.where(x1 > 0.7, 0.7 + (x1 - 0.7) * 0.4, x1)[:, None]
        a = a * (1 - shine) + 0.95 * shine
        # Desert boots are too bright next to dark cloth
        if p == 'body' and name.startswith('Military'):
            s = on == RAWS
            a[s] *= [0.42, 0.40, 0.38]
        a = spread(a.astype(np.float32).reshape(H, W, 3)[:, :], on < 255) if W == H and (W & (W - 1)) == 0 else spread_any(a, on < 255)
        # Smaller, in light and not in numbers
        a = a.reshape(H // 2, 2, W // 2, 2, 3).mean((1, 3))
        sheet.paste(Image.fromarray((srgb(a) * 255).round().astype(np.uint8)), (x, y))
        q = t[mine]
        t[mine] = np.stack([(x + q[..., 0] * w) / WIDE, (y + (1 - q[..., 1]) * h) / HIGH], -1)
    # The head goes last, so that the game can leave it out when somebody wears a mask or a hat of their own
    top = pull[:, 5].reshape(-1, 3).mean(1) + np.where(np.char.endswith(part, ' head'), pull[:, 4].reshape(-1, 3).mean(1), 0) > 0.5
    ix = np.concatenate([np.nonzero(np.repeat(keep & on, 3))[0] for on in (~top, top)])
    two = np.argsort(-pull[ix], 1)[:, :2]
    w = np.take_along_axis(pull[ix], two, 1)
    w = np.round(w[:, 0] / w.sum(1) * 255)
    rows = np.concatenate([np.round(pos[ix] * 5000), np.round(nor[ix] * 100), np.round(uv[ix] * 8192), two, w[:, None], np.repeat(kind, 3)[ix][:, None]], 1).astype(np.int16)
    _, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    # Corners in the order in which the triangles use them
    order = np.argsort(first)
    to = np.empty_like(order)
    to[order] = np.arange(len(order))
    rows, index = rows[first[order]], to[back.reshape(-1)].astype(np.uint16)
    print(whole, 'triangles', len(index) // 3, 'corners', len(rows), 'skin, cloth, webbing, other', np.bincount(kind[keep], minlength=4))
    return sheet, rows, index, int((keep & ~top).sum()) * 3


def spread_any(a, on):
    """The same for a picture whose sides are not powers of two."""
    H, W = on.shape
    s = 2 ** int(np.ceil(np.log2(max(H, W))))
    b, m = np.zeros((s, s, 3), np.float32), np.zeros((s, s), bool)
    b[:H, :W], m[:H, :W] = a, on
    return spread(b, m)[:H, :W]


OUT.mkdir(exist_ok=True)
sheet, head, data = Image.new('RGB', (WIDE * 4, HIGH * 3)), [], b''
for i, name in enumerate(NAMES):
    img, rows, index, bare = person(name)
    sheet.paste(img, (i % 4 * WIDE, i // 4 * HIGH))
    head.append({'name': name, 'corners': len(rows), 'index': len(index), 'bare': bare, 'at': len(data)})
    data += rows.tobytes() + index.tobytes()
    data += bytes(-len(data) % 4)
sheet.save(OUT / 'people.jpg', quality=92, subsampling=0)
h = json.dumps(head).encode()
h += b' ' * (-len(h) % 4)
(OUT / 'people.gz').write_bytes(gzip.compress(len(h).to_bytes(4, 'little') + h + data, 9, mtime=0))
