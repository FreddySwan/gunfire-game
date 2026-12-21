import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const solo = !!process.env.SOLO;
export default defineConfig({
  define: { __SOLO__: JSON.stringify(solo) },
  plugins: solo ? [viteSingleFile()] : [],
  build: { outDir: 'dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { proxy: { '/api': 'http://localhost:8080', '/ws': { target: 'ws://localhost:8080', ws: true } } },
});
