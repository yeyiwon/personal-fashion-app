type State={ownership?:string; condition?:string; washing?:boolean; packedFor?:string[]}
type Bag={id:string;end:string;packed:string[]}
export function unavailable(g:State){
  if(g.ownership==='archived')return '옷장에서 뺀 옷'
  if(g.condition==='수선 필요'||g.condition==='보관 중')return g.condition
  if(g.washing)return '세탁 중'
  if(g.packedFor?.length)return '여행 가방에 있음'
  return ''
}
export const canWear=(g:State)=>!unavailable(g)

export function withAvailability<T extends {id:string}>(items:T[],laundry:string[],trips:Bag[],today:string){
  const washing=new Set(laundry),packed=new Map<string,string[]>()
  for(const t of trips){
    if(t.end<today)continue
    for(const id of t.packed)packed.set(id,[...(packed.get(id)??[]),t.id])
  }
  return items.map(g=>washing.has(g.id)||packed.has(g.id)
    ? {...g,washing:washing.has(g.id),packedFor:packed.get(g.id)}:g)
}
export function forJourney<T extends State>(items:T[],id:string){
  return items.map(g=>g.packedFor?.includes(id)?{...g,packedFor:g.packedFor.filter(k=>k!==id)}:g)
}
