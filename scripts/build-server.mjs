// Bundles the container runtime (API + worker) into one file: dist-server/server.mjs.
// pg's optional native binding is left out; everything else (app code, pg) is inside the bundle,
// so the runtime image needs Node and this file only — no node_modules, no dev dependencies.
import { build } from 'vite';
import fs from 'node:fs';
fs.rmSync('dist-server', { recursive: true, force: true });
await build({
  configFile: false, logLevel: 'warn',
  ssr: { noExternal: true },
  build: { ssr: 'server/runtime/main.ts', outDir: 'dist-server', target: 'node22', minify: false,
    rollupOptions: { external: ['pg-native'], output: { format: 'es', entryFileNames: 'server.mjs' } } },
});
console.log(`built dist-server/server.mjs ${(fs.statSync('dist-server/server.mjs').size / 1024).toFixed(1)} KB`);
