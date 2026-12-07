import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'vite';

// The worker verifies the same pinned assets that prepare-matting.mjs downloads.
const prepare=await readFile(new URL('./prepare-matting.mjs',import.meta.url),'utf8');
const worker=await readFile(new URL('../public/cutout-worker.js',import.meta.url),'utf8');
for(const name of ['u2netp.onnx','ort-wasm-simd.wasm','ort-wasm.wasm']){
  const pinned=prepare.match(new RegExp(`'${name.replace('.','\\.')}':'([0-9a-f]{64})'`))?.[1];
  assert.ok(pinned,'prepare-matting pins '+name);
  assert.ok(worker.includes(`'/matting/${name}','${pinned}'`),'worker checks the same hash for '+name);
}

// A scripted Worker stands in for ONNX Runtime so the request lifecycle can be checked in Node.
const workers=[];
class FakeWorker{
  constructor(url){this.url=url;this.sent=[];this.terminated=false;workers.push(this);}
  postMessage(message){this.sent.push(message);}
  terminate(){this.terminated=true;}
  reply(data){this.onmessage({data});}
}
const canvas=()=>({width:640,height:480,getContext:()=>({
  drawImage(){},putImageData(){},
  getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
})});
globalThis.Worker=FakeWorker;
globalThis.document={createElement:canvas};
const timers=new Map();let clock=0;
const realTimers={setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
const fakeTimers=()=>{
  globalThis.setTimeout=(fn,ms)=>{const id=++clock;timers.set(id,{fn,ms});return id;};
  globalThis.clearTimeout=id=>timers.delete(id);
};
const fire=ms=>{for(const [id,t] of timers)if(t.ms===ms){timers.delete(id);t.fn();}};
const settle=()=>new Promise(r=>setImmediate(r));
const mask=()=>new Uint8ClampedArray(320*320).fill(200);

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const m=await vite.ssrLoadModule('/subjectMask.ts');
  fakeTimers();
  const run=signal=>m.subjectMask(canvas(),signal??new AbortController().signal);

  // Two photos share one worker; the model loads once. The scheduler sends one run at a time.
  const a=run(),b=run();await settle();
  assert.equal(workers.length,1);
  assert.equal(workers[0].sent.length,1,'second run waits for the first');
  const ra=workers[0].sent[0];
  assert.equal(ra.type,'run');
  workers[0].reply({id:ra.id,mask:mask(),info:{backend:'wasm-simd',cached:true,loadMs:5,runMs:9}});
  assert.equal((await a).length,640*480*4);await settle();
  const rb=workers[0].sent[1];assert.notEqual(ra.id,rb.id);
  workers[0].reply({id:rb.id,mask:mask(),info:{backend:'wasm-simd',cached:true,loadMs:5,runMs:9}});
  await b;
  assert.equal(m.lastVisionInfo().backend,'wasm-simd');

  // Cancelling the running request rejects it at once and tells the worker to skip it; the worker stays.
  const controller=new AbortController(),c=run(controller.signal),d=run();await settle();
  const rc=workers[0].sent.at(-1);
  controller.abort(Error('user cancelled'));
  await assert.rejects(c,/user cancelled/);
  assert.deepEqual(workers[0].sent.find(x=>x.type==='cancel'),{type:'cancel',id:rc.id});
  assert.equal(workers[0].terminated,false);
  workers[0].reply({id:rc.id,mask:mask()}); // a late result for the cancelled request is ignored
  await settle();
  const rd=workers[0].sent.at(-1);assert.equal(rd.type,'run');assert.notEqual(rd.id,rc.id);
  workers[0].reply({id:rd.id,mask:mask()});
  await d;

  // Priority: an interactive photo goes before waiting background work; a newer request with the
  // same key makes the older waiting one stale.
  const first=run(),bg=m.subjectMask(canvas(),new AbortController().signal,{priority:'background'});
  const old=m.subjectMask(canvas(),new AbortController().signal,{key:'form'}),fresh=m.subjectMask(canvas(),new AbortController().signal,{key:'form'});
  await assert.rejects(old,/새로운 요청/);
  assert.equal(m.schedulerState().waiting,2);
  workers[0].reply({id:workers[0].sent.at(-1).id,mask:mask()});await first;await settle();
  workers[0].reply({id:workers[0].sent.at(-1).id,mask:mask()});await fresh;await settle();
  assert.equal(m.schedulerState().waiting,0,'the interactive request ran before the background one');
  workers[0].reply({id:workers[0].sent.at(-1).id,mask:mask()});await bg;

  // Idle release terminates the worker; the next photo starts a new one.
  fire(45000);
  assert.equal(workers[0].terminated,true);
  const e=run();await settle();
  assert.equal(workers.length,2);
  // A malformed answer fails that request with the user-facing message.
  workers[1].reply({id:workers[1].sent[0].id,error:'empty'});
  await assert.rejects(e,/사진 분리 모델을 사용할 수 없어요/);

  // A stuck run is replaced: the timeout terminates the worker and fails everything waiting.
  const f=run(),g=run();await settle();
  fire(90000);
  await assert.rejects(f,e=>e.code==='timeout');await assert.rejects(g);
  assert.equal(workers[1].terminated,true);

  // A worker crash fails waiting requests instead of leaving them hanging.
  const h=run();await settle();
  workers[2].onerror({preventDefault(){}});
  await assert.rejects(h,e=>e.code==='crash');
  assert.equal(workers[2].terminated,true);

  // No Worker support: fail fast so separatePhoto can keep its heuristic result.
  delete globalThis.Worker;
  await assert.rejects(run(),/사진 분리 모델을 사용할 수 없어요/);
  await settle();
  console.log('PASS vision worker: pinned hashes, one load, one run at a time, cancel, priority, stale requests, idle release, timeout, crash, no-worker fallback');
}finally{Object.assign(globalThis,realTimers);await vite.close();}
