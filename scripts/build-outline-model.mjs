// node --experimental-strip-types scripts/build-outline-model.mjs
// Print JSON only after all local capsule assets decode successfully.
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {outline} from '../inference/garmentFeatures.ts'
const samples=fs.readFileSync('sample.ts','utf8')
const model=[]
const browser=await chromium.launch({channel:'chrome'})
try{
const page=await browser.newPage()
for(const [,slug,category] of samples.matchAll(/\['([a-z]+)', '[^']+', '([^']+)', '#/g)){
  const source=fs.readFileSync('public/media/capsule/'+slug+'.webp').toString('base64')
  const pixels=await page.evaluate(async base64=>{
    const image=new Image()
    image.src='data:image/webp;base64,'+base64
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=192
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const scale=150/Math.max(image.width,image.height)
    ctx.translate(96,96)
    ctx.scale(scale,scale)
    ctx.filter='brightness(1)'
    ctx.drawImage(image,-image.width/2,-image.height/2)
    return btoa(Array.from(ctx.getImageData(0,0,192,192).data,v=>String.fromCharCode(v)).join(''))
  },source)
  const data=Buffer.from(pixels,'base64')
  if(data.length!==192*192*4)throw Error(slug)
  let left=192,top=192,right=0,bottom=0
  for(let i=0;i<192*192;i++)if(data[i*4+3]>=128){
    left=Math.min(left,i%192);right=Math.max(right,i%192)
    top=Math.min(top,Math.floor(i/192));bottom=Math.max(bottom,Math.floor(i/192))
  }
  const features=outline(data,192,{left,top,right,bottom})
  if(features)model.push({slug,category,...features})
}
}finally{await browser.close()}
if(model.length<21)throw Error('Missing training samples')
process.stdout.write('[\n'+model.map(m=>JSON.stringify(m)).join(',\n')+'\n]\n')
