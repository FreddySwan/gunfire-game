"""Takes what the rules read out of the baked files, without anything that is only drawn. The game server starts matches from these.

    python3 unity/tools/arena.py <folder>        run after bake.mjs
"""
import gzip
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BAKED, MAPS = ROOT / 'Assets/Resources/Baked', ROOT / 'Assets/StreamingAssets/maps'
RULES = 'weapons skills classes nades roofs'.split()
PLAIN = 'id name w h snow props goals spawns ammoSpots crateSpots racks cars points items decoys posts blocks dens'.split()
BYTES = 'heights floor edges inside easy kinds routes'.split()


def read(path):
    raw = path.read_bytes()
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    size = struct.unpack('<i', raw[:4])[0]
    return json.loads(raw[4:4 + size]), raw[4 + size:]


def write(path, head, body=b''):
    text = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode()
    # Numbers inside have to start where they can be read as numbers
    text += b' ' * (-len(text) % 4)
    path.write_bytes(gzip.compress(struct.pack('<i', len(text)) + text + body, 9, mtime=0))


out = Path(sys.argv[1])
(out / 'maps').mkdir(parents=True, exist_ok=True)
head, _ = read(BAKED / 'men.bytes')
write(out / 'rules.bin', {k: head[k] for k in RULES})
maps = json.loads((BAKED / 'maps.json').read_text())
(out / 'maps.txt').write_text('\n'.join(m['id'] for m in maps))
for m in maps:
    head, body = read(MAPS / f"{m['id']}.bin")
    small, kept = {k: head[k] for k in PLAIN if k in head}, b''
    for k in BYTES:
        at, size = head[k][:2]
        small[k] = [len(kept), size]
        kept += body[at:at + size]
        kept += b'\0' * (-len(kept) % 4)
    if head.get('land'):
        at, size = head['land']['y'][:2]
        small['land'] = {'w': head['land']['w'], 'y': [len(kept), size]}
        kept += body[at:at + size]
        kept += b'\0' * (-len(kept) % 4)
    write(out / f"maps/{m['id']}.bin", small, kept)
print(sum(f.stat().st_size for f in out.rglob('*.bin')) // 1024, 'KB')
