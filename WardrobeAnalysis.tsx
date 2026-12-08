import {useMemo, useState} from 'react';
import {useScopedState, useStudio, type PageProps, type StudioGarment} from './studio';
import {SegmentedControl, Button} from './ui/controls';
import {Select} from './ui/choices';
import {localDate, shiftDate} from './lookEngine';
import {fashionColor, rankedGarmentColors, wardrobeColors} from './fashionColors';
import {CATEGORIES, CONDITIONS} from './domain';
import type {WearEntry} from './styleJournal';
import {GarmentTile} from './WardrobeGrid';
import LookThumbnail from './LookThumbnail';
import {GarmentPhoto} from './presentation';
import {GarmentActions} from './ui/GarmentActions';
import {attributeCounts,measuredItems,similarOwned,wardrobeCoverage,wardrobeLooks} from './wardrobeIntelligence';
import {useOutfitHistory} from './outfitHistory';
import {evidenceColors,styleSources} from './styleEvidence';
import './ui/wardrobeEvidence.css';

const metrics=['자주 기록','기록이 적은 순','최근 착장','기록 없음','착용당 비용','전체'] as const;
function swatchInk(hex:string) {
  const [r,g,b]=[1,3,5].map(start=>{
    const channel=parseInt(hex.slice(start,start+2),16)/255;
    return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b>.179?'#101010':'#fff';
}
function AttributeColumn({label,items,field}:{label:string;items:StudioGarment[];field:'material'|'season'}) {
  const {known,rows}=useMemo(()=>attributeCounts(items,field),[items,field]);
  const list=(values:typeof rows)=><ul className="attribute-rows">{values.map(([name,count])=><li key={name}><span>{name}</span><b>{count}벌</b><i aria-hidden="true" style={{width:(100*count/items.length)+'%'}}/></li>)}</ul>;
  return <div className="attribute-column"><h3>{label}</h3><small>입력 {known}벌 · 미입력 {items.length-known}벌</small>
    {list(rows.slice(0,4))}{rows.length>4&&<details><summary>나머지 {rows.length-4}개 보기</summary>{list(rows.slice(4))}</details>}</div>;
}
// A measured ratio drawn as a ring: thick round-capped stroke, ink on an opal track, with a soft glow only
// at the end of the arc where the reading is. Used only where the number is real (wear records / closet).
function UsageRing({ratio}:{ratio:number}){
  const r=46,c=2*Math.PI*r,v=Math.max(0,Math.min(1,ratio));
  return <svg className="usage-ring" viewBox="0 0 120 120" aria-hidden="true">
    <defs><filter id="usage-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    <circle cx="60" cy="60" r={r} className="usage-track"/>
    <circle cx="60" cy="60" r={r} className="usage-glow" strokeDasharray={`${Math.min(c*v,c*.14)} ${c}`}
      strokeDashoffset={-Math.max(0,c*v-c*.14)} filter="url(#usage-glow)"/>
    <circle cx="60" cy="60" r={r} className="usage-arc" strokeDasharray={`${c*v} ${c}`}/>
  </svg>;
}

export default function WardrobeAnalysis({go}: Pick<PageProps,'go'>) {
  const {garments,stylingGarments,selectedIds,setSelectedIds,setEditLookId,setActiveGarmentId}=useStudio();
  const journal=useOutfitHistory();
  const [pins,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setFocus]=useScopedState('look.focus','');
  const [personalize]=useScopedState('agent.personalize',true);
  const [preference]=useScopedState<{color?:string;colors?:string[]}>('look.preferences',{});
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
  const measured=useMemo(()=>measuredItems(scope),[scope]);
  const distribution=useMemo(()=>CATEGORIES.map(name=>{
    const items=garments.filter(g=>g.category===name);
    return {name,count:items.length,color:rankedGarmentColors(measuredItems(items))[0]?.item.color??'#e1e3df'};
  }).filter(g=>g.count),[garments]);
  const colors=useMemo(()=>wardrobeColors(measured),[measured]);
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
  const coverage=useMemo(()=>wardrobeCoverage(garments,stylingGarments.filter(g=>g.ownership==='candidate')),[garments,stylingGarments]);
  const similar=useMemo(()=>similarOwned(scope),[scope]);
  const anchor=coverage.ready.find(g=>g.id===anchorId);
  const options=useMemo(()=>wardrobeLooks(coverage.ready,anchor),[coverage,anchor]);
  const outfit=options[variation%Math.max(1,options.length)];
  const chosenColors=[...new Set((personalize?[preference.color,...(preference.colors??[])]:[])
    .filter((color):color is string=>!!color&&/^#[a-f0-9]{6}$/i.test(color)).map(c=>fashionColor(c).name))];
  const wearColors=useMemo(()=>{
    const ids=new Set(measured.map(g=>g.id));
    const period=entries.filter(e=>e.date>=start&&e.date<=today).map(e=>({...e,
      garmentIds:e.garmentIds.filter(id=>ids.has(id)),wornColor:category||e.garmentIds.some(id=>!ids.has(id))?undefined:e.wornColor}));
    const worn=styleSources(measured,period,[],{},today).worn.filter(row=>row.colors.length);
    return {rows:evidenceColors(worn),total:worn.length};
  },[measured,entries,start,today,category]);
  const stateCounts=CONDITIONS.map(name=>({name,count:garments.filter(g=>g.condition===name).length}));
  const unavailable=coverage.look.filter(g=>g.condition!=='착용 중'&&g.ownership!=='candidate');
  const candidate=coverage.look.find(g=>g.ownership==='candidate');
  const gapName=coverage.ready.some(g=>g.category==='상의')?'하의':coverage.ready.some(g=>g.category==='하의')?'상의':'상의와 하의 또는 원피스';
  const [previewGap,setPreviewGap]=useState(false);
  const preview=previewGap&&coverage.kind!=='ready'?coverage.look:outfit;
  const pinConflicts=pins.filter(id=>selectedIds.includes(id)&&!preview?.some(g=>g.id===id));
  function openPreview(){
    if(!preview?.length)return;
    const ids=preview.map(g=>g.id);
    journal.checkpoint('옷장 분석 코디');
    setPins(old=>old.filter(id=>ids.includes(id)));
    setFocus(anchor&&ids.includes(anchor.id)?anchor.id:'');
    setEditLookId(null);setSelectedIds(ids);go('direct');
  }
  const [tools,setTools]=useState<{item:StudioGarment;anchor:HTMLButtonElement}|null>(null);
  function compose(g?:StudioGarment) {
    setPreviewGap(false);setAnchorId(g?.id??'');setVariation(0);
    scrollToLook();
  }
  function scrollToLook(){
    document.getElementById('wardrobe-outfit')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  }
  return <section className="wc wardrobe-analysis wardrobe-story">
    {tools&&<GarmentActions {...tools} go={go} close={()=>setTools(null)}/>}
    <header><h1>옷장 분석</h1></header>
    <section className="analysis-intro"><div><h2>옷장 활용도</h2><p>내가 가진 옷 <b>{garments.length}벌</b></p></div>
      <SegmentedControl label="활용 기간" value={days} options={['7','30','90'].map(value=>({value,label:value+'일'}))} change={setDays}/>
      {utilized>0?<div className="usage-reading"><UsageRing ratio={utilized/garments.length}/><strong>{Math.round(utilized/garments.length*100)}<small>%</small></strong><p>최근 {days}일 동안 착장에 기록한 옷은 {utilized}벌이에요.</p></div>:
        <p className="analysis-note">{garments.length?'이 기간의 착장 기록이 없어 활용도를 계산하기 어려워요.':'옷을 등록하면 내 옷장의 구성과 색을 볼 수 있어요.'}</p>}
    </section>
    {!garments.length&&<Button onClick={()=>go('register')}>보유 의류 등록하기</Button>}
    {!!garments.length&&<>
    <section><h2>카테고리별 구성</h2><div className="distribution-band" aria-hidden="true">{distribution.map(c=><i key={c.name} style={{flex:c.count,background:c.color}}/>)}</div>
      <div className="distribution-choices">{distribution.map(c=><button key={c.name} aria-pressed={category===c.name} onClick={()=>{setCategory(category===c.name?'':c.name);setTone('');setAnchorId('');setPreviewGap(false);setColorLimit(6);setLimit(8);}}>{c.name==='기타'?'소품':c.name} <b>{c.count}</b></button>)}</div></section>
    {!group&&<section><h2>내 옷장의 색상 분포</h2><p>{category||'전체'} {scope.length}벌의 대표색을 확인할 수 없어요.</p></section>}
    {group&&<section><div className="analysis-heading"><h2>내 옷장의 색상 분포</h2><small>{category||'전체'} · {scope.length}벌</small></div>
      <div className="color-tiles" role="group" aria-label="색상별 보유 비중">{colors.map(c=>{
        const pct=Math.round(100*c.items.length/scope.length),active=c.name===group.name;
        return <button key={c.name} type="button" aria-label={c.name+' '+c.items.length+'벌 '+pct+'%'} aria-pressed={active} style={{flexBasis:(45+Math.min(135,pct*2.6)+(active?16:0))+'px',flexGrow:0,flexShrink:0,backgroundColor:c.hex,color:swatchInk(c.hex)}} onClick={()=>{setTone(c.name);setAnchorId('');setColorLimit(6);setPreviewGap(false);}}><span>{c.name}</span></button>;
      })}</div>
      <div className="color-caption" aria-live="polite"><strong>{group.name}</strong><span>{group.items.length}벌 · {Math.round(group.items.length/scope.length*100)}%</span></div>
      {scope.length>measured.length&&<p>대표색 미확인 {scope.length-measured.length}벌</p>}
      <div className="color-garments">{group.items.slice(0,colorLimit).map(g=><button type="button" key={g.id} onClick={e=>setTools({item:g,anchor:e.currentTarget})} aria-label={g.name}><GarmentPhoto item={g} cutout/><small>{g.name}</small></button>)}</div>
      {group.items.length>colorLimit&&<Button onClick={()=>setColorLimit(n=>n+12)}>같은 색 옷 더 보기</Button>}
      <Button disabled={!group.items.some(g=>g.condition==='착용 중')} onClick={()=>compose(group.items.find(g=>g.condition==='착용 중'))}>이 색으로 코디하기</Button>
      <div className="wear-signal"><small>최근 {days}일 · 실제 착장</small>
        <p>{wearColors.total?group.name+' 색상이 기록된 착장 '+(wearColors.rows.find(c=>c.name===group.name)?.count??0)+'건 / 색상을 확인한 착장 '+wearColors.total+'건':'이 기간에 색상을 확인할 수 있는 착장 기록이 없어요.'}</p>
        {chosenColors.length>0&&<small>직접 선택한 색 · {chosenColors.join(' · ')}</small>}</div></section>}
    <section><div className="analysis-heading"><h2>소재와 계절</h2><small>{category||'전체'} · {scope.length}벌</small></div>
      <div className="attribute-columns"><AttributeColumn label="등록한 소재" items={scope} field="material"/><AttributeColumn label="등록한 계절" items={scope} field="season"/></div></section>
    <section><div className="analysis-heading"><h2>닮은 보유 의류</h2><small>{category||'전체'}</small></div>
      {similar.length?similar.map(({first,second,match})=><div key={first.id+':'+second.id} className="evidence-pair"><div>{[first,second].map(g=><button key={g.id} type="button" onClick={()=>{setActiveGarmentId(g.id);go('garment');}}><GarmentPhoto item={g} cutout/><span>{g.name}</span></button>)}</div><p><strong>{{duplicate:'동일 상품',similar:'비슷한 의류',overlap:'용도가 겹치는 의류'}[match.kind]}</strong> · {match.reasons.join(' ')}</p>{match.differences[0]&&<small>{match.differences[0]}</small>}</div>)
      :<p>등록한 정보에서 닮은 옷을 짝지을 만한 근거를 찾지 못했어요.</p>}</section>
    <section><h2>옷별 착장 기록</h2>
      {recorded.length>0?<div className="wear-frequency">{[
        {label:highest>1?'자주 기록한 옷':'착장을 기록한 옷',items:mostRecorded},
        {label:'착장 기록이 적은 옷',items:lessRecorded}
      ].filter(group=>group.items.length).map(group=><div key={group.label}><h3>{group.label}</h3>
        {group.items.map(g=><button key={g.id} onClick={e=>setTools({item:g,anchor:e.currentTarget})}><GarmentPhoto item={g} cutout/><span>{g.name}</span><small>{count(g.id)}회</small></button>)}
      </div>)}</div>:<p>최근 {days}일의 착장 기록이 부족해요.</p>}
      <details className="wear-metrics"><summary>옷별 기록 자세히 보기</summary><Select aria-label="분석 조건" value={metric} onValueChange={v=>{setMetric(v);setLimit(8);}}>{metrics.map(m=><option key={m}>{m}</option>)}</Select>
      <div className="analysis-rail">{results.slice(0,limit).map(g=><div key={g.id}><GarmentTile item={g} choose={el=>setTools({item:g,anchor:el})}/><small>{metric==='착용당 비용'?Math.round(g.price!/stats.get(g.id)!.all).toLocaleString()+'원 / 전체 기록 1회':metric==='최근 착장'?stats.get(g.id)?.last:'최근 '+days+'일 · '+count(g.id)+'회 기록'}</small><Button disabled={g.condition!=='착용 중'} onClick={()=>compose(g)}>이 옷으로 코디</Button></div>)}</div>
      {!results.length&&recorded.length>0&&<p>이 조건에 해당하는 옷이 없어요.</p>}{results.length>limit&&<Button onClick={()=>setLimit(n=>n+12)}>기록 더 보기</Button>}</details></section>
    <section><div className="analysis-heading"><h2>지금 입을 옷과 보완할 품목</h2><small>전체 옷장</small></div>
      <p>{stateCounts.map(s=>s.name+' '+s.count+'벌').join(' · ')}</p>
      <div className="coverage-note">
        {coverage.kind==='ready'?<><h3>지금 가진 옷으로 기본 코디가 완성돼요.</h3><p>{coverage.look.filter(g=>['상의','하의','원피스'].includes(g.category)).map(g=>g.name).join(' · ')}</p>
          <button type="button" className="identity-action" onClick={()=>compose()}>이 코디 보기</button></>:
        coverage.kind==='stored'||coverage.kind==='repair'?<><h3>{coverage.kind==='stored'?'보관 중인 옷을 꺼내면 한 코디가 완성돼요.':'수선한 뒤 다시 입을 수 있는 조합이에요.'}</h3>
          <p>{unavailable.map(g=>g.name+' ('+g.condition+')').join(' · ')}</p>
          <div className="coverage-action"><button type="button" className="identity-action" onClick={()=>{setPreviewGap(true);scrollToLook();}}>예상 코디 보기</button>
          {unavailable[0]&&<button type="button" className="identity-action" onClick={()=>{setActiveGarmentId(unavailable[0].id);go('garment');}}>옷 상태 확인</button>}</div></>:
        <><h3>{candidate?.category==='원피스'?'위시리스트의 원피스로 기본 코디를 완성할 수 있어요.':'기본 코디에 '+gapName+' 자리가 비어 있어요.'}</h3><p>{coverage.ready.filter(g=>['상의','하의'].includes(g.category)).slice(0,2).map(g=>g.name).join(' · ')||'원피스 한 벌 또는 상의와 하의를 등록하면 기본 코디를 만들 수 있어요.'}</p>
        {candidate?<><small>위시리스트의 {candidate.name}로 보완할 수 있어요.</small><button type="button" className="identity-action" onClick={()=>{setPreviewGap(true);scrollToLook();}}>후보를 더한 코디 보기</button></>:
          <button type="button" className="identity-action" onClick={()=>go('register')}>보유 의류 등록하기</button>}</>}
      </div></section>
    <section id="wardrobe-outfit"><h2>{previewGap&&coverage.kind!=='ready'?'보완 후 예상 코디':'내 옷으로 새 코디'}</h2>
      {preview?.length?<><p>{previewGap&&coverage.kind==='wishlist'?'위시 후보 '+candidate?.name+' 포함':previewGap&&coverage.kind!=='ready'?'옷 상태를 변경한 뒤 입을 수 있어요.':anchor?anchor.name+'에 맞춰 고른 조합':'착용 중인 보유 의류로 구성했어요.'}</p><LookThumbnail items={preview}/><p className="look-inventory">{preview.map(g=>g.name).join(' · ')}</p>
        <div className="outfit-options">{!previewGap&&options.length>1&&<Button onClick={()=>setVariation(v=>v+1)}>다른 조합</Button>}
        {(!previewGap||coverage.kind==='ready'||coverage.kind==='wishlist')&&<Button variant="primary" onClick={openPreview}>{pinConflicts.length?'현재 고정 '+pinConflicts.length+'벌을 풀고 열기':'직접 코디에서 열기'}</Button>}</div></>:
        <p>{anchor?anchor.name+'와 함께 입을 상·하의 또는 원피스 조합을 확인할 수 없어요.':'착용 중인 옷에서 완성할 수 있는 기본 코디가 없어요.'}</p>}</section></>}
  </section>;
}
