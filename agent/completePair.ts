import type {Garment} from '../domain'
import type {WearEntry} from '../styleJournal'
import type {Conditions} from '../lookEngine'
import type {PairState} from './wardrobeFollowup'
import {executeOutfit} from './outfitAgent'

type Preview={kind?:string;pair?:PairState;ids?:string[]}
type Selection={pins:string[];conditions:Conditions}

export function completePair(question:string,last:Preview|undefined,items:Garment[],wear:WearEntry[],selection:Selection){
  if(!/^(?:이|그)(?:조합|코디|거)(?:으로|로|을|를)?(?:할래요?|할게요?|입을래요?|입을게요?|적용해줘요?|적용|입혀줘요?|확정)[.!]*$/.test(question.replace(/\s+/g,'')))return
  if(last?.kind!=='wardrobe'||!last.pair||last.ids?.length!==2)return
  const excluded=new Set(last.pair.excludeDate?wear.filter(w=>w.date===last.pair?.excludeDate).flatMap(w=>w.garmentIds):[])
  const pool=items.filter(g=>(!g.ownership||g.ownership==='owned')&&!excluded.has(g.id))
  const lockedIds=[...new Set([...last.ids,...selection.pins])]
  if(lockedIds.some(id=>!pool.some(g=>g.id===id)))return {ids:[],answer:'선택하거나 고정한 옷이 옷장에 없거나 제외 조건과 겹쳐요. 코디를 유지했어요.'}
  const result=executeOutfit('',pool,selection.conditions,{style:'',color:'',signals:{}},{lockedIds,useWeather:true})
  if(!result.ids.length)return {ids:[],answer:result.message}
  const extras=pool.filter(g=>result.ids.includes(g.id)&&!last.ids!.includes(g.id)).map(g=>g.name)
  return {ids:result.ids,answer:extras.length?'선택한 두 벌에 '+extras.join(' · ')+'까지 더해 홈에 적용했어요.':'선택한 두 벌을 홈에 적용했어요.'}
}
