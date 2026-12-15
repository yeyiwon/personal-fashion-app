import {plainMask,regions,type Box} from './inference/regions.ts'

type Profile={ratio:number;shape:number[]}
type Signature=Profile&{rgb:number[];tilts:Profile[]}
export type Reference={name:string;signature:Signature}

// Compare foreground occupancy in normalized cells. Ignore the surrounding floor.
// Project foreground samples into a tight, rotated grid without rotating the photo.
function project(points:number[],angle:number):Profile{
  const c=Math.cos(angle),s=Math.sin(angle)
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(let i=0;i<points.length;i+=2){
    const x=c*points[i]-s*points[i+1],y=s*points[i]+c*points[i+1]
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  const w=right-left+1,h=bottom-top+1,shape=Array<number>(64).fill(0)
  for(let i=0;i<points.length;i+=2){
    const x=c*points[i]-s*points[i+1]-left+.5,y=s*points[i]+c*points[i+1]-top+.5
    shape[Math.floor(y*8/h)*8+Math.floor(x*8/w)]++
  }
  return {ratio:w/h,shape:shape.map(n=>Math.min(1,n*64/(w*h)))}
}

export function signature(p:Uint8ClampedArray,w:number,h:number,mask:Uint8ClampedArray,b:Box,tilt=true):Signature|null{
  const x=Math.round(b.x*w),y=Math.round(b.y*h),width=Math.round(b.w*w),height=Math.round(b.h*h)
  if(Math.min(width,height)<8)return null
  const rgb=[0,0,0],shape=Array<number>(64).fill(0),total=Array<number>(64).fill(0)
  const points:number[]=[]
  let n=0
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=((y+j)*w+x+i)*4,cell=Math.floor(j*8/height)*8+Math.floor(i*8/width)
    total[cell]++
    if(mask[k+3]<120)continue
    if(tilt)points.push(i,j)
    n++;shape[cell]++
    for(let c=0;c<3;c++)rgb[c]+=p[k+c]
  }
  if(n<64||n<width*height*.18)return null
  return {tilts:tilt?[-.21,-.175,-.105,.105,.175,.21].map(a=>project(points,a)):[],ratio:width/height,rgb:rgb.map(v=>v/n),shape:shape.map((v,i)=>v/total[i])}
}

export function closestScan(query:Signature|null,refs:Reference[]){
  if(!query)return
  let best=Infinity,second=Infinity,name=''
  for(const ref of refs){
    const s=ref.signature
    // Discount a bounded exposure shift, retaining hue differences and a brightness penalty.
    const norm=s.rgb.reduce((sum,v)=>sum+v*v,0)
    const gain=Math.min(1.35,Math.max(.7,s.rgb.reduce((sum,v,i)=>sum+v*query.rgb[i],0)/Math.max(1,norm)))
    const color=Math.hypot(...s.rgb.map((v,i)=>v*gain-query.rgb[i]))
    if(color>32)continue
    let score=Infinity
    for(const view of [query,...query.tilts]){
      const aspect=Math.abs(Math.log(s.ratio/view.ratio))
      if(aspect>.15)continue
      const shape=s.shape.reduce((a,v,i)=>a+Math.abs(v-view.shape[i]),0)/64
      score=Math.min(score,aspect+color/190+shape*2.6+Math.abs(Math.log(gain))*.15)
    }
    if(score<best){second=best;best=score;name=ref.name}
    else second=Math.min(second,score)
  }
  return best<.24&&second-best>.06?name:undefined
}

export function scanFrame(p:Uint8ClampedArray,w:number,h:number,boxes?:Box[],tilt=true){
  const mask=plainMask(p,w,h)
  if(!mask)return []
  return (boxes??regions(mask,w,h,undefined,p)).map(b=>signature(p,w,h,mask,b,tilt))
}
