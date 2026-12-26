"""Makes the Commander out of one of the people that people.py has put into people.gz, and adds them at the end.

    python3 unity/tools/commander.py        needs Pillow and numpy, can run again and again

Woodland camouflage that runs over all seams, rolled up sleeves, a black vest and boots, paint on the face, and a cap instead of the helmet.
"""
import gzip
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent / 'people'
SOLDIERS = Path(__file__).resolve().parents[2] / 'src/client/assets/soldiers.gz'
BASE, MINE, WIDE, HIGH, ROW = 7, 11, 1024, 2048, 12
HELMET, KIT = (640, 1024), 1664


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def color(h):
    return lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255)


def noise(p, size, seed):
    """Soft lumps in space, from 0 to 1, about `size` metres large."""
    g = np.random.default_rng(seed).random((32, 32, 32)).astype(np.float32)
    q = p / size + 100
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = np.where(a, f[..., 0], 1 - f[..., 0]) * np.where(b, f[..., 1], 1 - f[..., 1]) * np.where(c, f[..., 2], 1 - f[..., 2])
                out = out + w * g[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32]
    return out


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return (t * t * (3 - 2 * t))[..., None]


def woodland(p):
    """The print: light green, with large patches of sand, green, brown and a few of black."""
    q = p * [1, 1.25, 1]
    e = (noise(q, .012, 1) - .5) * .10
    c = np.broadcast_to(color('#6a7446'), p.shape)
    for size, seed, at, h in ((.085, 2, .56, '#b9ab7c'), (.10, 3, .50, '#3d4d2b'), (.075, 4, .58, '#5b4329'), (.06, 5, .68, '#1f261a')):
        c = c + (color(h) - c) * step(at, at + .025, noise(q, size, seed) * .75 + noise(q, size * .45, seed + 20) * .25 + e)
    return c


def soft(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def around(a, r):
    """The middle of a square of 2 r + 1 spots around each spot."""
    for k in (0, 1):
        q = np.cumsum(np.pad(a, [(r + 1, r) if i == k else (0, 0) for i in range(3)]), k, dtype=np.float64)
        a = np.take(q, range(2 * r + 1, q.shape[k]), k) - np.take(q, range(0, q.shape[k] - 2 * r - 1), k)
    return a / (2 * r + 1) ** 2


def places(px, val, W, H):
    """What the corners of the triangles say, for every spot of the picture between them."""
    out, on = np.zeros((H, W, val.shape[2]), np.float32), np.zeros((H, W), bool)
    for q, v in zip(px, val):
        x0, y0 = np.floor(q.min(0) - 2).astype(int).clip(0)
        x1, y1 = np.ceil(q.max(0) + 2).astype(int) + 1
        gx, gy = np.meshgrid(np.arange(x0, min(x1, W)) + .5, np.arange(y0, min(y1, H)) + .5)
        (ax, ay), (bx, by), (cx, cy) = q
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-6 or not gx.size:
            continue
        s, t = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d, ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        r = 1 - s - t
        inside = (s > -.01) & (t > -.01) & (r > -.01)
        part, seen = out[y0:y0 + gx.shape[0], x0:x0 + gx.shape[1]], on[y0:y0 + gx.shape[0], x0:x0 + gx.shape[1]]
        # A little beyond the edge too, where nothing else lies yet
        ok = inside | ((s > -.12) & (t > -.12) & (r > -.12) & ~seen)
        part[ok] = (s[..., None] * v[0] + t[..., None] * v[1] + r[..., None] * v[2])[ok]
        seen[inside] = True
    return out, np.abs(out).sum(2) > 0


def cap():
    """A cap with a visor. Gives places, directions, spots in the picture (free where the helmet was) and triangles."""
    pos, uv, tri = [], [], []

    def sheet(f, n, m, box, flip=False):
        at = len(pos)
        for j in range(m + 1):
            for i in range(n + 1):
                pos.append(f(i / n, j / m))
                uv.append(((box[0] + box[2] * i / n) / WIDE, (box[1] + box[3] * j / m) / HIGH))
        for j in range(m):
            for i in range(n):
                a, b = at + j * (n + 1) + i, at + (j + 1) * (n + 1) + i
                q = [(a, b, a + 1), (a + 1, b, b + 1)]
                tri.extend([t[::-1] for t in q] if flip else q)

    X, Z, Y, MID = .0925, .113, CROWN[1], CROWN[2]

    def dome(u, v):
        a, h = u * 2 * np.pi, v * np.pi / 2
        r = np.cos(h) ** .62
        front = max(0, -np.cos(a))
        return (np.sin(a) * X * r, Y + np.sin(h) * (.082 + .012 * front * (1 - v)), MID + np.cos(a) * Z * r)

    def visor(off):
        def f(u, v):
            a = np.pi + (u - .5) * 2.15
            k = v * .078 * np.cos((u - .5) * np.pi) ** .5
            x, z = np.sin(a) * X * .985, np.cos(a) * Z * .985
            return (x * (1 + v * .06), Y + .012 + off - k * .32 - (x / X) ** 2 * (.012 + .02 * v), MID + z - k)
        return f

    x, y = HELMET
    sheet(dome, 40, 10, (x + 4, y + 4, 376, 250))
    sheet(visor(.003), 20, 5, (x + 4, y + 264, 250, 120))
    sheet(visor(-.003), 20, 5, (x + 4, y + 394, 250, 120), True)
    pos_, tri_ = np.array(pos), np.array(tri)
    n = np.zeros_like(pos_)
    f = np.cross(pos_[tri_[:, 1]] - pos_[tri_[:, 0]], pos_[tri_[:, 2]] - pos_[tri_[:, 0]])
    for k in range(3):
        np.add.at(n, tri_[:, k], f)
    # Both ends of a ring are the same place
    for j in range(11):
        n[j * 41] = n[j * 41 + 40] = n[j * 41] + n[j * 41 + 40]
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    return pos_, n, np.array(uv), tri_


raw = gzip.decompress((HERE / 'people.gz').read_bytes())
long = int.from_bytes(raw[:4], 'little')
people = json.loads(raw[4:4 + long])[:MINE]
blob = raw[4 + long:]
cut = [blob[q['at']:q['at'] + q['corners'] * 24 + q['index'] * 2] for q in people]
rows = np.frombuffer(cut[BASE], np.int16, people[BASE]['corners'] * ROW).reshape(-1, ROW).astype(np.float64)
index = np.frombuffer(cut[BASE], np.uint16, people[BASE]['index'], people[BASE]['corners'] * 24).reshape(-1, 3).astype(int)
bare = people[BASE]['bare'] // 3
old = gzip.decompress(SOLDIERS.read_bytes())
info = json.loads(old[4:4 + int.from_bytes(old[:4], 'little')])
J, bones = {n: i for i, n in enumerate(info['joints'])}, np.array(info['bones']['warden'])

pos, nor, uv, kind = rows[:, :3] / 5000, rows[:, 3:6] / 100, rows[:, 6:8] / 8192, rows[:, 11].astype(int)
nor /= np.linalg.norm(nor, axis=1)[:, None]
spot = uv * [WIDE, HIGH]
helmet, kit, face = (spot[:, 0] >= HELMET[0]) & (spot[:, 1] >= 1024) & (spot[:, 1] < KIT), spot[:, 1] >= KIT, (spot[:, 0] < HELMET[0]) & (spot[:, 1] >= 1024) & (spot[:, 1] < KIT)
CROWN = (0, pos[face][:, 1].max() - .062, pos[face][:, 2].min() + .100)
print('head', pos[face].min(0), pos[face].max(0), 'cap at', CROWN)
off = (helmet | kit)[index].any(1)
part = np.arange(len(index)) >= bare
low, top = index[~off & ~part], index[~off & part]

# The arms below the elbow: how far down each corner is, and thinner where the sleeve is rolled away
fore = np.zeros(len(pos)) - 1
for s in ('Left', 'Right'):
    a, b = bones[J[s + 'ForeArm']], bones[J[s + 'Hand']]
    mine = np.isin(rows[:, 8], [J[s + 'ForeArm'], J[s + 'Hand']]) | (np.isin(rows[:, 9], [J[s + 'ForeArm']]) & (rows[:, 10] < 200))
    t = (pos - a) @ (b - a) / ((b - a) @ (b - a))
    fore[mine] = t[mine]
    line = a + t[:, None] * (b - a)
    k = np.where(t > .2, .74 + .27 * np.clip((t - .74) / .1, 0, 1), np.where(t > .02, 1.07, 1))
    pos[mine] = (line + (pos - line) * k[:, None])[mine]

img = np.asarray(Image.open(HERE / 'people.jpg').convert('RGB')).copy()
x, y = BASE % 4 * WIDE, BASE // 4 * HIGH
was = lin(img[y:y + HIGH, x:x + WIDE] / 255.).astype(np.float32)
used = np.concatenate([low, top])
there, on = places(spot[used], np.concatenate([pos, nor, fore[:, None], (kind == 2)[:, None], (kind == 3)[:, None]], 1)[used], WIDE, HIGH)
at, black, stay, arm = there[..., :3], there[..., 7] > .5, there[..., 8] > .5, there[..., 6]
lum = was @ np.array([.2126, .7152, .0722], np.float32)
# Folds without the squares of the old print
fold = np.clip((soft(srgb(lum), 5) / np.maximum(soft(srgb(lum), 40), .05)) ** 1.6, .45, 1.35)[..., None]
fine = np.clip(srgb(lum) / np.maximum(soft(srgb(lum), 12), .05), .5, 1.6)[..., None]
grain = 1 + .12 * (np.random.default_rng(3).random((HIGH, WIDE, 1)) - .5)
new = woodland(at) * fold * grain
new = np.where(black[..., None], color('#25272a') * fine * grain, new)
body = np.zeros((HIGH, WIDE), bool)
body[:1024] = True
# The vest, with rows of webbing that pouches hang on
vest = body & (arm < 0) & (at[..., 1] > 1.075) & (at[..., 1] < 1.40 - np.abs(at[..., 0]) * .2) & (np.abs(at[..., 0]) < .175)
rows_ = np.where((at[..., 1] / .038) % 1 < .55, 1.25, .8) * np.where(((np.arctan2(at[..., 0], np.abs(at[..., 2]) + .05) / .3) % 1 < .07) & ((at[..., 1] / .038) % 1 < .55), .6, 1)
new = np.where(vest[..., None], color('#232528') * rows_[..., None] * fold * grain, new)
boots = body & stay
new = np.where(boots[..., None], color('#1d1e20') * np.clip(srgb(lum) / np.maximum(soft(srgb(lum), 30), .05), .5, 2)[..., None], new)
# Skin, and the light inside of the sleeves where they are rolled up
flesh = color('#c08d6c') * (1 + .10 * (noise(at, .03, 9) - .5)[..., None]) * (1 + .05 * (noise(at, .004, 8) - .5)[..., None])
new = np.where((body & (arm > .2))[..., None], flesh, new)
# The gloves reach over the wrists
new = np.where((body & (arm > .66))[..., None], color('#232323') * np.where(np.abs(arm - .685) < .01, .6, 1)[..., None] * grain, new)
roll = body & (arm > .02) & (arm <= .2)
new = np.where(roll[..., None], color('#8d9c6c') * (.72 + .4 * np.abs(np.sin(arm * 52)))[..., None] * grain, new)
# The head: dark hair, and green and black stripes over the cheeks and the forehead
head = np.zeros((HIGH, WIDE), bool)
head[1024:KIT, :HELMET[0]] = True
hair = step(.0, .10, np.maximum(.52 - was[..., 2] ** (1 / 2.2) / np.maximum(was[..., 0] ** (1 / 2.2), .02), .33 - srgb(lum)))
hair = hair * (there[..., 1] > 1.56)[..., None] * ((there[..., 2] > -.075) | (there[..., 1] > 1.70))[..., None]
look = was * (1 - hair) + np.minimum(lum, .5)[..., None] * [.20, .125, .08] * hair
px, py = np.abs(at[..., 0]), at[..., 1] + (noise(at, .012, 11) - .5) * .008
eye = CROWN[1] - .035
for shift, h in ((0, '#3f5a2a'), (-.013, '#23281c'), (-.024, '#5d6d3c')):
    s = step(0, .003, .0052 - np.abs(py - (eye - .026 + shift + (px - .045) * .55)))[..., 0] * step(.020, .026, px)[..., 0] * step(-.074, -.064, -px)[..., 0]
    look = look + (color(h) - look) * (s * (there[..., 5] < .25) * .8)[..., None]
new = np.where(head[..., None], look, new)

# The cap lies where the picture of the helmet was
cp, cn, cu, ct = cap()
where, over = places((cu * [WIDE, HIGH])[ct], np.concatenate([cp, cn], 1)[ct], WIDE, HIGH)
hat = woodland(where[..., :3]) * grain
turn = np.arctan2(where[..., 0], where[..., 2] - CROWN[2])
up = where[..., 1] - CROWN[1]
sew = np.minimum(np.abs((turn / (np.pi / 3)) % 1 - .5), 1)
hat = hat * np.where((sew < .012) & (up > .018), .55, 1)[..., None] * np.where(np.abs(up - .018) < .0012, .6, 1)[..., None]
box = np.zeros((HIGH, WIDE), bool)
box[HELMET[1]:HELMET[1] + 255, HELMET[0]:] = True
brim = np.zeros((HIGH, WIDE), bool)
brim[HELMET[1] + 255:KIT, HELMET[0]:] = True
hat = np.where(brim[..., None], woodland(where[..., :3]) * grain * (1 - .4 * (np.abs(np.sin((where[..., 2]) * 420)) < .16))[..., None], hat)
new = np.where((over & (box | brim))[..., None], hat, new)
on |= over & (box | brim)

# Whatever nobody uses gets the colour of what is next to it
full, w = new * on[..., None], on.astype(np.float32)
for r in (2, 5, 12, 30, 80):
    a, b = around(full, r), around(w[..., None], r)[..., 0]
    more = (w == 0) & (b > 1e-4)
    full[more], w[more] = a[more] / b[more][:, None], 1
x, y = MINE % 4 * WIDE, MINE // 4 * HIGH
img[y:y + HIGH, x:x + WIDE] = (srgb(full) * 255).round().astype(np.uint8)
Image.fromarray(img).save(HERE / 'people.jpg', quality=92, subsampling=0)

rows[:, :3] = np.round(pos * 5000)
rows[:, 11] = 0
extra = np.zeros((len(cp), ROW))
extra[:, :3], extra[:, 3:6], extra[:, 6:8] = np.round(cp * 5000), np.round(cn * 100), np.round(cu * 8192)
extra[:, 8] = extra[:, 9] = J['Head']
extra[:, 10] = 255
every = np.concatenate([rows, extra])
tris = np.concatenate([low, top, ct + len(rows)])
names, back = np.unique(tris, return_inverse=True)
people.append({'name': 'Commander', 'corners': len(names), 'index': tris.size, 'bare': low.size})
cut.append(every[names].astype(np.int16).tobytes() + back.reshape(-1).astype(np.uint16).tobytes())
data = b''
for q, c in zip(people, cut):
    q['at'] = len(data)
    data += c + bytes(-len(c) % 4)
h = json.dumps(people).encode()
h += b' ' * (-len(h) % 4)
(HERE / 'people.gz').write_bytes(gzip.compress(len(h).to_bytes(4, 'little') + h + data, 9, mtime=0))
print('triangles', len(tris), 'corners', len(names))
