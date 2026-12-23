import {categoryLabel} from '../domain';
import {unavailable} from '../availability';
import {useOpenShopping} from '../agent/openShopping';
import {useOutfitHistory} from '../outfitHistory';
import {useState} from 'react';
import {updateGarment} from '../storage';
import {message} from '../presentation';
import {PiInfo,PiCoatHanger,PiChatCircle,PiBagSimple,PiArrowSquareOut,PiScales} from 'react-icons/pi';
import {useScopedState,useStudio,type StudioGarment} from '../studio';
import {requestGarmentChat,tryOnHome} from '../agent/homeSelection';
import {productLinkDetails} from '../purchaseReview';
import {GarmentTools} from './GarmentTools';

export function useGarmentStyling(go:(page:string)=>void){
  const journal=useOutfitHistory();
  const [,setFocus]=useScopedState('look.focus','');
  const {mode,selectedIds,setSelectedIds,notify,stylingGarments}=useStudio();
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setAnchor]=useScopedState('agent.anchor','');
  return function style(item:StudioGarment,chat:boolean,look=selectedIds,existingLocks?:string[],record?:import("../agent/homeSelection").RecordContext){
    if(chat&&unavailable(item)){notify(item.name+' · '+unavailable(item)+'. 다른 옷을 선택해 주세요.');return;}
    const ids=Array.from(new Set([...look,item.id])).filter(id=>!chat||!stylingGarments.some(g=>g.id===id&&unavailable(g)));
    if(!selectedIds.includes(item.id)||ids.some(id=>!selectedIds.includes(id))||(chat&&!existingLocks&&!journal.capture().pins.includes(item.id)))journal.checkpoint('스타일링 의류 선택');
    setSelectedIds(ids);setFocus(item.id);
    if(chat){
      setAnchor(item.id);
      setPins(previous=>existingLocks?.filter(id=>ids.includes(id))??Array.from(new Set([...previous.filter(id=>ids.includes(id)),item.id])));
      tryOnHome(mode,ids);requestGarmentChat(mode,item.id,existingLocks!==undefined,record);
    }
    go(chat?'home':'direct');
  };
}
export function GarmentActions({item,anchor,close,go}:{item:StudioGarment;anchor:HTMLElement;close:()=>void;go:(page:string)=>void}){
  const style=useGarmentStyling(go);
  const {mode,setActiveGarmentId,refresh,notify}=useStudio();
  const shop=useOpenShopping(go);
  const [confirm,setConfirm]=useState(''),[saving,setSaving]=useState(false);
  const candidate=item.ownership==='candidate';
  const url=item.product?.url||item.purchase?.url;
  const openProduct=url&&productLinkDetails(url)?url:undefined;
  function details(){setActiveGarmentId(item.id);close();go('garment');}
  async function move(){
    setSaving(true);
    try{await updateGarment(item.id,{...item,ownership:'owned'});await refresh();close();notify('내 옷장으로 옮겼어요.');}
    catch(e){notify(message(e));}finally{setSaving(false);}
  }
  return <GarmentTools anchor={anchor} close={close} label={item.name+' 도구'}>
    {confirm===item.id?<><button className="tool-confirm" disabled={saving} onClick={()=>void move()}>구매한 옷으로 이동</button><button disabled={saving} onClick={()=>setConfirm('')}>취소</button></>:
    <><button onClick={()=>{close();style(item,true);}} aria-label={candidate?'구매 전 코디':'이 옷으로 AI 코디'}><PiChatCircle/><small>{candidate?'구매 전 코디':'AI 코디'}</small></button>
      <button onClick={()=>{close();style(item,false);}} aria-label="직접 코디"><PiCoatHanger/><small>직접 코디</small></button>
      {(candidate||item.ownership==='temporary')&&<button aria-label="살말 판단" onClick={()=>{close();shop(item.id);}}><PiScales/><small>살말 판단</small></button>}
      {openProduct&&candidate?<a href={openProduct} target="_blank" rel="noreferrer" aria-label="상품 보기"><PiArrowSquareOut/><small>상품 보기</small></a>:<button onClick={details} aria-label="상품 정보"><PiInfo/><small>상품 정보</small></button>}
      {candidate&&mode==='personal'&&<button aria-label="내 옷장으로 이동" onClick={()=>setConfirm(item.id)}><PiBagSimple/><small>옷장 이동</small></button>}
    </>}
  </GarmentTools>;
}

/** The same tools as {@link GarmentActions}, unfolded in place under the piece instead of floating over it. */
export function GarmentInline({item,close,go}:{item:StudioGarment;close:()=>void;go:(page:string)=>void}){
  const style=useGarmentStyling(go);
  const {mode,setActiveGarmentId,refresh,notify}=useStudio();
  const shop=useOpenShopping(go);
  const [confirm,setConfirm]=useState(false),[saving,setSaving]=useState(false);
  const candidate=item.ownership==='candidate';
  const url=item.product?.url||item.purchase?.url;
  const openProduct=url&&productLinkDetails(url)?url:undefined;
  const price=item.price??null;
  async function move(){
    setSaving(true);
    try{await updateGarment(item.id,{...item,ownership:'owned'});await refresh();close();notify('내 옷장으로 옮겼어요.');}
    catch(e){notify(message(e));}finally{setSaving(false);}
  }
  const facts=[item.brand,categoryLabel(item.category),item.material,item.season].filter(Boolean);
  return <div className="garment-inline" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();}}}>
    <header>
      <div><strong>{item.name}</strong><small>{facts.join(' · ')}</small></div>
      {price!==null&&<b className="inline-price">{price.toLocaleString('ko-KR')}원</b>}
      <button type="button" className="inline-close" aria-label="접기" onClick={close}>접기</button>
    </header>
    {confirm?<div className="inline-actions" data-confirm="">
      <span>구매했다면 내 옷장으로 옮겨요.</span>
      <button type="button" className="tool-confirm" disabled={saving} onClick={()=>void move()}>옮기기</button>
      <button type="button" disabled={saving} onClick={()=>setConfirm(false)}>취소</button>
    </div>:<div className="inline-actions">
      <button type="button" data-primary="" onClick={()=>{close();style(item,true);}}><PiChatCircle aria-hidden="true"/>{candidate?'구매 전 코디':'AI 코디'}</button>
      <button type="button" onClick={()=>{close();style(item,false);}}><PiCoatHanger aria-hidden="true"/>직접 코디</button>
      {(candidate||item.ownership==='temporary')&&<button type="button" onClick={()=>{close();shop(item.id);}}><PiScales aria-hidden="true"/>살말 판단</button>}
      {openProduct&&candidate?<a href={openProduct} target="_blank" rel="noreferrer"><PiArrowSquareOut aria-hidden="true"/>상품 보기</a>
        :<button type="button" onClick={()=>{setActiveGarmentId(item.id);close();go('garment');}}><PiInfo aria-hidden="true"/>상품 정보</button>}
      {candidate&&mode==='personal'&&<button type="button" onClick={()=>setConfirm(true)}><PiBagSimple aria-hidden="true"/>옷장 이동</button>}
    </div>}
  </div>;
}
