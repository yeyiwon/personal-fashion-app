import {useEffect,useState} from 'react'
import {useStudio} from './studio'
import {getImage} from './storage'
import {mediaUrl} from './media'
import {scanFrame,type Reference} from './scanMatch'
import type {Box} from './inference/regions'

export async function samplePhoto(blob:Blob,boxes?:Box[]){
  const image=await createImageBitmap(blob)
  try{
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,(boxes?480:192)/Math.max(image.width,image.height))
    const w=canvas.width=Math.max(1,Math.round(image.width*scale)),h=canvas.height=Math.max(1,Math.round(image.height*scale))
    const ctx=canvas.getContext('2d')!
    ctx.drawImage(image,0,0,w,h)
    return scanFrame(ctx.getImageData(0,0,w,h).data,w,h,boxes,!!boxes)
  }finally{image.close()}
}

export function useScanIndex(enabled:boolean){
  const {garments,mode}=useStudio()
  const [index,setIndex]=useState<{source:typeof garments;mode:typeof mode;refs:Reference[]}>()
  useEffect(()=>{
    if(!enabled)return
    const controller=new AbortController(),signal=controller.signal
    async function build(){
      const refs:Reference[]=[]
      for(const g of garments){
        if(signal.aborted)return
        if(g.photoUnavailable||(g.ownership&&g.ownership!=='owned'))continue
        try{
          const blob=g.image?.startsWith('/media/')?await (await fetch(mediaUrl(g.image),{signal})).blob():await getImage(g.id)
          if(!blob||signal.aborted)continue
          const parts=(await samplePhoto(blob)).filter(v=>v!==null)
          if(parts.length===1)refs.push({name:g.name,signature:parts[0]})
        }catch{ /* A missing preview must not block camera capture. */ }
      }
      if(!signal.aborted)setIndex({source:garments,mode,refs})
    }
    void build()
    return ()=>controller.abort()
  },[enabled,garments,mode])
  return index?.mode===mode&&index.source===garments?index.refs:undefined
}
