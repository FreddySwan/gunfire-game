import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const solo = !!process.env.SOLO;
export default defineConfig({
  define: { __SOLO__: JSON.stringify(solo) },
  // The page in one file carries the small pictures only.
  resolve: { alias: [{ find: /^#hi\/(surf|sky)/, replacement: fileURLToPath(new URL(`./src/client/assets/$1/${solo ? 'lo' : 'hi'}`, import.meta.url)) }] },
  plugins: solo ? [viteSingleFile()] : [],
  build: { outDir: 'dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1200,
    // Installed Android apps keep a copy of the files they know by their ending (BUILT in GameFiles.java), and .gz is not among them.
    // aapt would also unpack such files and rename them.
    // Phones never ask for the large pictures, so those get a name with dots that the apps do not know and leave alone.
    rolldownOptions: solo ? {} : { output: { assetFileNames: (a) => (a.originalFileNames.some((f) => /assets\/(surf|sky)\/hi\//.test(f)) ? 'assets/[name].hi.[hash][extname]' : `assets/[name]-[hash]${a.names[0]?.endsWith('.gz') ? '.wasm' : '[extname]'}`) } } },
  server: { proxy: { '/api': 'http://localhost:8080', '/ws': { target: 'ws://localhost:8080', ws: true } } },
});
