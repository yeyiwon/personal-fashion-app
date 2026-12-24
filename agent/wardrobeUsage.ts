import {canWear} from '../availability.ts'
import {wearDays30} from '../dailyLooks.ts'
import type {Garment} from '../domain'
import type {UIBlock} from './uiBlocks.ts'
import {explainCandidate,recommendLooks,type Conditions,type LookOptions} from '../lookEngine.ts'
import {lookKey,seasonMismatch,type WearRow} from '../outfitHarmony.ts'

type Reply={answer:string;kind?:'wardrobe'|'outfit';ids?:string[];blocks?:UIBlock[]}
const main=new Set(['상의','하의','원피스','아우터'])

export function wardrobeUsage(question:string,items:Garment[],wear:WearRow[],today:string,
  current:string[],conditions:Conditions,options:LookOptions,enabled:boolean):Reply|undefined{
  const q=question.replace(/[\s.!?]+/g,'')
  const why=/^(?:오늘)?(.+?)(?:은|는|이|가|을|를)?왜(?:추천(?:에서)?(?:안해|안했어|안돼|빠졌어|제외됐어)|안추천해|빠졌어|뺐어|제외됐어)(?:요)?$/.exec(q)
  if(why){
    const owned=items.filter(g=>!g.ownership||g.ownership==='owned')
    const name=(g:Garment)=>g.name.replace(/\s/g,'').toLowerCase()
    const term=why[1].toLowerCase()
    const exact=owned.filter(g=>name(g)===term)
    const hits=exact.length?exact:owned.filter(g=>name(g).includes(term)||g.category===term)
    if(!hits.length)return {answer:'내 옷장에서 찾지 못했어요. 등록한 옷 이름을 알려 주세요.'}
    if(hits.length>1)return {answer:'조건에 맞는 옷이 '+hits.length+'개예요. 등록한 이름을 더 자세히 적어 주세요.',kind:'wardrobe',ids:hits.slice(0,12).map(g=>g.id)}
    const g=hits[0]!
    const reason=current.includes(g.id)?'지금 코디에 이미 들어 있어요.':explainCandidate(g,owned,conditions,options)
    return {answer:g.name+' · '+reason,kind:'wardrobe',ids:[g.id]}
  }
  const log=/^(?:내|나의)?(?:최근|이번달|지난달|한달)?(?:에)?(?:옷)?(?:착용|착장|입은)(?:기록|이력|빈도|횟수|타임라인)(?:이|을|를)?(?:분석|정리)?(?:해줘|보여줘|알려줘|해주세요|어때)?$/.test(q)
    ||/^(?:내가)?(?:요즘|최근|평소)?(?:에)?(?:가장|제일)?(?:자주|많이)입(?:은|는)옷(?:은|이|을)?(?:보여줘|알려줘|뭐야|뭐지|찾아줘)?$/.test(q)
  const stats=/^(?:내)?옷장(?:을|의)?(?:활용(?:도|률)?|관계)?(?:을|를)?(?:분석|확인|정리)?(?:해줘|보여줘|알려줘|해주세요)?$/.test(q)&&/활용|분석|관계/.test(q)
  const rare=/^(?:내옷장에서)?(?:요즘|최근30일|평소)?(?:잘안입는|잘안입은|덜입은|오래안입은|안입은|안입는|한동안안입은)옷(.*)$/.exec(q)
  const style=rare&&/^(?:으로|으로새로운|위주로)?(?:코디|조합|추천|코디추천|골라)(?:해줘|해봐|해줄래|해주세요|줘)?$/.test(rare[1])
  if(!log&&!stats&&!style&&(!rare||!/^(?:을)?(?:보여줘|찾아줘|알려줘|뭐야)?$/.test(rare[1])))return
  if(!enabled)return {answer:'개인화가 꺼져 있어 착용 기록을 분석하지 않았어요.'}
  const owned=items.filter(g=>!g.ownership||g.ownership==='owned')
  if(!owned.length)return {answer:'먼저 내 옷장에 옷을 등록해 주세요.'}
  const days=wearDays30(wear,today)
  const count=(g:Garment)=>days.get(g.id)?.size??0
  if(log){
    const counts=new Map<string,number>()
    const ownedIds=new Set(owned.map(g=>g.id))
    const past=wear.filter(w=>w.date&&w.date<=today)
    for(const w of past)for(const id of new Set(w.garmentIds))if(ownedIds.has(id))counts.set(id,(counts.get(id)??0)+1)
    const often=[...counts].sort((a,b)=>b[1]-a[1])
    if(!often.length)return {answer:'아직 착용 기록이 없어요. 오늘 입은 코디를 기록하면 여기에 쌓여요.'}
    const dayCount=new Set(past.map(w=>w.date)).size
    return {answer:'지금까지 '+dayCount+'일을 기록했어요. 가장 자주 입은 옷은 '+owned.find(g=>g.id===often[0]![0])!.name+', '+often[0]![1]+'번이에요.',
      blocks:[{type:'wear-summary',counts:Object.fromEntries(often.slice(0,6)),days:dayCount}]}
  }
  const used=owned.filter(g=>count(g)>0).length
  if(!used)return {answer:'최근 30일간 보유한 옷의 착용 기록이 없어요. 오늘 입은 코디를 먼저 기록해 주세요.',...(stats?{blocks:[{type:'wardrobe-map',idle:false}]}:{})}
  const summary='최근 30일 동안 내 옷장 '+owned.length+'개 중 '+used+'개를 입었어요. 활용률은 '+Math.round(100*used/owned.length)+'%예요.'
  const max=new Map<string,number>()
  for(const g of owned)max.set(g.category,Math.max(count(g),max.get(g.category)??0))
  const gap=(g:Garment)=>(max.get(g.category)??0)-count(g)
  const less=owned.filter(g=>gap(g)>0).sort((a,b)=>count(a)-count(b)||gap(b)-gap(a))
  if(!style){
    const list=stats?owned.filter(g=>!count(g)):less
    const label=stats?'착용 기록이 없는 옷과 소품':'같은 종류에서 덜 입은 옷과 소품'
    return {answer:summary+' '+(list.length?label+'은 '+list.length+'개예요.'+(list.length>12?' 12개만 보여드릴게요.':''):label+'은 없어요.'),
      kind:'wardrobe',ids:list.slice(0,12).map(g=>g.id),blocks:[{type:'wardrobe-map',idle:!stats}]}
  }
  const pool=owned.filter(g=>canWear(g)&&(!options.useWeather||!seasonMismatch(g,conditions.weather)))
  const pins=options.locked??[]
  const available=new Set(pool.map(g=>g.id))
  if(pins.some(id=>!available.has(id)))return {answer:'고정한 옷의 상태나 계절이 맞지 않아요. 고정 조건을 확인해 주세요.'}
  const byId=new Map(owned.map(g=>[g.id,g]))
  const core=(ids:string[])=>lookKey(ids.filter(id=>main.has(byId.get(id)?.category??'')))
  const seen=new Set(wear.filter(w=>w.date&&w.date<=today).map(w=>core(w.garmentIds)))
  seen.add(core(current))
  const candidates=less.filter(g=>available.has(g.id)&&main.has(g.category)&&!current.includes(g.id))
  if(!candidates.length)return {answer:'지금 코디에 없는 옷 중 같은 종류보다 덜 입은 상의·하의·원피스·겉옷을 찾지 못했어요.'}
  for(const g of candidates.slice(0,6)){
    const locked=[...new Set([...pins,g.id])]
    const categories=locked.map(id=>byId.get(id)?.category)
    if(new Set(categories).size!==locked.length)continue
    const looks=recommendLooks(pool,conditions,{...options,locked},12)
    const next=looks.find(l=>{
      const cats=new Set(l.items.map(i=>i.category))
      return (cats.has('원피스')||cats.has('상의')&&cats.has('하의'))&&locked.every(id=>l.ids.includes(id))
        &&!seen.has(core(l.ids))&&!l.reasons.some(r=>r.kind==='feedback'&&r.points<0||r.kind==='explicit'&&r.points<=-40)
    })
    if(next)return {kind:'outfit',ids:next.ids,answer:g.name+' · 최근 30일 착용 '+count(g)+'일. 같은 분류에서 가장 자주 입은 옷은 '+max.get(g.category)+'일이에요. 착용 기록에 없는 조합으로 골랐어요.'}
  }
  return {answer:'지금 조건에서 착용 기록과 겹치지 않는 새 조합을 찾지 못했어요.'}
}
