// The app's scorer (learning/scorer.ts) must give NumPy's scores for the exported model, and the app's
// registry must accept the exported entry as a shadow model and refuse to approve it (data: 'synthetic').
import {createServer} from 'vite';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const vite=await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {score}=await vite.ssrLoadModule('/learning/scorer.ts');
  const R=await vite.ssrLoadModule('/learning/registry.ts'),St=await vite.ssrLoadModule('/learning/store.ts');
  const entry=JSON.parse(fs.readFileSync(path.join(here,'results/model_entry_synthetic.json'),'utf8'));
  const p=JSON.parse(fs.readFileSync(path.join(here,'results/parity.json'),'utf8'));
  const t=performance.now();const ts=p.raw.map(r=>score(entry.model,r));const us=(performance.now()-t)/ts.length*1000;
  const worst=Math.max(...ts.map((s,i)=>Math.abs(s-p.numpy[i])));
  console.log(`TypeScript vs NumPy: worst |Δscore| ${worst.toExponential(2)} over ${ts.length} candidates, ${us.toFixed(1)} µs each`);
  const b=St.memoryBackend();const e=await R.registerModel(b,entry);
  let refused=false;try{await R.setStatus(b,e.key,'approved');}catch{refused=true;}
  console.log(`registry: registered ${e.key} as ${e.status}; approve synthetic refused: ${refused}`);
  if(worst>1e-9||!refused)process.exit(1);
}finally{await vite.close();}
