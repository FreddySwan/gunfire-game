// Puts the maps next to the browser build and cuts its large files into pieces, for hosts that take no file over 32 MB: node godot/tools/split.mjs godot/build/web
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dir = process.argv[2], PIECE = 20 * 1024 * 1024, parts = {};
/** Writes a file under a name that changes with what is in it. A new version can then lie next to an old one that somebody is still playing. */
const put = (name, all) => { const file = `${name.replace('.bin', '').replace('.', '-')}-${createHash('sha256').update(all).digest('hex').slice(0, 8)}.bin`; writeFileSync(join(dir, file), all); return file; };
for (const name of ['index.wasm', 'index.pck']) {
  const file = join(dir, name); if (!existsSync(file)) continue;
  const all = readFileSync(file); parts[name] = [];
  for (let k = 0; k * PIECE < all.length; k++) parts[name].push(put(name, all.subarray(k * PIECE, (k + 1) * PIECE)));
  rmSync(file);
}
// The game loads each map when somebody wants to play on it
for (const { id } of JSON.parse(readFileSync(new URL('../baked/maps.json', import.meta.url), 'utf8'))) parts[`map-${id}.bin`] = [put(`map-${id}.bin`, readFileSync(new URL(`../baked/${id}.bin`, import.meta.url)))];
// All sounds in one file: how long the list is, the list with the start and length of each sound, then the sounds as numbers of 16 bits
const list = {}, waves = [], sounds = new URL('../baked/sound/', import.meta.url); let at = 0;
for (const f of readdirSync(sounds).filter((q) => q.endsWith('.wav')).sort()) {
  const raw = readFileSync(new URL(f, sounds)); let from = 12; while (raw.toString('latin1', from, from + 4) !== 'data') from += 8 + raw.readUInt32LE(from + 4);
  const rate = raw.readUInt32LE(24), wave = raw.subarray(from + 8, from + 8 + raw.readUInt32LE(from + 4)); if (raw.readUInt16LE(22) !== 1 || raw.readUInt16LE(34) !== 16) throw new Error(`${f} is not one channel of 16 bits`);
  list[f.slice(0, -4)] = [at, wave.length / 2, rate]; waves.push(wave); at += wave.length / 2;
}
const text = Buffer.from(JSON.stringify(list)), head = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4, ' '); head.writeUInt32LE(head.length - 4); text.copy(head, 4); parts['sounds.bin'] = [put('sounds.bin', Buffer.concat([head, ...waves]))];
// The page plays the music from the files of the browser game
for (const f of ['menu.mp3', 'base.mp3', 'drums.mp3', 'hook.mp3', 'stings.mp3', 'stings.json']) copyFileSync(new URL(`../../src/client/assets/sound/${f}`, import.meta.url), join(dir, f));
// The engine sends the place in every sound to the page 375 times a second. A few times are enough, and leave the page time to draw
const worklet = join(dir, 'index.audio.position.worklet.js'), code = readFileSync(worklet, 'utf8'), post = "this.port.postMessage({ type: 'position', data: this.position });";
if (!code.includes(post)) throw new Error('The engine reports the place in sounds in another way now');
writeFileSync(worklet, code.replace(post, `if ((this.count = (this.count || 0) + 1) % 64 === 1) ${post}`));
const page = join(dir, 'index.html'), html = readFileSync(page, 'utf8');
if (!html.includes('const PARTS = {};')) throw new Error('This build is already cut, or has another page');
writeFileSync(page, html.replace('const PARTS = {};', `const PARTS = ${JSON.stringify(parts)};`));
console.log(parts);
