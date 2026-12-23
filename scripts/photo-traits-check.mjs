import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
try{
 const {photoTraits,predictShape,designFromShape}=await server.ssrLoadModule('/inference/photoTraits.ts')
 const {default:rows}=await server.ssrLoadModule('/inference/outlineModel.json')
 const {finishMatte,keepMain,partOnly}=await server.ssrLoadModule('/inference/pixelJobs.ts')
 const {fabricPattern}=await server.ssrLoadModule('/inference/garmentFeatures.ts')
 let correct=0,wrong=0
 for(const row of rows){
   const hit=predictShape(row,rows.filter(item=>item!==row))
   if(hit===row.category)correct++
   else if(hit)wrong++
 }
 console.log({correct,wrong,abstained:rows.length-correct-wrong})
 assert.ok(correct>0)
 assert.equal(designFromShape(rows.find(r=>r.slug==='jeans'),'하의'),'일자형')
 assert.equal(designFromShape(rows.find(r=>r.slug==='skirt'),'하의'),'A라인')
 assert.equal(designFromShape(rows.find(r=>r.slug==='shirt'),'상의'),undefined)
 assert.equal(predictShape(rows[0],[rows[0],{...rows[0],category:'기타'}]),undefined)
{// a garment with a speck and a floor seam: only the garment stays; a second shoe is not a speck
   const W=640,data=new Uint8ClampedArray(W*W*4),box=(x,y,w,h)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data[(j*W+i)*4+3]=255},at=(x,y)=>data[(y*W+x)*4+3]
   box(100,200,200,200);box(400,200,150,150);box(20,20,40,40);box(320,0,3,640);keepMain({width:W,height:W,data})
   assert.deepEqual([at(200,300),at(450,250),at(40,40),at(321,600)],[255,255,0,0])
   const body=new Uint8ClampedArray(W*W*4);for(let j=200;j<400;j++)for(let i=100;i<300;i++)body[(j*W+i)*4+3]=255
   assert.equal(partOnly(data,data),false);for(let j=200;j<400;j++)for(let i=180;i<300;i++)body[(j*W+i)*4+3]=0
   assert.equal(partOnly(data,body),true)}
 const {suggestKinds,kindScores,predictKinds}=await server.ssrLoadModule('/inference/kindModel.ts')
 assert.deepEqual(suggestKinds([.97,.01,.01,.01,0,0]),['상의'])
 assert.deepEqual(suggestKinds([.6,.03,.35,.02,0,0]),['상의','아우터'],'a top that could be outerwear offers both')
 assert.deepEqual(suggestKinds([.3,.05,.6,.05,0,0]),['아우터','상의'])
 assert.deepEqual(suggestKinds([.35,.3,.25,.1,0,0]),[],'unsure stays silent')
 assert.ok(Math.abs(kindScores(Array(532).fill(0)).reduce((a,b)=>a+b)-1)<1e-6)
 assert.deepEqual(predictKinds(new Uint8ClampedArray(64*64*4),64,{left:0,top:0,right:9,bottom:9}),[],'too small to judge')
 const w=192,b={left:16,top:16,right:175,bottom:175}
 const blank=new Uint8ClampedArray(w*w*4)
 assert.deepEqual(photoTraits(blank,w,b),{})
 for(const [kind,expect] of [['solid',undefined],['seam',undefined],['vertical','세로 스트라이프'],['horizontal','가로 스트라이프'],['check','체크']]){
   const data=blank.slice()
   for(let y=16;y<176;y++)for(let x=16;x<176;x++){
     if(x<40-(y-16)*.15||x>151+(y-16)*.15)continue
     const v=Math.floor(x/8)%2,h=Math.floor(y/8)%2
     const n=kind==='solid'?110:kind==='seam'?(Math.abs(x-96)<3?10:210):kind==='check'?30+90*(v+h):kind==='vertical'?30+180*v:30+180*h
     data.set([n,n,n,255],4*(y*w+x))
   }
   assert.equal(fabricPattern(data,w,b),expect,kind)
   const result=finishMatte({width:w,height:w,data,transparent:true,openings:false})
   assert.ok(result.ok)
   assert.equal(result.traits.pattern,expect,kind+' worker')
 }
 console.log('PASS no image, tied silhouettes, solid, seam, stripes and check')
}finally{await server.close()}
