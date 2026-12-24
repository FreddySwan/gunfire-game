// Bundles bake.ts with the client's own code and runs it in Node. Nothing here needs a graphics card.
//   node godot/tools/bake.mjs
import { build } from 'esbuild';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..'), out = resolve(root, 'node_modules/.cache/godot-bake.mjs');
mkdirSync(dirname(out), { recursive: true });
const client = {
  name: 'client', setup(b) {
    b.onResolve({ filter: /\?(url|raw)$/ }, (a) => ({ path: resolve(a.resolveDir, a.path.replace(/\?.*$/, '')), namespace: 'link' }));
    b.onLoad({ filter: /.*/, namespace: 'link' }, (a) => ({ contents: `export default ${JSON.stringify(a.path)}`, loader: 'js' }));
    // Pictures are packed separately. Here a surface is only a name with a number.
    b.onLoad({ filter: /client\/kit\.ts$/ }, (a) => ({ loader: 'ts', contents: readFileSync(a.path, 'utf8').replace(/import\.meta\.glob\([^)]*\)/g, '({})').replace('export class Surfaces', 'class PaintedSurfaces')
      + `\nexport class Surfaces { static all = ['plain']; a = null as never; n = null as never; ready = Promise.resolve(); get names() { return Surfaces.all; } constructor(names: string[]) { for (const n of names) if (!Surfaces.all.includes(n)) Surfaces.all.push(n); } layer(name: string) { const k = Surfaces.all.indexOf(name); if (k < 0) throw new Error('No surface ' + name); return k; } dispose() {} }\nvoid PaintedSurfaces;` }));
    b.onLoad({ filter: /client\/level\.ts$/ }, (a) => ({ loader: 'ts', contents: readFileSync(a.path, 'utf8') + '\nexport { land, plan, fences, BARRIER };' }));
  },
};
await build({ entryPoints: [resolve(here, 'bake.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, plugins: [client], define: { __SOLO__: 'false' }, logLevel: 'warning' });
await import(pathToFileURL(out).href);
