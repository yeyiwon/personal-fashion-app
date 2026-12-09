// Bundles the sync Lambda with Vite (SSR build) to dist-lambda/sync/index.mjs and zips it.
// The AWS SDK is external (present in the nodejs22.x runtime). Building does not deploy anything.
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
fs.rmSync('dist-lambda',{recursive:true,force:true});
await build({configFile:false,logLevel:'warn',build:{ssr:'infra/lambda/sync/index.ts',outDir:'dist-lambda/sync',target:'node22',minify:true,
  rollupOptions:{external:[/^@aws-sdk\//],output:{format:'es',entryFileNames:'index.mjs'}}}});
const bytes=fs.statSync('dist-lambda/sync/index.mjs').size;
let zipped=false;try{execFileSync('zip',['-qj','dist-lambda/sync.zip','dist-lambda/sync/index.mjs']);zipped=true;}catch{/* zip missing */}
console.log(`built dist-lambda/sync/index.mjs ${(bytes/1024).toFixed(1)} KB${zipped?' + sync.zip':' (zip not available)'}`);
