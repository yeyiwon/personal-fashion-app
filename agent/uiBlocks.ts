// Generative UI contract. An answer may carry typed blocks; each type maps to an existing BELLO
// component in BlockView. Blocks are data only: no HTML, no code, no free-form layout. Every
// block is validated against the wardrobe before it is shown, and unknown types are dropped.
import type {Garment} from '../domain';
import type {Period} from './workContext';

export type UIBlock=
  /** a look the person can apply to the work on screen */
  |{type:'outfit';ids:string[];pinned:string[];revision:string;title?:string}
  /** same-category pieces that could replace `targetId` */
  |{type:'candidates';targetId:string;ids:string[];revision:string}
  /** pieces side by side with one fact each */
  |{type:'compare';ids:string[];notes:Record<string,string>}
  |{type:'palette';baseId?:string;base:string;method:string;colors:string[];matches:string[]}
  |{type:'trip-day';tripId:string;date:string;period:Period;ids:string[];revision:string}
  /** wishlist piece checked against owned clothes */
  |{type:'purchase-fit';candidateId:string;looks:string[][];pairs:number;categories:string[];notes?:string[]}
  /** saved looks found by a search */
  |{type:'saved-looks';outfitIds:string[]}
  /** most worn pieces from the wear records */
  |{type:'wear-summary';counts:Record<string,number>;days:number}
  /** the wardrobe as a map: use in the last 30 days and which pieces were worn or saved together */
  |{type:'wardrobe-map';idle:boolean}
  /** a draft of the whole trip: one look per date and the packing list built from it */
  |{type:'trip-plan';tripId:string;days:{date:string;ids:string[];locked:boolean}[];packing:{id:string;days:string[]}[];revision:string}
  /** what the person packs for the trip's planned looks */
  |{type:'packing';tripId:string;items:{id:string;days:string[]}[]}
  /** style profile lines with their basis; stated and inferred stay apart and can be corrected */
  |{type:'profile';lines:{section:string;text:string;basis:string;enough:boolean}[]}
  /** shortlist of verified products (wishlist / registered links) with one reason each */
  |{type:'products';ids:string[];notes:Record<string,string>;source:'wishlist'}
  /** same-product prices only, each with its check time and freshness */
  |{type:'prices';candidateId:string;offers:{seller:string;amount:number;currency:string;shipping:number|null;option:string|null;stock:string;checkedAt:string;freshness:string}[];notes:string[]}
  /** a wishlist piece waiting for the person's tap to move into the wardrobe */
  |{type:'purchase-add';candidateId:string;date:string};

export const BLOCK_TYPES=['outfit','candidates','compare','palette','trip-day','purchase-fit','saved-looks','wear-summary','wardrobe-map','trip-plan','packing','profile','products','prices','purchase-add'] as const;
const HEX=/^#[0-9a-f]{6}$/i,DATE=/^\d{4}-\d{2}-\d{2}$/;
const MAX=12;

function packingList(v:unknown,known:Map<string,unknown>,dates?:string[]){
  if(!Array.isArray(v)||v.length>40)return null;
  const rows=v.flatMap(r=>{const x=r as Record<string,unknown>;const id=typeof x.id==='string'?x.id:'';const days=Array.isArray(x.days)?x.days.filter((d):d is string=>typeof d==='string'&&DATE.test(d)&&(!dates||dates.includes(d))):[];
    return known.has(id)&&days.length?[{id,days:[...new Set(days)]}]:[];});
  // no piece twice
  return rows.length===v.length&&new Set(rows.map(r=>r.id)).size===rows.length?rows:null;
}
/** Returns the block if every ID exists and every field has the expected shape; otherwise null. */
export function validateBlock(block:unknown,garments:readonly Pick<Garment,'id'|'category'|'ownership'>[],outfits:readonly {id:string;garmentIds:string[]}[]=[]):UIBlock|null{
  if(!block||typeof block!=='object')return null;
  const b=block as Record<string,unknown>;
  const known=new Map(garments.map(g=>[g.id,g]));
  const ids=(v:unknown,max=MAX)=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.every(x=>typeof x==='string'&&known.has(x))&&new Set(v).size===v.length?v as string[]:null;
  const str=(v:unknown,max=120)=>typeof v==='string'&&v.length<=max?v:null;
  switch(b.type){
    case 'outfit':{
      const list=ids(b.ids),pins=Array.isArray(b.pinned)?b.pinned:null,rev=str(b.revision,4000);
      if(!list||!pins||rev===null||!pins.every(p=>list.includes(p as string)))return null;
      const cats=list.map(id=>known.get(id)!.category);
      if(cats.filter(c=>c!=='기타').length!==new Set(cats.filter(c=>c!=='기타')).size)return null;
      return {type:'outfit',ids:list,pinned:pins as string[],revision:rev,title:str(b.title,40)??undefined};
    }
    case 'candidates':{
      const target=str(b.targetId,80),list=ids(b.ids,8),rev=str(b.revision,4000);
      if(!target||!known.has(target)||!list||rev===null||list.includes(target))return null;
      const cat=known.get(target)!.category;
      if(!list.every(id=>known.get(id)!.category===cat))return null;
      return {type:'candidates',targetId:target,ids:list,revision:rev};
    }
    case 'compare':{
      const list=ids(b.ids,3);
      if(!list||list.length<2||!b.notes||typeof b.notes!=='object')return null;
      const notes:Record<string,string>={};
      for(const id of list){const n=str((b.notes as Record<string,unknown>)[id],80);if(n)notes[id]=n;}
      return {type:'compare',ids:list,notes};
    }
    case 'palette':{
      const base=str(b.base,7),method=str(b.method,20),colors=Array.isArray(b.colors)?b.colors:null;
      if(!base||!HEX.test(base)||!method||!colors||colors.length<2||colors.length>6||!colors.every(c=>typeof c==='string'&&HEX.test(c)))return null;
      const matches=Array.isArray(b.matches)?b.matches.filter((x):x is string=>typeof x==='string'&&known.has(x)).slice(0,MAX):[];
      const baseId=str(b.baseId,80);
      return {type:'palette',...(baseId&&known.has(baseId)?{baseId}:{}),base,method,colors:colors as string[],matches};
    }
    case 'trip-day':{
      const trip=str(b.tripId,200),date=str(b.date,10),list=ids(b.ids),rev=str(b.revision,4000);
      if(!trip||!date||!DATE.test(date)||(b.period!=='day'&&b.period!=='night')||!list||rev===null)return null;
      return {type:'trip-day',tripId:trip,date,period:b.period,ids:list,revision:rev};
    }
    case 'purchase-fit':{
      const id=str(b.candidateId,80);
      if(!id||known.get(id)?.ownership!=='candidate'||!Array.isArray(b.looks)||!Array.isArray(b.categories))return null;
      const looks=b.looks.flatMap(l=>{const v=ids(l);return v&&v.includes(id)?[v]:[];}).slice(0,3);
      const pairs=typeof b.pairs==='number'&&b.pairs>=0&&b.pairs<1000?Math.floor(b.pairs):0;
      return {type:'purchase-fit',candidateId:id,looks,pairs,categories:b.categories.filter((c):c is string=>typeof c==='string').slice(0,7),
        ...(Array.isArray(b.notes)?{notes:b.notes.filter((n):n is string=>typeof n==='string'&&n.length<=120).slice(0,6)}:{})};
    }
    case 'saved-looks':{
      const known_=new Set(outfits.map(o=>o.id));
      const list=Array.isArray(b.outfitIds)?b.outfitIds.filter((x):x is string=>typeof x==='string'&&known_.has(x)).slice(0,6):[];
      return list.length?{type:'saved-looks',outfitIds:[...new Set(list)]}:null;
    }
    case 'wear-summary':{
      if(!b.counts||typeof b.counts!=='object'||typeof b.days!=='number')return null;
      const counts=Object.fromEntries(Object.entries(b.counts as Record<string,unknown>).filter(([k,v])=>known.has(k)&&typeof v==='number'&&v>0&&v<10000).slice(0,6)) as Record<string,number>;
      return Object.keys(counts).length?{type:'wear-summary',counts,days:Math.max(0,Math.floor(b.days))}:null;
    }
    case 'wardrobe-map':return garments.length?{type:'wardrobe-map',idle:b.idle===true}:null;
    case 'trip-plan':{
      const trip=str(b.tripId,200),rev=str(b.revision,4000);
      if(!trip||rev===null||!Array.isArray(b.days)||!b.days.length||b.days.length>14)return null;
      const days=b.days.flatMap(d=>{const x=d as Record<string,unknown>;const date=str(x.date,10),list=ids(x.ids);
        return date&&DATE.test(date)&&list?[{date,ids:list,locked:x.locked===true}]:[];});
      if(days.length!==b.days.length||new Set(days.map(d=>d.date)).size!==days.length)return null;
      const packing=packingList(b.packing,known,days.map(d=>d.date));
      // The packing list must be exactly the pieces of the planned days, each once.
      const planned=new Set(days.flatMap(d=>d.ids));
      if(!packing||packing.length!==planned.size||!packing.every(p=>planned.has(p.id)))return null;
      return {type:'trip-plan',tripId:trip,days,packing,revision:rev};
    }
    case 'packing':{
      const trip=str(b.tripId,200),items=packingList(b.items,known);
      return trip&&items&&items.length?{type:'packing',tripId:trip,items}:null;
    }
    case 'profile':{
      if(!Array.isArray(b.lines))return null;
      const lines=b.lines.flatMap(l=>{const x=l as Record<string,unknown>;const section=str(x.section,30),text=str(x.text,160),basis=str(x.basis,20);
        return section&&text&&basis?[{section,text,basis,enough:x.enough===true}]:[];}).slice(0,8);
      return lines.length?{type:'profile',lines}:null;
    }
    case 'products':{
      const list=Array.isArray(b.ids)?b.ids.filter((x):x is string=>typeof x==='string'&&known.get(x)?.ownership==='candidate').slice(0,6):[];
      if(!list.length||b.source!=='wishlist'||!b.notes||typeof b.notes!=='object')return null;
      const notes:Record<string,string>={};for(const id of list){const n=str((b.notes as Record<string,unknown>)[id],120);if(n)notes[id]=n;}
      return {type:'products',ids:[...new Set(list)],notes,source:'wishlist'};
    }
    case 'prices':{
      const id=str(b.candidateId,80);
      if(!id||!known.has(id)||!Array.isArray(b.offers))return null;
      const offers=b.offers.flatMap(o=>{const x=o as Record<string,unknown>;const seller=str(x.seller,80),cur=str(x.currency,3),at=str(x.checkedAt,40),fr=str(x.freshness,10);
        return seller&&cur&&at&&fr&&typeof x.amount==='number'&&x.amount>=0&&Number.isFinite(Date.parse(at))?[{seller,amount:x.amount,currency:cur,shipping:typeof x.shipping==='number'?x.shipping:null,option:str(x.option,80),stock:str(x.stock,10)??'unknown',checkedAt:at,freshness:fr}]:[];}).slice(0,8);
      return offers.length?{type:'prices',candidateId:id,offers,notes:Array.isArray(b.notes)?b.notes.filter((n):n is string=>typeof n==='string').slice(0,4):[]}:null;
    }
    case 'purchase-add':{
      const id=str(b.candidateId,80),date=str(b.date,10);
      return id&&known.get(id)?.ownership==='candidate'&&date&&DATE.test(date)?{type:'purchase-add',candidateId:id,date}:null;
    }
    default:return null;
  }
}
export const validateBlocks=(blocks:unknown,garments:Parameters<typeof validateBlock>[1],outfits:Parameters<typeof validateBlock>[2]=[])=>
  Array.isArray(blocks)?blocks.slice(0,3).flatMap(b=>validateBlock(b,garments,outfits)??[]):[];
