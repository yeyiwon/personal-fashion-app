// STEP 08 Semantic Haptic Adapter: backend choice, folding of repeats, user switch, comparison mode.
// This proves which API the adapter calls. It cannot prove that a phone vibrated.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const store=new Map();
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
let now=1000;const calls=[];
globalThis.performance={now:()=>now};
globalThis.localStorage=storage;globalThis.sessionStorage=storage;
globalThis.location={search:''};
globalThis.CustomEvent=class{constructor(t,o){this.type=t;this.detail=o?.detail;}};
const win={dispatchEvent(){},Capacitor:{isNativePlatform:()=>true,Plugins:{Haptics:{
  impact:o=>{calls.push(['impact',o.style]);return Promise.resolve();},
  notification:o=>{calls.push(['notification',o.type]);return Promise.resolve();},
  selectionStart:()=>{calls.push(['selectionStart']);return Promise.resolve();},
  selectionChanged:()=>{calls.push(['selectionChanged']);return Promise.resolve();},
  selectionEnd:()=>Promise.resolve(),
}}}};
globalThis.window=win;
Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Mozilla/5.0 (Linux)',maxTouchPoints:0},configurable:true});
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const H=await vite.ssrLoadModule('/ui/haptics.ts');
  assert.equal(H.hapticBackend(),'capacitor');
  H.haptic('success');assert.deepEqual(calls.pop(),['notification','SUCCESS']);
  now+=10;H.haptic('commit');assert.equal(calls.length,0,'two haptics closer than 45ms fold into one');
  now+=60;H.haptic('commit');assert.equal(calls.length,0,'a second request inside the window extends it');
  now+=200;H.haptic('commit');assert.deepEqual(calls.pop(),['impact','MEDIUM']);
  now+=60;H.haptic('commit');assert.equal(calls.length,0,'the same event is not repeated within 110ms');
  now+=200;H.haptic('lightImpact');assert.deepEqual(calls.pop(),['impact','LIGHT']);
  now+=200;H.haptic('warning');assert.deepEqual(calls.pop(),['notification','WARNING']);
  now+=200;H.haptic('error');assert.deepEqual(calls.pop(),['notification','ERROR']);
  now+=200;H.haptic('selection');assert.deepEqual(calls.splice(0),[['selectionStart'],['selectionChanged']]);
  // A drag that calls lightImpact every frame produces one call.
  now+=500;for(let i=0;i<60;i++){H.haptic('lightImpact');now+=16;}
  assert.equal(calls.splice(0).length,1,'per-frame calls do not reach the bridge');
  H.setHapticsEnabled(false);now+=500;H.haptic('success');assert.equal(calls.length,0,'user switch off');
  assert.equal(H.hapticLog.at(-1).skipped,'off');
  H.setHapticsEnabled(true);
  location.search='?tactile=b';now+=500;H.haptic('success');assert.equal(calls.length,0,'mode b is visual only');
  location.search='?tactile=c';now+=500;H.haptic('success');assert.equal(calls.length,1);calls.length=0;
  // Fallbacks
  delete win.Capacitor;
  win.webkit={messageHandlers:{wardrobeHaptic:{postMessage:v=>calls.push(['bridge',v])}}};
  assert.equal(H.hapticBackend(),'bridge');now+=500;H.haptic('commit');assert.deepEqual(calls.pop(),['bridge','success']);
  delete win.webkit;
  navigator.vibrate=p=>{calls.push(['vibrate',p]);return true;};
  assert.equal(H.hapticBackend(),'vibrate');now+=500;H.haptic('error');assert.deepEqual(calls.pop(),['vibrate',[36,60,36,60,36]]);
  delete navigator.vibrate;
  assert.equal(H.hapticBackend(),'none');now+=500;H.haptic('success');assert.equal(H.hapticLog.at(-1).skipped,'no backend');
  Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)',maxTouchPoints:5},configurable:true});
  assert.equal(H.hapticBackend(),'iosSwitch');
  console.log('haptics: backend order, folding, switch, comparison mode and fallbacks ok (API calls only, not physical vibration)');
}finally{await vite.close();}
