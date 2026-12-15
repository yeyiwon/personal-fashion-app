import type {Garment} from '../domain'
import type {WearEntry} from '../styleJournal'
import {homeClimate} from '../homeWeatherData'
import {lookKey} from '../outfitHarmony'
import {match} from './outfitAgent'
import type {Comfort} from '../wearComfort'

type Report={answer:string;update?:{id:string;comfort?:Comfort}}
export function comfortReport(question:string,ids:string[],items:Garment[],entries:WearEntry[],today:string,enabled:boolean,ambiguous=false):Report|undefined{
  const q=question.replace(/\s+/g,'').replace(/[.!]+$/,'')
  const thermal=q.match(/^(?:오늘)?(?:이거|이렇게|이코디로|이조합으로|이옷을?)입었는데(?:너무|좀|진짜)?(추웠|더웠)어(?:요)?$/)
  const comfy=/^(?:오늘)?이(?:조합|코디)(?:은|는|이|가)?(?:진짜|너무|정말)?편(?:하다|해|해요|했어|했어요)$/.test(q)
  const walk=q.match(/^(?:오늘)?이(청바지|바지|신발|운동화|로퍼|부츠|치마)(?:는|은|가|이)?(?:오래|많이)(?:걸으면|걸으니|걸었더니)(?:좀|너무)?불편(?:해|해요|했어|했어요)$/)
  const clear=/^오늘(?:코디)?착용감(?:기록|피드백)?(?:지워줘|삭제해줘)$/.test(q)
  if(!thermal&&!comfy&&!walk&&!clear)return
  if(!enabled&&!clear)return {answer:'개인화가 꺼져 있어 착용감을 저장하지 않았어요.'}
  const row=[...entries].reverse().find(w=>w.date===today&&lookKey(w.garmentIds)===lookKey(ids))
  if(ambiguous||!row||!ids.length)return {answer:'오늘 입은 코디를 홈에 적용하고 “오늘 이렇게 입었어”로 기록한 뒤 착용감을 알려주세요.'}
  if(clear)return {answer:'오늘 이 코디의 착용감만 지웠어요.',update:{id:row.id}}
  const comfort={...row.comfort}
  let answer=''
  if(walk){
    const hits=items.filter(g=>ids.includes(g.id)&&match(g,{value:walk[1],exclude:false}))
    if(hits.length!==1)return {answer:'오늘 기록에서 해당 옷 한 벌을 특정할 수 없어요.'}
    comfort.walking=[...new Set([...(comfort.walking??[]),hits[0].id])]
    answer=hits[0].name+' · 많이 걷는 날에는 다른 옷을 먼저 추천할게요.'
  }else if(thermal){
    const cold=thermal[1]==='추웠'
    comfort.thermal=cold?'cold':'hot'
    comfort.climate=row.weather?homeClimate(row.weather):undefined
    answer=(cold?'추운 날':'더운 날')+'에는 이 조합보다 다른 조합을 먼저 추천할게요.'
  }else{
    comfort.comfortable=true
    answer='편했던 조합으로 기록했어요. 다음 코디를 고를 때 참고할게요.'
  }
  return {answer,update:{id:row.id,comfort}}
}
