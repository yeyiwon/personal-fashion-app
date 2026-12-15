import {canWear} from "./availability.ts";
import {executeOutfit} from './agent/outfitAgent';
import {garmentType} from './captureSearch';
import {type Garment,type Category} from './domain';
import {fashionColor} from './fashionColors';
import {representativeColor,MAX_IMAGE_BYTES,readImageHeader} from './images';
import {categoryFromText} from './localVision';
import {lab,type Conditions} from './lookEngine';
import {photoClassification} from './photoTools';
import {readShoppingImage,type ShoppingAttachment,type ShoppingSubject} from './shoppingAttachment';
import {compareShoppingItems,shoppingTone} from './shoppingIntelligence';
import {storedPhoto} from './storage';
import type {Mode,StudioGarment} from './studio';
import {describePixels,describePhoto,visualDistance,type Descriptor} from './visualProduct';
import {licensedProduct} from './licensedProduct';

export interface RegionBox{x:number;y:number;width:number;height:number}
export interface RegionNotes{category?:Category;name?:string;shape?:string;length?:string;layer?:string;pattern?:string;material?:string;mood?:string;styling?:string;brand?:string;sku?:string}
export interface ReferenceRegion extends RegionNotes{
  search?:ReferenceSession['search'];shopping?:ShoppingSubject;
  id:string;box:RegionBox;color:string;descriptor:Descriptor;origin:'pixel'|'manual';confirmed:boolean;label?:string;
}
export interface ReferenceHit{title:string;url:string;reason:string;kind:'model'|'sku'|'visual'|'catalog';sku?:string;itemId?:string}
interface MatchRow{regionId:string;itemId?:string;reasons:string[];differences:string[]}
export interface ReferenceLook{ids:string[];rows:MatchRow[];message:string}
export interface ReferenceSession{
  id:string;photoKey:string;width:number;height:number;regions:ReferenceRegion[];active?:string;
  look?:ReferenceLook;search?:{regionId:string;hits:ReferenceHit[];message:string};shopping?:ShoppingSubject;
}
const valid=(v:number)=>Number.isFinite(v);
export function normalizedBox(x1:number,y1:number,x2:number,y2:number):RegionBox|undefined{
  if(![x1,y1,x2,y2].every(valid))return;
  const clamp=(n:number)=>Math.min(1,Math.max(0,n));
  const x=Math.min(clamp(x1),clamp(x2)),y=Math.min(clamp(y1),clamp(y2));
  const width=Math.max(clamp(x1),clamp(x2))-x,height=Math.max(clamp(y1),clamp(y2))-y;
  if(width<.035||height<.035)return;
  return {x,y,width,height};
}
// Only propose separated foreground islands on a uniform or transparent background.
// A street-style photo or a single connected body needs a user-drawn garment boundary.
export function proposeRegions(data:Uint8ClampedArray,w:number,h:number):RegionBox[]{
  if(w<8||h<8)return [];
  const edge:number[]=[];
  for(let x=0;x<w;x++){edge.push(4*x,4*((h-1)*w+x));}
  for(let y=1;y<h-1;y++){edge.push(4*y*w,4*(y*w+w-1));}
  const transparent=edge.filter(i=>data[i+3]<40).length>edge.length*.8;
  const bg=[0,1,2].map(k=>edge.map(i=>data[i+k]).sort((a,b)=>a-b)[Math.floor(edge.length/2)]);
  const delta=(i:number)=>Math.max(...bg.map((v,k)=>Math.abs(v-data[i+k])));
  if(!transparent && edge.filter(i=>delta(i)<28).length<edge.length*.85)return [];
  const mask=new Uint8Array(w*h),queue=new Int32Array(w*h),boxes:RegionBox[]=[];
  for(let i=0;i<mask.length;i++)mask[i]=Number(data[4*i+3]>100 && (transparent||delta(4*i)>35));
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    queue[0]=i;mask[i]=0;let n=1,x0=w,x1=0,y0=h,y1=0;
    for(let j=0;j<n;j++){
      const p=queue[j],x=p%w,y=Math.floor(p/w);
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      for(let yy=Math.max(y-1,0);yy<=Math.min(y+1,h-1);yy++){
        for(let xx=Math.max(x-1,0);xx<=Math.min(x+1,w-1);xx++){
          const k=yy*w+xx;if(mask[k]){mask[k]=0;queue[n++]=k;}
        }
      }
    }
    const bw=x1-x0+1,bh=y1-y0+1;
    if(n<w*h*.014||bw<w*.065||bh<h*.065||n>w*h*.65||n/(bw*bh)<.16)continue;
    const b=normalizedBox((x0-1)/w,(y0-1)/h,(x1+2)/w,(y1+2)/h);
    if(b)boxes.push(b);
  }
  return boxes.length>=2&&boxes.length<=8?boxes.sort((a,b)=>a.y-b.y||a.x-b.x):[];
}
function raster(bitmap:ImageBitmap,box:RegionBox,limit:number){
  const w=bitmap.width*box.width,h=bitmap.height*box.height,f=Math.min(1,limit/Math.max(w,h));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*f));canvas.height=Math.max(1,Math.round(h*f));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('사진 영역을 읽을 수 없어요.');
  ctx.drawImage(bitmap,box.x*bitmap.width,box.y*bitmap.height,w,h,0,0,canvas.width,canvas.height);
  return {canvas,pixels:ctx.getImageData(0,0,canvas.width,canvas.height)};
}
function png(canvas:HTMLCanvasElement){return new Promise<Blob>((yes,no)=>canvas.toBlob(b=>b?yes(b):no(Error('사진 영역을 저장할 수 없어요.')),'image/png'));}
async function regionFrom(bitmap:ImageBitmap,box:RegionBox,origin:ReferenceRegion['origin'],signal:AbortSignal):Promise<ReferenceRegion>{
  const {pixels}=raster(bitmap,box,64);
  const color=representativeColor(pixels.data,pixels.width,pixels.height);
  const descriptor=describePixels(pixels.data,pixels.width,pixels.height);
  const crop=await png(raster(bitmap,box,360).canvas);
  const vision=await photoClassification(crop,signal).catch(()=>null);
  signal.throwIfAborted();
  return {id:crypto.randomUUID(),box,origin,color,descriptor,confirmed:false,category:vision?.category,
    label:vision?.labels.find(l=>categoryFromText(l)===vision.category)};
}
export async function readReferencePhoto(blob:Blob,mode:Mode,signal:AbortSignal):Promise<ReferenceSession>{
  if(!blob.size||blob.size>MAX_IMAGE_BYTES)throw Error('16MB 이하의 참고 사진을 선택해 주세요.');
  readImageHeader(await blob.arrayBuffer());
  const bitmap=await createImageBitmap(blob),id=crypto.randomUUID(),photoKey='reference.'+mode+'.'+id;
  try{
    const {pixels}=raster(bitmap,{x:0,y:0,width:1,height:1},144);
    const boxes=proposeRegions(pixels.data,pixels.width,pixels.height);
    const regions:ReferenceRegion[]=[];
    for(const box of boxes){signal.throwIfAborted();regions.push(await regionFrom(bitmap,box,'pixel',signal));}
    signal.throwIfAborted();await storedPhoto(photoKey,blob);
    return {id,photoKey,width:bitmap.width,height:bitmap.height,regions,active:regions[0]?.id};
  }finally{bitmap.close();}
}
export async function addReferenceRegion(blob:Blob,box:RegionBox,signal:AbortSignal){
  const bitmap=await createImageBitmap(blob);
  try{return await regionFrom(bitmap,box,'manual',signal);}finally{bitmap.close();}
}
export async function croppedReference(blob:Blob,region:ReferenceRegion){
  const bitmap=await createImageBitmap(blob);
  try{return await png(raster(bitmap,region.box,800).canvas);}finally{bitmap.close();}
}

const wearable=(g:Garment)=>(!g.ownership||g.ownership==='owned') && canWear(g);
const cdist=(a:string,b:string)=>{const x=lab(a),y=lab(b);return Math.hypot(x.light-y.light,x.a-y.a,x.b-y.b);};
export function reconstructReference(regions:ReferenceRegion[],items:StudioGarment[],conditions:Conditions,pins:string[],distances:Record<string,Record<string,number>>={},useWeather=false):ReferenceLook{
  const pool=items.filter(wearable),rows:MatchRow[]=[],chosen:string[]=[];
  for(const r of regions.filter(r=>r.confirmed&&r.category)){
    const candidates=pool.filter(g=>g.category===r.category && !chosen.includes(g.id));
    const proxy:Garment={id:'reference-'+r.id,name:r.name||r.category!,category:r.category!,color:r.color,price:null,
      condition:'착용 중',createdAt:'',updatedAt:'',style:[r.shape,r.length,r.layer,r.pattern,r.mood,r.styling].filter(Boolean).join(' '),material:r.material};
    const ranked=candidates.map(item=>{
      const text=[item.name,item.style,item.material].join(' ').toLowerCase();
      const traits=[r.shape,r.length,r.pattern,r.material,r.mood,r.styling].filter((v):v is string=>!!v&&text.includes(v.toLowerCase()));
      const sameType=!!r.name && !!garmentType(r.name) && garmentType(item.name)===garmentType(r.name);
      const dist=distances[r.id]?.[item.id];
      const known=!!shoppingTone(item);
      const delta=known?cdist(r.color,item.color):undefined;
      const reasons=[r.category+' 역할',...traits.map(t=>t+' 표기')];
      if(sameType)reasons.push('세부 의류 종류 일치');
      if(known)reasons.push('영역 '+fashionColor(r.color).name+' / 보유 옷 '+shoppingTone(item));
      if(dist!==undefined && dist<=.12)reasons.push('사진의 색 분포·밝기 배치가 가까움');
      const comparison=compareShoppingItems(proxy,item,dist);
      const differences=comparison?.differences??[];
      const score=(sameType?3:0)+traits.length*2+(delta===undefined?0:2*Math.max(0,1-delta/55))+(dist===undefined?0:2*Math.max(0,1-dist/.4));
      return {item,score,reasons,differences};
    }).sort((a,b)=>Number(pins.includes(b.item.id))-Number(pins.includes(a.item.id))||b.score-a.score||a.item.id.localeCompare(b.item.id));
    const first=ranked[0];
    rows.push({regionId:r.id,itemId:first?.item.id,reasons:first?.reasons??[],differences:first?.differences??[]});
    if(first)chosen.push(first.item.id);
  }
  if(!chosen.length)return {ids:[],rows,message:'확인한 영역과 같은 분류의 착용 가능한 보유 의류가 필요해요.'};
  const look=executeOutfit('',pool,conditions,{color:'',style:'',signals:{}},{lockedIds:[...new Set([...pins,...chosen])],useWeather});
  return {ids:look.ids,rows,message:look.message};
}
export async function referenceDistances(regions:ReferenceRegion[],items:StudioGarment[],signal:AbortSignal){
  const result:Record<string,Record<string,number>>={};
  for(const r of regions)result[r.id]={};
  for(const g of items.filter(wearable)){
    const compare=regions.filter(r=>r.confirmed&&r.category===g.category);
    if(!compare.length)continue;
    signal.throwIfAborted();
    try{const blob=await readShoppingImage(g,signal);if(!blob)continue;
      const d=await describePhoto(blob);for(const r of compare)result[r.id][g.id]=visualDistance(r.descriptor,d);
    }catch{signal.throwIfAborted();}
  }
  return result;
}

export function referenceSummary(regions:ReferenceRegion[]){
  const confirmed=regions.filter(r=>r.confirmed&&r.category);
  if(!confirmed.length)return [];
  const name=(r:ReferenceRegion)=>r.name||r.category!;
  const colors=[...new Set(confirmed.map(r=>fashionColor(r.color).name))];
  const summary=['선택 영역의 배색 · '+colors.join(' / ')];
  const outer=confirmed.find(r=>r.layer==='겉에 걸침'),inner=confirmed.find(r=>r.layer==='안쪽');
  if(outer&&inner)summary.push('확인한 레이어 · '+name(inner)+' 위에 '+name(outer));
  const top=confirmed.find(r=>r.category==='상의'),bottom=confirmed.find(r=>r.category==='하의');
  if(top&&bottom)summary.push('사진 속 영역 높이 · 상의 '+Math.round(top.box.height*100)+'%, 하의 '+Math.round(bottom.box.height*100)+'%');
  for(const r of confirmed){
    const words=[r.shape,r.length,r.pattern,r.material,r.mood,r.styling].filter(Boolean);
    if(words.length)summary.push(name(r)+' · '+words.join(' / '));
  }
  return summary;
}

const searchWords:Record<Category,string>={'상의':'shirt','아우터':'jacket','하의':'pants','원피스':'dress','가방':'bag','신발':'shoes','기타':'accessories'};
const norm=(s?:string)=>s?.normalize('NFKC').trim().toLowerCase()??'';
const secure=(s:unknown):s is string=>{try{if(typeof s!=='string')return false;const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
export function referenceIdentity(region:Pick<ReferenceRegion,'sku'|'brand'>,sku?:string,brand?:string):'model'|'sku'|undefined{
  if(!norm(sku)||norm(sku)!==norm(region.sku))return;
  return norm(brand)&&norm(brand)===norm(region.brand)?'model':'sku';
}
export async function searchReferenceRegion(region:ReferenceRegion,items:StudioGarment[],compareSellerPhotos:boolean,signal:AbortSignal){
  if(!region.confirmed||!region.category)throw Error('먼저 영역의 의류 종류를 확인해 주세요.');
  const query=region.sku?.trim()||garmentType(region.name??'')||region.name?.trim()||garmentType(region.label??'')||searchWords[region.category];
  const hits=new Map<string,{hit:ReferenceHit;distance:number}>();
  const order={model:0,sku:1,visual:2,catalog:3};
  const offer=(hit:ReferenceHit,distance=1)=>{
    if(!secure(hit.url))return;
    const old=hits.get(hit.url);
    if(!old||order[hit.kind]<order[old.hit.kind]||(hit.kind===old.hit.kind&&distance<old.distance))hits.set(hit.url,{hit,distance});
  };
  for(const item of items){
    if(item.category!==region.category||item.product?.match!=='confirmed'||!secure(item.product.url))continue;
    signal.throwIfAborted();
    const id=referenceIdentity(region,item.product.sku,item.brand);
    const base={title:item.product.title||item.name,url:item.product.url,sku:item.product.sku,itemId:item.id};
    if(id){offer({...base,kind:id,reason:id==='model'?'영역에서 확인한 브랜드·품번과 등록 상품이 일치해요.':'입력한 품번이 등록 상품과 일치해요. 브랜드와 옵션을 확인해 주세요.'});continue;}
    try{
      const blob=await readShoppingImage(item,signal);if(!blob)continue;
      const distance=visualDistance(region.descriptor,await describePhoto(blob));
      if(distance<=.28)offer({...base,kind:'visual',reason:'같은 분류의 등록 상품 사진과 선택 영역의 색 분포·밝기 배치를 비교했어요.'},distance);
    }catch{signal.throwIfAborted();}
  }
  let message='';
  try{
    const res=await fetch('/api/product?'+new URLSearchParams({q:query.slice(0,70)}),{signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!Array.isArray(data.items))throw Error();
    const selected=data.items.filter((row:{url?:string;title?:string;type?:string;sku?:string})=>secure(row.url)&&row.title&&
      (norm(region.sku)&&norm(row.sku)===norm(region.sku)||categoryFromText([row.type,row.title].join(' '))===region.category)).slice(0,6);
    await Promise.all(selected.map(async(row:{url:string;title:string;sku?:string;brand?:string;image?:string})=>{
      const id=referenceIdentity(region,row.sku,row.brand);
      const base={title:row.title,url:row.url,sku:row.sku};
      if(id){offer({...base,kind:id,reason:id==='model'?'입력한 브랜드·품번이 판매처 표기와 같아요. 색상과 사이즈는 옵션에서 확인하세요.':'판매처 품번이 일치해요. 브랜드와 옵션 확인이 필요해요.'});return;}
      offer({...base,kind:'catalog',reason:'의류 종류로 찾은 판매처 검색 결과예요.'});
      const image=licensedProduct(row.url)?.file||(compareSellerPhotos&&secure(row.image)?'/api/product?'+new URLSearchParams({url:row.url,image:'0',source:row.image}):undefined);
      if(!image)return;
      try{
        const r=await fetch(image,{signal:AbortSignal.any([signal,AbortSignal.timeout(7000)])});
        if(!r.ok)return;
        const distance=visualDistance(region.descriptor,await describePhoto(await r.blob()));
        if(distance<=.28)offer({...base,kind:'visual',reason:'선택 영역과 판매처 사진의 색 분포·밝기 배치가 가까워요.'},distance);
      }catch{signal.throwIfAborted();}
    }));
    if(data.partial)message='응답한 판매처의 결과만 표시해요.';
  }catch{signal.throwIfAborted();message='판매처 검색에 연결하지 못했어요. 다시 검색할 수 있어요.';}
  const sorted=[...hits.values()].sort((a,b)=>order[a.hit.kind]-order[b.hit.kind]||a.distance-b.distance||a.hit.title.localeCompare(b.hit.title,'ko'));
  return {regionId:region.id,hits:sorted.map(v=>v.hit),message:message||(!sorted.length?'확인된 판매처 상품을 찾지 못했어요. 상품명이나 품번을 추가해 보세요.':'')};
}
export async function referenceShopping(session:ReferenceSession,region:ReferenceRegion,photo:Blob):Promise<ShoppingAttachment>{
  const photoKey=session.photoKey+'.'+region.id;
  await storedPhoto(photoKey,await croppedReference(photo,region));
  return {id:session.id+'-'+region.id,at:new Date().toISOString(),category:region.category,name:region.name||('참고 사진 속 '+region.category),color:region.color,photoKey};
}
