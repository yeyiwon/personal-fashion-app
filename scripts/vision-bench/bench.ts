// Runs BELLO's real cutout path (alphaMatte heuristics, then the on-device model) on one photo
// and scores it against a ground-truth alpha. Driven by run.py through window.bench.
import {subjectMask,lastVisionInfo,visionEnvironment,releaseSubjectModel} from '../../subjectMask';
import {refineMatte} from '../../alphaMatte';
import {representativeColor} from '../../images';
import {separatePhoto} from '../../photoTools';
import {garmentPalette} from '../../colorAnalysis';

async function pixelsOf(url:string,edge=1280){
  const bitmap=await createImageBitmap(await (await fetch(url)).blob());
  const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  return {canvas,ctx,pixels:ctx.getImageData(0,0,canvas.width,canvas.height)};
}
const hex=(h:string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function lab([r,g,b]:number[]){
  const lin=(c:number)=>{c/=255;return c>.04045?((c+.055)/1.055)**2.4:c/12.92;};
  const [R,G,B]=[lin(r!),lin(g!),lin(b!)];
  const f=(t:number)=>t>.008856?Math.cbrt(t):7.787*t+16/116;
  const x=f((R*.4124+G*.3576+B*.1805)/.95047),y=f(R*.2126+G*.7152+B*.0722),z=f((R*.0193+G*.1192+B*.9505)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
const deltaE=(a:string,b:string)=>{const p=lab(hex(a)),q=lab(hex(b));return Math.hypot(p[0]!-q[0]!,p[1]!-q[1]!,p[2]!-q[2]!);};
function score(alpha:(i:number)=>number,truth:Uint8ClampedArray,n:number){
  let inter=0,union=0,err=0;
  for(let i=0;i<n;i++){const a=alpha(i),t=truth[i*4]!;const A=a>127,T=t>127;if(A&&T)inter++;if(A||T)union++;err+=Math.abs(a-t);}
  return {iou:union?inter/union:0,mae:err/n/255};
}
function iouOf(a:Uint8ClampedArray,b:Uint8ClampedArray,n:number){
  let inter=0,union=0;for(let i=0;i<n;i++){const A=a[i*4+3]!>127,B=b[i*4+3]!>127;if(A&&B)inter++;if(A||B)union++;}
  return union?inter/union:0;
}
function accepted(data:Uint8ClampedArray,n:number){
  // BELLO's acceptance check from separatePhoto.
  let outside=0,solid=0;for(let i=0;i<n;i++){const a=data[i*4+3]!;if(a<12)outside++;if(a>232)solid++;}
  return outside>=n*.035&&solid>=n*.012;
}
// Both estimators on every photo, so run.py can score any policy that combines them.
async function run(id:string){
  const base='/bench-cases/'+id;
  const {canvas,pixels}=await pixelsOf(base+'.jpg');
  const truth=(await pixelsOf(base+'.gt.png')).pixels.data;
  const n=canvas.width*canvas.height,w=canvas.width,h=canvas.height;
  const original=new Uint8ClampedArray(pixels.data);
  const truthPixels=new Uint8ClampedArray(original);for(let i=0;i<n;i++)truthPixels[i*4+3]=truth[i*4]!;
  const trueColor=representativeColor(truthPixels,w,h,true);
  const t0=performance.now();
  const heur={data:new Uint8ClampedArray(original),width:w,height:h};
  const heurOk=refineMatte(heur,undefined,false)&&accepted(heur.data,n);
  const heurMs=performance.now()-t0;
  let guide:Uint8ClampedArray|null=null,modelMs=0,modelError='';
  const t1=performance.now();
  try{guide=await subjectMask(canvas,new AbortController().signal);}catch(e){modelError=String((e as Error)?.message??e);}
  modelMs=performance.now()-t1;
  const guided={data:new Uint8ClampedArray(original),width:w,height:h};
  const t2=performance.now();
  const guidedOk=!!guide&&refineMatte(guided,guide,false)&&accepted(guided.data,n);
  const refineMs=performance.now()-t2;
  const result=(ok:boolean,data:Uint8ClampedArray)=>{
    if(!ok)return null;
    const s=score(i=>data[i*4+3]!,truth,n),color=representativeColor(data,w,h,true);
    return {iou:+s.iou.toFixed(4),mae:+s.mae.toFixed(4),color,deltaE:+deltaE(trueColor,color).toFixed(1)};
  };
  return {id,trueColor,modelError,heurMs:Math.round(heurMs),modelMs:Math.round(modelMs),refineMs:Math.round(refineMs),
    heuristic:result(heurOk,heur.data),guided:result(guidedOk,guided.data),
    guideIou:guide?+score(i=>guide![i*4+3]!,truth,n).iou.toFixed(4):null,
    agreement:heurOk&&guide?+iouOf(heur.data,guide,n).toFixed(4):null};
}
// The shipped entry point, end to end: time, needsReview and errors.
async function e2e(id:string){
  const blob=await (await fetch('/bench-cases/'+id+'.jpg')).blob(),t=performance.now();
  try{const r=await separatePhoto(blob,new AbortController().signal);return {id,ms:Math.round(performance.now()-t),needsReview:r.needsReview,color:r.color,error:''};}
  catch(e){return {id,ms:Math.round(performance.now()-t),needsReview:null,color:'',error:String((e as Error)?.message??e)};}
}
// Color: the shipped single color (representativeColor) and the STEP 05 palette, through the true mask
// (color method alone) and through the mask the app actually produces (model-led path).
async function color(id:string){
  const base='/bench-cases/'+id;
  const {canvas,pixels}=await pixelsOf(base+'.jpg');
  const truth=(await pixelsOf(base+'.gt.png')).pixels.data;
  const n=canvas.width*canvas.height,w=canvas.width,h=canvas.height;
  const original=new Uint8ClampedArray(pixels.data);
  const gt=new Uint8ClampedArray(original);for(let i=0;i<n;i++)gt[i*4+3]=truth[i*4]!;
  let guide:Uint8ClampedArray|null=null;try{guide=await subjectMask(canvas,new AbortController().signal);}catch{/* heuristic only */}
  const app={data:new Uint8ClampedArray(original),width:w,height:h};
  const ok=(!!guide&&refineMatte(app,guide,false))||refineMatte(app,undefined,false);
  const t0=performance.now();const palGt=garmentPalette(gt,w,h);const paletteMs=performance.now()-t0;
  const t1=performance.now();const oldGt=representativeColor(gt,w,h,true);const oldMs=performance.now()-t1;
  return {id,old:{gt:oldGt,app:ok?representativeColor(app.data,w,h,true):null},palette:{gt:palGt,app:ok?garmentPalette(app.data,w,h):null},paletteMs:Math.round(paletteMs),oldMs:Math.round(oldMs),width:w,height:h};
}
(window as unknown as {bench:unknown}).bench={run,e2e,color,info:()=>({last:lastVisionInfo(),env:visionEnvironment()}),release:()=>releaseSubjectModel()};
document.title='ready';
