"""Pictures for the parts of houses and the furniture, from Poly Haven models (CC0).
    python3 unity/tools/pieces.py <folder with downloads>      needs Pillow and numpy. Shapes: pieces.mjs"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

SRC, HERE = Path(sys.argv[1]) / 'model', Path(__file__).parent
atlas = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{ ATLAS }} from '{HERE}/house/list.mjs'; console.log(JSON.stringify(ATLAS))"], capture_output=True, check=True, text=True).stdout)
found = {}
for f in SRC.glob('*/m.gltf'):
    d = json.loads(f.read_text()); pic = lambda t: f.parent / d['images'][d['textures'][t['index']]['source']]['uri']
    for m in d['materials']:
        p = m.get('pbrMetallicRoughness', {})
        if 'baseColorTexture' in p: found.setdefault(re.sub(r'\.\d+$|_1$', '', m['name']), (pic(p['baseColorTexture']), pic(m['normalTexture']) if 'normalTexture' in m else None, pic(p['metallicRoughnessTexture']) if 'metallicRoughnessTexture' in p else None))
# Doors and windows get the colour of their house, so their picture is neutral
GREY = {'modular_urban_apartments_facade_objects': 175}

def picture(name, size):
    look, bumps, arm = (np.asarray(Image.open(p).convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) if p else None for p in found[name])
    if name in GREY:
        l = look.mean(2, keepdims=True); look = np.repeat(np.clip((l - np.median(l)) * 1.5 + GREY[name], 40, 250), 3, 2)
    # Bumps are painted in, as if light came from above, and corners are darker
    if bumps is not None: look = look * (1 + 0.55 * np.clip((bumps[..., 1:2] - 128) / 128, -0.7, 0.7) + 0.12 * (bumps[..., :1] - 128) / 128)
    if arm is not None and arm[..., 0].min() < 250: look = look * (0.45 + 0.55 * arm[..., :1] / 255)
    return Image.fromarray(np.clip(look, 0, 255).astype(np.uint8))

for layer, names in atlas.items():
    if len(names) == 1: sheet = picture(names[0], 1024)
    else:
        sheet = Image.new('RGB', (1024, 1024))
        for k, n in enumerate(names): sheet.paste(picture(n, 512), (k % 2 * 512, k // 2 * 512))
    sheet.save(HERE / f'surf/{layer}.webp', quality=88); print(layer, names)
