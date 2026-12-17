import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Everything (three.js, fonts, styles) is inlined so dist/index.html can be
// opened by double-clicking it, with no server.
export default defineConfig({
  plugins: [viteSingleFile()],
  server: { port: 5199 },
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000, target: 'es2022' },
});
