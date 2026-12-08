import type {CSSProperties} from 'react';
// Component registry for answer blocks (agent/uiBlocks.ts). Each block type renders with an
// existing BELLO component; actions go back to the screen through its published WorkActions.
import {useState} from 'react';
import {useStudio,type StudioGarment} from '../studio';
import {GarmentPhoto} from '../presentation';
import LookThumbnail from '../LookThumbnail';
import {fashionColor} from '../fashionColors';
import type {UIBlock} from './uiBlocks';
import type {WorkContext,ApplyResult} from './workContext';

type Props={block:UIBlock;work:WorkContext|null;applied:(result:ApplyResult,ids?:string[])=>void};
const pieces=(ids:string[],all:StudioGarment[])=>ids.flatMap(id=>all.find(g=>g.id===id)??[]);

function Apply({label,block,work,ids,applied}:{label:string;block:{revision:string;date?:string;period?:'day'|'night'};work:WorkContext|null;ids:string[];applied:Props['applied']}){
  // A trip date other than the one on screen goes through the trip's own apply (the tap is the approval).
  const toTrip=!!block.date&&!!work?.actions?.applyToTrip&&block.date!==work.trip?.date;
  const can=toTrip||!!work?.actions?.applyOutfit;
  const stale=can&&!toTrip&&work!.revision!==block.revision;
  return <div className="block-actions">
    {stale&&<small>화면의 코디가 바뀌었어요. 다시 요청해 주세요.</small>}
    <button type="button" disabled={!can||stale} onClick={()=>applied(toTrip?work!.actions!.applyToTrip!(block.date!,block.period??'day',ids):work!.actions!.applyOutfit!(ids,block.revision),ids)}>{can?label:'이 화면에서는 적용할 수 없어요'}</button>
  </div>;
}

function OutfitBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'outfit'|'trip-day'}>}){
  const {stylingGarments}=useStudio();
  const items=pieces(block.ids,stylingGarments);
  return <figure className="answer-block block-outfit">
    <LookThumbnail items={items}/>
    <figcaption>{block.type==='trip-day'&&<strong>{Number(block.date.slice(5,7))}월 {Number(block.date.slice(8))}일{block.period==='night'?' 저녁':''} · </strong>}{items.map(g=>g.name).join(' · ')}</figcaption>
    <Apply label={block.type==='trip-day'?'이 날짜에 적용':'작업 공간에 적용'} block={block} work={work} ids={block.ids} applied={applied}/>
  </figure>;
}
function CandidatesBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'candidates'}>}){
  const {stylingGarments}=useStudio();
  const [choice,setChoice]=useState(block.ids[0]!);
  const current=work?.outfit?.ids??[];
  const next=current.map(id=>id===block.targetId?choice:id);
  return <div className="answer-block block-candidates">
    <div className="block-row" role="radiogroup" aria-label="교체 후보">
      {pieces(block.ids,stylingGarments).map(g=><button key={g.id} type="button" role="radio" aria-checked={choice===g.id} aria-label={g.name} onClick={()=>setChoice(g.id)}>
        <GarmentPhoto item={g} cutout/><span>{g.name}</span></button>)}
    </div>
    <Apply label="이 옷으로 교체" block={block} work={work} ids={next} applied={applied}/>
  </div>;
}
function CompareBlock({block}:Props&{block:Extract<UIBlock,{type:'compare'}>}){
  const {stylingGarments}=useStudio();
  return <div className="answer-block block-compare">
    {pieces(block.ids,stylingGarments).map(g=><div key={g.id}><GarmentPhoto item={g} cutout/><b>{g.name}</b><small>{block.notes[g.id]}</small></div>)}
  </div>;
}
function PaletteBlock({block}:Props&{block:Extract<UIBlock,{type:'palette'}>}){
  const {stylingGarments}=useStudio();
  return <div className="answer-block block-palette">
    <div className="palette-strip" aria-label={block.method+' 배색'}>{block.colors.map(c=><i key={c} style={{background:c}} title={fashionColor(c).name}/>)}</div>
    {!!block.matches.length&&<div className="block-row">{pieces(block.matches,stylingGarments).map(g=><span key={g.id}><GarmentPhoto item={g} cutout/><span>{g.name}</span></span>)}</div>}
  </div>;
}
function PurchaseBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'purchase-fit'}>}){
  const {stylingGarments}=useStudio();
  return <div className="answer-block block-purchase">
    <p>함께 입을 수 있는 내 옷 {block.pairs}벌{block.categories.length?' · '+block.categories.join(', '):''}</p>
    {!!block.notes?.length&&<details className="block-why"><summary>구매 분석 근거</summary><ul>{block.notes.map(n=><li key={n}>{n}</li>)}</ul></details>}
    {block.looks.map((ids,i)=><figure key={i}><LookThumbnail items={pieces(ids,stylingGarments)}/>
      {work?.actions?.applyOutfit&&<button type="button" onClick={()=>applied(work.actions!.applyOutfit!(ids,work.revision))}>입어 보기</button>}</figure>)}
  </div>;
}

function SavedLooksBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'saved-looks'}>}){
  const {stylingGarments,outfits}=useStudio();
  return <div className="answer-block block-saved">
    {block.outfitIds.flatMap(id=>outfits.find(o=>o.id===id)??[]).map(o=><figure key={o.id}>
      <LookThumbnail items={pieces(o.garmentIds,stylingGarments)}/><figcaption>{o.name}</figcaption>
      {work?.actions?.applyOutfit&&<button type="button" onClick={()=>applied(work.actions!.applyOutfit!(o.garmentIds,work.revision))}>이 코디로 작업</button>}
    </figure>)}
  </div>;
}
function WearBlock({block}:Props&{block:Extract<UIBlock,{type:'wear-summary'}>}){
  const {stylingGarments}=useStudio();
  return <div className="answer-block block-wear"><p>기록한 {block.days}일 중 자주 입은 옷</p>
    {/* Frequency is read from the counts themselves: most worn first, and a bar scaled to the most worn piece. */}
    <div className="block-row">{(()=>{const rows=Object.entries(block.counts).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...rows.map(r=>r[1]));
      return rows.flatMap(([id,n])=>{const g=stylingGarments.find(x=>x.id===id);return g?[<span key={id}><GarmentPhoto item={g} cutout/><span>{g.name}</span><small>{n}번</small>
        <i className="wear-bar" aria-hidden="true" style={{'--share':n/max} as CSSProperties}/></span>]:[];});})()}</div>
  </div>;
}

export function BlockView(props:Props){
  const b=props.block;
  if(b.type==='outfit'||b.type==='trip-day')return <OutfitBlock {...props} block={b}/>;
  if(b.type==='candidates')return <CandidatesBlock {...props} block={b}/>;
  if(b.type==='compare')return <CompareBlock {...props} block={b}/>;
  if(b.type==='palette')return <PaletteBlock {...props} block={b}/>;
  if(b.type==='purchase-fit')return <PurchaseBlock {...props} block={b}/>;
  if(b.type==='saved-looks')return <SavedLooksBlock {...props} block={b}/>;
  if(b.type==='wear-summary')return <WearBlock {...props} block={b}/>;
  return null;
}
