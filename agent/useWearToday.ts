import {useScopedState,useStudio} from '../studio'
import {localDate} from '../lookEngine'
import {lookKey} from '../outfitHarmony'
import {recordInGroup} from '../learning/recorder'
import {freshReading,weatherSource,type Reading,type Source} from '../homeWeatherData'
import type {WearEntry} from '../styleJournal'
import type {Exchange} from './Conversation'
import {comfortReport} from './comfortReport'
import {wearToday} from './wearToday'

export function useWearToday(){
  const {mode,garments}=useStudio()
  const [enabled]=useScopedState('agent.personalize',true)
  const [entries,setEntries]=useScopedState<WearEntry[]>('look.wear',[])
  const [observed]=useScopedState<Reading|null>('home.weather.observed',null)
  const [source]=useScopedState<Source|null>('home.weather.source',null)
  return (question:string,ids:string[],last?:Exchange,otherPage=false)=>{
    const today=localDate()
    const ambiguous=last?.kind==='wardrobe'||(last?.kind==='outfit'&&lookKey(last.ids??[])!==lookKey(ids))
      ||(otherPage&&last?.kind!=='outfit'&&last?.source!=='착용 기록')
    const feedback=comfortReport(question,ids,garments,entries,today,enabled,ambiguous)
    if(feedback){
      const update=feedback.update
      if(update){
        try{
          setEntries(prev=>prev.map(w=>w.id===update.id?{...w,comfort:update.comfort}:w))
        }catch{return '착용감을 저장하지 못했어요. 기기 저장 공간과 권한을 확인해 주세요.'}
      }
      return feedback.answer
    }
    const weather=observed&&freshReading(observed,weatherSource(source))&&localDate(new Date(observed.at))===today?observed:undefined
    const result=wearToday(question,ids,garments,entries,today,last,otherPage,weather)
    if(!result?.row)return result?.answer
    const row=result.row
    const candidateId=lookKey(row.garmentIds)
    let added=false
    try{
      // useScopedState evaluates this update synchronously against the latest device data.
      setEntries(prev=>{
        if(prev.some(w=>w.date===today&&lookKey(w.garmentIds)===candidateId))return prev
        added=true
        return [...prev,row]
      })
    }catch{return '착용 기록을 저장하지 못했어요. 기기 저장 공간과 권한을 확인해 주세요.'}
    if(!added)return '오늘 같은 코디가 이미 기록돼 있어요.'
    recordInGroup(mode,'home','worn',{ids:row.garmentIds,candidateId})
    return result.answer
  }
}
