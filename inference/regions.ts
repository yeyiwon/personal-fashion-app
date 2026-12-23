export type Box={x:number,y:number,w:number,h:number,mask?:string}
type Tinted=Box&{tone?:number[]}
export function joinBoxes(boxes:Box[]):Box {
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y))
  return {x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y}
}
export function splitBox(b:Box,axis:'x'|'y',at:number):Box[]{
  const size=axis==='x'?'w':'h',first=at-b[axis]
  if(first<=0||first>=b[size])return [b]
  const {x,y,w,h}=b
  return [{x,y,w,h,[size]:first},{x,y,w,h,[axis]:at,[size]:b[size]-first}]
}

// Estimate a plain backdrop from the perimeter. Defer busy scenes to subjectMask.
export function plainMask(data:Uint8ClampedArray,w:number,h:number){
  const edge:number[]=[]
  for(let x=0;x<w;x++)edge.push(x,(h-1)*w+x)
  for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1)
  const bg=[0,1,2,3].map(c=>edge.map(i=>data[4*i+c]).sort((a,b)=>a-b)[edge.length>>1])
  const contrast=(i:number)=>bg[3]<100?data[i*4+3]:Math.max(...[0,1,2].map(c=>Math.abs(data[i*4+c]-bg[c])))
  if(edge.filter(i=>contrast(i)>20).length>edge.length*.25)return null
  const noise=edge.map(contrast).sort((a,b)=>a-b)[Math.floor(edge.length*.75)]
  const threshold=Math.max(9,noise+8)
  const out=new Uint8ClampedArray(data.length)
  for(let i=0;i<w*h;i++)if(contrast(i)>threshold)out[4*i+3]=255
  return out
}

/** What the backdrop looks like at the rim, and whether it is even enough to trust plainMask alone. */
export function backdrop(data:Uint8ClampedArray,w:number,h:number){
  const rim:number[]=[]
  for(let x=0;x<w;x+=2)rim.push(x,(h-1)*w+x)
  for(let y=0;y<h;y+=2)rim.push(y*w,y*w+w-1)
  const tone=[0,1,2].map(c=>rim.map(i=>data[4*i+c]!).sort((a,b)=>a-b)[rim.length>>1]!)
  const off=rim.map(i=>Math.max(...tone.map((v,c)=>Math.abs(data[4*i+c]!-v)))).sort((a,b)=>a-b)
  return {tone,even:off[Math.floor(rim.length*.9)]!<7}
}
const touches=(a:Box,b:Box)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y)
/** Islands the model skipped that still stand out clearly from the backdrop. */
export function standouts(plain:Tinted[],kept:Tinted[],tone:number[]){
  return plain.filter(b=>b.tone&&Math.hypot(...b.tone.map((v,c)=>v-tone[c]!))>45&&b.w*b.h<.5&&!kept.some(k=>touches(b,k)))
}

/** Two alike, upright islands side by side are one pair of shoes, not two garments. */
export function joinPairs(boxes:Tinted[]):Tinted[]{
  const out=[...boxes]
  for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){
    const [a,b]=out[i]!.x<out[j]!.x?[out[i]!,out[j]!]:[out[j]!,out[i]!]
    if(!a.tone||!b.tone)continue
    const gap=b.x-a.x-a.w,wide=Math.max(a.w,b.w),tall=Math.max(a.h,b.h)
    const level=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)
    const alike=Math.hypot(...a.tone.map((v,c)=>v-b.tone![c]!))
    if(gap>wide*.35||gap<-wide*.3||level<tall*.75||Math.min(a.w,b.w)<wide*.7||Math.min(a.h,b.h)<tall*.82||alike>26)continue
    out[i]={...joinBoxes([a,b]),tone:a.tone};out.splice(j,1);j=i
  }
  return out
}

// Eight-connected foreground islands. Normalized coordinates survive preview scaling.
export function regions(data:Uint8ClampedArray,w:number,h:number,render?:(indices:Int32Array,left:number,top:number,width:number,height:number)=>string,colors?:Uint8ClampedArray):Tinted[]{
  const n=w*h,seen=new Uint8Array(n),queue=new Int32Array(n),found=[]
  for(let i=0;i<n;i++){
    if(seen[i]||data[4*i+3]<120)continue
    let left=w,right=0,top=h,bottom=0,end=1
    queue[0]=i;seen[i]=1
    for(let j=0;j<end;j++){
      const p=queue[j],x=p%w,y=Math.floor(p/w)
      left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
      for(let r=Math.max(0,y-1);r<=Math.min(h-1,y+1);r++)
        for(let c=Math.max(0,x-1);c<=Math.min(w-1,x+1);c++){
          const k=r*w+c
          if(!seen[k]&&data[4*k+3]>=120){seen[k]=1;queue[end++]=k}
        }
    }
    if(end<n*.004||end>=n*.94||right-left<3||bottom-top<3)continue
    const pixels=queue.subarray(0,end)
    const parts=[pixels]
    for(let index=0;index<parts.length;index++){
      const part=parts[index]
      let l=w,r=0,t=h,b=0
      for(const k of part){
        const x=k%w,y=Math.floor(k/w)
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
      }
      // Recheck both sides when three or more pieces form one island.
      const cut=colors&&parts.length<15&&bridge(part,w,l,r,colors)
      if(cut){
        parts.push(part.filter(k=>k%w<cut),part.filter(k=>k%w>=cut))
        continue
      }
      const tone=colors&&[0,1,2].map(c=>part.reduce((sum,k)=>sum+colors[4*k+c],0)/part.length)
      found.push({...(tone&&{tone}),x:l/w,y:t/h,w:(r-l+1)/w,h:(b-t+1)/h,area:part.length,mask:render?.(part,l,t,r-l+1,b-t+1)})
    }
  }
  return found.sort((a,b)=>b.area-a.area).slice(0,24).sort((a,b)=>a.y-b.y||a.x-b.x)
}

// Separate adjacent pieces only across a narrow contact between two wide,
// differently colored masses. A trouser gap alone is not a second garment.
function bridge(pixels:Int32Array,w:number,left:number,right:number,colors:Uint8ClampedArray){
  const width=right-left+1
  if(width<32||pixels.length<256)return
  const counts=new Uint32Array(width)
  for(const k of pixels)counts[k%w-left]++
  const margin=Math.ceil(width*.22)
  let at=margin
  for(let i=margin;i<width-margin;i++)if(counts[i]<counts[at])at=i
  const cut=left+at
  const depth=Math.min(Math.max(...counts.subarray(0,at)),Math.max(...counts.subarray(at+1)))
  if(counts[at]>.5*depth)return
  const sums=[[0,0,0],[0,0,0]],sizes=[0,0]
  for(const k of pixels){
    if(Math.abs(k%w-cut)>margin)continue
    const i=k%w<cut?0:1
    sizes[i]++
    for(let c=0;c<3;c++)sums[i][c]+=colors[4*k+c]
  }
  if(Math.min(...sizes)<pixels.length*.09)return
  const difference=Math.hypot(...sums[0].map((v,c)=>v/sizes[0]-sums[1][c]/sizes[1]))
  if(difference>75)return cut
}
