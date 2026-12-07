// Component registry for answer blocks (agent/uiBlocks.ts). Each block type renders with an
// existing BELLO component; actions go back to the screen through its published WorkActions.
import {useState} from 'react';
import {useStudio,type StudioGarment} from '../studio';
import {GarmentPhoto} from '../presentation';
import LookThumbnail from '../LookThumbnail';
import {fashionColor} from '../fashionColors';
import type {UIBlock} from './uiBlocks';
import type {WorkContext,ApplyResult} from './workContext';

type Props={block:UIBlock;work:WorkContext|null;applied:(result:ApplyResult)=>void};
const pieces=(ids:string[],all:StudioGarment[])=>ids.flatMap(id=>all.find(g=>g.id===id)??[]);

function Apply({label,block,work,ids,applied}:{label:string;block:{revision:string};work:WorkContext|null;ids:string[];applied:Props['applied']}){
  const can=!!work?.actions?.applyOutfit;
  const stale=can&&work!.revision!==block.revision;
  return <div className="block-actions">
    {stale&&<small>화면의 코디가 바뀌었어요. 다시 요청해 주세요.</small>}
    <button type="button" disabled={!can||stale} onClick={()=>applied(work!.actions!.applyOutfit!(ids,block.revision))}>{can?label:'이 화면에서는 적용할 수 없어요'}</button>
  </div>;
}

function OutfitBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'outfit'|'trip-day'}>}){
  const {stylingGarments}=useStudio();
  const items=pieces(block.ids,stylingGarments);
  return <figure className="answer-block block-outfit">
    <LookThumbnail items={items}/>
    <figcaption>{items.map(g=>g.name).join(' · ')}</figcaption>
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
    {block.looks.map((ids,i)=><figure key={i}><LookThumbnail items={pieces(ids,stylingGarments)}/>
      {work?.actions?.applyOutfit&&<button type="button" onClick={()=>applied(work.actions!.applyOutfit!(ids,work.revision))}>입어 보기</button>}</figure>)}
  </div>;
}

export function BlockView(props:Props){
  const b=props.block;
  if(b.type==='outfit'||b.type==='trip-day')return <OutfitBlock {...props} block={b}/>;
  if(b.type==='candidates')return <CandidatesBlock {...props} block={b}/>;
  if(b.type==='compare')return <CompareBlock {...props} block={b}/>;
  if(b.type==='palette')return <PaletteBlock {...props} block={b}/>;
  if(b.type==='purchase-fit')return <PurchaseBlock {...props} block={b}/>;
  return null;
}
