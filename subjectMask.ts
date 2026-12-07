/**
 * On-device subject mask (U2NETP on ONNX Runtime Web, WASM).
 * One worker stays alive while photos are being processed, so the runtime and model load once
 * instead of once per photo. It is terminated after a short idle period, on timeout, on a worker
 * error, or by releaseSubjectModel(), which returns all of its memory. Cancelling one request
 * rejects it at once; the worker skips it if it has not started and drops the result if it has.
 */
const SIZE=320;
const IDLE_MS=45000;
// The first request may include the 15 MB download; later ones only inference.
const FIRST_TIMEOUT_MS=90000,RUN_TIMEOUT_MS=30000;

export type VisionInfo={backend:'wasm-simd'|'wasm';cached:boolean;loadMs:number;runMs?:number};
type Pending={resolve:(mask:Uint8ClampedArray)=>void;reject:(error:unknown)=>void;stop:()=>void};

let worker:Worker|null=null,loaded=false,seq=0,idle:ReturnType<typeof setTimeout>|undefined;
const pending=new Map<number,Pending>();
let lastInfo:VisionInfo|undefined;
const unavailable=()=>Error('사진 분리 모델을 사용할 수 없어요. 연결을 확인하고 다시 시도해 주세요.');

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
export function releaseSubjectModel(reason:unknown=unavailable()){
  clearTimeout(idle);idle=undefined;
  worker?.terminate();worker=null;loaded=false;
  for(const request of pending.values()){request.stop();request.reject(reason);}
  pending.clear();
}
function settleIdle(){
  clearTimeout(idle);
  if(!pending.size)idle=setTimeout(()=>releaseSubjectModel(),IDLE_MS);
}
function connect(){
  clearTimeout(idle);idle=undefined;
  if(worker)return worker;
  const env=visionEnvironment();
  if(!env.worker||!env.wasm)throw unavailable();
  const created=new Worker('/cutout-worker.js');
  created.onerror=event=>{event.preventDefault();releaseSubjectModel();};
  created.onmessage=({data})=>{
    if(data?.type==='ready'){if(!data.error){loaded=true;lastInfo=data.info;}settleIdle();return;}
    const request=pending.get(data?.id);
    if(!request)return;
    pending.delete(data.id);request.stop();
    if(data.mask instanceof Uint8ClampedArray && data.mask.length===SIZE*SIZE){
      loaded=true;lastInfo=data.info;request.resolve(data.mask);
    }else request.reject(unavailable());
    settleIdle();
  };
  return worker=created;
}
/** Start loading the model ahead of the first photo. Safe to call repeatedly. */
export function warmSubjectModel(){
  try{if(!loaded)connect().postMessage({type:'warm'});settleIdle();}catch{/* no worker: the first request reports it */}
}
function maskOf(rgb:Uint8ClampedArray,signal:AbortSignal){
  return new Promise<Uint8ClampedArray>((resolve,reject)=>{
    const target=connect(),id=++seq;
    const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);};
    const abort=()=>{
      if(!pending.delete(id))return;
      stop();target.postMessage({type:'cancel',id});reject(signal.reason);settleIdle();
    };
    // A stuck run cannot be interrupted inside the worker; replace the worker instead.
    const timer=setTimeout(()=>{if(pending.has(id))releaseSubjectModel();},loaded?RUN_TIMEOUT_MS:FIRST_TIMEOUT_MS);
    pending.set(id,{resolve,reject,stop});
    signal.addEventListener('abort',abort,{once:true});
    target.postMessage({type:'run',id,rgb},[rgb.buffer]);
  });
}

/** Alpha guide at the canvas size (RGBA, alpha channel used). Run offline after the first download. */
export async function subjectMask(canvas:HTMLCanvasElement,signal:AbortSignal){
  signal.throwIfAborted();
  const sample=document.createElement('canvas');
  sample.width=sample.height=SIZE;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('사진을 읽을 수 없어요.');
  ctx.drawImage(canvas,0,0,SIZE,SIZE);
  const mask=await maskOf(ctx.getImageData(0,0,SIZE,SIZE).data,signal);
  const pixels=ctx.createImageData(SIZE,SIZE);
  for(let i=0;i<mask.length;i++)pixels.data[i*4+3]=mask[i]!;
  ctx.putImageData(pixels,0,0);
  const full=document.createElement('canvas');full.width=canvas.width;full.height=canvas.height;
  const out=full.getContext('2d')!;out.drawImage(sample,0,0,full.width,full.height);
  return out.getImageData(0,0,full.width,full.height).data;
}
