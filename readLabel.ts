import {visionAvailable} from './localVision';
import {receiptText} from './photoTools';

export async function readLabel(photo:Blob, signal:AbortSignal){
  if(await visionAvailable()){
    const text=await receiptText(photo,signal).catch(()=>'');
    signal.throwIfAborted();
    if(text.trim())return text;
  }
  return (await readTextLines(photo,signal)).map(line=>line.text).join('\n');
}

export async function readTextLines(photo:Blob,signal:AbortSignal){
  const {createWorker,OEM,PSM}=await import('tesseract.js');
  const stop=AbortSignal.any([signal,AbortSignal.timeout(45000)]);
  stop.throwIfAborted();
  const base=new URL('ocr/',new URL(import.meta.env.BASE_URL,location.origin+'/')).href;
  let worker:Awaited<ReturnType<typeof createWorker>>|undefined;
  let rejectStop:(error:unknown)=>void=()=>{};
  const interrupted=new Promise<never>((_,reject)=>{rejectStop=reject;});
  const cancel=()=>rejectStop(stop.reason);
  stop.addEventListener('abort',cancel,{once:true});
  try{
    const started=createWorker(['eng','kor'],OEM.LSTM_ONLY,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'core.wasm.js',langPath:base,errorHandler:e=>rejectStop(e)}).then(w=>{
      if(stop.aborted){void w.terminate();stop.throwIfAborted();}
      worker=w;return w;
    });
    const w=await Promise.race([started,interrupted]);
    await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
    const result=await Promise.race([w.recognize(photo,{}, {blocks:true}),interrupted]);
    return (result.data.blocks??[]).flatMap(block=>block.paragraphs)
      .flatMap(paragraph=>paragraph.lines)
      .map(line=>({text:line.words.filter(word=>word.confidence>=65).map(word=>word.text).join(' '),box:line.bbox}))
      .filter(line=>line.text);
  }finally{stop.removeEventListener('abort',cancel);if(worker)await worker.terminate();}
}
