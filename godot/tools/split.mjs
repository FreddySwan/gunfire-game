// Cuts large files of the browser build into pieces, for hosts that take no file over 32 MB: node godot/tools/split.mjs godot/build/web
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2], PIECE = 20 * 1024 * 1024, parts = {};
for (const name of ['index.wasm', 'index.pck']) {
  const file = join(dir, name); if (!existsSync(file)) continue;
  const all = readFileSync(file); parts[name] = Math.ceil(all.length / PIECE);
  for (let k = 0; k < parts[name]; k++) writeFileSync(join(dir, `${name.replace('.', '-')}-${k}.bin`), all.subarray(k * PIECE, (k + 1) * PIECE));
  rmSync(file);
}
const page = join(dir, 'index.html'), html = readFileSync(page, 'utf8');
if (!html.includes('const PARTS = {};')) throw new Error('This build is already cut, or has another page');
writeFileSync(page, html.replace('const PARTS = {};', `const PARTS = ${JSON.stringify(parts)};`));
console.log(parts);
