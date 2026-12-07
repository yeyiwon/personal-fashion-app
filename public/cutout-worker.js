/* BELLO on-device cutout. One long-lived worker per page: the pinned runtime and model are
   fetched once, checked against their SHA-256, kept in Cache Storage for offline use, and
   released when the page goes idle (subjectMask.ts terminates the worker). */
const VERSION='u2netp-ort1.17.3';
const ASSETS={
  model:['/matting/u2netp.onnx','309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'],
  'ort-wasm-simd.wasm':['/matting/ort-wasm-simd.wasm','6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071'],
  'ort-wasm.wasm':['/matting/ort-wasm.wasm','969afd00c79afead28a90b6acd01bd64abe4b5ac8bc9650c3dee3aefc6e0cea6'],
};
const SIZE=320,N=SIZE*SIZE;
let loading,queue=Promise.resolve();
const cancelled=new Set();
// The same probe ONNX Runtime uses: a module with one v128 instruction.
const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
const hex=buffer=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function asset([url,sha]){
  let cache=null;
  try{
    cache=await caches.open('bello-vision-'+VERSION);
    const hit=await cache.match(url);
    if(hit)return {bytes:new Uint8Array(await hit.arrayBuffer()),cached:true};
  }catch{cache=null;}
  const response=await fetch(url,{cache:'no-cache'});
  if(!response.ok)throw Error('download '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(self.crypto?.subtle && hex(await crypto.subtle.digest('SHA-256',bytes))!==sha)throw Error('integrity');
  if(cache)await cache.put(url,new Response(bytes)).catch(()=>{});
  return {bytes,cached:false};
}
async function forgetOldVersions(){
  try{for(const key of await caches.keys())if(key.startsWith('bello-vision-')&&key!=='bello-vision-'+VERSION)await caches.delete(key);}catch{}
}
function load(){
  return loading??=(async()=>{
    const started=performance.now();
    importScripts('/matting/ort.wasm.min.js');
    const name=simd?'ort-wasm-simd.wasm':'ort-wasm.wasm';
    const [runtime,model]=await Promise.all([asset(ASSETS[name]),asset(ASSETS.model)]);
    const runtimeURL=URL.createObjectURL(new Blob([runtime.bytes],{type:'application/wasm'}));
    ort.env.wasm.wasmPaths={[name]:runtimeURL};
    ort.env.wasm.numThreads=1;
    ort.env.wasm.simd=simd;
    try{
      const session=await ort.InferenceSession.create(model.bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
      void forgetOldVersions();
      return {session,info:{backend:simd?'wasm-simd':'wasm',cached:runtime.cached&&model.cached,loadMs:Math.round(performance.now()-started)}};
    }finally{URL.revokeObjectURL(runtimeURL);}
  })().catch(error=>{loading=undefined;throw error;});
}
async function run(id,rgb){
  if(cancelled.delete(id))return;
  const {session,info}=await load();
  if(cancelled.delete(id))return;
  const started=performance.now(),channels=new Float32Array(3*N);
  let max=1;
  for(let i=0;i<N;i++)max=Math.max(max,rgb[i*4],rgb[i*4+1],rgb[i*4+2]);
  const mean=[.485,.456,.406],sd=[.229,.224,.225];
  for(let c=0;c<3;c++)for(let i=0;i<N;i++)channels[c*N+i]=(rgb[i*4+c]/max-mean[c])/sd[c];
  const input=new ort.Tensor('float32',channels,[1,3,SIZE,SIZE]);
  const output=session.outputNames[0];
  const result=await session.run({[session.inputNames[0]]:input},[output]);
  const scores=result[output].data;
  let low=Infinity,high=-Infinity;
  for(const x of scores){low=Math.min(low,x);high=Math.max(high,x);}
  if(!(high-low>.1)){self.postMessage({id,error:'empty'});return;}
  const mask=Uint8ClampedArray.from(scores,x=>255*(x-low)/(high-low));
  self.postMessage({id,mask,info:{...info,runMs:Math.round(performance.now()-started)}},[mask.buffer]);
}
self.onmessage=({data})=>{
  if(data.type==='cancel'){cancelled.add(data.id);return;}
  if(data.type==='warm'){queue=queue.then(()=>load()).then(({info})=>self.postMessage({type:'ready',info}),()=>self.postMessage({type:'ready',error:true}));return;}
  if(data.type!=='run')return;
  // ONNX Runtime sessions are not re-entrant: run one request at a time.
  queue=queue.then(()=>run(data.id,data.rgb)).catch(error=>self.postMessage({id:data.id,error:String(error?.message??error)}));
};
