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
export async function localCategory(blob:Blob,signal:AbortSignal) {
  if(!(await visionAvailable())) return null;
  signal.throwIfAborted();
  const {canvas,ctx}=await canvasFor(blob);
  const result=await analyseGarment(jpeg(canvas,ctx),signal);
  return result?.category ?? null;
}
export async function separatePhoto(blob: Blob, signal: AbortSignal, bag=false) {
  const {canvas,ctx}=await canvasFor(blob,1280);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  let category, guide:Uint8ClampedArray|undefined;
  const transparent=pixels.data.some((value,i)=>i%4===3 && value<8);
  if(await visionAvailable()){
    signal.throwIfAborted();
    const modelInput=await canvasFor(blob,720);
    const result=await analyseGarment(jpeg(modelInput.canvas,modelInput.ctx),signal).catch(()=>null);
    category=result?.category;
    if(result?.cutout && !transparent){
      const layer=await createImageBitmap(await (await fetch(result.cutout,{signal})).blob());
      if(Math.abs(layer.width/layer.height - canvas.width/canvas.height)<.015){
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(layer,0,0,canvas.width,canvas.height);
        guide=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      }
      layer.close();
    }
  }
  signal.throwIfAborted();
  if(transparent)cleanTransparentMatte(pixels,bag || category==='가방');
  if(!transparent && !refineMatte(pixels,guide,bag || category==='가방'))
    throw Error('배경과 옷의 경계를 확인하기 어려워요. 원본을 보관하거나 다른 사진을 선택해 주세요.');
  ctx.putImageData(pixels, 0, 0);
  const preview = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error('사진을 저장할 수 없어요.'))),
      'image/png',
    ),
  );
  return {
    preview,
    color: representativeColor(pixels.data, pixels.width, pixels.height),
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
