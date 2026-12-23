import type {Category} from '../domain'
import type {Bounds} from './garmentFeatures'
import packed from './kindModel.json'

// A small classifier over the cut-out garment: silhouette, edge directions and the centre line.
// Trained by scripts/train-kind-model.py on clothing-dataset-small (CC0). That set has no bags.
export const side=48
const kinds:Category[]=['상의','하의','아우터','원피스','신발','기타']

/** Average the garment box into side x side pixels: straight colour and alpha, 0..1. */
export function thumb(data:Uint8ClampedArray,w:number,box:Bounds){
  const width=box.right-box.left+1,height=box.bottom-box.top+1
  const out=new Float32Array(side*side*4)
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x0=Math.floor(i*width/side),x1=Math.max(x0+1,Math.floor((i+1)*width/side))
    const y0=Math.floor(j*height/side),y1=Math.max(y0+1,Math.floor((j+1)*height/side))
    let r=0,g=0,b=0,a=0,n=0
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const k=4*((box.top+y)*w+box.left+x),alpha=data[k+3]!
      r+=data[k]!*alpha;g+=data[k+1]!*alpha;b+=data[k+2]!*alpha;a+=alpha;n++
    }
    const k=4*(j*side+i)
    if(a){out[k]=r/a/255;out[k+1]=g/a/255;out[k+2]=b/a/255}
    out[k+3]=a/n/255
  }
  return out
}

export function kindFeatures(p:Float32Array,ratio:number){
  const n=side*side,g=new Float64Array(n)
  let area=0,mean=0,sat=0,skew=0
  for(let i=0;i<n;i++){
    const [r,gr,b,a]=[p[4*i]!,p[4*i+1]!,p[4*i+2]!,p[4*i+3]!]
    g[i]=(r+gr+b)/3*a;mean+=g[i]!;area+=a
    sat+=(Math.max(r,gr,b)-Math.min(r,gr,b))*a
    skew+=Math.abs(a-p[4*(i-i%side+side-1-i%side)+3]!)
  }
  area=Math.max(area,1);mean/=area
  for(let i=0;i<n;i++)g[i]!-=mean*p[4*i+3]!
  const cells=new Float64Array(144),hog=new Float64Array(8*8*6),centre=new Float64Array(8)
  let total=1e-6
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const at=(yy:number,xx:number)=>g[yy*side+xx]!
    const xa=Math.max(0,x-1),xb=Math.min(side-1,x+1),ya=Math.max(0,y-1),yb=Math.min(side-1,y+1)
    const gx=(at(y,xb)-at(y,xa))/(xb-xa),gy=(at(yb,x)-at(ya,x))/(yb-ya)
    const mag=Math.hypot(gx,gy)
    let angle=Math.atan2(gy,gx);if(angle<0)angle+=Math.PI
    hog[(Math.floor(y/6)*8+Math.floor(x/6))*6+Math.floor(angle/Math.PI*6)%6]!+=mag;total+=mag
    if(x>=20&&x<28)centre[Math.floor(y/6)]!+=Math.abs(gx)/48
    cells[Math.floor(y/4)*12+Math.floor(x/4)]!+=p[4*(y*side+x)+3]!/16
  }
  return [...cells,...Array.from(hog,v=>2*Math.sqrt(v/total)),...Array.from(centre,v=>v*8),2*Math.log(ratio),4*skew/n,mean,sat/area]
}

function unpack(row:{scale:number;data:string}){
  const text=atob(row.data)
  return Float32Array.from(text,c=>(c.charCodeAt(0)-128)*row.scale)
}
let weights:Float32Array[]|undefined
export function kindScores(features:number[]){
  const {mean,spread,bias1,bias2}=packed,hidden=bias1.length
  const [first,second]=weights??=[unpack(packed.w1),unpack(packed.w2)]
  const x=features.map((v,i)=>(v-mean[i]!)/spread[i]!)
  const h=bias1.map((b,j)=>{let s=b;for(let i=0;i<x.length;i++)s+=x[i]!*first![i*hidden+j]!;return Math.max(0,s)})
  const o=bias2.map((b,c)=>h.reduce((s,v,j)=>s+v*second![j*bias2.length+c]!,b))
  const top=Math.max(...o),e=o.map(v=>Math.exp(v-top)),sum=e.reduce((a,b)=>a+b)
  return e.map(v=>v/sum)
}

/** Kinds worth offering: none when unsure, two when a top could as well be outerwear. Never a decision. */
export function suggestKinds(scores:number[]):Category[]{
  const best=scores.indexOf(Math.max(...scores)),top=scores[0]!,outer=scores[2]!
  if((best===0||best===2)&&outer>packed.outerDoubt&&!(best===2&&outer>=packed.limits[2]!))
    return top+outer>=packed.pairLimit?[kinds[best]!,kinds[2-best]!]:[]
  return scores[best]!>=packed.limits[best]!?[kinds[best]!]:[]
}
export function predictKinds(data:Uint8ClampedArray,w:number,box:Bounds){
  const width=box.right-box.left+1,height=box.bottom-box.top+1
  if(Math.min(width,height)<32)return []
  return suggestKinds(kindScores(kindFeatures(thumb(data,w,box),width/height)))
}
