import {useMemo, useState} from 'react';
import {useScopedState, useStudio, type PageProps, type StudioGarment} from './studio';
import {SegmentedControl, Button} from './ui/controls';
import {Select} from './ui/choices';
import {arrange, firstConditions, localDate, shiftDate} from './lookEngine';
import {rankedGarmentColors, wardrobeColors} from './fashionColors';
import {CATEGORIES} from './domain';
import type {WearEntry} from './styleJournal';
import {GarmentTile} from './WardrobeGrid';
import LookThumbnail from './LookThumbnail';
import {GarmentPhoto} from './presentation';

const metrics=['자주 기록','기록이 적은 순','최근 착장','기록 없음','착용당 비용','전체'] as const;
function swatchInk(hex:string) {
  const [r,g,b]=[1,3,5].map(start=>{
    const channel=parseInt(hex.slice(start,start+2),16)/255;
    return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b>.179?'#101010':'#fff';
}
import {GarmentActions} from './ui/GarmentActions';
export default function WardrobeAnalysis({go}: Pick<PageProps,'go'>) {
  const {garments,setSelectedIds,setEditLookId}=useStudio();
  const [entries]=useScopedState<WearEntry[]>('look.wear',[]);
  const [days,setDays]=useState('30'), [category,setCategory]=useState('');
  const [metric,setMetric]=useState<string>(metrics[0]), [limit,setLimit]=useState(8);
  const [tone,setTone]=useState(''), [colorLimit,setColorLimit]=useState(6);
  const [anchorId,setAnchorId]=useState(''), [variation,setVariation]=useState(0);
  const today=localDate(), start=shiftDate(today,1-Number(days));
  const stats=useMemo(()=>{
    const result=new Map<string,{all:number;period:number;last:string}>();
    for(const row of entries){
      if(!row.date||row.date>today)continue;
      for(const id of new Set(row.garmentIds)){
        const old=result.get(id)??{all:0,period:0,last:''};
        result.set(id,{all:old.all+1,period:old.period+Number(row.date>=start),last:old.last>row.date?old.last:row.date});
      }
    }
    return result;
  },[entries,start,today]);
  const scope=useMemo(()=>garments.filter(g=>!category||g.category===category),[garments,category]);
  const distribution=useMemo(()=>CATEGORIES.map(name=>{
    const items=garments.filter(g=>g.category===name);
    return {name,count:items.length,color:rankedGarmentColors(items)[0]?.item.color};
  }).filter(g=>g.count),[garments]);
  const colors=useMemo(()=>wardrobeColors(scope),[scope]);
  const group=colors.find(c=>c.name===tone)??colors[0];
  const utilized=garments.filter(g=>stats.get(g.id)?.period).length;
  const count=(id:string)=>stats.get(id)?.period??0;
  const recorded=scope.filter(g=>count(g.id)>0);
  const highest=recorded.reduce((max,g)=>Math.max(max,count(g.id)),0);
  const mostRecorded=recorded.filter(g=>count(g.id)===highest).slice(0,3);
  const lessRecorded=scope.filter(g=>count(g.id)<highest)
    .sort((a,b)=>count(a.id)-count(b.id)).slice(0,3);
  const results=scope.filter(g=>{
    if(metric==='기록 없음')return !stats.has(g.id);
    if(metric==='착용당 비용')return g.price!=null&&stats.has(g.id);
    if(metric==='자주 기록'||metric==='최근 착장')return count(g.id)>0;
    return true;
  }).sort((a,b)=>metric==='최근 착장'?(stats.get(b.id)?.last??'').localeCompare(stats.get(a.id)?.last??''):
    metric==='자주 기록'?count(b.id)-count(a.id):metric==='기록이 적은 순'?count(a.id)-count(b.id):0);
  const anchor=scope.find(g=>g.id===anchorId&&g.condition!=='수선 필요')??group?.items.find(g=>g.condition!=='수선 필요');
  const outfit=useMemo(()=>anchor?arrange(garments,firstConditions,{locked:[anchor.id],useWeather:false,variation}):[],[garments,anchor,variation]);
  const [tools,setTools]=useState<{item:StudioGarment;anchor:HTMLButtonElement}|null>(null);
  function compose(g?:StudioGarment) {
    setAnchorId(g?.id??'');setVariation(v=>v+1);
    document.getElementById('wardrobe-outfit')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  }
  return <section className="wc wardrobe-analysis wardrobe-story">
    {tools&&<GarmentActions {...tools} go={go} close={()=>setTools(null)}/>}
    <header><h1>옷장 분석</h1></header>
    <section className="analysis-intro"><div><h2>옷장 활용도</h2><p>내가 가진 옷 <b>{garments.length}벌</b></p></div>
      <SegmentedControl label="활용 기간" value={days} options={['7','30','90'].map(value=>({value,label:value+'일'}))} change={setDays}/>
      {utilized>0?<div className="usage-reading"><strong>{Math.round(utilized/garments.length*100)}<small>%</small></strong><p>최근 {days}일 동안 {utilized}벌의 착장을 기록했어요.</p></div>:
        <p className="analysis-note">{garments.length?'이 기간의 착장 기록이 없어 활용도를 계산하기 어려워요.':'옷을 등록하면 내 옷장의 구성과 색을 볼 수 있어요.'}</p>}
    </section>
    {!!garments.length&&<>
    <section><h2>카테고리별 구성</h2><div className="distribution-band" aria-hidden="true">{distribution.map(c=><i key={c.name} style={{flex:c.count,background:c.color}}/>)}</div>
      <div className="distribution-choices">{distribution.map(c=><button key={c.name} aria-pressed={category===c.name} onClick={()=>{setCategory(category===c.name?'':c.name);setTone('');setAnchorId('');setColorLimit(6);setLimit(8);}}>{c.name==='기타'?'소품':c.name} <b>{c.count}</b></button>)}</div></section>
    {group&&<section><div className="analysis-heading"><h2>내 옷장의 색상 분포</h2><small>{category||'전체'} · {scope.length}벌</small></div>
      <div className="color-tiles" role="group" aria-label="색상별 보유 비중">{colors.map(c=>{
        const pct=Math.round(100*c.items.length/scope.length),active=c.name===group.name;
        return <button key={c.name} type="button" aria-label={c.name+' '+c.items.length+'벌 '+pct+'%'} aria-pressed={active} style={{flexBasis:(45+Math.min(135,pct*2.6)+(active?16:0))+'px',flexGrow:0,flexShrink:0,backgroundColor:c.hex,color:swatchInk(c.hex)}} onClick={()=>{setTone(c.name);setAnchorId('');setColorLimit(6);}}><span>{c.name}</span></button>;
      })}</div>
      <div className="color-caption" aria-live="polite"><strong>{group.name}</strong><span>{group.items.length}벌 · {Math.round(group.items.length/scope.length*100)}%</span></div>
      <div className="color-garments">{group.items.slice(0,colorLimit).map(g=><button type="button" key={g.id} onClick={e=>setTools({item:g,anchor:e.currentTarget})} aria-label={g.name}><GarmentPhoto item={g} cutout/><small>{g.name}</small></button>)}</div>
      {group.items.length>colorLimit&&<Button onClick={()=>setColorLimit(n=>n+12)}>같은 색 옷 더 보기</Button>}
      <Button disabled={!group.items.some(g=>g.condition!=='수선 필요')} onClick={()=>compose(group.items.find(g=>g.condition!=='수선 필요'))}>이 색으로 코디하기</Button></section>}
    <section><h2>옷별 착장 기록</h2>
      {recorded.length>0?<div className="wear-frequency">{[
        {label:highest>1?'자주 기록한 옷':'착장을 기록한 옷',items:mostRecorded},
        {label:'착장 기록이 적은 옷',items:lessRecorded}
      ].filter(group=>group.items.length).map(group=><div key={group.label}><h3>{group.label}</h3>
        {group.items.map(g=><button key={g.id} onClick={e=>setTools({item:g,anchor:e.currentTarget})}><GarmentPhoto item={g} cutout/><span>{g.name}</span><small>{count(g.id)}회</small></button>)}
      </div>)}</div>:<p>최근 {days}일의 착장 기록이 부족해요.</p>}
      <details className="wear-metrics"><summary>옷별 기록 자세히 보기</summary><Select aria-label="분석 조건" value={metric} onValueChange={v=>{setMetric(v);setLimit(8);}}>{metrics.map(m=><option key={m}>{m}</option>)}</Select>
      <div className="analysis-rail">{results.slice(0,limit).map(g=><div key={g.id}><GarmentTile item={g} choose={el=>setTools({item:g,anchor:el})}/><small>{metric==='착용당 비용'?Math.round(g.price!/stats.get(g.id)!.all).toLocaleString()+'원 / 전체 기록 1회':metric==='최근 착장'?stats.get(g.id)?.last:'최근 '+days+'일 · '+count(g.id)+'회 기록'}</small><Button disabled={g.condition==='수선 필요'} onClick={()=>compose(g)}>이 옷으로 코디</Button></div>)}</div>
      {!results.length&&recorded.length>0&&<p>이 조건에 해당하는 옷이 없어요.</p>}{results.length>limit&&<Button onClick={()=>setLimit(n=>n+12)}>기록 더 보기</Button>}</details></section>
    <section id="wardrobe-outfit"><h2>내 옷으로 새 코디</h2>{outfit.length>1&&anchor?<><p>{anchor.name}에 맞춰 고른 조합</p><LookThumbnail items={outfit}/><div className="outfit-options"><Button onClick={()=>setVariation(v=>v+1)}>다른 조합</Button><Button variant="primary" onClick={()=>{setEditLookId(null);setSelectedIds(outfit.map(g=>g.id));go('direct');}}>직접 코디에서 열기</Button></div></>:<p>{anchor?anchor.name+'에 함께 입을 옷이 더 필요해요.':'함께 코디할 수 있는 옷을 등록해 주세요.'}</p>}</section></>}
  </section>;
}
