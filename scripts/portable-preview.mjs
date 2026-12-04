// Build a single-file review of the real product or studio, including its offline images and fonts.
import { build } from 'vite';
import { createRequire } from 'node:module';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const [mode, output] = process.argv.slice(2);
if (!['app', 'sample', 'studio', 'menu', 'home', 'interactions'].includes(mode) || !output) throw Error('Usage: node scripts/portable-preview.mjs app|sample|studio|menu|home|interactions destination.html');
const require = createRequire(import.meta.url);
const photos = {};
for (const folder of ['capsule', 'stage', 'editorial']) {
  for (const file of await readdir(join(root, 'public/media', folder))) {
    if (!file.endsWith('.webp')) continue;
    const path = '/media/' + folder + '/' + file;
    photos[path] = 'data:image/webp;base64,' + (await readFile(join(root, 'public', path))).toString('base64');
  }
}
const studio = mode !== 'app';
const result = await build({
  root, configFile: false, logLevel: 'warn',
  define: { 'import.meta.env.VITE_BELLO_DESIGN_STUDIO': JSON.stringify(studio ? '1' : '0') },
  plugins: [{
    name: 'portable-images', enforce: 'pre',
    resolveId(id) { if (id === 'react/jsx-runtime') return '\0bello-preview-jsx'; },
    load(id) {
      if (id !== '\0bello-preview-jsx') return;
      return `import original from ${JSON.stringify(require.resolve('react/jsx-runtime'))};
        const wrap = fn => (tag, props, key) => {
          const src = tag === 'img' && props && window.belloReviewPhotos[props.src];
          return fn(tag, src ? {...props, src} : props, key);
        };
        export const jsx = wrap(original.jsx), jsxs = wrap(original.jsxs), Fragment = original.Fragment;`;
    },
  }],
  build: { write: false, cssCodeSplit: false, modulePreload: false, assetsInlineLimit: 5000000,
    rolldownOptions: { input: join(root, 'main.tsx'), output: { codeSplitting: false } } },
});
const chunks = result.output.filter(x => x.type === 'chunk');
if (chunks.length !== 1) throw Error('Expected one executable chunk');
let css = result.output.find(x => x.type === 'asset' && x.fileName.endsWith('.css')).source;
for (const [, path] of css.matchAll(/url\(["']?(\/(?:fonts|media)\/[^)"']+)["']?\)/g)) {
  if (!css.includes(path)) continue;
  const mime = extname(path) === '.woff2' ? 'font/woff2' : 'image/webp';
  const value = photos[path] ?? 'data:' + mime + ';base64,' + (await readFile(join(root, 'public', path))).toString('base64');
  css = css.replaceAll(path, value);
}
const script = chunks[0].code.replace(/<\/script/gi, '<\\/script');
const template = await readFile(join(root, 'index.html'), 'utf8');
const init = mode === 'sample' ? "window.belloPortableTrial='sample';" : mode === 'interactions'  ? "window.belloMenuReview=true;if(!location.hash && !window.name.startsWith('bello-studio-frame-'))window.belloStart='home-interactions';" : mode === 'home' ? "window.belloMenuReview=true;if(!location.hash && !window.name.startsWith('bello-studio-frame-'))window.belloStart='home';" : mode === 'menu' ? "window.belloMenuReview=true;if(!location.hash && !window.name.startsWith('bello-studio-frame-'))window.belloStart='menu-study';" : studio ? "if(!location.hash && !window.name.startsWith('bello-studio-frame-'))window.belloStart='design-studio';" : '';
const frame = studio ? "<script>if(!window.name.startsWith('bello-studio-frame-'))window.belloFrameTemplate='<!doctype html>'+document.documentElement.outerHTML;</script>" : '';
const html = template.replace('</head>', () => '<style>' + css + '</style></head>')
  .replace('<div id="root">', '<!--BELLO_START--><div id="root">')
  .replace('<script type="module" src="/bootstrap.ts"></script>', () => '<script>' + init + 'window.belloReviewPhotos=' + JSON.stringify(photos) + ';</script><script type="module">' + script + '</script>' + frame);
if (!html.includes('window.belloReviewPhotos=')) throw Error('Could not locate the application entry point');
await writeFile(resolve(output), html);
console.log(mode, Object.keys(photos).length, 'photos,', Buffer.byteLength(html), 'bytes');
