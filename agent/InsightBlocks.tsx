// Answers the person can work on. Each intent has its own form, not a list of cards:
// a look is a composition whose pieces swap in place, a palette sits against the real garments,
// wear is a calendar, the wardrobe is a map of what goes together.
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {PiArrowCounterClockwise,PiPushPinFill,PiTrash} from 'react-icons/pi';
import LookThumbnail from '../LookThumbnail';
import {canWear} from '../availability.ts';
import {fashionColor} from '../fashionColors';
import {arrange,dayParts,firstConditions,localDate,shiftDate,type Conditions} from '../lookEngine';
import {methods,paletteMatches,perceptual,type Method} from '../paletteHarmony';
import {GarmentPhoto} from '../presentation';
import {rankReplacements} from '../replacementRanking';
import {useScopedState,useStudio,type StudioGarment} from '../studio';
import {wornDays,type WearEntry} from '../styleJournal';
import {wardrobeTools} from './outfitAgent';
import type {UIBlock} from './uiBlocks';
import {wardrobeLinks} from './wardrobeLinks';
import type {ApplyResult,WorkContext} from './workContext';

type Props={work:WorkContext|null;applied:(result:ApplyResult,ids?:string[])=>void};
export const pieces=(ids:readonly string[],all:StudioGarment[])=>ids.flatMap(id=>all.find(g=>g.id===id)??[]);
const owned=(g:StudioGarment)=>(g.ownership??'owned')==='owned';

/** A look edited where it stands: tap a piece, its alternatives appear under it, the rest stays. */
export function LookEditor({ids,change,pinned=[]}:{ids:string[];change:(ids:string[])=>void;pinned?:readonly string[]}){
  const {stylingGarments}=useStudio();
  const [selected,select]=useState(''),[past,setPast]=useState<string[][]>([]);
  const items=pieces(ids,stylingGarments),piece=items.find(g=>g.id===selected),fixed=pinned.includes(selected);
  const others=useMemo(()=>{
    if(!piece||fixed)return [];
    const rest=pieces(ids,stylingGarments).filter(g=>g.id!==piece.id);
    return rankReplacements(stylingGarments.filter(g=>g.category===piece.category&&!ids.includes(g.id)&&owned(g)&&canWear(g)),rest).slice(0,12).map(r=>r.item);
  },[piece,fixed,ids,stylingGarments]);
  const swap=useRef<HTMLDivElement>(null);
  // The alternatives open below the look; bring them into the panel without moving anything else.
  useEffect(()=>{if(selected)swap.current?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});},[selected]);
  const commit=(next:string[],focus='')=>{setPast(p=>[...p,ids]);change(next);select(focus);};
  const without=ids.filter(id=>id!==selected);
  return <div className="look-editor">
    <LookThumbnail items={items} pinned={pinned} selected={selected} select={id=>select(s=>s===id?'':id)}/>
    {past.length>0&&<button type="button" className="look-editor-undo" onClick={()=>{change(past.at(-1)!);setPast(p=>p.slice(0,-1));select('');}}><PiArrowCounterClockwise aria-hidden="true"/>되돌리기</button>}
    {piece?<div className="look-editor-swap" ref={swap} key={piece.category}>
      <p><b>{piece.name}</b>{fixed?<span><PiPushPinFill aria-hidden="true"/> 고정한 옷이라 바꾸지 않아요</span>:!others.length&&<span>바꿀 {piece.category}가 없어요</span>}
        {!fixed&&wardrobeTools.verify_outfit(without,stylingGarments,[...pinned])&&<button type="button" aria-label={piece.name+' 빼기'} onClick={()=>commit(without)}><PiTrash/></button>}</p>
      {others.length>0&&<div className="look-editor-rail" role="group" aria-label={piece.category+' 바꾸기'}>{others.map(g=><button key={g.id} type="button" aria-label={g.name+'로 바꾸기'} onClick={()=>commit(ids.map(id=>id===piece.id?g.id:id),g.id)}><GarmentPhoto item={g} cutout/></button>)}</div>}
    </div>:<p className="look-editor-hint">옷을 누르면 그 자리에서 바꿀 수 있어요.</p>}
  </div>;
}

/** Applies to the screen the person is on; says plainly when that screen has no look. */
function Wear({ids,label,work,applied}:Props&{ids:string[];label:string}){
  const can=!!work?.actions?.applyOutfit;
  return can?<div className="block-actions"><button type="button" onClick={()=>applied(work!.actions!.applyOutfit!(ids,work!.revision),ids)}>{label}</button></div>:null;
}

export function PaletteBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'palette'}>}){
  const {stylingGarments}=useStudio();
  const [method,setMethod]=useState(block.method),[off,setOff]=useState<string[]>([]);
  const base=stylingGarments.find(g=>g.id===block.baseId);
  const rows=useMemo(()=>base&&methods.includes(method as Method)
    ?paletteMatches(base,method as Method,stylingGarments.filter(g=>owned(g)&&canWear(g)))
    :block.colors.map((hex,i)=>({hex,item:stylingGarments.find(g=>g.id===block.matches[i])})),[base,method,stylingGarments,block]);
  const chosen=rows.flatMap(r=>r.item&&!off.includes(r.item.id)?[r.item]:[]);
  // The chosen colors replace the same kinds of clothes in the look on screen; the rest of it stays.
  const now=pieces(work?.outfit?.ids??[],stylingGarments);
  const kinds=new Set([base,...chosen].flatMap(g=>g?[g.category]:[]));
  if(kinds.has('원피스')){kinds.add('상의');kinds.add('하의');}else if(kinds.has('상의')||kinds.has('하의'))kinds.add('원피스');
  const look=[...now.filter(g=>!kinds.has(g.category)),...(base?[base]:[]),...chosen].map(g=>g.id);
  return <div className="answer-block block-palette">
    {base&&<>
      <div className="palette-base"><span><GarmentPhoto item={base} cutout/></span><p><b>{base.name}</b><small>{fashionColor(base.color,base).name} 기준</small></p></div>
      <div className="palette-methods" role="radiogroup" aria-label="배색 방식">{methods.map(m=><button key={m} type="button" role="radio" aria-checked={m===method} onClick={()=>{setMethod(m);setOff([]);}}>{m}</button>)}</div></>}
    <ul className="palette-pairs" aria-label={method+' 배색과 내 옷'}>{rows.map((r,i)=>{const on=!!r.item&&!off.includes(r.item.id);return <li key={i}>
      <button type="button" disabled={!r.item} aria-pressed={on} aria-label={fashionColor(r.hex).name+(r.item?' · '+r.item.name:' · 가까운 옷 없음')} onClick={()=>setOff(o=>on?[...o,r.item!.id]:o.filter(id=>id!==r.item!.id))}>
        <i style={{background:r.hex}}>{r.item&&<i style={{background:r.item.color}}/>}</i>
        <span className="palette-piece">{r.item?<GarmentPhoto key={r.item.id} item={r.item} cutout/>:<small>없음</small>}</span>
        <small>{fashionColor(r.hex).name}</small></button></li>;})}</ul>
    <p className="look-editor-hint">위는 배색에서 계산한 색, 안쪽 원은 내 옷의 실제 색이에요.</p>
    {base&&<Wear ids={look} label="고른 색으로 입어 보기" work={work} applied={applied}/>}
  </div>;
}

export function WearBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'wear-summary'}>}){
  const {stylingGarments}=useStudio();
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const today=localDate(),[weeks,setWeeks]=useState(0);
  // Full weeks ending on the Saturday of the shown week, so columns are weekdays.
  const end=shiftDate(today,6-new Date(today+'T12:00:00').getDay()-weeks*28);
  const days=Array.from({length:28},(_,i)=>shiftDate(end,i-27));
  const past=useMemo(()=>wear.filter(w=>w.date&&w.date<=today),[wear,today]);
  const color=useMemo(()=>wornDays(past,stylingGarments),[past,stylingGarments]);
  const {days:by}=useMemo(()=>wardrobeLinks(past,[]),[past]);
  const [focus,setFocus]=useState(''),[picked,setPicked]=useState('');
  const first=past.reduce((min,w)=>w.date<min?w.date:min,today);
  const day=picked||past.filter(w=>w.date<=end&&w.date>=days[0]!).map(w=>w.date).sort().at(-1)||'';
  const entry=past.filter(w=>w.date===day).at(-1),look=pieces(entry?.garmentIds??[],stylingGarments);
  const rows=Object.keys(block.counts).flatMap(id=>{const g=stylingGarments.find(x=>x.id===id),n=by.get(id)?.size??0;return g&&n?[{g,n}]:[];}).sort((a,b)=>b.n-a.n);
  const max=Math.max(1,...rows.map(r=>r.n));
  const range=dayParts(days[0]!).date+' – '+dayParts(days[27]!).date;
  return <div className="answer-block block-wear">
    <header><b>{range}</b><span><button type="button" aria-label="이전 4주" disabled={days[0]!<=first} onClick={()=>{setWeeks(w=>w+1);setPicked('');}}>‹</button>
      <button type="button" aria-label="다음 4주" disabled={!weeks} onClick={()=>{setWeeks(w=>w-1);setPicked('');}}>›</button></span></header>
    <div className="wear-days" role="group" aria-label="착용한 날">{['일','월','화','수','목','금','토'].map(d=><small key={d} aria-hidden="true">{d}</small>)}
      {days.map(d=>{const c=color.get(d),hit=!focus||by.get(focus)?.has(d);return <button key={d} type="button" disabled={!c} aria-pressed={d===day} data-dim={!!c&&!hit||undefined} data-today={d===today||undefined}
        aria-label={dayParts(d).date+(c?' 착용 기록 있음':' 기록 없음')} onClick={()=>setPicked(d)} style={c?{'--worn':c.color??'#c9c9cd','--on-worn':perceptual(c.color??'#c9c9cd').l>.62?'#242628':'#fafaf8'} as CSSProperties:undefined}><span>{Number(d.slice(8))}</span></button>;})}</div>
    {look.length>0&&<figure className="wear-look" key={day}><LookThumbnail items={look}/><figcaption><b>{dayParts(day).date} {dayParts(day).weekday}</b>{look.map(g=>g.name).join(' · ')}</figcaption></figure>}
    {rows.length>0&&<ul className="wear-ranks" aria-label="자주 입은 옷">{rows.map(({g,n})=><li key={g.id}><button type="button" aria-pressed={focus===g.id} onClick={()=>setFocus(f=>f===g.id?'':g.id)}>
      <span className="wear-piece"><GarmentPhoto item={g} cutout/></span><span>{g.name}<i className="wear-bar" aria-hidden="true" style={{'--share':n/max} as CSSProperties}/></span><small>{n}일</small></button></li>)}</ul>}
    {look.length>1&&<Wear ids={look.filter(canWear).map(g=>g.id)} label="이날 코디 다시 입기" work={work} applied={applied}/>}
  </div>;
}

const ROWS=[['아우터'],['상의','원피스'],['하의'],['신발'],['가방','기타']];
const PER_ROW=10;
/** Every piece by kind; choosing one draws threads to what it has been worn or saved with. */
export function WardrobeMapBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'wardrobe-map'}>}){
  const {stylingGarments,outfits}=useStudio();
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]),[conditions]=useScopedState<Conditions>('look.conditions',firstConditions);
  const [focus,setFocus]=useState(''),[idle,setIdle]=useState(block.idle),[look,setLook]=useState<string[]|null>(null);
  const today=localDate();
  const {days,links}=useMemo(()=>wardrobeLinks(wear,outfits,shiftDate(today,-29),today),[wear,outfits,today]);
  const mine=useMemo(()=>stylingGarments.filter(owned),[stylingGarments]);
  const used=mine.filter(g=>days.has(g.id)).length,near=links.get(focus),piece=mine.find(g=>g.id===focus);
  const host=useRef<HTMLDivElement>(null),[threads,setThreads]=useState<{d:string;n:number}[]>([]);
  useLayoutEffect(()=>{
    const el=host.current;if(!el)return;
    const draw=()=>{
      const box=el.getBoundingClientRect(),at=(id:string)=>{const r=el.querySelector('[data-node="'+CSS.escape(id)+'"]')?.getBoundingClientRect();return r&&{x:r.left+r.width/2-box.left,y:r.top+r.height/2-box.top};};
      const from=near&&at(focus);
      setThreads(from?[...near].flatMap(([id,n])=>{const to=at(id);if(!to)return [];const mid=(from.y+to.y)/2+(from.y===to.y?-26:0);return [{n,d:`M${from.x} ${from.y}C${from.x} ${mid} ${to.x} ${mid} ${to.x} ${to.y}`}];}):[]);
    };
    draw();const o=new ResizeObserver(draw);o.observe(el);return ()=>o.disconnect();
  },[focus,near,idle]);
  const result=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(look)result.current?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});},[!!look]);
  const compose=()=>setLook(arrange(mine.filter(canWear),conditions,{locked:[focus],useWeather:false}).map(g=>g.id));
  return <div className="answer-block block-map">
    <header><p><strong>{mine.length?Math.round(100*used/mine.length):0}<small>%</small></strong><span>최근 30일에 입은 옷<br/>{mine.length}개 중 {used}개</span></p>
      <button type="button" aria-pressed={idle} onClick={()=>{setIdle(v=>!v);setFocus('');setLook(null);}}>안 입은 옷만</button></header>
    <div className="map-rows" ref={host} data-focus={!!focus||undefined}>
      <svg aria-hidden="true">{threads.map((t,i)=><path key={i} d={t.d} strokeWidth={Math.min(4,1+t.n*.6)} pathLength={1}/>)}</svg>
      {ROWS.map(kinds=>{const all=mine.filter(g=>kinds.includes(g.category)&&(!idle||!days.has(g.id))).sort((a,b)=>(days.get(b.id)?.size??0)-(days.get(a.id)?.size??0));
        // Pieces linked to the chosen one are always on the map.
        const shown=[...all.slice(0,PER_ROW),...all.slice(PER_ROW).filter(g=>g.id===focus||near?.has(g.id))];
        return all.length?<div key={kinds[0]} className="map-row"><small>{kinds.filter(k=>all.some(g=>g.category===k)).join('·')}{all.length>shown.length?' +'+(all.length-shown.length):''}</small><div>{shown.map(g=>{const n=days.get(g.id)?.size??0;return <button key={g.id} type="button" data-node={g.id}
          aria-pressed={focus===g.id} data-linked={near?.has(g.id)||undefined} data-idle={!n||undefined} aria-label={g.name+' · 최근 30일 '+n+'일 착용'} onClick={()=>{setLook(null);setFocus(f=>f===g.id?'':g.id);}}>
          <GarmentPhoto item={g} cutout/>{n>0&&<i>{n}</i>}</button>;})}</div></div>:null;})}
    </div>
    {piece?<div className="map-focus"><p><b>{piece.name}</b><small>{days.get(focus)?.size?'최근 30일 '+days.get(focus)!.size+'일 착용':'최근 30일 착용 기록 없음'} · {near?.size?'함께 입거나 저장한 옷 '+near.size+'개':'함께 입은 기록 없음'}</small></p>
      {!look&&<button type="button" disabled={!canWear(piece)} onClick={compose}>이 옷으로 코디</button>}</div>
      :<p className="look-editor-hint">숫자는 최근 30일에 입은 날이에요. 옷을 누르면 함께 입은 옷이 이어져요.</p>}
    {look&&<div ref={result}>{look.length>1?<><LookEditor key={focus} ids={look} change={setLook} pinned={[focus]}/><Wear ids={look} label="이 코디 입어 보기" work={work} applied={applied}/></>:<p className="look-editor-hint">지금 입을 수 있는 옷으로는 조합을 만들지 못했어요.</p>}</div>}
  </div>;
}
