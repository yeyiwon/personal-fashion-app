import type {Garment} from '../domain'
import type {Reading} from '../homeWeatherData'
import {dayText} from '../lookEngine'
import {lookKey} from '../outfitHarmony'
import {outfitLensColor,type WearEntry} from '../styleJournal'
import {wardrobeTools} from './outfitAgent'

type Last={kind?:string;ids?:string[];pair?:unknown;pairRequest?:string}
type Outcome={answer:string;row?:WearEntry}

// Only explicit reports of wearing the current look can write to the calendar.
export function wearToday(question:string,ids:string[],owned:Garment[],entries:WearEntry[],today:string,
  last?:Last,otherPage=false,weather?:Reading):Outcome|undefined {
  const q=question.replace(/\s+/g,'').replace(/[.!]+$/,'')
  if(!/^(?:오늘은?|오늘도)?(?:이렇게|이대로|이걸로|이조합으로|이코디로|이옷을?|홈코디로|홈에있는코디로)(?:입었어(?:요)?|입었지|입었습니다|입고나왔어(?:요)?|입었으니기록해줘|입었다고기록해줘)$/.test(q))return
  const key=lookKey(ids)
  const explicitHome=q.includes('홈')
  const different=last?.kind==='outfit'&&lookKey(last.ids??[])!==key
  if(!explicitHome&&(last?.kind==='wardrobe'||different||(otherPage&&last?.kind!=='outfit')))
    return {answer:'기록할 코디를 홈에서 확인한 뒤 “오늘 홈 코디로 입었어”라고 말해 주세요.'}
  if(!ids.length)return {answer:'홈에서 오늘 입은 코디를 먼저 골라 주세요.'}
  if(entries.some(row=>row.date===today&&lookKey(row.garmentIds)===key))
    return {answer:'오늘 같은 코디가 이미 기록돼 있어요.'}
  const pieces=owned.filter(g=>ids.includes(g.id)&&(!g.ownership||g.ownership==='owned'))
  if(!wardrobeTools.verify_outfit(ids,pieces,[]))
    return {answer:'홈에서 입을 수 있는 내 옷으로 상의와 하의 또는 원피스를 골라 주세요.'}
  return {answer:'오늘 입은 코디를 캘린더에 기록했어요.',row:{
    id:crypto.randomUUID(),date:today,name:dayText(today),note:'',garmentIds:[...ids],
    wornColor:outfitLensColor(pieces),weather,
  }}
}
