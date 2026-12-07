// STEP 05 runtime checks: the shared RuntimeRouter (consent, metered, disabled, availability cache,
// markFailed), the model registry (one adopted subject-mask model with pinned integrity, every
// rejected entry carries a reason), the capability detector in a non-browser runtime, and the
// profiler (records stay capped, unmeasured values are reported as unmeasured, not estimated).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
let passed=0;const ok=async(name,fn)=>{await fn();passed++;console.log('✓ '+name);};
try{
  const {RuntimeRouter,OK_TTL,FAIL_TTL}=await vite.ssrLoadModule('/inference/runtimeRouter.ts');
  const R=await vite.ssrLoadModule('/inference/registry.ts');
  const {detectCapabilities}=await vite.ssrLoadModule('/inference/capabilities.ts');
  const P=await vite.ssrLoadModule('/inference/profiler.ts');

  let t=0;const calls={};
  const adapter=(id,up=true)=>({id,label:id,available:async()=>{calls[id]=(calls[id]??0)+1;return typeof up==='function'?up():up;}});
  const profiles=()=>[
    {kind:'device-native',adapter:adapter('native',false),cost:'free',external:false,priority:1},
    {kind:'browser',adapter:adapter('wasm'),cost:'free',external:false,priority:10},
    {kind:'browser',adapter:adapter('webgpu'),cost:'free',external:false,priority:5,disabled:'실기기 측정 전'},
    {kind:'external',adapter:adapter('cloud'),cost:'metered',external:true,priority:0},
    {kind:'rules',adapter:adapter('rules'),cost:'free',external:false,priority:99},
  ];

  await ok('policy: disabled, external without consent, metered and rules runtimes are never chosen',async()=>{
    const r=new RuntimeRouter(profiles(),{externalConsent:false,now:()=>t});
    assert.deepEqual(r.allowed().map(p=>p.adapter.id),['native','wasm']);
    const pick=await r.pick(new AbortController().signal);
    assert.equal(pick.profile.adapter.id,'wasm','unavailable native falls through to wasm');
    const consented=new RuntimeRouter(profiles(),{externalConsent:true,now:()=>t});
    assert.ok(!consented.allowed().some(p=>p.adapter.id==='cloud'),'consent alone does not allow a metered runtime');
    const paid=new RuntimeRouter(profiles(),{externalConsent:true,allowMetered:true,now:()=>t});
    assert.equal(paid.allowed()[0].adapter.id,'cloud');
  });

  await ok('availability cache: OK cached 60s, failure 15s, markFailed skips a runtime',async()=>{
    for(const k of Object.keys(calls))delete calls[k];
    t=0;let nativeUp=false;
    const list=profiles();list[0].adapter=adapter('native',()=>nativeUp);
    const r=new RuntimeRouter(list,{externalConsent:false,now:()=>t});
    const s=new AbortController().signal;
    assert.equal((await r.pick(s)).profile.adapter.id,'wasm');
    nativeUp=true;t=FAIL_TTL-1;
    assert.equal((await r.pick(s)).profile.adapter.id,'wasm','failure still cached');
    t=FAIL_TTL+1;
    assert.equal((await r.pick(s)).profile.adapter.id,'native','re-probed after failure TTL');
    assert.equal(calls.native,2);
    r.markFailed('native');
    assert.equal((await r.pick(s)).profile.adapter.id,'wasm','failed mid-request → skipped');
    assert.ok(OK_TTL>FAIL_TTL);
    const st=r.status().find(x=>x.id==='webgpu');
    assert.equal(st.eligible,false);assert.equal(st.disabled,'실기기 측정 전');
  });

  await ok('cancellation: an aborted request does not probe further runtimes',async()=>{
    const c=new AbortController();c.abort();
    const r=new RuntimeRouter(profiles(),{externalConsent:false,now:()=>t});
    await assert.rejects(()=>r.pick(c.signal));
  });

  await ok('registry: one adopted subject-mask model, pinned size and sha256, every non-adopted entry explains why',async()=>{
    const adopted=R.adopted('subject-mask');
    assert.equal(adopted.length,1);assert.equal(adopted[0].id,'u2netp');
    const f=adopted[0].files[0];assert.match(f.sha256,/^[0-9a-f]{64}$/);assert.ok(f.bytes>4e6&&f.bytes<5e6);
    for(const m of R.MODELS){assert.ok(m.license.length>2,m.id+' license');assert.ok(m.decision.length>10,m.id+' decision');}
    assert.ok(R.MODELS.some(m=>m.quantization==='fp16'&&m.status==='rejected'));
    assert.ok(R.MODELS.filter(m=>m.quantization==='int8').every(m=>m.status!=='adopted'));
    assert.ok(R.totalBytes(adopted[0])>14e6,'runtime wasm counted in download size');
    assert.equal(new Set(R.MODELS.map(m=>m.id)).size,R.MODELS.length,'ids unique');
  });

  await ok('capabilities: detector answers outside a browser without throwing',async()=>{
    const c=await detectCapabilities(true);
    assert.equal(typeof c.wasm,'boolean');assert.equal(c.webgpu.adapter,false);
    assert.equal(c.platform.iOS,false);
  });

  await ok('profiler: records capped at 200, unmeasured values reported as 미측정',async()=>{
    const base={task:'subject-mask',model:'u2netp',modelVersion:'x',modelBytes:1,backend:'wasm-simd',quantization:'fp32',cached:true,loadMs:null,preMs:1,inferMs:10,postMs:1,totalMs:12,heapMB:null,longFrames:null,worstFrameMs:null,outcome:'ok',externalCalls:0};
    for(let i=0;i<230;i++)P.recordInference({...base,job:'j'+i,at:i,inferMs:i});
    const rows=P.inferenceRecords();assert.equal(rows.length,200);assert.equal(rows[0].job,'j30');
    const s=P.profileSummary(rows)[0];
    assert.equal(s.runs,200);assert.equal(s.longFrames,'미측정');assert.equal(s.heapMB,'미측정');assert.equal(s.externalCalls,0);
    assert.equal(s.medianLoadMs,null,'cached runs have no load time');
    const stop=P.watchFrames();assert.deepEqual(stop(),{longFrames:null,worstFrameMs:null});
  });
  await ok('intelligence atmosphere: only real work, highest phase wins, done once, no redundant writes',async()=>{
    const writes=[];const dataset=new Proxy({},{set(t,k,v){writes.push(v);t[k]=v;return true;},deleteProperty(t,k){writes.push('idle');delete t[k];return true;}});
    globalThis.document={documentElement:{dataset}};
    const I=await vite.ssrLoadModule('/ui/intelligence.ts');
    I.setActivity('vision:1','thinking');I.setActivity('vision:download','preparing');
    assert.equal(dataset.intelligence,'thinking','thinking outranks preparing');
    I.setActivity('vision:download','preparing');I.setActivity('vision:download','preparing');
    assert.equal(writes.length,1,'same phase is not written again');
    I.endActivity('vision:1','done');assert.equal(dataset.intelligence,'preparing','another activity still runs');
    I.endActivity('vision:download','done');assert.equal(dataset.intelligence,'done');
    await new Promise(r=>setTimeout(r,950));assert.equal(dataset.intelligence,undefined,'done clears itself');
    I.endActivity('never-started','done');assert.equal(dataset.intelligence,undefined,'unknown ids change nothing');
    delete globalThis.document;
  });
  console.log(`inference runtime checks: ${passed} passed`);
}finally{await vite.close();}
