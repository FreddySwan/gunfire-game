"""Packs Poly Haven textures (CC0) for the game. Run: python textures.py <folder with downloads> <src/client/assets>

Every surface becomes two pictures: colour, and normal x, normal y with roughness in blue.
Skies keep their upper half and squeeze the light into eight bits: v = (c / (c + 1)) ^ (1 / 2.2)."""
import os, sys
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor

SRC, OUT = sys.argv[1:3]
TILES = '''concrete_wall_008 concrete_wall_006 plastered_wall_04 factory_brick worn_corrugated_iron rusty_painted_metal mixed_brick_wall
damaged_plaster rough_plaster_broken cracked_concrete_wall sandstone_blocks_05 blue_plaster_weathered white_sandstone_bricks red_brick_plaster_patch_02
weathered_planks container_side brown_planks_09 hessian_230 rust_coarse_01 green_metal_rust
asphalt_02 gravel_concrete_03 concrete_pavement damaged_concrete_floor cobblestone_04 dry_ground_rocks sandy_gravel coast_sand_01 snow_02 asphalt_snow rock_face rocks_ground_02'''.split()
# Neutral, so that the game can dye them.
GREY = {'container_side', 'rusty_painted_metal'}
# Four models share one picture.
ATLAS = {
    'props0': ['Barrel_01/Barrel_01_explosive', 'old_military_crate/old_military_crate', 'wooden_military_crate/wooden_military_crate', 'concrete_road_barrier_02/concrete_road_barrier_02'],
    'props1': ['utility_box_02/utility_box_02', 'exterior_aircon_unit/exterior_aircon_unit_rusted_01', 'industrial_wall_lamp/industrial_wall_lamp', 'metal_jerrycan_green/metal_jerrycan_green'],
    'props2': ['old_tyre/old_tyre', 'metal_trash_can/metal_trash_can_rust', 'wooden_crate_02/wooden_crate_02', 'portable_generator/portable_generator'],
    'props3': ['rollershutter_window_01/rollershutter_window_01', 'rollershutter_window_01/rollershutter_window_01_graffiti', 'ammo_box/ammo_box', 'small_lpg_tank/small_lpg_tank'],
    'arms0': ['wooden_military_crate/wooden_military_crate', 'machete/machete', 'hatchet/hatchet', 'bolt_action_rifle_7_62/bolt_action_rifle_7_62_accesories'],
}
# Weapons that fill a picture of their own
ALONE = {'arms1': 'service_pistol/service_pistol', 'arms2': 'bolt_action_rifle_7_62/bolt_action_rifle_7_62'}
SKIES = {'harbour': 'table_mountain_1', 'bazaar': 'qwantani_dusk_2', 'glacier': 'snow_field', 'brine': 'wasteland_clouds', 'fair': 'rustig_koppie', 'peak': 'kloofendal_48d_partly_cloudy'}

def read(p):
    a = cv2.imread(p, cv2.IMREAD_COLOR); assert a is not None, p; return a

def pack(diff, nor, arm, grey=False):
    ao = arm[..., 2:3].astype(np.float32) / 255
    d = diff.astype(np.float32) * (0.35 + 0.65 * ao)
    if grey:
        l = d.mean(2, keepdims=True); d = np.repeat(l * (165 / l.mean()), 3, 2)
    n = np.dstack([arm[..., 1], nor[..., 1], nor[..., 2]])  # blue: roughness, green: y, red: x
    return np.clip(d, 0, 255).astype(np.uint8), n

def save(name, d, n):
    for tag, s, q in (('hi', 1024, 74), ('lo', 512, 74)):
        os.makedirs(f'{OUT}/surf/{tag}', exist_ok=True)
        for k, a in (('a', d), ('n', n)):
            b = a if a.shape[0] == s else cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA)
            cv2.imwrite(f'{OUT}/surf/{tag}/{name}_{k}.webp', b, [cv2.IMWRITE_WEBP_QUALITY, q])

def tile(name):
    p = f'{SRC}/tex/{name}_'; save(name, *pack(read(p + 'diff.jpg'), read(p + 'nor.jpg'), read(p + 'arm.jpg'), name in GREY))

def atlas(name):
    D, N = np.zeros((1024, 1024, 3), np.uint8), np.zeros((1024, 1024, 3), np.uint8)
    for k, id in enumerate(ATLAS[name]):
        m, base = id.split('/'); t = [read(f'{SRC}/model/{m}/textures/{base if x == "diff" else base.replace("_graffiti", "")}_{x}_1k.jpg') for x in ('diff', 'nor_gl', 'arm')]
        t = [cv2.resize(a, (512, 512), interpolation=cv2.INTER_AREA) for a in t]; d, n = pack(*t)
        y, x = (k // 2) * 512, (k % 2) * 512; D[y:y + 512, x:x + 512] = d; N[y:y + 512, x:x + 512] = n
    save(name, D, N)

# Cloth, leather and wood of soldiers and weapons: name in the game -> texture. All but the wood are neutral, so that the game can dye them.
GEAR = {'cloth': 'terlenka', 'cordura': 'rough_linen', 'knit': 'knitted_fleece', 'leather': 'fabric_leather_02', 'walnut': 'dark_wood'}

def gear(name):
    p = f'{SRC}/tex/{GEAR[name]}_'; d, n = pack(read(p + 'diff.jpg'), read(p + 'nor.jpg'), read(p + 'arm.jpg'), name != 'walnut')
    if name == 'leather': d = np.clip((d.astype(np.float32) - 165) * .55 + 165, 0, 255).astype(np.uint8)
    save(name, d, n)

def alone(name):
    m, b = ALONE[name].split('/'); save(name, *pack(*[read(f'{SRC}/model/{m}/textures/{b}_{x}_1k.jpg') for x in ('diff', 'nor_gl', 'arm')]))

def made(name):
    """Gun metal and plastic: even finishes with wear, drawn here."""
    g = np.random.default_rng(4); S = 1024
    def cloud(s, r=g):  # Soft noise that repeats at the edges
        a = np.fft.ifft2(np.fft.fft2(r.standard_normal((S, S))) * np.exp(-(np.hypot(*np.meshgrid(np.fft.fftfreq(S), np.fft.fftfreq(S))) * s) ** 2 * 20)).real; return ((a - a.mean()) / a.std()).astype(np.float32)
    marks = np.zeros((S, S), np.float32)
    for _ in range(520 if name == 'steel' else 90):
        x, y = g.integers(0, S, 2); a = g.normal(0, .5) + (0 if g.random() < .7 else 1.2); l = g.exponential(45) + 6; cv2.line(marks, (int(x), int(y)), (int(x + l * np.cos(a)), int(y + l * np.sin(a))), float(g.uniform(.2, 1)), 1, cv2.LINE_AA)
    if name == 'steel': tone = 160 + cloud(2.2) * 2.2 + cloud(60) * 5 + marks * 34; rough = .40 + cloud(34) * .045 + cloud(3) * .018 - marks * .1; high = cloud(1.2) * .10 + marks * -.5
    else: tone = 160 + cloud(3) * 2.4 + cloud(70) * 4 + marks * 16; rough = .62 + cloud(44) * .05 - marks * .06; high = np.clip(cloud(1.5), -1, 1.4) * .55
    n = np.dstack([rough.clip(.1, 1), .5 + cv2.Sobel(high, -1, 0, 1) * .03, .5 - cv2.Sobel(high, -1, 1, 0) * .03]); save(name, np.repeat(tone[..., None], 3, 2).clip(0, 255).astype(np.uint8), (n * 255).clip(0, 255).astype(np.uint8))

def sky(name):
    h = cv2.imread(f'{SRC}/hdr/{SKIES[name]}_puresky_4k.hdr', -1).astype(np.float32); H = h.shape[0] // 2; up = h[:H]
    k = 0.9 / np.median(up.mean(2)); l = cv2.GaussianBlur(up.mean(2), (0, 0), 6); y, x = np.unravel_index(np.argmax(l), l.shape)
    print(name, 'height of the sun %.1f, turn %.4f' % (90 * (1 - y / H), x / h.shape[1]), 'horizon', (up[-40:-10].reshape(-1, 3).mean(0) * k)[::-1].round(2), 'top', (up[:200].reshape(-1, 3).mean(0) * k)[::-1].round(2))
    c = up * k; v = (c / (c + 1)) ** (1 / 2.2)
    for tag, w in (('hi', 4096), ('lo', 2048)):
        os.makedirs(f'{OUT}/sky/{tag}', exist_ok=True)
        cv2.imwrite(f'{OUT}/sky/{tag}/{name}.webp', np.clip(cv2.resize(v, (w, w // 4), interpolation=cv2.INTER_AREA) * 255 + 0.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 93])

ONLY = sys.argv[3:]  # 'gear' leaves the maps alone
with ThreadPoolExecutor(4) as ex:
    jobs = [ex.submit(gear, g) for g in GEAR] + [ex.submit(made, m) for m in ('steel', 'polymer')] + [ex.submit(atlas, 'arms0')] + [ex.submit(alone, a) for a in ALONE]
    if 'gear' not in ONLY: jobs += [ex.submit(tile, t) for t in TILES] + [ex.submit(atlas, a) for a in ATLAS if a != 'arms0'] + [ex.submit(sky, s) for s in SKIES]
    for r in jobs: r.result()
