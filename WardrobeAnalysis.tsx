import {useMemo,useState} from 'react';
import {useStudio,useScopedState,type PageProps} from './studio';
import {SegmentedControl,Button} from './ui/controls';
import {Select} from './ui/choices';
import {localDate,shiftDate} from './lookEngine';
import {rankedGarmentColors} from './fashionColors';
import {CATEGORIES} from './domain';
import type {WearEntry} from './styleJournal';
import {GarmentTile} from './WardrobeGrid';

const metrics=['전체','최근 착장','자주 기록','기록 없음','착용당 비용'] as const;
export default function WardrobeAnalysis({go}:Pick<PageProps,'go'>){
  const {garments,setActiveGarmentId,setSelectedIds,setEditLookId}=useStudio();
  const [entries]=useScopedState<WearEntry[]>('look.wear',[]);
  const [days,setDays]=useState('30'),[metric,setMetric]=useState<string>('전체'),[category,setCategory]=useState('');
  const today=localDate(),start=shiftDate(today,1-Number(days));
  const stats=useMemo(()=>{
    const result=new Map<string,{all:number;period:number;last:string}>();
    for(const row of entries){
      if(!row.date||row.date>today)continue;
      for(const id of new Set(row.garmentIds)){
        const old=result.get(id)??{all:0,period:0,last:''};
        result.set(id,{all:old.all+1,period:old.period+(row.date>=start?1:0),last:old.last>row.date?old.last:row.date});
      }
    }
    return result;
  },[entries,start,today]);
  const scope=garments.filter(g=>!category||g.category===category);
  const utilized=scope.filter(g=>stats.get(g.id)?.period).length;
  const results=scope.filter(g=>{
    const stat=stats.get(g.id);
    if(metric==='기록 없음')return !stat;
    if(metric==='착용당 비용')return g.price!==null&&!!stat?.all;
    if(metric==='최근 착장'||metric==='자주 기록')return !!stat?.period;
    return true;
  }).sort((a,b)=>metric==='자주 기록'?(stats.get(b.id)?.period??0)-(stats.get(a.id)?.period??0):metric==='최근 착장'?(stats.get(b.id)?.last??'').localeCompare(stats.get(a.id)?.last??''):0);
  const distribution=useMemo(()=>CATEGORIES.map(name=>{
    const garmentsInCategory=garments.filter(g=>g.category===name);
    return {name,count:garmentsInCategory.length,color:rankedGarmentColors(garmentsInCategory)[0]?.item.color};
  }),[garments]);
  const [limit,setLimit]=useState(24);
  return <section className="wc wardrobe-analysis"><h1>옷장 분석</h1><div className="analysis-summary"><small>최근 {days}일 · 기록 기준 활용률</small><strong>{scope.length?Math.round(utilized/scope.length*100):0}<small>%</small></strong><p>{scope.length}벌 중 {utilized}벌의 착장이 기록됐어요.</p>
    <SegmentedControl label="활용 기간" value={days} options={['7','30','90'].map(value=>({value,label:value+'일'}))} change={setDays}/></div>
    <div className="analysis-cats" role="group" aria-label="보유 의류 분포"><div className="distribution-band" aria-hidden="true">{distribution.filter(g=>g.count).map(g=>
      <i key={g.name} style={{flexGrow:g.count,backgroundColor:g.color,opacity:category&&category!==g.name?0.3:1}}/>)}</div>
      <div className="distribution-choices">{distribution.map(g=><button key={g.name} type="button" aria-pressed={category===g.name}
        onClick={()=>{setCategory(category===g.name?'':g.name);setLimit(24);}}><i style={{backgroundColor:g.color}}/>{g.name==='기타'?'소품':g.name} <b>{g.count}</b></button>)}</div></div>
    <Button onClick={()=>go('color-analysis')}>색상별 분포 보기</Button>
    <div className="analysis-controls"><Select aria-label="분석 조건" value={metric} onValueChange={v=>{setMetric(v);setLimit(24);}}>{metrics.map(v=><option key={v}>{v}</option>)}</Select><small>{category||'모든 분류'} · {results.length}벌</small></div>
    <div className="wc-grid">{results.slice(0,limit).map(g=><div key={g.id}><GarmentTile item={g} choose={()=>{setActiveGarmentId(g.id);go('garment');}}/><small>{metric==='착용당 비용'?Math.round(g.price! / stats.get(g.id)!.all).toLocaleString('ko-KR')+'원 / 전체 착장 1회':stats.get(g.id)?.last??'착장 기록 없음'}</small><button className="identity-action" onClick={()=>{setEditLookId(null);setSelectedIds([g.id]);go('direct');}}>이 옷으로 코디</button></div>)}</div>
    {!results.length&&<p>이 조건에 해당하는 의류가 없어요.</p>}{results.length>limit&&<Button onClick={()=>setLimit(limit+24)}>더 보기</Button>}</section>;
}
