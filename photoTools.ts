import {garmentPalette} from './colorAnalysis';
import {subjectMask,VisionError} from './subjectMask';
import {maskBackend,reportMaskFailure} from './inference/vision';
import {recordInference} from './inference/profiler';
import { analyseGarment, visionAvailable } from './localVision';
import { refineMatte,cleanTransparentMatte } from './alphaMatte';
import { representativeColor } from './images';

async function canvasFor(blob: Blob, edge=720) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('사진을 읽을 수 없어요.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
  } finally {
    bitmap.close();
  }
}
// Older releases could mark an opaque replacement as ready. Inspect decoded pixels once.
export async function hasDisplayAlpha(blob:Blob){
  if(!['image/png','image/webp'].includes(blob.type))return false;
  const {canvas,ctx}=await canvasFor(blob,1280);
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  let clear=false,solid=false;
  for(let i=3;i<data.length;i+=4){
    clear ||= data[i]<12;
    solid ||= data[i]>232;
    if(clear && solid)return true;
  }
  return false;
}
function jpeg(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D) {
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
  return canvas.toDataURL('image/jpeg',.84);
}
export async function receiptText(blob:Blob,signal:AbortSignal) {
  if(!(await visionAvailable()))return '';
  const {canvas,ctx}=await canvasFor(blob,1500);
  const response=await fetch('/api/room-vision',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({task:'receipt',image:jpeg(canvas,ctx)})});
  if(!response.ok)return '';
  const {lines}=await response.json();
  return Array.isArray(lines)?lines.filter(line=>typeof line==='string').join('\n'):'';
}
export async function photoClassification(blob:Blob,signal:AbortSignal) {
  if(!(await visionAvailable())) return null;
  signal.throwIfAborted();
  const {canvas,ctx}=await canvasFor(blob);
  const result=await analyseGarment(jpeg(canvas,ctx),signal);
  return result;
}
const MODEL_BUDGET_MS=12000;
// separatePhoto's acceptance rule: some clear backdrop and some solid garment.
function usable(data:Uint8ClampedArray){
  const area=data.length/4;let outside=0,solid=0;
  for(let i=3;i<data.length;i+=4){if(data[i]!<12)outside++;if(data[i]!>232)solid++;}
  return outside>=area*.035 && solid>=area*.012;
}
// Overlap of two alpha layers (RGBA) as intersection over union.
function agreement(a:Uint8ClampedArray,b:Uint8ClampedArray){
  let inter=0,union=0;
  for(let i=3;i<a.length;i+=4){const A=a[i]!>127,B=b[i]!>127;if(A&&B)inter++;if(A||B)union++;}
  return union?inter/union:0;
}
export async function separatePhoto(blob: Blob, signal: AbortSignal, bag=false, schedule:{priority?:'interactive'|'background';key?:string}={}) {
  const {canvas,ctx}=await canvasFor(blob,1280);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  signal.throwIfAborted();
  const model = await visionAvailable() ? await canvasFor(blob,720) : null;
  const native = model ? await analyseGarment(jpeg(model.canvas,model.ctx),signal).catch(()=>null) : null;
  signal.throwIfAborted();
  const category=native?.category;
  const openings=bag || category==='가방';
  let needsReview=false,usedFallback=false;
  let clear=0;
  for(let i=3;i<pixels.data.length;i+=4)if(pixels.data[i]!<8)clear++;
  if(clear>canvas.width*canvas.height*.04){
    cleanTransparentMatte(pixels,openings);
  }else{
    // Two independent estimates. The backdrop heuristic alone accepted dark-on-dark and
    // textured-floor photos with most of the garment cut away, so the model leads whenever it
    // runs, and the heuristic decides only whether the result still needs the user's check.
    const plain={width:pixels.width,height:pixels.height,data:new Uint8ClampedArray(pixels.data)};
    const plainOk=refineMatte(plain,undefined,openings)&&usable(plain.data);
    let guide:Uint8ClampedArray|undefined;
    if(native?.cutout){
      const layer=await createImageBitmap(await (await fetch(native.cutout,{signal})).blob());
      try{
        if(Math.abs(layer.width/layer.height - canvas.width/canvas.height)<.015){
          const guideCanvas=document.createElement('canvas');
          guideCanvas.width=canvas.width;guideCanvas.height=canvas.height;
          const guideContext=guideCanvas.getContext('2d');
          if(guideContext){
            guideContext.drawImage(layer,0,0,canvas.width,canvas.height);
            guide=guideContext.getImageData(0,0,canvas.width,canvas.height).data;
          }
        }
      }finally{layer.close();}
    }
    // Without the model (offline before the first download, no worker), keep the heuristic as before.
    // When the heuristic already has an answer, a slow first download must not cost the photo.
    // The download keeps going in the worker, so the next photo gets the model.
    if(!guide){
      const budget=new AbortController(),follow=()=>budget.abort(signal.reason);
      signal.addEventListener('abort',follow,{once:true});
      const timer=plainOk?setTimeout(()=>budget.abort(Error('model budget')),MODEL_BUDGET_MS):undefined;
      // Inference router: skip the model while it is known to be failing on this device.
      const backend=await maskBackend(signal).catch(()=>null);
      guide=backend?await subjectMask(canvas,budget.signal,schedule)
        .catch(error=>{
          if(error instanceof VisionError)reportMaskFailure(backend,error.code);
          if(signal.aborted||!plainOk)throw error;return undefined;})
        .finally(()=>{clearTimeout(timer);signal.removeEventListener('abort',follow);})
        :(clearTimeout(timer),signal.removeEventListener('abort',follow),undefined);
      if(!backend&&!plainOk)throw Error('이 기기에서는 지금 사진 분리 모델을 쓸 수 없어요. 원본만 보관하고 나중에 다시 시도해 주세요.');
    }
    if(guide && refineMatte(pixels,guide,openings) && usable(pixels.data)){
      needsReview=!(plainOk && agreement(plain.data,guide)>=.9);
    }else if(plainOk){
      // The backdrop heuristic alone was wrong on dark-on-dark and textured floors (docs/qa/on-device-vision),
      // so without the model the person confirms the cutout before it is used.
      pixels.data.set(plain.data);needsReview=true;usedFallback=true;
      recordInference({job:'fallback-'+Date.now(),at:Date.now(),task:'subject-mask',model:'heuristic',modelVersion:'alphaMatte',modelBytes:null,backend:'main-thread',quantization:'n/a',
        cached:null,loadMs:null,preMs:null,inferMs:null,postMs:null,totalMs:0,heapMB:null,longFrames:null,worstFrameMs:null,outcome:'fallback',error:guide===undefined?'model unavailable':'model result rejected',externalCalls:0});
    }else throw Error('옷의 경계를 확인할 수 없어요.');
  }
  signal.throwIfAborted();
  let left=canvas.width,top=canvas.height,right=-1,bottom=-1,outside=0,solid=0;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
    const alpha=pixels.data[(y*canvas.width+x)*4+3]!;
    if(alpha<12)outside++;
    if(alpha>232)solid++;
    if(alpha>12){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  const area=canvas.width*canvas.height;
  if(outside<area*.035 || solid<area*.012 || right<=left || bottom<=top)throw Error('분리된 의류가 불분명해요. 다른 사진을 선택하거나 원본만 보관해 주세요.');
  // STEP 05: palette from garment pixels only; its primary becomes the stored color.
  const palette=garmentPalette(pixels.data,pixels.width,pixels.height).colors;
  const color=palette[0]?.hex??representativeColor(pixels.data,pixels.width,pixels.height,true);
  const pad=2;
  canvas.width=right-left+1+2*pad;canvas.height=bottom-top+1+2*pad;
  ctx.putImageData(pixels, pad-left, pad-top);
  const preview = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error('사진을 저장할 수 없어요.'))),
      'image/png',
    ),
  );
  return {
    preview,needsReview,fallback:usedFallback,
    color,palette,
    category,
  };
}

export async function smallPhoto(preview: Blob, square = false) {
  const bitmap = await createImageBitmap(preview);
  const canvas = document.createElement('canvas');
  const edge = Math.min(bitmap.width, bitmap.height);
  const width = square ? edge : bitmap.width, height = square ? edge : bitmap.height;
  const scale = Math.min(1, 512 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('사진을 미리 볼 수 없어요.');
  }
  ctx.drawImage(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72);
}

type Separated=Awaited<ReturnType<typeof separatePhoto>>;
type SharedSeparation={promise:Promise<Separated>;controller:AbortController;holders:number;done:boolean;release?:ReturnType<typeof setTimeout>};
const separations=new WeakMap<Blob,Map<string,SharedSeparation>>();

/**
 * One background separation per selected photo. Registration first analyses the photo while the person
 * looks at product candidates, then opens the form for the same File; both ask here and share one run
 * (and its finished result) instead of the form cancelling and repeating the inference.
 * A run stops only when every caller has let go (with a short grace for the hand-off between screens).
 * `fresh` is for "배경 다시 분리": it drops the stored result and runs again.
 */
export function separatePhotoOnce(source:Blob,input:Blob,signal:AbortSignal,bag=false,schedule:{priority?:'interactive'|'background';key?:string}={},fresh=false):Promise<Separated>{
  signal.throwIfAborted();
  let byOption=separations.get(source);
  if(!byOption){byOption=new Map();separations.set(source,byOption);}
  const slot=String(bag);
  let entry=fresh?undefined:byOption.get(slot);
  if(!entry){
    const controller=new AbortController();
    const created:SharedSeparation={controller,holders:0,done:false,promise:separatePhoto(input,controller.signal,bag,schedule)};
    created.promise.then(()=>{created.done=true;},()=>{if(byOption!.get(slot)===created)byOption!.delete(slot);});
    byOption.set(slot,created);
    entry=created;
  }
  const shared=entry;
  if(shared.done)return shared.promise;
  shared.holders++;clearTimeout(shared.release);
  return new Promise<Separated>((resolve,reject)=>{
    let settled=false;
    const leave=()=>{
      if(settled)return;settled=true;
      shared.holders--;
      reject(signal.reason??new DOMException('취소했어요.','AbortError'));
      if(shared.holders<=0&&!shared.done){
        // The next screen usually joins within a few hundred milliseconds; keep the work for it.
        shared.release=setTimeout(()=>{if(shared.holders<=0&&!shared.done){shared.controller.abort(signal.reason);if(byOption!.get(slot)===shared)byOption!.delete(slot);}},5000);
      }
    };
    signal.addEventListener('abort',leave,{once:true});
    shared.promise.then(value=>{if(settled)return;settled=true;shared.holders--;signal.removeEventListener('abort',leave);resolve(value);},
      error=>{if(settled)return;settled=true;shared.holders--;signal.removeEventListener('abort',leave);reject(error);});
  });
}
