import type {Garment} from './domain'
import type {ClimateName,Reason,WearRow} from './outfitHarmony'

export type Comfort={comfortable?:boolean;thermal?:'cold'|'hot';climate?:ClimateName;walking?:string[]}
type Piece=Pick<Garment,'category'|'id'>
const core=(items:Piece[])=>items.filter(g=>['상의','하의','원피스','아우터'].includes(g.category)).map(g=>g.id).sort().join('|')

export function walkingRequest(question:string){
  return /(?:오래|많이|종일|장시간)\s*(?:걷|걸)|도보|산책|트레킹/.test(question)&&!/걷지\s*않|안\s*걸|안\s*걷/.test(question)
}

// Index once per recommendation. Shoes and bags do not change the warmth of a layered outfit.
export function comfortScorer(rows:WearRow[],items:Piece[],climate?:ClimateName,walking=false){
  const byId=new Map(items.map(g=>[g.id,g]))
  const comfortable=new Set<string>(),thermal=new Map<string,string>(),avoid=new Set<string>()
  for(const row of rows){
    const c=row.comfort
    if(!c)continue
    if(walking&&Array.isArray(c.walking))for(const id of c.walking)if(row.garmentIds.includes(id))avoid.add(id)
    const worn=row.garmentIds.flatMap(id=>byId.get(id)??[])
    if(worn.length!==row.garmentIds.length)continue
    const key=core(worn)
    if(!key)continue
    if(c.comfortable)comfortable.add(key)
    if(climate&&c.thermal&&(climate===c.climate||
      (c.thermal==='cold'&&climate==='추움')||(c.thermal==='hot'&&climate==='따뜻함')))thermal.set(key,c.thermal)
  }
  return (look:Piece[]):Reason[]=>{
    const key=core(look),ids=look.map(g=>g.id),reasons:Reason[]=[]
    if(thermal.has(key))reasons.push({kind:'feedback',ids,text:thermal.get(key)==='cold'?'이 조합은 전에 추웠어요':'이 조합은 전에 더웠어요',points:-30})
    else if(comfortable.has(key))reasons.push({kind:'feedback',ids,text:'편하다고 남긴 조합이에요',points:12})
    const hits=ids.filter(id=>avoid.has(id))
    if(hits.length)reasons.push({kind:'feedback',ids:hits,text:'오래 걸을 때 불편했던 옷이에요',points:-36})
    return reasons
  }
}
