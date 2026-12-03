import { readImageHeader, representativeColor, MAX_IMAGE_BYTES } from './images';
import { fashionColor } from './fashionColors';
import { readLabel, readTextLines } from './readLabel';

export type Bounds={x:number;y:number;width:number;height:number};
export interface CatalogView {bounds:Bounds;score:number;color:string;thumbnail:string}
type Region=Bounds & {count:number};
function objects(pixels:ImageData):Region[] {
  const {width:w,height:h,data}=pixels;
  const mask=new Uint8Array(w*h),queue=new Int32Array(w*h);
  for(let i=0;i<mask.length;i++){
    const j=i*4;
    mask[i]=Number(data[j+3]>64 && Math.min(data[j],data[j+1],data[j+2])<231);
  }
  const regions:Region[]=[];
  for(let start=0;start<mask.length;start++){
    if(!mask[start])continue;
    let count=1,left=w,right=0,top=h,bottom=0;
    mask[start]=0;queue[0]=start;
    for(let k=0;k<count;k++){
      const pos=queue[k],x=pos%w,y=Math.floor(pos/w);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++){
        for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
          const next=yy*w+xx;
          if(mask[next]){mask[next]=0;queue[count++]=next;}
        }
      }
    }
    const width=right-left+1,height=bottom-top+1;
    if(left<2 || right>=w-2 || top<2 || bottom>=h-2 || width<w*.12 || height<w*.13)continue;
    if(width/height<.20 || width/height>4 || count<.02*w*w)continue;
    regions.push({x:left,y:top,width,height,count});
  }
  return regions;
}

async function detailHeadings(image:ImageBitmap,signal:AbortSignal){
  if(image.height<image.width*2)return [];
  const c=document.createElement('canvas'),scale=Math.min(1,680/image.width,3600/image.height);
  c.width=Math.round(image.width*scale);c.height=Math.round(image.height*scale);
  c.getContext('2d')!.drawImage(image,0,0,c.width,c.height);
  const photo=await new Promise<Blob|null>(done=>c.toBlob(done,'image/jpeg',.85));
  if(!photo)return [];
  const lines=await readTextLines(photo,signal).catch(()=>[]);
  signal.throwIfAborted();
  return lines.flatMap(({text,box})=>{
    const heading=text.replace(/[^a-z가-힣]/gi,'').toUpperCase();
    let weight;
    if(/^(DETAIL|DETAILVIEW|상품디테일)$/.test(heading))weight=32;
    else if(/^(COLORS?|색상)$/.test(heading))weight=5;
    else if(/CHECKPOINT|PRODUCTINFO|SIZETIP|EXCHANGE|RETURN|교환|반품|사이즈표/.test(heading))weight=-100;
    return weight===undefined?[]:[{bottom:box.y1/c.height,weight}];
  }).sort((a,b)=>a.bottom-b.bottom);
}

// A rectangular editorial photograph can itself be an island on a white detail sheet.
function isPhotoPanel(region:ImageData){
  const {width:w,height:h,data}=region;
  const coverage=(vertical:boolean,position:number)=>{
    let colored=0;
    for(let i=5;i<95;i++){
      const x=Math.floor(w*(vertical?position:i)/100);
      const y=Math.floor(h*(vertical?i:position)/100);
      const offset=4*(y*w+x);
      if(data[offset+3]>64 && Math.min(data[offset],data[offset+1],data[offset+2])<230)colored++;
    }
    return colored/90;
  };
  const sides=[coverage(true,7),coverage(true,93),coverage(false,7),coverage(false,93)].sort((a,b)=>b-a);
  return sides[1]>.93 && sides[2]>.60 && sides[3]>.42;
}

function hasLeaderLine(region:ImageData){
  const {data,width:w,height:h}=region;
  const gap=Math.max(2,Math.round(w*.022));
  const bright=(x:number,y:number)=>{const i=4*(y*w+x);return Math.min(data[i],data[i+1],data[i+2]);};
  for(let y=gap;y<h-gap;y++){
    let run=0;
    for(let x=0;x<w;x++){
      if(bright(x,y)<220 && bright(x,y-gap)>245 && bright(x,y+gap)>245){
        if(++run>Math.max(8,w*.08))return true;
      }else run=0;
    }
  }
  return false;
}

export async function catalogViews(blob:Blob,signal:AbortSignal):Promise<CatalogView[]>{
  if(!blob.size || blob.size>MAX_IMAGE_BYTES)throw Error('16MB 이하의 상세 이미지를 선택해 주세요.');
  readImageHeader(await blob.arrayBuffer());
  signal.throwIfAborted();
  const image=await createImageBitmap(blob);
  try{
    const scale=Math.min(1,300/image.width,3600/image.height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height);
    const candidates:CatalogView[]=[];
    const regions=objects(data);
    const headings=regions.length?await detailHeadings(image,signal):[];
    for(const box of regions){
      signal.throwIfAborted();
      const {x,y,width,height,count}=box;
      const fill=count/(width*height);
      if(fill<.13 || fill>.94)continue;
      const pad=Math.max(2,Math.round(canvas.width*.009));
      const left=Math.max(0,x-pad),top=Math.max(0,y-pad);
      const w=Math.min(canvas.width-left,width+2*pad),h=Math.min(canvas.height-top,height+2*pad);
      const region=ctx.getImageData(left,top,w,h);
      const section=headings.filter(heading=>heading.bottom<top/canvas.height).at(-1);
      if((section?.weight??0)<0 || isPhotoPanel(region) || hasLeaderLine(region))continue;
      let ink=0;
      for(let i=0;i<region.data.length;i+=4){
        if(region.data[i+3]>64 && Math.min(region.data[i],region.data[i+1],region.data[i+2])<231)ink++;
        else region.data[i+3]=0;
      }
      // Avoid labels, adjacent garments and callout arrows inside the proposed crop.
      if(ink-count>Math.max(12,count*.018))continue;
      const bounds={x:left/canvas.width,y:top/canvas.height,width:w/canvas.width,height:h/canvas.height};
      const originalEdge=Math.min(bounds.width*image.width,bounds.height*image.height);
      if(originalEdge<72)continue;
      const color=fashionColor(representativeColor(region.data,w,h,true)).name;
      const thumb=document.createElement('canvas');thumb.width=w;thumb.height=h;
      thumb.getContext('2d')!.drawImage(canvas,left,top,w,h,0,0,w,h);
      const score=(section?.weight??0)+Math.min(1,originalEdge/500)*28 + Math.min(1,width/canvas.width)*25
        + (1-Math.abs(fill-.6))*18 - (ink-count)/count*150;
      candidates.push({bounds,score,color,thumbnail:thumb.toDataURL('image/webp',.78)});
    }
    return candidates.sort((a,b)=>b.score-a.score);
  }finally{image.close();}
}

export async function cropCatalogView(source:Blob,bounds:Bounds){
  const image=await createImageBitmap(source);
  try{
    const x=Math.floor(bounds.x*image.width),y=Math.floor(bounds.y*image.height);
    const w=Math.min(image.width-x,Math.ceil((bounds.x+bounds.width)*image.width)-x);
    const h=Math.min(image.height-y,Math.ceil((bounds.y+bounds.height)*image.height)-y);
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    canvas.getContext('2d')!.drawImage(image,x,y,w,h,0,0,w,h);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('상품 영역 저장 실패')),'image/png'));
  }finally{image.close();}
}

// OCR is a secondary check on a proposed object, never a reason to erase lettering on it.
export async function inspectCatalogText(crop:Blob,signal:AbortSignal){
  const text=await readLabel(crop,signal).catch(()=>null);
  signal.throwIfAborted();
  if(text===null)return '문구 판독 미확인';
  return /POINT\s*\d|SIZE\s*TIP|CHECK\s*POINT|상품\s*정보|상세\s*설명|워터마크/i.test(text)
    ? '설명 문구 포함 · 다른 영역을 선택해 주세요' : '';
}


export function sameCatalogTone(measured:string,option:string){
  if(measured===option)return true;
  if(option==='블랙')return measured==='차콜';
  if(option==='베이지')return ['샌드','오트밀','카멜'].includes(measured);
  return false;
}
