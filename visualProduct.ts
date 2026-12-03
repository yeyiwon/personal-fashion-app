// Non-semantic descriptor for re-finding a product in the user's confirmed photo library.
export interface Descriptor {hist:number[]; layout:number[]; aspect:number}
export function describePixels(rgba:Uint8ClampedArray,w:number,h:number):Descriptor {
  const at=(x:number,y:number)=>(y*w+x)*4;
  const corners=[at(0,0),at(w-1,0),at(0,h-1),at(w-1,h-1)];
  const background=[0,1,2].map(c=>corners.map(i=>rgba[i+c]).sort((a,b)=>a-b)[1]);
  const distance=(i:number)=>Math.max(...background.map((v,k)=>Math.abs(rgba[i+k]-v)));
  const plain=corners.every(i=>rgba[i+3]<32 || distance(i)<32);
  const visible=(i:number)=>rgba[i+3]>=96 && (!plain || distance(i)>28);
  let x0=w,y0=h,x1=-1,y1=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(visible(at(x,y))){
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);count++;
  }
  const crop=count>w*h*.05;
  if(!crop){x0=0;y0=0;x1=w-1;y1=h-1;}
  const width=x1-x0+1,height=y1-y0+1;
  const hist=Array<number>(64).fill(0),layout=Array<number>(16).fill(0),area=Array<number>(16).fill(0);
  let total=0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=at(x,y),cell=Math.floor((y-y0)*4/height)*4+Math.floor((x-x0)*4/width);
    area[cell]++;
    if(rgba[i+3]<96 || (crop&&!visible(i)))continue;
    hist[(rgba[i]>>6)*16+(rgba[i+1]>>6)*4+(rgba[i+2]>>6)]++;
    layout[cell]+=(0.2126*rgba[i]+0.7152*rgba[i+1]+0.0722*rgba[i+2])/255-0.5;
    total++;
  }
  if(!total)throw Error('사진에서 비교할 픽셀을 찾지 못했어요.');
  return {hist:hist.map(v=>v/total),layout:layout.map((v,i)=>v/Math.max(1,area[i])),aspect:width/height};
}
export function visualDistance(a:Descriptor,b:Descriptor){
  const palette=1-a.hist.reduce((sum,v,i)=>sum+Math.sqrt(v*b.hist[i]),0);
  const layout=a.layout.reduce((sum,v,i)=>sum+Math.abs(v-b.layout[i]),0)/16;
  return .50*palette+.35*layout+.15*Math.min(1,Math.abs(Math.log(a.aspect/b.aspect)));
}
export async function describePhoto(blob:Blob):Promise<Descriptor>{
  const bitmap=await createImageBitmap(blob);
  try{
    const scale=Math.min(1,64/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('사진을 비교할 수 없어요.');
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return describePixels(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
  }finally{bitmap.close();}
}
