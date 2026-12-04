import type {Garment} from './domain';
import {arrange, firstConditions, suggestions} from './lookEngine';
import {wardrobeTools} from './agent/outfitAgent';
import {fashionColor,swatches} from './fashionColors';
import {compareShoppingItems,shoppingTone} from './shoppingIntelligence';

function labels(item:Garment, field:'material'|'season') {
  const value=item[field]?.trim();
  if (!value) return [];
  if (field==='material') return [value];
  const parts=value.split(/[\s,，·/;&+]+/u).filter(Boolean);
  return parts.length&&parts.every(label=>['봄','여름','가을','겨울','사계절'].includes(label))
    ? [...new Set(parts)] : [value];
}

export function attributeCounts(items:readonly Garment[], field:'material'|'season') {
  const bins=new Map<string,number>();
  let known=0;
  for (const item of items) {
    const values=labels(item,field);
    if(values.length) known++;
    for(const label of values) bins.set(label,(bins.get(label)??0)+1);
  }
  return {known,rows:[...bins].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'))};
}

export function measuredItems<T extends Garment>(items:readonly T[]) {
  return items.flatMap(item=>{
    const name=shoppingTone(item);
    if(!name) return [];
    if(/^#[a-f0-9]{6}$/i.test(item.color)&&fashionColor(item.color,item).name===name)return [item];
    const swatch=swatches.find(s=>s.name===name);
    return swatch?[{...item,color:swatch.hex}]:[];
  });
}

function validLook<T extends Garment>(look:T[], pool:T[], locked:string[]) {
  return wardrobeTools.verify_outfit(look.map(g=>g.id),pool,locked);
}

export function wardrobeLooks<T extends Garment>(pool:T[], anchor?:T) {
  const locked=anchor?[anchor.id]:[];
  const options={locked,useWeather:false,color:anchor?.color};
  const first=arrange(pool,firstConditions,options);
  if(!validLook(first,pool,locked)) return [];
  return suggestions(pool,firstConditions,options).filter(look=>validLook(look,pool,locked));
}

// Each candidate must complete an outfit with actual owned clothing. Stored and repairable
// garments take precedence over any purchase when they already cover the missing slot.
export function wardrobeCoverage<T extends Garment>(owned:readonly T[], wishlist:readonly T[]) {
  const ready=owned.filter(g=>g.condition==='착용 중');
  const look=arrange(ready,firstConditions,{useWeather:false});
  if(validLook(look,ready,[])) return {kind:'ready' as const,look,ready};
  for(const kind of ['stored','repair'] as const) {
    // Keep optional pieces wearable now. Only restore a missing body slot in this preview.
    const eligible=owned.filter(g=>g.condition==='착용 중'||
      (['상의','하의','원피스'].includes(g.category)&&(kind==='repair'||g.condition==='보관 중')));
    const needed=eligible.filter(g=>g.condition==='착용 중'||!ready.some(r=>r.category===g.category));
    const simulated=needed.map(g=>({...g,condition:'착용 중' as const}));
    const after=arrange(simulated,firstConditions,{useWeather:false});
    if(validLook(after,simulated,[])) {
      const ids=new Set(after.map(g=>g.id));
      return {kind,look:needed.filter(g=>ids.has(g.id)),ready};
    }
  }
  for(const item of wishlist) {
    if(item.ownership!=='candidate'||item.condition==='수선 필요') continue;
    const pool=[...ready,item], locked=[item.id];
    const look=arrange(pool,firstConditions,{locked,useWeather:false});
    if(look.some(g=>g.id!==item.id)&&validLook(look,pool,locked)) return {kind:'wishlist' as const,look,ready};
  }
  return {kind:'gap' as const,look:[],ready};
}

export function similarOwned(items:readonly Garment[]) {
  const result:{first:Garment;second:Garment;match:NonNullable<ReturnType<typeof compareShoppingItems>>}[]=[];
  const seen=new Set<string>();
  for(let i=0;i<items.length && result.length<3;i++) {
    const first=items[i];
    if(seen.has(first.id)) continue;
    for(let j=i+1;j<items.length;j++) {
      const second=items[j];
      if(seen.has(second.id)||first.category!==second.category) continue;
      const match=compareShoppingItems(first,second);
      if(!match) continue;
      result.push({first,second,match});seen.add(second.id);
      break;
    }
  }
  return result;
}
