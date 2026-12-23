import type {Garment} from '../domain'
import {canWear,unavailable} from '../availability'
import {colorPair,stylePair,patternLoad,josa} from '../outfitHarmony'
import {garmentTerms,match} from './outfitAgent'

import {wardrobeSearch} from './wardrobeSearch'
import {shiftDate,localDate} from '../lookEngine'
import type {WearEntry} from '../styleJournal'

export type PairState={seen:string[];excludeDate?:string;feminine?:boolean}
type Turn={pair?:PairState;kind?:string;ids?:string[];source?:string;pairRequest?:string}
const order=['첫','두','세','네','다섯','여섯','일곱','여덟','아홉','열','열한','열두']

// Only the immediately preceding result can supply a reference.
export function wardrobeFollowup(question:string,last:Turn|undefined,items:Garment[]){
  if(last?.kind!=='wardrobe'||last.source!=='내 옷장')return
  const owned=items.filter(g=>!g.ownership||g.ownership==='owned')
  const ids=last.ids??[]
  const reply=(answer:string,ids:string[]=[],pairRequest?:string)=>({answer,ids,pairRequest})
  const number=question.trim().match(/^(\d+|[가-힣]+?)\s*(?:번째|번)(?:로|으로|요|걸로|거)?\s*[.!]?$/)
  let request:string, candidates:Garment[]
  if(last.pairRequest&&number){
    const index=Number(number[1])||order.indexOf(number[1])+1
    if(!index||index>ids.length)return reply('목록에 있는 번호로 골라 주세요.',ids,last.pairRequest)
    candidates=owned.filter(g=>g.id===ids[index-1])
    request=last.pairRequest
  }else{
    const ref=question.trim().match(/^(?:방금\s*찾은|그|이)\s*(청바지|바지|팬츠|하의|상의|셔츠|니트|치마|스커트|가방|신발|재킷|옷|거)(?:에|와|과|랑|하고|이랑|로|으로)\s*(.+)$/)
    if(!ref||!/(어울|맞는|추천|골라|같이 입)/.test(ref[2])||/저장|삭제|구매|말고|제외|빼고/.test(question))return
    request=ref[2]
    const term=garmentTerms(ref[1],[])[0]
    candidates=ids.flatMap(id=>owned.find(g=>g.id===id)??[]).filter(g=>!term||match(g,term))
  }
  const targets=garmentTerms(request,owned)
  if(targets.length!==1||targets[0].exclude)return
  if(!candidates.length)return reply('직전 결과에서 기준 옷을 찾지 못했어요. 옷장에서 다시 찾아 주세요.')
  if(candidates.length>1)return reply('어떤 옷에 맞출까요? 아래 순서대로 “1번”처럼 답해 주세요.',candidates.map(g=>g.id),request)
  const base=candidates[0]
  if(!canWear(base))return reply(base.name+' · '+unavailable(base)+'. 다른 옷을 골라 주세요.')
  const choices=rankPairs(base,owned.filter(g=>match(g,targets[0])))
  const pick=choices[0]
  if(!pick)return reply(base.name+'에 맞춰 지금 입을 수 있는 '+targets[0].value+' 후보가 없어요.')
  return {...reply(base.name+'에 '+josa(pick.g.name,'를을')+' 추천해요.'+(pick.reason?' '+pick.reason+'.':''),[base.id,pick.g.id]),pair:{seen:[pick.g.id]}}
}

function rankPairs(base:Garment,pool:Garment[]){
  return pool.filter(g=>canWear(g)&&g.category!==base.category
    &&!([base.category,g.category].includes('원피스')&&[base.category,g.category].some(c=>c==='상의'||c==='하의')))
    .map(g=>{
      const reasons=[colorPair(base,g),stylePair(base,g),patternLoad([base,g])]
      return {g,score:reasons.reduce((n,r)=>n+(r?.points??0),0),reason:reasons.find(r=>r&&r.points>0)?.text}
    }).sort((a,b)=>b.score-a.score)
}

// Pair previews are independent of the outfit currently worn on the home screen.
export function revisePair(question:string,last:Turn|undefined,items:Garment[],wear:WearEntry[],today=localDate()){
  if(!last?.pair||last.kind!=='wardrobe'||last.ids?.length!==2)return
  const q=question.replace(/\s+/g,'')
  const yesterday=/어제입(?:었)?(?:던|은).*?(?:빼|제외|말고)/.test(q)
  const feminine=/여성스(?:럽|러)|페미닌/.test(q)
  const swap=/다른걸로|다른것으로|다른거|다른옷|바꿔|교체|다른상의|다른하의/.test(q)
  if(!(yesterday||feminine||swap)||/저장|삭제|구매|입혀|현재코디|오늘코디|하고싶지않|하지마|바꾸지마|바꿔줘서|찾아|검색|날씨|일정|프로필|닉네임|지역/.test(q))return
  const owned=items.filter(g=>!g.ownership||g.ownership==='owned')
  const [base,current]=last.ids.map(id=>owned.find(g=>g.id===id))
  if(!base||!current||!canWear(base))return {answer:'기준 옷이나 추천한 옷의 상태가 바뀌었어요. 옷장에서 다시 골라 주세요.',ids:[]}
  const keep=(answer:string)=>({answer,ids:last.ids!,pair:last.pair})
  const clauses=question.split(/그대로|유지하고|고정하고/)
  const preserve=clauses.length>1?garmentTerms(clauses[0],[base,current]):[]
  const target=garmentTerms(clauses.at(-1)!,[base,current])
  if(preserve.some(t=>!match(base,t))||target.some(t=>!match(current,t)))
    return keep(base.name+' 기준으로 추천 중이에요. 기준 옷을 바꾸려면 옷장에서 다시 찾아 주세요.')
  const date=yesterday?shiftDate(today,-1):last.pair.excludeDate
  const excluded=new Set(date?wear.filter(w=>w.date===date).flatMap(w=>w.garmentIds):[])
  if(yesterday&&!excluded.size)return keep('어제 착용 기록이 없어 제외할 옷을 확인할 수 없어요.')
  if(excluded.has(base.id))return keep('기준 옷인 '+base.name+'도 어제 입었어요. 다른 기준 옷을 골라 주세요.')
  const pair={...last.pair,excludeDate:date,feminine:feminine||last.pair.feminine}
  if(yesterday&&!swap&&!feminine&&!excluded.has(current.id)&&canWear(current))return {...keep('두 벌 모두 어제 입은 옷과 겹치지 않아요. 다음 추천에서도 제외할게요.'),pair}
  const pool=owned.filter(g=>g.category===current.category&&!pair.seen.includes(g.id)&&!excluded.has(g.id)
    &&(!pair.feminine||/페미닌|여성스러|플레어|레이스|플리츠|러플/.test([g.style,g.name].join(' '))))
  const next=rankPairs(base,pool)[0]?.g
  if(!next)return keep((pair.feminine?'페미닌 스타일로 등록된 옷 중 ':'')+'조건에 맞는 다른 후보가 없어 기존 조합을 유지했어요.')
  return {answer:josa(base.name,'는은')+' 그대로 두고 '+josa(next.name,'로으로')+' 바꿨어요.',
    ids:[base.id,next.id],pair:{...pair,seen:[...pair.seen,next.id]}}
}

export function wardrobeTurn(question:string,last:Turn|undefined,items:Garment[],wear:WearEntry[],today=localDate())
  : {answer:string;ids:string[];pair?:PairState;pairRequest?:string}|undefined {
  // A color combination is composed (agent/conversationAgent.ts), not searched for.
  if(/배색|팔레트|(?:색|컬러)\s*조합|톤온톤|톤인톤/.test(question))return undefined;
  return revisePair(question,last,items,wear,today)
    ??wardrobeFollowup(question,last,items)
    ??wardrobeSearch(question,items,wear,today)
}
