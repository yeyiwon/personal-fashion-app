// Scale-independent foreground occupancy and aspect ratio; no colour or filename.
export type Bounds={left:number;top:number;right:number;bottom:number}
export function outline(data:Uint8ClampedArray,w:number,box:Bounds){
  const width=box.right-box.left+1,height=box.bottom-box.top+1
  if(Math.min(width,height)<32)return
  const cells=Array<number>(64).fill(0),totals=Array<number>(64).fill(0)
  const step=Math.max(1,Math.floor(Math.min(width,height)/112))
  let count=0,area=0
  for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
    const i=Math.floor(8*y/height)*8+Math.floor(8*x/width)
    totals[i]++;area++
    if(data[((box.top+y)*w+box.left+x)*4+3]>=128){cells[i]++;count++}
  }
  if(count<area*.18||count>area*.985)return
  return {ratio:+(width/height).toFixed(3),cells:cells.map((n,i)=>Math.round(100*n/totals[i]))}
}

// Look for repeated, aligned light/dark transitions across the central fabric.
// A single placket, hem or seam does not establish a pattern.
function repeats(data:Uint8ClampedArray,w:number,b:Bounds,vertical:boolean){
  const dx=b.right-b.left,dy=b.bottom-b.top
  if((vertical?dx:dy)<64)return false
  const signal:number[]=[]
  for(let i=0;i<64;i++){
    const samples:number[]=[]
    for(let j=0;j<11;j++){
      const a=.2+.6*i/63,c=.27+.46*j/10
      const k=4*((b.top+Math.round(dy*(vertical?c:a)))*w+b.left+Math.round(dx*(vertical?a:c)))
      if(data[k+3]>200)samples.push((data[k]+2*data[k+1]+data[k+2])/4)
    }
    if(samples.length<7)return false
    samples.sort((a,b)=>a-b)
    signal.push(samples[Math.floor(samples.length/2)])
  }
  const mean=signal.reduce((a,b)=>a+b)/64
  const centered=signal.map(v=>v-mean)
  if(centered.reduce((s,v)=>s+v*v,0)<64*18*18)return false
  for(let period=4;period<=16;period++){
    let same=0,opposite=0,power=0
    for(let i=0;i<64-period;i++){
      const a=centered[i],b=centered[i+period],c=centered[i+Math.round(period/2)]
      same+=a*b;opposite+=a*c;power+=(a*a+b*b)/2
    }
    if(same>power*.72&&opposite< -power*.42)return true
  }
  return false
}
export function fabricPattern(data:Uint8ClampedArray,w:number,box:Bounds){
  const v=repeats(data,w,box,true),h=repeats(data,w,box,false)
  return v&&h?'체크':v?'세로 스트라이프':h?'가로 스트라이프':undefined
}
