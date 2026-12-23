import {prepareImage} from './images'
import {subjectMask} from './subjectMask'
import {backdrop,joinPairs,plainMask,regions,standouts,type Box} from './inference/regions'

export async function detect(file:File,signal:AbortSignal){
  const {preview}=await prepareImage(file)
  signal.throwIfAborted()
  const bitmap=await createImageBitmap(preview)
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height))
  const w=canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  const h=canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  const ctx=canvas.getContext('2d')!
  try{ctx.drawImage(bitmap,0,0,w,h)}finally{bitmap.close()}
  function silhouette(indices:Int32Array,left:number,top:number,width:number,height:number){
    const tile=document.createElement('canvas')
    tile.width=width;tile.height=height
    const brush=tile.getContext('2d')!,image=brush.createImageData(width,height)
    for(const index of indices){
      const at=(Math.floor(index/w)-top)*width+index%w-left
      image.data[4*at+3]=255
    }
    brush.putImageData(image,0,0)
    return tile.toDataURL()
  }
  const colors=ctx.getImageData(0,0,w,h).data
  const mask=plainMask(colors,w,h)
  let boxes=mask?regions(mask,w,h,silhouette,colors):[]
  const bg=backdrop(colors,w,h)
  if((boxes.length<2||!bg.even)&&!signal.aborted){
    const task=new AbortController(),cancel=()=>task.abort()
    signal.addEventListener('abort',cancel)
    const timeout=setTimeout(cancel,8500)
    try{
      const model=await subjectMask(canvas,task.signal,{key:'multi-scan'})
      const seen=regions(model,w,h,silhouette,colors)
      // Creases of a bedspread pass the backdrop test but not the model; the model in turn skips quieter garments.
      boxes=[...seen,...standouts(boxes,seen,bg.tone)].sort((a,b)=>a.y-b.y||a.x-b.x)
    }catch{ /* Keep manual selection available offline. */ }
    finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
  }
  signal.throwIfAborted()
  return {preview,boxes:joinPairs(boxes)}
}

export async function crops(photo:Blob,boxes:Box[],signal:AbortSignal){
  const img=await createImageBitmap(photo),files:File[]=[]
  try{
    const canvas=document.createElement('canvas')
    for(const b of boxes){
      signal.throwIfAborted()
      canvas.width=Math.max(1,Math.round(b.w*img.width))
      canvas.height=Math.max(1,Math.round(b.h*img.height))
      const ctx=canvas.getContext('2d')!
      ctx.drawImage(img,b.x*img.width,b.y*img.height,b.w*img.width,b.h*img.height,0,0,canvas.width,canvas.height)
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error()),'image/png'))
      const file=new File([blob],'옷장-'+(files.length+1)+'.png',{type:blob.type})
      files.push(file)
    }
    return files
  }finally{img.close()}
}
