import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const solo = !!process.env.SOLO;
export default defineConfig({
  define: { __SOLO__: JSON.stringify(solo) },
  // The page in one file carries the small pictures only.
  resolve: { alias: [{ find: /^#hi\/(surf|sky)/, replacement: fileURLToPath(new URL(`./src/client/assets/$1/${solo ? 'lo' : 'hi'}`, import.meta.url)) }] },
  plugins: solo ? [viteSingleFile()] : [],
  build: { outDir: 'dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { proxy: { '/api': 'http://localhost:8080', '/ws': { target: 'ws://localhost:8080', ws: true } } },
});
