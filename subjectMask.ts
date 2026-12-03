/** Run offline after the model download. Cancellation also releases the model's memory. */
export async function subjectMask(canvas:HTMLCanvasElement,signal:AbortSignal){
  signal.throwIfAborted();
  const sample=document.createElement('canvas');
  sample.width=sample.height=320;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('사진을 읽을 수 없어요.');
  ctx.drawImage(canvas,0,0,320,320);
  const rgb=ctx.getImageData(0,0,320,320).data;
  const mask=await new Promise<Uint8ClampedArray>((resolve,reject)=>{
    const worker=new Worker('/cutout-worker.js');
    const stop=()=>{worker.terminate();clearTimeout(timer);signal.removeEventListener('abort',abort);};
    const fail=()=>{stop();reject(Error('사진 분리 모델을 사용할 수 없어요. 연결을 확인하고 다시 시도해 주세요.'));};
    const abort=()=>{stop();reject(signal.reason);};
    const timer=setTimeout(fail,90000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onerror=fail;
    worker.onmessage=({data})=>{if(!(data.mask instanceof Uint8ClampedArray)||data.mask.length!==320*320){fail();return;}stop();resolve(data.mask);};
    worker.postMessage({rgb},[rgb.buffer]);
  });
  const pixels=ctx.createImageData(320,320);
  for(let i=0;i<mask.length;i++)pixels.data[i*4+3]=mask[i]!;
  ctx.putImageData(pixels,0,0);
  const full=document.createElement('canvas');full.width=canvas.width;full.height=canvas.height;
  const out=full.getContext('2d')!;out.drawImage(sample,0,0,full.width,full.height);
  return out.getImageData(0,0,full.width,full.height).data;
}
