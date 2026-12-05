import {silhouetteCategory} from './silhouetteCategory';
import {subjectMask} from './subjectMask';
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
export async function separatePhoto(blob: Blob, signal: AbortSignal, bag=false) {
  const {canvas,ctx}=await canvasFor(blob,1280);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  signal.throwIfAborted();
  const model = await visionAvailable() ? await canvasFor(blob,720) : null;
  const native = model ? await analyseGarment(jpeg(model.canvas,model.ctx),signal).catch(()=>null) : null;
  signal.throwIfAborted();
  const category=native?.category;
  const openings=bag || category==='가방';
  let needsReview=false;
  let clear=0;
  for(let i=3;i<pixels.data.length;i+=4)if(pixels.data[i]!<8)clear++;
  if(clear>canvas.width*canvas.height*.04){
    cleanTransparentMatte(pixels,openings);
  }else if(!refineMatte(pixels,undefined,openings)){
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
    guide??=await subjectMask(canvas,signal);
    if(!refineMatte(pixels,guide,openings))throw Error('옷의 경계를 확인할 수 없어요.');
    needsReview=true;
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
  const color=representativeColor(pixels.data,pixels.width,pixels.height,true);
  // Without the Mac's vision service, read the category from the separated outline (a suggestion the form asks to confirm).
  const outline=!category&&!needsReview?silhouetteCategory(pixels.data,pixels.width,pixels.height):null;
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
    preview,needsReview,
    color,
    category:category??outline?.category,
    alternatives:outline?.alternatives??[],
    categorySource:category?'vision' as const:outline?'outline' as const:undefined,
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
