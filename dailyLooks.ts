import type {Garment} from './domain'
import {canWear} from './availability.ts'
import {recommendLooks,lookShortfall,type Conditions,type LookOptions,type RecommendedLook} from './lookEngine.ts'
import {lookKey,josa,type WearRow} from './outfitHarmony.ts'
import {deltaE2000} from './colorScience.ts'

export type DailyChoice<T extends Garment>={title:string;detail:string;look:RecommendedLook<T>}
export function dailyLooks<T extends Garment>(inventory:T[],conditions:Conditions,options:LookOptions,
  today:string,wear:WearRow[],planned:string[],rank?:(ids:string[][])=>string[][]){
  const owned=inventory.filter(g=>!g.ownership||g.ownership==='owned')
  const pool=owned.filter(canWear)
  const pins=new Set(options.locked)
  const usable=new Set(pool.map(g=>g.id))
  const missing=[...pins].filter(id=>!usable.has(id))
  const plan=new Set(planned.filter(id=>usable.has(id)))
  const settings:LookOptions={...options,candidates:'exclude',planned:plan.size?[...plan]:undefined}
  const valid=(l:RecommendedLook<T>)=>l.ids.length&&[...pins].every(id=>!usable.has(id)||l.ids.includes(id))
  const looks=recommendLooks(pool,conditions,settings,16).filter(valid)
  const result:DailyChoice<T>[]=[]
  const notes:string[]=[]
  if(missing.length)notes.push('지금 입을 수 없는 고정 옷은 제외했어요.')
  if(planned.some(id=>!usable.has(id)))notes.push('예정 코디에서 지금 입을 수 없는 옷은 뺐어요.')
  if(!looks.length){
    notes.push(pool.length?'고정한 옷을 함께 조합할 수 없어요. 고정을 풀어 보세요.':'지금 입을 수 있는 옷이 없어요. 옷장 상태를 확인해 주세요.')
    return {choices:result,notes}
  }
  const shortfall=lookShortfall(owned,settings)
  if(shortfall.length)notes.push(shortfall.join(' · '))
  const firstId=rank?.(looks.slice(0,5).map(l=>l.ids))[0]
  const first=(firstId&&looks.find(l=>lookKey(l.ids)===lookKey(firstId)))||looks[0]
  const plannedPiece=first.items.find(g=>plan.has(g.id))
  const reason=first.reasons.find(r=>r.points>0&&r.text&&['occasion','weather','style','color'].includes(r.kind))
  result.push({title:'오늘의 추천',detail:plannedPiece?'오늘 계획한 '+josa(plannedPiece.name,'를을')+' 포함했어요.':reason?.text||first.items.map(g=>g.name).slice(0,2).join(' · '),look:first})
  const main=new Set(['상의','하의','아우터','원피스'])
  const core=(l:RecommendedLook<T>)=>lookKey(l.items.filter(g=>main.has(g.category)).map(g=>g.id))
  const base=(l:RecommendedLook<T>)=>lookKey(l.items.filter(g=>main.has(g.category)&&g.category!=='아우터').map(g=>g.id))
  // Keep the ranked first choice. Look for separates only when dress looks repeat.
  if(first.items.some(g=>g.category==='원피스'&&!pins.has(g.id))&&new Set(looks.map(base)).size<3){
    const separates=pool.filter(g=>g.category!=='원피스')
    for(const look of recommendLooks(separates,conditions,settings,16)){
      if(!valid(look)||!look.items.some(g=>g.category==='상의')||!look.items.some(g=>g.category==='하의'))continue
      if(look.reasons.some(r=>r.kind==='season'||(r.kind==='explicit'&&r.points<=-40)))continue
      looks.push(look)
    }
  }
  const remaining=()=>{
    const selected=new Set(result.map(r=>lookKey(r.look.ids)))
    const cores=new Set(result.map(r=>core(r.look)))
    const rest=looks.filter(l=>!selected.has(lookKey(l.ids)))
    const bases=new Set(result.map(r=>base(r.look)))
    const different=rest.filter(l=>!bases.has(base(l)))
    if(different.length)return different
    const distinct=rest.filter(l=>!cores.has(core(l)))
    return distinct.length?distinct:rest
  }
  const days=wearDays30(wear,today)
  const count=(g:T)=>days.get(g.id)?.size??0
  const changed=(l:RecommendedLook<T>)=>l.items.filter(g=>!first.ids.includes(g.id))
  const rare=remaining().flatMap(look=>changed(look).flatMap(g=>{
    const gap=pool.reduce((max,p)=>p.category===g.category?Math.max(max,count(p)):max,0)-count(g)
    return gap>0?[{look,g,gap}]:[]
  })).sort((a,b)=>b.gap-a.gap||b.look.score-a.look.score)[0]
  if(rare)result.push({title:'덜 입은 옷으로',detail:rare.g.name+' · 최근 30일 착용 기록 '+count(rare.g)+'일',look:rare.look})
  else if(looks.length>2){
    const next=remaining()[0]
    result.push({title:'다른 조합',detail:days.size?changed(next).map(g=>g.name).slice(0,2).join(' · ')||'구성을 가볍게 바꿨어요.':'착용 기록 없이 다른 옷으로 골랐어요.',look:next})
  }
  // Prefer changes to the main garments, then perceptual colour contrast.
  const contrast=(l:RecommendedLook<T>)=>changed(l).reduce((score,g)=>{
    const base=first.items.find(p=>p.category===g.category)
    const distance=base?deltaE2000(g.color,base.color):40
    return score+(main.has(g.category)?2:1)*(15+Math.min(60,distance))
  },0)
  const rotateFrom=new Set(result.flatMap(c=>c.look.ids))
  if(pool.some(g=>!rotateFrom.has(g.id))){
    const extra=recommendLooks(pool,conditions,{...settings,rotateFrom},8).filter(valid)
    for(const l of extra)if(!looks.some(other=>lookKey(other.ids)===lookKey(l.ids)))looks.push(l)
  }
  const novelty=(look:RecommendedLook<T>)=>contrast(look)+look.ids.filter(id=>!rotateFrom.has(id)).length*35
  const fresh=remaining().sort((a,b)=>novelty(b)-novelty(a)||b.score-a.score)[0]
  if(fresh)result.push({title:'분위기 전환',detail:changed(fresh).map(g=>g.name).slice(0,2).join(' · ')||'구성을 가볍게 바꿨어요.',look:fresh})
  // When pins or a small wardrobe leave only accessory changes, say what changed.
  for(const [i,choice] of result.entries()){
    const prior=result.slice(0,i).find(c=>core(c.look)===core(choice.look))
    if(!prior)continue
    const additions=choice.look.items.filter(g=>!prior.look.ids.includes(g.id))
    choice.title='소품만 바꾸기'
    choice.detail=additions.map(g=>g.name).join(' · ')||'소품을 덜어냈어요.'
  }
  if(result.length<3)notes.push('현재 옷과 고정 조건에서 서로 다른 조합만 보여드려요.')
  return {choices:result,notes}
}

export function wearDays30(wear:WearRow[],today:string){
  const since=new Date(today+'T00:00:00Z')
  since.setUTCDate(since.getUTCDate()-29)
  const start=since.toISOString().slice(0,10)
  const days=new Map<string,Set<string>>()
  for(const row of wear){
    if(!row.date||row.date<start||row.date>today)continue
    for(const id of row.garmentIds){
      if(!days.has(id))days.set(id,new Set())
      days.get(id)!.add(row.date)
    }
  }
  return days
}
