// STEP 09 Adaptive Graphics Quality: tier from device, step down only after two bad windows, cool-down,
// rise after a long calm but never above where the device started, user choice wins.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
globalThis.matchMedia=()=>({matches:false});
Object.defineProperty(globalThis,'navigator',{value:{hardwareConcurrency:8,deviceMemory:8},configurable:true});
const dataset={backdrop:'displacement'};
globalThis.document={documentElement:{dataset},hidden:false};
globalThis.addEventListener=()=>{};globalThis.performance={now:()=>0};
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const Q=await vite.ssrLoadModule('/ui/adaptiveQuality.ts');
  Q.installAdaptiveQuality();
  assert.equal(dataset.quality,'precision');assert.equal(dataset.backdrop,'displacement');
  Q.resetQualityForTest('precision');
  const bad={frames:90,slow:30,worstMs:120},good={frames:90,slow:2,worstMs:40};
  Q.judge(bad,1000);assert.equal(Q.qualityState.tier,'precision','one bad window is not enough');
  Q.judge(bad,2600);assert.equal(Q.qualityState.tier,'balanced','two bad windows step down');
  assert.equal(dataset.backdrop,'diffusion','refraction off below precision');
  Q.judge(bad,4000);Q.judge(bad,5500);assert.equal(Q.qualityState.tier,'balanced','cool-down holds the tier');
  Q.judge(bad,23000);Q.judge(bad,24500);assert.equal(Q.qualityState.tier,'efficiency');
  Q.judge(good,50000);assert.equal(Q.qualityState.tier,'efficiency','no rise before a minute of calm');
  Q.judge(good,90000);assert.equal(Q.qualityState.tier,'balanced');
  Q.judge(good,160000);assert.equal(Q.qualityState.tier,'precision');assert.equal(dataset.backdrop,'displacement');
  Q.judge(good,300000);assert.equal(Q.qualityState.tier,'precision','never above the device ceiling');
  Q.judge({frames:5,slow:5,worstMs:900},301000);Q.judge({frames:5,slow:5,worstMs:900},302000);
  assert.equal(Q.qualityState.tier,'precision','windows with too few frames give no verdict');
  Q.setQualityChoice('efficiency');assert.equal(Q.qualityState.tier,'efficiency');
  Q.judge(good,900000);assert.equal(Q.qualityState.tier,'efficiency','a fixed choice is not changed');
  Q.setQualityChoice('auto');assert.equal(Q.qualityState.tier,'precision');assert.equal(store.has('bello.quality'),false);
  console.log('adaptive quality: hysteresis, cool-down, ceiling, user choice ok');
}finally{await vite.close();}
