import type {CSSProperties} from 'react';
// Component registry for answer blocks (agent/uiBlocks.ts). Each block type renders with an
// existing BELLO component; actions go back to the screen through its published WorkActions.
import {useState} from 'react';
import {useStudio,useScopedState,type StudioGarment} from '../studio';
import {updateGarment} from '../storage';
import {useOpenShopping} from './openShopping';
import {GarmentPhoto} from '../presentation';
import LookThumbnail from '../LookThumbnail';
import {fashionColor} from '../fashionColors';
import {dayParts} from '../lookEngine';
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

/** A whole-trip draft: days in a row, the packing list under it, one tap applies the open days. */
function TripPlanBlock({block,work,applied}:Props&{block:Extract<UIBlock,{type:'trip-plan'}>}){
  const {stylingGarments}=useStudio();
  const [done,setDone]=useState(false);
  const open=block.days.filter(d=>!d.locked);
  const can=!!work?.actions?.applyToTrip&&work.trip?.id===block.tripId;
  function applyAll(){
    // The tap is the approval for exactly these dates and pieces; each date is applied and checked by the trip screen.
    const results=open.map(d=>work!.actions!.applyToTrip!(d.date,'day',d.ids));
    const failed=results.filter(r=>!r.ok);
    setDone(!failed.length);
    applied(failed.length?{ok:false,message:failed[0]!.message}:{ok:true,message:open.length+'일 코디를 적용했어요.'},open.flatMap(d=>d.ids));
  }
  return <div className="answer-block block-trip-plan">
    <ol className="trip-plan-days" aria-label="날짜별 코디 초안">{block.days.map((d,i)=>{const p=dayParts(d.date);return <li key={d.date} data-locked={d.locked||undefined}>
      <span className="trip-plan-date"><b>{i+1}일차</b><small>{p.date.replace(/^\d+월 /,"")} {p.short}</small></span>
      <LookThumbnail items={pieces(d.ids,stylingGarments)}/>{d.locked&&<small className="trip-plan-lock">잠긴 날짜 · 그대로</small>}</li>;})}</ol>
    <PackingRows items={block.packing} all={stylingGarments}/>
    <div className="block-actions"><button type="button" disabled={!can||done||!open.length} onClick={applyAll}>
      {!can?'여행 화면에서 적용할 수 있어요':done?'적용했어요':open.length+'일에 적용'}</button></div>
  </div>;
}
function PackingRows({items,all}:{items:{id:string;days:string[]}[];all:StudioGarment[]}){
  return <div className="trip-plan-packing"><h4>준비물 <small>{items.length}벌</small></h4>
    <ul>{items.flatMap(it=>{const g=all.find(x=>x.id===it.id);return g?[<li key={it.id}><GarmentPhoto item={g} cutout/><span>{g.name}<small>{it.days.map(d=>{const p=dayParts(d);return p.date.replace(/^\d+월 /,'')+' '+p.short;}).join(' · ')}</small></span></li>]:[];})}</ul></div>;
}
function PackingBlock({block}:Props&{block:Extract<UIBlock,{type:'packing'}>}){
  const {stylingGarments}=useStudio();
  return <div className="answer-block block-trip-plan"><PackingRows items={block.items} all={stylingGarments}/></div>;
}
const BASIS:Record<string,string>={stated:'직접 말한 취향',record:'기록',inferred:'기록에서 추정'};
/** Profile lines grouped by where they come from; the inferred ones say so and link to correction. */
function ProfileBlock({block}:Props&{block:Extract<UIBlock,{type:'profile'}>}){
  const groups=['stated','record','inferred'].map(b=>[b,block.lines.filter(l=>l.basis===b)] as const).filter(([,l])=>l.length);
  const other=block.lines.filter(l=>!(l.basis in BASIS));
  return <div className="answer-block block-profile">
    {groups.map(([b,lines])=><section key={b} data-basis={b}><h4>{BASIS[b]}</h4><ul>{lines.map((l,i)=><li key={i}><small>{l.section}</small><span>{l.text}</span>{!l.enough&&<em>기록이 부족해요</em>}</li>)}</ul></section>)}
    {other.length>0&&<section><ul>{other.map((l,i)=><li key={i}><small>{l.section}</small><span>{l.text}</span></li>)}</ul></section>}
    <div className="block-actions"><button type="button" onClick={()=>{location.hash='#/memory';}}>잘못 기억한 것 고치기</button></div>
  </div>;
}

/** Verified products as an editorial strip: the garment photo leads, one reason under it. */
function ProductsBlock({block}:Props&{block:Extract<UIBlock,{type:'products'}>}){
  const {stylingGarments}=useStudio();
  const open=useOpenShopping(p=>{location.hash='#/'+p;});
  return <div className="answer-block block-products">
    <ol className="products-strip" aria-label="확인된 상품">{pieces(block.ids,stylingGarments).map((g,i)=><li key={g.id} data-lead={i===0||undefined}>
      <button type="button" onClick={()=>open(g.id)} aria-label={g.name+' 구매 판단 열기'}>
        <span className="products-photo"><GarmentPhoto item={g} cutout/></span>
        <b>{g.name}</b><small>{g.price!=null?g.price.toLocaleString('ko-KR')+'원':'가격 미확인'}</small>
        <em>{block.notes[g.id]}</em></button></li>)}</ol>
    <small className="products-source">위시리스트·등록한 상품에서 찾았어요</small>
  </div>;
}
const ago=(at:string)=>{const h=(Date.now()-Date.parse(at))/36e5;return h<1?'방금 확인':h<24?Math.round(h)+'시간 전 확인':Math.round(h/24)+'일 전 확인';};
/** Same-product offers only; each row says when it was checked. Old prices stay visible but muted. */
function PricesBlock({block}:Props&{block:Extract<UIBlock,{type:'prices'}>}){
  const money=(n:number,c:string)=>c==='KRW'?n.toLocaleString('ko-KR')+'원':n.toLocaleString('en-US')+' '+c;
  const lowest=Math.min(...block.offers.filter(o=>o.freshness!=='expired'&&o.stock!=='out').map(o=>o.amount+(o.shipping??0)));
  return <div className="answer-block block-prices">
    <ul>{block.offers.map((o,i)=><li key={i} data-fresh={o.freshness} data-low={o.amount+(o.shipping??0)===lowest||undefined}>
      <span><b>{o.seller}</b><small>{o.option??'기본'}{o.stock==='out'?' · 품절':''}</small></span>
      <span><b>{money(o.amount,o.currency)}</b><small>배송비 {o.shipping===null?'미확인':money(o.shipping,o.currency)} · {ago(o.checkedAt)}{o.freshness==='expired'?' · 오래됨':''}</small></span></li>)}</ul>
    {block.notes.map(n=><small key={n} className="prices-note">{n}</small>)}
  </div>;
}
/** The tap is the approval: the wishlist piece becomes owned with the purchase date. */
function PurchaseAddBlock({block,applied}:Props&{block:Extract<UIBlock,{type:'purchase-add'}>}){
  const {stylingGarments,mode,refresh}=useStudio();
  const [,setDemo]=useScopedState<StudioGarment[]>('shopping.candidates',[]);
  const [done,setDone]=useState(false);
  const g=stylingGarments.find(x=>x.id===block.candidateId);
  if(!g)return null;
  const p=dayParts(block.date);
  async function add(){
    try{
      if(mode==='personal')await updateGarment(g!.id,{...g!,ownership:'owned',...(g!.purchase?{purchase:{...g!.purchase,purchasedAt:block.date}}:{})});
      else setDemo(rows=>rows.map(r=>r.id===g!.id?{...r,ownership:'owned'}:r));
      await refresh();setDone(true);applied({ok:true,message:g!.name+'을(를) 옷장에 추가했어요.'});
    }catch{applied({ok:false,message:'옷장에 추가하지 못했어요.'});}
  }
  return <div className="answer-block block-purchase-add">
    <span className="products-photo"><GarmentPhoto item={g} cutout/></span>
    <span><b>{g.name}</b><small>구매일 {p.date} {p.short}</small></span>
    <div className="block-actions"><button type="button" disabled={done} onClick={()=>void add()}>{done?'옷장에 있어요':'옷장에 추가'}</button></div>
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
  if(b.type==='trip-plan')return <TripPlanBlock {...props} block={b}/>;
  if(b.type==='packing')return <PackingBlock {...props} block={b}/>;
  if(b.type==='profile')return <ProfileBlock {...props} block={b}/>;
  if(b.type==='products')return <ProductsBlock {...props} block={b}/>;
  if(b.type==='prices')return <PricesBlock {...props} block={b}/>;
  if(b.type==='purchase-add')return <PurchaseAddBlock {...props} block={b}/>;
  return null;
}
