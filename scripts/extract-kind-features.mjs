// Run every photo of <dataset>/{train,validation,test}/<class>/ through the app's own background removal
// and write <out>/{train,val,test}.jsonl for train-kind-model.py. Needs `npx vite --port 5201` running.
// node scripts/extract-kind-features.mjs <dataset> <out>
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const [root,out]=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome'})
for(const [split,name] of [['train','train'],['validation','val'],['test','test']]){
  const jobs=fs.readdirSync(`${root}/${split}`).flatMap(cl=>fs.readdirSync(`${root}/${split}/${cl}`).map(f=>[cl,f]))
  const file=fs.createWriteStream(`${out}/${name}.jsonl`)
  let started=0
  await Promise.all(Array.from({length:6},async()=>{
    const page=await browser.newPage()
    await page.route('**/api/room-vision*',r=>r.fulfill({json:{available:false}}))
    await page.goto('http://127.0.0.1:5201/scripts/vision-bench/index.html')
    for(let job;(job=jobs.shift());){
      const [cl,f]=job,check=started++<20
      const data=fs.readFileSync(`${root}/${split}/${cl}/${f}`).toString('base64')
      const row=await page.evaluate(async({data,check})=>{
        try{
          const [{separatePhoto},{prepareImage},{thumb,kindFeatures}]=await Promise.all([import('/photoTools.ts'),import('/images.ts'),import('/inference/kindModel.ts')])
          const photo=await prepareImage(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'x.jpg',{type:'image/jpeg'}))
          const cut=await separatePhoto(photo.original,new AbortController().signal)
          const image=await createImageBitmap(cut.preview),{width,height}=image
          const ctx=new OffscreenCanvas(width,height).getContext('2d')
          ctx.drawImage(image,0,0)
          // The cut-out keeps a 2px margin around the garment box.
          const p=thumb(ctx.getImageData(0,0,width,height).data,width,{left:2,top:2,right:width-3,bottom:height-3})
          const ratio=(width-4)/(height-4)
          return {ok:true,fallback:cut.fallback,kinds:cut.traits?.kinds,ratio,px:btoa(Array.from(p,v=>String.fromCharCode(Math.round(v*255))).join('')),kf:check?kindFeatures(p,ratio):undefined}
        }catch(e){return {ok:false,err:String(e)}}
      },{data,check})
      file.write(JSON.stringify({cl,f,...row})+'\n')
    }
    await page.close()
  }))
  await new Promise(done=>file.end(done))
}
await browser.close()
