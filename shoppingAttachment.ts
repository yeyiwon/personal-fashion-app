import {recordProductPrices} from './agent/priceLog';
import {materialFromText} from './core/product/entity';
import {CATEGORIES,type Category} from './domain';
import {matchingOption,catalogSwatch} from './captureSearch';
import {swatches} from './fashionColors';
import {licensedProduct} from './licensedProduct';
import {categoryFromText} from './localVision';
import {productFitFields,type SizeChart} from './fitEvidence';
import {photoClassification} from './photoTools';
import {storedPhoto,getImage} from './storage';
import {mediaUrl} from './media';
import {describePhoto,visualDistance} from './visualProduct';
import type {StudioGarment,Mode} from './studio';

interface ShoppingOption {id:string;label:string;sku:string;color:string;price:number|null;currency:string;size?:string;image?:string}
export interface ShoppingAttachment {
  id:string; name:string; at:string; category?:Category; color?:string; brand?:string; material?:string;
  legacy?:boolean; url?:string; image?:string; merchantImages?:string[]; merchantPhoto?:boolean; photoKey?:string; options?:ShoppingOption[]; optionId?:string; sizeChart?:SizeChart;
}
export type ShoppingSubject = {itemId:string} | {attachment:ShoppingAttachment};
export const purchaseQuestion = (text:string)=>/살\s*까|살\s*말|구매\s*(?:전|판단|후보)|사도\s*될|사면|사야|사(?:는|면)\s*게|내\s*스타일|사이즈|다른\s*색|비슷한\s*옷|겹치|중복|착용당|회\s*착용|실측|핏.*맞|레이어링.*가능/.test(text);

export async function readShoppingLink(url:string,signal:AbortSignal):Promise<ShoppingAttachment>{
  const response=await fetch('/api/product?'+new URLSearchParams({url}),{signal});
  if(!response.ok)throw Error('판매처 상품 정보를 확인하지 못했어요. 위시리스트의 상품이나 직접 찍은 사진으로 비교할 수 있어요.');
  const data=await response.json();
  recordProductPrices(data);
  if(!data.title||!Array.isArray(data.options)||!data.url?.startsWith('https://'))throw Error('이 링크에서 비교할 상품을 확인하지 못했어요.');
  const options:ShoppingOption[]=data.options.filter((o:ShoppingOption)=>o&&typeof o.id==='string');
  const source=licensedProduct(data.url);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.url));
  const id='link-'+Array.from(new Uint8Array(digest).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
  return {id,name:String(data.title).slice(0,80),at:new Date().toISOString(),url:data.url,
    brand:data.brand||data.vendor,material:(data.material||materialFromText(data.description))?.slice(0,80)||undefined,category:categoryFromText([data.type,data.title].join(' ')),
    image:source?.file,merchantImages:(Array.isArray(data.images)?data.images:[]).map((img:{url?:string})=>img.url).filter((url:unknown)=>typeof url==='string').slice(0,60),options,optionId:matchingOption(options,url,'')?.id,sizeChart:data.sizeChart};
}
export async function readShoppingPhoto(blob:Blob,color:string,mode:Mode,signal:AbortSignal):Promise<ShoppingAttachment>{
  const id=crypto.randomUUID(),photoKey='shopping.'+mode+'.'+id;
  const classification=await photoClassification(blob,signal).catch(()=>null);
  signal.throwIfAborted();await storedPhoto(photoKey,blob);
  return {id,at:new Date().toISOString(),name:'첨부한 상품 사진',color,photoKey,category:classification?.category};
}
export function shoppingImage(a:ShoppingAttachment){
  if(a.image)return a.image;
  if(!a.url||!a.merchantPhoto||!a.merchantImages?.length)return;
  const option=a.options?.find(o=>o.id===a.optionId);
  const index=option?.image?a.merchantImages.indexOf(option.image):0;
  if(index<0)return;
  return '/api/product?'+new URLSearchParams({url:a.url,image:String(index),source:a.merchantImages[index]});
}
export function asShoppingGarment(a:ShoppingAttachment):StudioGarment|undefined{
  if(!a.category||!CATEGORIES.includes(a.category))return;
  const option=a.options?.find(o=>o.id===a.optionId);
  const tone=catalogSwatch(option?.color||'',(a.options?.length??0)<=1?a.name:'',swatches.map(s=>s.name));
  const color=a.color||(/^#[\da-f]{6}$/i.test(option?.color??'')?option!.color:swatches.find(s=>s.name===tone)?.hex)||'';
  const image=shoppingImage(a);
  return {id:a.id,name:a.name,color,category:a.category,brand:a.brand,material:a.material,condition:'착용 중',price:null,
    createdAt:a.at,updatedAt:a.at,ownership:'temporary',image,photoUnavailable:!image,
    product:a.url?{method:'link',match:a.legacy?'reference':'confirmed',url:a.url,title:a.name,variant:option?.label,sku:option?.sku,
      listedPrice:option?.price??undefined,currency:option?.currency,colorName:option?.color,
      ...productFitFields({url:a.url,sizeChart:a.sizeChart,options:a.options??[]},a.optionId??'')}:{method:'photo',match:'unidentified'}};
}
export async function readShoppingImage(item:StudioGarment,signal:AbortSignal){
  if(item.image?.startsWith('/media/')||item.image?.startsWith('/api/product?')){
    const response=await fetch(mediaUrl(item.image),{signal});
    return response.ok?response.blob():null;
  }
  return getImage(item.id,'original');
}
export async function comparisonDistances(candidate:StudioGarment,owned:StudioGarment[],signal:AbortSignal,photoKey?:string){
  const result:Record<string,number>={};
  const photo=photoKey?await storedPhoto(photoKey):await readShoppingImage(candidate,signal);
  if(!photo)return result;
  const reference=await describePhoto(photo);
  for(const item of owned.filter(g=>g.category===candidate.category&&g.id!==candidate.id)){
    signal.throwIfAborted();
    try{const blob=await readShoppingImage(item,signal);if(blob)result[item.id]=visualDistance(reference,await describePhoto(blob));}
    catch{signal.throwIfAborted();}
  }
  return result;
}
