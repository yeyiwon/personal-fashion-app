import {currentQuote,type Quotes} from './proactive';
import {ProductOptions} from '../ui/ProductOptions';
import {useEffect,useMemo,useRef,useState} from 'react';
import {analyzeShopping,purchaseFacts} from '../shoppingIntelligence';
import {comparePrices} from '../core/product/price';
import {readPrices,productKeyOf} from './priceLog';
import {asShoppingGarment,shoppingImage,comparisonDistances,type ShoppingSubject,type ShoppingAttachment} from '../shoppingAttachment';
import {useStudio,useScopedState,type StudioGarment} from '../studio';
import {firstConditions,localDate} from '../lookEngine';
import {CATEGORIES,categoryLabel,type Category} from '../domain';
import type {WearEntry} from '../styleJournal';
import {GarmentPhoto,usePhoto,message} from '../presentation';
import {addGarment,addGarmentWithoutPhoto,storedPhoto,updateGarment,listGarments} from '../storage';
import {prepareImage} from '../images';
import {smallPhoto} from '../photoTools';
import {licensedProduct} from '../licensedProduct';
import {Select} from '../ui/choices';
import {Button} from '../ui/controls';
import {swatches} from '../fashionColors';
import {useOutfitHistory} from '../outfitHistory';
import type {Ownership} from '../productEvidence';
import PurchaseFit from '../PurchaseFit';
import LookThumbnail from '../LookThumbnail';
import './shoppingReview.css';

type Props={subject:ShoppingSubject;question:string;change:(subject:ShoppingSubject)=>void;openCanvas:()=>void;weather?:import('../lookEngine').Conditions['weather']};
function money(n:number,currency:string){
  return new Intl.NumberFormat('ko-KR',{style:'currency',currency,maximumFractionDigits:currency==='KRW'?0:2}).format(n);
}
export function ShoppingReview({subject,question,change,openCanvas,weather}:Props){
  const {mode,garments,stylingGarments,outfits,selectedIds,setSelectedIds,setEditLookId,refresh,notify}=useStudio();
  const attachment='attachment' in subject?subject.attachment:undefined;
  const existing='itemId' in subject?stylingGarments.find(g=>g.id===subject.itemId):undefined;
  const [quotes]=useScopedState<Quotes>('agent.quotes',{});
  const quote=existing?currentQuote(existing,quotes[existing.id],Date.now()):undefined;
  const candidate=useMemo(()=>{
    if(existing?.product&&quote)return {...existing,product:{...existing.product,listedPrice:quote.amount}};
    return existing??(attachment?asShoppingGarment(attachment):undefined);
  },[existing,attachment,quote]);
  const [prefs]=useScopedState<{style?:string;color?:string}>('look.preferences',{});
  const [body]=useScopedState<{fit?:string}>('body.fitProfile',{});
  const [notes]=useScopedState<string[]>('agent.notes',[]),[omitted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [learn]=useScopedState('agent.learnEdits',false),[personalize]=useScopedState('agent.personalize',true);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]),[favorites]=useScopedState<string[][]>('agent.favorites',[]);
  const [manual]=useScopedState<Record<string,number>>('agent.manual',{});
  const [measured]=useScopedState<Record<string,import('../fitEvidence').MeasuredRow>>('purchase.fit.measured',{});
  const [pins]=useScopedState<string[]>('look.pinned',[]),[conditions]=useScopedState('look.conditions',firstConditions);
  const [,setDemoItems]=useScopedState<StudioGarment[]>('shopping.candidates',[]);
  const [links,setLinks]=useScopedState<Record<string,string>>('shopping.itemIds',{});
  const journal=useOutfitHistory();
  const [wears,setWears]=useState(''),[photo,setPhoto]=useState<Blob|null>(null);
  const [distances,setDistances]=useState<Record<string,number>>({});
  const [working,setWorking]=useState(false),lock=useRef(false),host=useRef<HTMLElement>(null);
  const [visible,setVisible]=useState(false);
  const photoUrl=usePhoto(photo);
  useEffect(()=>{
    if(!host.current)return;
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}});
    observer.observe(host.current);return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    let active=true;setPhoto(null);
    if(attachment?.photoKey)void storedPhoto(attachment.photoKey).then(blob=>{if(active)setPhoto(blob);}).catch(()=>{});
    return ()=>{active=false;};
  },[attachment?.photoKey]);
  useEffect(()=>{
    const controller=new AbortController();setDistances({});
    if(candidate&&visible)void comparisonDistances(candidate,garments,controller.signal,attachment?.photoKey).then(value=>{
      if(!controller.signal.aborted)setDistances(value);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[candidate,garments,attachment?.photoKey,visible]);
  const result=useMemo(()=>candidate?analyzeShopping(candidate,stylingGarments,{request:question,conditions:weather?{...conditions,weather}:conditions,useWeather:!!weather,
    pins:pins.filter(id=>selectedIds.includes(id)),personalize,learn,preferences:{...prefs,fit:body.fit},wear,outfits,favorites,manual,notes,omitted,
    today:localDate(),measured,expectedWears:wears?Number(wears):undefined,availableColors:attachment?.options?.map(o=>o.color),visualDistances:distances}):undefined,
    [candidate,stylingGarments,attachment,question,conditions,weather,pins,selectedIds,personalize,learn,prefs,body,wear,outfits,favorites,manual,notes,omitted,wears,distances,measured]);
  const patch=(fields:Partial<ShoppingAttachment>)=>{if(attachment)change({attachment:{...attachment,...fields}});};
  const optionPending=!!attachment?.options?.length&&!attachment.optionId;
  const key=attachment?attachment.id+'/'+(attachment.optionId||''):'';
  const kept=existing??stylingGarments.find(g=>g.id===links[key]);
  async function keep(destination:Ownership){
    if(!candidate)throw Error('비교할 상품을 선택해 주세요.');
    if(kept){
      if(destination==='candidate'&&kept.ownership==='temporary'){
        if(mode==='personal')await updateGarment(kept.id,{...kept,ownership:'candidate'});
        else setDemoItems(rows=>rows.map(g=>g.id===kept.id?{...g,ownership:'candidate'}:g));
        await refresh();
      }
      return kept.id;
    }
    if(!attachment||optionPending)throw Error('상품 옵션을 먼저 선택해 주세요.');
    if(!candidate.color)throw Error('상품의 실제 색상을 확인해 주세요.');
    const sourceKey=attachment.legacy?attachment.id:'shopping:'+key;
    let id:string;
    if(mode==='sample'){
      id='preview-'+attachment.id+'-'+(attachment.optionId||'item');
      const image=photo?await smallPhoto(photo):candidate.image;
      const row={...candidate,id,image,photoUnavailable:!image,ownership:destination};
      setDemoItems(list=>[...list.filter(g=>g.id!==id),row]);
    }else{
      const prev=(await listGarments()).find(g=>g.purchase?.sourceKey===sourceKey);
      if(prev){if(prev.ownership==='archived'||(destination==='candidate'&&prev.ownership==='temporary'))await updateGarment(prev.id,{...prev,ownership:destination});setLinks(old=>({...old,[key]:prev.id}));await refresh();return prev.id;}
      const draft={...candidate,ownership:destination,purchase:{url:attachment.url||'',shop:attachment.url?new URL(attachment.url).hostname:'',purchasedAt:'',sourceKey}};
      const asset=licensedProduct(attachment.url);
      let blob=attachment.photoKey?await storedPhoto(attachment.photoKey):null;
      const image=shoppingImage(attachment);
      if(!blob&&image){const response=await fetch(image);if(!response.ok)throw Error('선택한 상품 사진을 읽지 못했어요. 다시 시도해 주세요.');blob=await response.blob();}

      if(attachment.photoKey&&!blob)throw Error('첨부한 사진을 다시 선택해 주세요.');
      if(asset&&blob&&draft.product)draft.product={...draft.product,imageUrl:asset.source};
      const row=blob?await addGarment(draft,await prepareImage(blob)):await addGarmentWithoutPhoto(draft);
      id=row.id;await refresh();
    }
    setLinks(old=>({...old,[key]:id}));return id;
  }
  async function perform(ids?:string[]){
    if(lock.current||!candidate)return;
    lock.current=true;setWorking(true);
    try{
      if(!ids){await keep('candidate');notify('위시리스트에 담았어요.');return;}
      const state=journal.capture();
      if(state.pins.some(id=>!ids.includes(id)))throw Error('현재 고정한 옷을 먼저 확인해 주세요.');
      const actual=ids.includes(candidate.id)?await keep('temporary'):undefined;
      const next=ids.map(id=>id===candidate.id&&actual?actual:id);
      if(JSON.stringify(journal.capture())!==JSON.stringify(state))throw Error('편집 중인 코디가 바뀌었어요. 다시 선택해 주세요.');
      journal.checkpoint('구매 전 코디 열기');setEditLookId(null);setSelectedIds(next);openCanvas();
    }catch(e){notify(message(e));}finally{setWorking(false);lock.current=false;}
  }
  const viewed=candidate&&photoUrl?{...candidate,image:photoUrl,photoUnavailable:false}:candidate;
  const [choice,setChoice]=useState('');
  const comparison=result?.comparisons.find(c=>JSON.stringify(c.withItem.ids)===choice)??result?.comparisons[0];
  const pool=new Map(garments.map(g=>[g.id,g]));if(viewed)pool.set(viewed.id,viewed);
  const fitRequested=/사이즈|치수|실측|기장|레이어링|핏/.test(question);
  return <section ref={host} className="shopping-review" aria-label="구매 판단">
    {!existing&&!attachment?<p>이 상품을 현재 옷장에서 찾을 수 없어요.</p>:<>
    {/* Editorial hero: the product photo is the subject; name and provenance sit under it. */}
    <header className="shopping-hero">
      <span className="shopping-hero-stage">{viewed&&!viewed.photoUnavailable?<GarmentPhoto item={viewed} cutout/>:photoUrl?<img src={photoUrl} alt="첨부한 상품 사진"/>:null}</span>
      <div><small>{attachment?.legacy?'저장한 구매 후보':attachment?.photoKey?'촬영 사진 · 상품 미식별':existing?.ownership==='candidate'?'위시리스트':'구매 후보'}{candidate?.brand?' · '+candidate.brand:''}</small><strong>{candidate?.name??attachment?.name}</strong>
        {result&&candidate&&<Palette ids={[candidate.id,...(comparison?.withItem??result.simulated).ids.filter(id=>id!==candidate.id)]} pool={pool}/>}</div></header>
    {attachment&&<>
      {!attachment.image&&!!attachment.merchantImages?.length&&<label className="shopping-photo-permission"><input type="checkbox" checked={!!attachment.merchantPhoto} onChange={e=>patch({merchantPhoto:e.target.checked})}/>판매처 사진을 표시·비교할 권한이 있어요</label>}
      {attachment.image&&licensedProduct(attachment.url)&&<small>사진 · {licensedProduct(attachment.url)!.author} · <a href={licensedProduct(attachment.url)!.source} target="_blank" rel="noreferrer">출처</a> · <a href={licensedProduct(attachment.url)!.terms} target="_blank" rel="noreferrer">{licensedProduct(attachment.url)!.license}</a></small>}
      {!!attachment.options?.length&&<ProductOptions label="비교할 상품 옵션" value={attachment.optionId??''} change={optionId=>patch({optionId,color:undefined})} options={attachment.options.map(o=>({value:o.id,label:o.label}))}/>}
      {(!attachment.category||attachment.photoKey)&&<label>사진·상품 분류<Select aria-label="비교할 의류 종류" value={attachment.category??''} onValueChange={category=>patch({category:category as Category})}><option value="" disabled>종류 선택</option>{CATEGORIES.map(c=><option key={c} value={c}>{categoryLabel(c)}</option>)}</Select></label>}
      {candidate&&!candidate.color&&<ProductOptions label="확인한 상품 색상" value={attachment.color??''} change={color=>patch({color})} options={swatches.map(s=>({value:s.hex,label:s.name,color:s.hex}))}/>}
      {attachment.url&&<a href={attachment.url} target="_blank" rel="noreferrer">판매처에서 상품 확인</a>}
    </>}
    {result&&candidate&&<>
      <blockquote className="shopping-verdict"><h3>{existing&&(existing.ownership??'owned')==='owned'?'내가 보유한 상품':result.verdict.title}</h3><p>{result.verdict.reason}</p>
        {result.coverage.summary&&<p>{result.coverage.summary}</p>}</blockquote>
      <dl className="purchase-facts" aria-label="확인한 정보">{purchaseFacts(candidate,result.price).map(f=><div key={f.label} data-unknown={!f.known||undefined}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
      {/* Garment relationship: the candidate against what is already in the wardrobe, closest first. */}
      {result.matches.length>0&&<section className="shopping-relations" aria-label="이미 가진 옷과의 관계"><h4>이미 가진 옷</h4><ol>
        {result.matches.slice(0,4).map(m=>{const g=pool.get(m.id);return g&&<li key={m.id} data-kind={m.kind}><span className="relation-photo"><GarmentPhoto item={g} cutout/></span>
          <span><small>{{duplicate:'동일 상품',similar:'유사한 옷',overlap:'용도가 겹치는 옷'}[m.kind]}</small><strong>{g.name}</strong><em>{[...m.reasons,...m.differences].slice(0,2).join(' · ')}</em></span></li>;})}</ol></section>}
      {/다른\s*색/.test(question)&&<p>{result.otherColors.length?'보유 색상과 다른 확인 옵션 · '+result.otherColors.join(' · '):'보유 색과 다른 옵션은 확인되지 않았어요.'}</p>}
      <PurchaseFit candidate={candidate} owned={garments} expanded={fitRequested}/>
      {result.styleReasons.map(r=><p key={r}>{r}</p>)}
      {!!result.gaps.length&&<small>{result.gaps.join(' · ')}</small>}
      {result.formula&&<p>반복된 착장 기록 · {result.formula}</p>}
      {!!result.declared.length&&<p>직접 알려준 취향 · {result.declared.join(' · ')}</p>}
      {/* Outfit compatibility: the same occasion side by side — without it, and with it. */}
      {result.missing.length>0&&<p>지금 입을 수 있는 {result.missing.join('와 ')}가 필요해요.</p>}
      {comparison&&<div className="purchase-pairs">
        <strong>함께 입을 조합 {result.comparisons.length}개</strong>
        {result.comparisons.length>1&&<div role="group" aria-label="조합 선택">{result.comparisons.map((pair,i)=>{
          const key=JSON.stringify(pair.withItem.ids);
          return <button type="button" key={key} aria-label={'조합 '+(i+1)} aria-pressed={comparison===pair} onClick={()=>setChoice(key)}>{i+1}</button>;
        })}</div>}
        <p aria-live="polite">{comparison.substitute
          ? '대체할 옷 · '+(pool.get(comparison.substitute.ids.find(id=>!comparison.withItem.ids.includes(id))!)?.name??'보유 의류')
          :'같은 조합에 대신 넣을 비슷한 옷을 찾지 못했어요.'}</p>
      </div>}
      <section className="shopping-looks-compare" aria-label="코디 비교">{[{title:'지금 옷장으로',look:comparison?.substitute??result.alternative},{title:'이 상품을 더하면',look:comparison?.withItem??result.simulated}].map(({title,look})=>{
        const items=look.ids.flatMap(id=>pool.get(id)??[]);
        return <div className="shopping-look" key={title} data-with={look.ids.includes(candidate.id)||undefined}><h4>{title}</h4>{items.length===look.ids.length&&items.length>0?<><LookThumbnail items={items}/>{items.some(g=>!g.image||g.photoUnavailable)&&<p>사진 없음 · {items.filter(g=>!g.image||g.photoUnavailable).map(g=>g.name).join(' · ')}</p>}{look.fitNote&&<p>{look.fitNote}</p>}<Button disabled={working||(look.ids.includes(candidate.id)&&optionPending)} onClick={()=>void perform(look.ids)}>직접 코디에서 열기</Button></>:<p>{look.message}</p>}</div>;
      })}</section>
      <PriceHistory candidate={candidate}/>
      {result.price&&<details><summary>{result.price.source} · {money(result.price.amount,result.price.currency)}</summary><p>현재 가격은 판매처에서 확인해 주세요.</p><label>예상 착용 횟수<input type="number" min="1" step="1" inputMode="numeric" value={wears} onChange={e=>setWears(e.target.value)}/></label>{result.costPerWear&&<output>예상 1회당 {money(result.costPerWear.amount,result.costPerWear.currency)}</output>}</details>}
      {!result.price&&<small>확인된 가격이 없어요.</small>}
      {(attachment||existing?.ownership==='temporary')&&<Button disabled={working||kept?.ownership==='candidate'||optionPending} onClick={()=>void perform()}>{kept?.ownership==='candidate'?'위시리스트에 저장됨':'위시리스트에 담기'}</Button>}
    </>}</>}
  </section>;
}

/** Colours of the candidate and the look it joins, as one strip (palette, not decoration). */
function Palette({ids,pool}:{ids:string[];pool:Map<string,StudioGarment>}){
  const cols=[...new Set(ids.flatMap(id=>{const g=pool.get(id);return g?.color&&/^#[0-9a-f]{6}$/i.test(g.color)?[g.color]:[];}))].slice(0,6);
  return cols.length>1?<span className="shopping-palette" aria-label="코디 배색">{cols.map((c,i)=><i key={c} style={{background:c}} data-lead={i===0||undefined}/>)}</span>:null;
}
/** Same-product prices seen on seller pages, newest per seller; nothing shown without observations. */
function PriceHistory({candidate}:{candidate:StudioGarment}){
  const key=productKeyOf(candidate as never);
  const cmp=key?comparePrices(readPrices(),key):null;
  if(!cmp||!cmp.offers.length)return null;
  const fmt=(n:number,c:string)=>c==='KRW'?n.toLocaleString('ko-KR')+'원':n+' '+c;
  return <section className="shopping-prices" aria-label="확인한 가격"><h4>확인한 가격 <small>같은 상품만</small></h4><ul>
    {cmp.offers.map((o,i)=><li key={i} data-fresh={o.freshness}><span>{o.seller}{o.option?' · '+o.option:''}</span><b>{fmt(o.amount,o.currency)}</b>
      <small>{new Date(o.checkedAt).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'})} 확인{o.freshness==='expired'?' · 오래됨':''}{o.shipping===null?' · 배송비 미확인':''}</small></li>)}</ul>
    {cmp.notes.map(n=><small key={n}>{n}</small>)}</section>;
}
