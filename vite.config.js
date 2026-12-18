import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A browser shows nothing of a page until it has read all of its <head>, and that is where the build puts the game: the script and
// the stylesheet, fonts and all. This moves both to the end of the <body>, behind the loading screen, which is in the page itself
// and so is up while the rest is still on its way. Nothing else changes: a module script waits for the whole page either way.
const loaderFirst = () => ({
  name: 'loader-first',
  enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) {
    for (const file of Object.values(bundle)) {
      if (!file.fileName.endsWith('.html')) continue;
      const styles = [], scripts = [];
      const rest = file.source.replace(/<script type="module"[^>]*>[\s\S]*?<\/script>|<style rel="stylesheet"[^>]*>[\s\S]*?<\/style>/g, (m) => { (m.startsWith('<style') ? styles : scripts).push(m); return ''; });
      if (!rest.includes('</body>')) this.error('loader-first: no </body> to put the game before');
      file.source = rest.replace('</body>', () => `${[...styles, ...scripts].join('\n')}\n</body>`);
    }
  } },
});

// Everything (three.js, fonts, styles) is inlined so dist/index.html can be
// opened by double-clicking it, with no server.
export default defineConfig({
  plugins: [viteSingleFile(), loaderFirst()],
  server: { port: 5199 },
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000, target: 'es2022' },
});
