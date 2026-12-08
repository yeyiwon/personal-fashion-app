// Semantic haptics (STEP 08). Callers say what happened; this decides whether and how the device answers.
//
// Backends, first available wins:
//   1. capacitor  — @capacitor/haptics registered in a native shell (UISelection/Impact/NotificationFeedbackGenerator)
//   2. bridge     — the older WKWebView message handler `wardrobeHaptic` (selection, success)
//   3. vibrate    — navigator.vibrate (Android browsers). iOS Safari does not implement it.
//   4. iosSwitch  — toggling a hidden <input type=checkbox switch> inside a user gesture. Safari added switch
//                   haptics in iOS 18; it was reported closed again in iOS 26.5. Best effort, single tick only.
//   5. none       — visual feedback only.
// A call returning here means an API was invoked, not that anything vibrated. Only a person holding the
// phone can confirm that (see docs/product/tactile-system.md).

export type HapticEvent='selection'|'lightImpact'|'snap'|'commit'|'success'|'warning'|'error';
export type HapticBackend='native'|'capacitor'|'bridge'|'vibrate'|'iosSwitch'|'none';

type CapacitorHaptics={
  impact:(o:{style:'LIGHT'|'MEDIUM'|'HEAVY'})=>Promise<void>;
  notification:(o:{type:'SUCCESS'|'WARNING'|'ERROR'})=>Promise<void>;
  selectionStart:()=>Promise<void>;selectionChanged:()=>Promise<void>;selectionEnd:()=>Promise<void>;
};
type Win=Window&{
  Capacitor?:{isNativePlatform?:()=>boolean;Plugins?:{Haptics?:CapacitorHaptics;BelloNative?:{haptic:(o:{event:HapticEvent})=>Promise<{nativeMs:number}>}}};
  webkit?:{messageHandlers?:{wardrobeHaptic?:{postMessage:(v:string)=>void}}};
};

const STORAGE='bello.haptics';
const MIN_GAP=45;              // ms: no two haptics closer than this, whatever the event
const SAME_GAP=110;            // ms: the same event is not repeated faster than this
const vibration:Record<HapticEvent,number|number[]>={
  selection:8,lightImpact:12,snap:10,commit:16,success:[12,70,18],warning:[26,70,26],error:[36,60,36,60,36],
};
// The iOS switch gives one fixed tick; patterns would be several ticks and feel like a buzz. Keep it to the light events.
const SWITCH_EVENTS=new Set<HapticEvent>(['selection','lightImpact','snap','commit']);

let lastAt=0;const lastBy=new Map<HapticEvent,number>(),askedBy=new Map<HapticEvent,number>();
let selecting=false;
let switchLabel:HTMLLabelElement|null=null;
/** Bridge round trip and Swift-side time per native haptic. Not the motor: that is only felt. */
export const nativeTimings:{event:HapticEvent;roundTripMs:number;nativeMs:number}[]=[];
export const hapticLog:{event:HapticEvent;backend:HapticBackend;at:number;skipped?:string}[]=[];

export function hapticsEnabled(){
  try{return localStorage.getItem(STORAGE)!=='off';}catch{return true;}
}
export function setHapticsEnabled(on:boolean){
  try{localStorage.setItem(STORAGE,on?'on':'off');}catch{/* storage unavailable */}
}

function iosWebKit(){
  if(typeof navigator==='undefined')return false;
  const ua=navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
}
export function hapticBackend():HapticBackend{
  if(typeof window==='undefined')return 'none';
  const w=window as Win;
  // STEP 10: BELLO's own iOS plugin (prepared UIFeedbackGenerators) before the generic Capacitor plugin.
  if(w.Capacitor?.isNativePlatform?.()&&w.Capacitor.Plugins?.BelloNative)return 'native';
  if(w.Capacitor?.isNativePlatform?.()&&w.Capacitor.Plugins?.Haptics)return 'capacitor';
  if(w.webkit?.messageHandlers?.wardrobeHaptic)return 'bridge';
  if(typeof navigator.vibrate==='function'&&!iosWebKit())return 'vibrate';
  if(iosWebKit())return 'iosSwitch';
  return 'none';
}

function tickSwitch(){
  if(!switchLabel){
    switchLabel=document.createElement('label');
    switchLabel.setAttribute('aria-hidden','true');
    switchLabel.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;left:-9px;top:-9px';
    const input=document.createElement('input');input.type='checkbox';input.setAttribute('switch','');input.tabIndex=-1;
    switchLabel.append(input);document.body.append(switchLabel);
  }
  switchLabel.click();
}

function run(event:HapticEvent,backend:HapticBackend){
  const w=window as Win;
  if(backend==='native'){
    const asked=performance.now();
    void w.Capacitor!.Plugins!.BelloNative!.haptic({event}).then(r=>{nativeTimings.push({event,roundTripMs:Math.round(performance.now()-asked),nativeMs:+r.nativeMs.toFixed(2)});if(nativeTimings.length>40)nativeTimings.shift();},()=>{});
  }else if(backend==='capacitor'){
    const h=w.Capacitor!.Plugins!.Haptics!;
    const done=(p:Promise<void>|undefined)=>{void p?.catch(()=>{});};
    if(event==='selection'){if(!selecting){done(h.selectionStart());selecting=true;setTimeout(()=>{selecting=false;done(h.selectionEnd());},900);}done(h.selectionChanged());}
    else if(event==='lightImpact'||event==='snap')done(h.impact({style:'LIGHT'}));
    else if(event==='commit')done(h.impact({style:'MEDIUM'}));
    else done(h.notification({type:event==='success'?'SUCCESS':event==='warning'?'WARNING':'ERROR'}));
  }else if(backend==='bridge'){
    w.webkit!.messageHandlers!.wardrobeHaptic!.postMessage(event==='success'||event==='commit'?'success':'selection');
  }else if(backend==='vibrate'){
    navigator.vibrate(vibration[event]);
  }else if(backend==='iosSwitch'){
    if(!SWITCH_EVENTS.has(event))return 'not a single tick';
    tickSwitch();
  }
  return undefined;
}

/** Ask for one semantic haptic. Never per frame; repeated calls are folded. Visual feedback must not depend on it. */
export function haptic(event:HapticEvent){
  if(typeof window==='undefined')return;
  const now=performance.now();
  const backend=hapticBackend();
  const log=(skipped?:string)=>{hapticLog.push({event,backend,at:Math.round(now),skipped});if(hapticLog.length>60)hapticLog.shift();};
  if(!hapticsEnabled())return log('off');
  if(tactileMode()!=='c')return log('mode '+tactileMode());
  // A stream of requests (one per frame during a drag) is one gesture: every request extends the quiet window.
  const streaming=now-(askedBy.get(event)??-1e9)<SAME_GAP;askedBy.set(event,now);
  if(streaming||now-lastAt<MIN_GAP||now-(lastBy.get(event)??-1e9)<SAME_GAP)return log('too soon');
  if(backend==='none')return log('no backend');
  lastAt=now;lastBy.set(event,now);
  try{log(run(event,backend));}catch{log('failed');}
  window.dispatchEvent(new CustomEvent('bello:haptic',{detail:{event,backend}}));
}

/** Dev comparison on the real app: ?tactile=a (STEP 07 press) · b (visual press only) · c (visual + haptics, default). */
export function tactileMode():'a'|'b'|'c'{
  try{
    const asked=new URLSearchParams(location.search).get('tactile');
    if(asked==='a'||asked==='b'||asked==='c'){sessionStorage.setItem('bello.tactile',asked);return asked;}
    const kept=sessionStorage.getItem('bello.tactile');
    if(kept==='a'||kept==='b'||kept==='c')return kept;
  }catch{/* storage unavailable */}
  return 'c';
}
