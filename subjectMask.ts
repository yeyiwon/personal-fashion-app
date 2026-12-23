/**
 * On-device subject mask (U2NETP on ONNX Runtime Web, WASM).
 * One worker stays alive while photos are being processed, so the runtime and model load once
 * instead of once per photo. It is terminated after a short idle period, on timeout, on a worker
 * error, or by releaseSubjectModel(), which returns all of its memory. Cancelling one request
 * rejects it at once; the worker skips it if it has not started and drops the result if it has.
 */
import {quietIn} from './ui/interaction';
import {heapMB,recordInference,watchFrames} from './inference/profiler';
import {endActivity,setActivity} from './ui/intelligence';
const SIZE=320;
const IDLE_MS=45000;
// The first request may include the 15 MB download; later ones only inference.
const FIRST_TIMEOUT_MS=90000,RUN_TIMEOUT_MS=30000;

export type VisionInfo={backend:'wasm-simd'|'wasm';cached:boolean;loadMs:number;runMs?:number;preMs?:number;inferMs?:number;postMs?:number;model?:string;version?:string;modelBytes?:number;quantization?:string};
/** Why the model could not answer; drives the fallback and the profiler. */
export type VisionFailure='unsupported'|'download'|'offline'|'integrity'|'memory'|'timeout'|'crash'|'runtime'|'empty';
export class VisionError extends Error{constructor(readonly code:VisionFailure,message=unavailableMessage){super(message);this.name='VisionError';}}
type Pending={resolve:(mask:Uint8ClampedArray,info?:VisionInfo)=>void;reject:(error:unknown)=>void;stop:()=>void};
export type Priority='interactive'|'background';
type Waiting={rgb:Uint8ClampedArray;signal:AbortSignal;priority:Priority;key?:string;resolve:(r:{mask:Uint8ClampedArray;info?:VisionInfo})=>void;reject:(e:unknown)=>void};
const waiting:Waiting[]=[];let busy=false;
const progressListeners=new Set<(p:{loaded:number;total:number})=>void>();
/** Real download progress of the model files, only when the server reports their size. */
export function onModelProgress(listener:(p:{loaded:number;total:number})=>void){progressListeners.add(listener);return ()=>{progressListeners.delete(listener);};}
const downloads=new Map<string,{loaded:number;total:number}>();

let worker:Worker|null=null,loaded=false,seq=0,idle:ReturnType<typeof setTimeout>|undefined;
const pending=new Map<number,Pending>();
let lastInfo:VisionInfo|undefined;
const unavailableMessage='사진 분리 모델을 사용할 수 없어요. 연결을 확인하고 다시 시도해 주세요.';
const unavailable=(code:VisionFailure='runtime')=>new VisionError(code);

/** What this browser offers. WebGPU is reported for diagnostics only; inference stays on WASM. */
export function visionEnvironment(){
  const nav=typeof navigator==='undefined'?undefined:navigator as Navigator&{deviceMemory?:number;gpu?:unknown};
  return {
    worker:typeof Worker!=='undefined',
    wasm:typeof WebAssembly==='object',
    webgpu:!!nav?.gpu,
    cores:nav?.hardwareConcurrency??0,
    memoryGB:nav?.deviceMemory,
  };
}
export const lastVisionInfo=()=>lastInfo;

/** Terminate the worker now and fail anything still waiting. Frees the model's memory. */
export function releaseSubjectModel(reason:unknown=unavailable('crash')){
  clearTimeout(idle);idle=undefined;
  worker?.terminate();worker=null;loaded=false;downloads.clear();
  for(const request of pending.values()){request.stop();request.reject(reason);}
  pending.clear();busy=false;
  for(const w of waiting.splice(0))w.reject(reason);
}
function settleIdle(){
  clearTimeout(idle);
  if(!pending.size)idle=setTimeout(()=>releaseSubjectModel(),IDLE_MS);
}
function connect(){
  clearTimeout(idle);idle=undefined;
  if(worker)return worker;
  const env=visionEnvironment();
  if(!env.worker||!env.wasm)throw unavailable('unsupported');
  const created=new Worker('/cutout-worker.js');
  created.onerror=event=>{event.preventDefault();releaseSubjectModel(unavailable('crash'));};
  created.onmessage=({data})=>{
    if(data?.type==='progress'){
      downloads.set(data.url,{loaded:data.loaded,total:data.total});
      const sum=[...downloads.values()].reduce((a,b)=>({loaded:a.loaded+b.loaded,total:a.total+b.total}),{loaded:0,total:0});
      for(const l of progressListeners)l(sum);
      if(sum.total&&sum.loaded<sum.total)setActivity('vision:download','preparing');else endActivity('vision:download');
      return;
    }
    if(data?.type==='ready'){endActivity('vision:download',data.error?'error':'done');if(!data.error){loaded=true;lastInfo=data.info;}settleIdle();return;}
    const request=pending.get(data?.id);
    if(!request)return;
    pending.delete(data.id);request.stop();
    if(data.mask instanceof Uint8ClampedArray && data.mask.length===SIZE*SIZE){
      loaded=true;lastInfo=data.info;request.resolve(data.mask,data.info);
    }else request.reject(unavailable((data?.code??(data?.error==='empty'?'empty':'runtime')) as VisionFailure));
    settleIdle();
  };
  return worker=created;
}
/** Start loading the model ahead of the first photo. Safe to call repeatedly. */
export function warmSubjectModel(){
  try{if(!loaded)connect().postMessage({type:'warm'});settleIdle();}catch{/* no worker: the first request reports it */}
}
function maskOf(rgb:Uint8ClampedArray,signal:AbortSignal){
  return new Promise<{mask:Uint8ClampedArray;info?:VisionInfo}>((resolve,reject)=>{
    const target=connect(),id=++seq;
    const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);};
    const abort=()=>{
      if(!pending.delete(id))return;
      stop();target.postMessage({type:'cancel',id});reject(signal.reason);settleIdle();
    };
    // A stuck run cannot be interrupted inside the worker; replace the worker instead.
    const timer=setTimeout(()=>{if(pending.has(id))releaseSubjectModel(unavailable('timeout'));},loaded?RUN_TIMEOUT_MS:FIRST_TIMEOUT_MS);
    pending.set(id,{resolve:(mask,info)=>resolve({mask,info}),reject,stop});
    signal.addEventListener('abort',abort,{once:true});
    target.postMessage({type:'run',id,rgb},[rgb.buffer]);
  });
}
// Worker Scheduler: one request in the worker at a time; interactive requests go before background
// work (repairs of older photos); a newer request with the same key makes the older waiting one stale.
// STEP 09: background jobs start only once touch/scroll/typing has paused (max 3 s of waiting).
const BACKGROUND_MAX_WAIT=3000;
let deferTimer:ReturnType<typeof setTimeout>|undefined,deferredSince=0;
export const deferStats={deferrals:0,forced:0};
function pump(){
  if(busy)return;
  const index=waiting.findIndex(w=>w.priority==='interactive');
  const peek=waiting[index>=0?index:0];
  if(peek?.priority==='background'){
    const wait=quietIn(),now=performance.now();
    if(wait>0&&!(deferredSince&&now-deferredSince>BACKGROUND_MAX_WAIT)){
      if(!deferredSince){deferredSince=now;deferStats.deferrals++;}
      clearTimeout(deferTimer);deferTimer=setTimeout(pump,wait+16);return;
    }
    if(wait>0)deferStats.forced++;
  }
  deferredSince=0;
  const next=waiting.splice(index>=0?index:0,1)[0];
  if(!next)return;
  if(next.signal.aborted){next.reject(next.signal.reason);pump();return;}
  busy=true;
  let run:Promise<{mask:Uint8ClampedArray;info?:VisionInfo}>;
  try{run=maskOf(next.rgb,next.signal);}catch(error){busy=false;next.reject(error);pump();return;}
  run.then(next.resolve,next.reject).finally(()=>{busy=false;pump();});
}
function schedule(rgb:Uint8ClampedArray,signal:AbortSignal,priority:Priority,key?:string){
  return new Promise<{mask:Uint8ClampedArray;info?:VisionInfo}>((resolve,reject)=>{
    if(key)for(let i=waiting.length-1;i>=0;i--)if(waiting[i]!.key===key){waiting[i]!.reject(new DOMException('더 새로운 요청으로 바뀌었어요.','AbortError'));waiting.splice(i,1);}
    const entry:Waiting={rgb,signal,priority,key,resolve,reject};
    signal.addEventListener('abort',()=>{const i=waiting.indexOf(entry);if(i>=0){waiting.splice(i,1);reject(signal.reason);}},{once:true});
    waiting.push(entry);pump();
  });
}
export const schedulerState=()=>({waiting:waiting.length,busy,interactiveWaiting:waiting.filter(w=>w.priority==='interactive').length,...deferStats});

/** Alpha guide at the canvas size (RGBA, alpha channel used). Run offline after the first download. */
export async function subjectMask(canvas:HTMLCanvasElement,signal:AbortSignal,options:{priority?:Priority;key?:string;mirror?:boolean}={}){
  signal.throwIfAborted();
  const job=crypto.randomUUID?.()??String(Date.now()+Math.random()),t0=performance.now(),frames=watchFrames();
  const sample=document.createElement('canvas');
  sample.width=sample.height=SIZE;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('사진을 읽을 수 없어요.');
  // A mirrored run is a second opinion on the same photo; the result is mirrored back.
  const draw=(c:CanvasRenderingContext2D,source:HTMLCanvasElement,width:number,height:number)=>{
    if(options.mirror)c.setTransform(-1,0,0,1,width,0);
    c.drawImage(source,0,0,width,height);
    if(options.mirror)c.setTransform(1,0,0,1,0,0);
  };
  draw(ctx,canvas,SIZE,SIZE);
  const prepared=performance.now();
  // Only work the person is waiting for lights the interface; background repairs stay quiet.
  const visible=(options.priority??'interactive')==='interactive';
  if(visible)setActivity('vision:'+job,'thinking');
  let result:{mask:Uint8ClampedArray;info?:VisionInfo};
  try{result=await schedule(ctx.getImageData(0,0,SIZE,SIZE).data,signal,options.priority??'interactive',options.key);}
  catch(error){
    const f=frames();const aborted=signal.aborted||(error as DOMException)?.name==='AbortError';
    recordInference({job,at:Date.now(),task:'subject-mask',model:'u2netp',modelVersion:lastInfo?.version??'u2netp-ort1.17.3',modelBytes:lastInfo?.modelBytes??null,backend:lastInfo?.backend??'wasm',
      quantization:'fp32',cached:null,loadMs:null,preMs:Math.round(prepared-t0),inferMs:null,postMs:null,totalMs:Math.round(performance.now()-t0),heapMB:heapMB(),...f,
      outcome:aborted?((error as Error)?.message?.includes('새로운')?'superseded':'cancelled'):'error',error:error instanceof VisionError?error.code:String((error as Error)?.message??error),externalCalls:0});
    if(visible)endActivity('vision:'+job,aborted?'cancelled':'error');
    throw error;
  }
  const t1=performance.now();
  const {mask,info}=result;
  const pixels=ctx.createImageData(SIZE,SIZE);
  for(let i=0;i<mask.length;i++)pixels.data[i*4+3]=mask[i]!;
  ctx.putImageData(pixels,0,0);
  const full=document.createElement('canvas');full.width=canvas.width;full.height=canvas.height;
  const out=full.getContext('2d')!;draw(out,sample,full.width,full.height);
  const data=out.getImageData(0,0,full.width,full.height).data;
  const done=performance.now(),f=frames();
  recordInference({job,at:Date.now(),task:'subject-mask',model:info?.model??'u2netp',modelVersion:info?.version??'u2netp-ort1.17.3',modelBytes:info?.modelBytes??null,backend:info?.backend??'wasm',
    quantization:info?.quantization??'fp32',cached:info?.cached??null,loadMs:info?.loadMs??null,preMs:Math.round(prepared-t0)+(info?.preMs??0),inferMs:info?.inferMs??null,
    postMs:Math.round(done-t1)+(info?.postMs??0),totalMs:Math.round(done-t0),heapMB:heapMB(),...f,outcome:'ok',externalCalls:0});
  if(visible)endActivity('vision:'+job,'done');
  return data;
}
