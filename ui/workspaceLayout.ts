// Adaptive layout rules for the wardrobe workspace (STEP 07, Composable Space).
// A small, testable rule set rather than a general solver: the surface's composition follows what
// the person is doing — one piece, a pair to compare, or a look being gathered — and the photos'
// real proportions. AI never generates markup here; it can only change the selection.

import {colorPair,paletteEcho,stylePair,type Reason} from '../outfitHarmony.ts';
import type {Garment} from '../domain.ts';

export type Purpose='piece'|'pair'|'look';
export const SHELF_LIMIT=6;

export function purposeOf(count:number):Purpose{
  return count<=1?'piece':count===2?'pair':'look';
}

type Piece=Pick<Garment,'id'|'name'|'category'|'color'>&Partial<Garment>;

/** Why two pieces work (or don't) together, from the existing style engine. Empty when it has nothing to say. */
export function pairReasons(a:Piece,b:Piece):Reason[]{
  const found=[colorPair(a as never,b as never),paletteEcho(a as never,b as never),stylePair(a as never,b as never)].filter((r):r is Reason=>!!r);
  return found.sort((x,y)=>Math.abs(y.points)-Math.abs(x.points));
}

/** The single most useful note for a gathered look: the strongest clash first, otherwise the strongest match. */
export function lookNote(items:Piece[]):Reason|null{
  const all:Reason[]=[];
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)all.push(...pairReasons(items[i]!,items[j]!));
  const clash=all.filter(r=>r.points<0).sort((x,y)=>x.points-y.points)[0];
  if(clash)return clash;
  return all.filter(r=>r.points>0).sort((x,y)=>y.points-x.points)[0]??null;
}

const order=['아우터','원피스','상의','하의','신발','가방','기타'];
/** Shelf order follows how a look is read: outer to inner, top to bottom, then accessories. */
export function shelfOrder<T extends Piece>(items:T[]):T[]{
  return [...items].sort((a,b)=>(order.indexOf(a.category)+1||99)-(order.indexOf(b.category)+1||99));
}

/** Toggle a piece in the gathered selection. Returns the next ids, or null when the last one is removed. */
export function toggleShelf(ids:string[],id:string,limit=SHELF_LIMIT):{ids:string[]|null;full:boolean}{
  if(ids.includes(id)){const next=ids.filter(x=>x!==id);return {ids:next.length?next:null,full:false};}
  if(ids.length>=limit)return {ids,full:true};
  return {ids:[...ids,id],full:false};
}
