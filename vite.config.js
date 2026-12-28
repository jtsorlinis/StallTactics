import { readFileSync, readdirSync } from 'node:fs';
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

// three.js and the lettering may be passed on only along with their licences, so the page carries them, and the credits show them.
const licences = () => ({
  name: 'licences',
  transformIndexHtml() {
    const read = ([name, dir]) => {
      const lines = readFileSync(new URL(`./node_modules/${dir}/LICENSE`, import.meta.url), 'utf8').trim().split('\n').map((l) => l.trim()).filter((l) => !/^-{5,}$/.test(l));
      return `${name}\n\n${lines.reduce((s, l, i) => s + (i && l && lines[i - 1] && !/^[A-Z &]+$/.test(lines[i - 1]) ? ' ' : i ? '\n' : '') + l, '')}`; // each paragraph on one line, to be wrapped to fit
    };
    return [{ tag: 'script', attrs: { type: 'text/plain', id: 'licences' }, children: [['three.js', 'three'], ['Overpass', '@fontsource-variable/overpass']].map(read).join('\n\n\n').replace(/\n{4,}/g, '\n\n\n'), injectTo: 'body' }];
  },
});

// A separate, optional edition for playing from disk with the recorded songs.
// Keep them out of the module and the JS parser. An inert tag per song lets
// the player read just the one it needs, with no file requests or server.
const portable = () => ({
  name: 'portable',
  apply: (_, env) => env.mode === 'portable',
  config: () => ({ build: { copyPublicDir: false }, define: { 'import.meta.env.VITE_SCORES_URL': '""' } }),
  transformIndexHtml(html) {
    const music = new URL('./public/music/', import.meta.url);
    const tracks = readdirSync(music).filter(f => /^\d\d-[a-z0-9-]+\.m4a$/.test(f)).sort();
    return {
      html: html.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, ''),
      tags: tracks.map(file => ({
        tag: 'script', attrs: { id: 'song-' + file.slice(0, -4), type: 'text/plain' },
        children: 'data:audio/mp4;base64,' + readFileSync(new URL(file, music), 'base64'),
        injectTo: 'body',
      })),
    };
  },
});

// Everything (three.js, fonts, styles) is inlined so dist/index.html can be
// opened by double-clicking it, with no server.
export default defineConfig({
  plugins: [licences(), portable(), viteSingleFile(), loaderFirst()],
  server: { port: 5199 },
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000, target: 'es2022' },
});
