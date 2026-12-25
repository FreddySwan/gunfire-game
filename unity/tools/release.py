"""Puts an APK where installed copies of the game find it. It is cut into pieces, because GitHub takes no files above 100 MB and a broken download goes on with the last piece.
Run: python release.py <apk> <version> <folder that the game server serves>"""
import hashlib, json, sys
from pathlib import Path

EACH = 20_000_000
apk, version, public = Path(sys.argv[1]).read_bytes(), sys.argv[2], Path(sys.argv[3])
to = public / 'app'
to.mkdir(parents=True, exist_ok=True)
for old in to.iterdir(): old.unlink()
for k in range(0, len(apk), EACH): (to / f'gunfire-{version}.apk.{k // EACH + 1}').write_bytes(apk[k:k + EACH])
(public / 'app.json').write_text(json.dumps({'version': version, 'path': f'/app/gunfire-{version}.apk.', 'each': EACH, 'size': len(apk), 'sha256': hashlib.sha256(apk).hexdigest()}, indent=1) + '\n')
print(version, len(apk), 'bytes in', len(list(to.iterdir())), 'pieces')
