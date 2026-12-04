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
  const {mode,selectedIds,setSelectedIds}=useStudio();
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setAnchor]=useScopedState('agent.anchor','');
  return function style(item:StudioGarment,chat:boolean,look=selectedIds,existingLocks?:string[],record?:import("../agent/homeSelection").RecordContext){
    const ids=Array.from(new Set([...look,item.id]));
    if(!selectedIds.includes(item.id)||ids.some(id=>!selectedIds.includes(id))||(chat&&!existingLocks&&!journal.capture().pins.includes(item.id)))journal.checkpoint('스타일링 의류 선택');
    setSelectedIds(ids);setFocus(item.id);
    if(chat){
      setAnchor(item.id);
      setPins(previous=>existingLocks??Array.from(new Set([...previous.filter(id=>ids.includes(id)),item.id])));
      tryOnHome(mode,ids);requestGarmentChat(mode,item.id,existingLocks!==undefined,record);
    }
    go(chat?'home':'direct');
  };
}
export function GarmentActions({item,anchor,close,go}:{item:StudioGarment;anchor:HTMLElement;close:()=>void;go:(page:string)=>void}){
  const style=useGarmentStyling(go);
  const {mode,garments,setActiveGarmentId,refresh,notify}=useStudio();
  const [confirm,setConfirm]=useState(''),[saving,setSaving]=useState(false),[comparison,setComparison]=useState('');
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
    {comparison===item.id?<><span className="tool-comparison" role="status">같은 분류의 보유 의류 {garments.filter(g=>g.category===item.category).length}벌<small>AI 구매 판단 미연결</small></span><button onClick={()=>setComparison('')}>돌아가기</button></>:confirm===item.id?<><button className="tool-confirm" disabled={saving} onClick={()=>void move()}>구매한 옷으로 이동</button><button disabled={saving} onClick={()=>setConfirm('')}>취소</button></>:
    <><button onClick={()=>{close();style(item,true);}} aria-label={candidate?'구매 전 코디':'이 옷으로 AI 코디'}><PiChatCircle/><small>{candidate?'구매 전 코디':'AI 코디'}</small></button>
      <button onClick={()=>{close();style(item,false);}} aria-label="직접 코디"><PiCoatHanger/><small>직접 코디</small></button>
      {candidate&&<button aria-label="살말 판단" onClick={()=>setComparison(item.id)}><PiScales/><small>살말 판단</small></button>}
      {openProduct&&candidate?<a href={openProduct} target="_blank" rel="noreferrer" aria-label="상품 보기"><PiArrowSquareOut/><small>상품 보기</small></a>:<button onClick={details} aria-label="상품 정보"><PiInfo/><small>상품 정보</small></button>}
      {candidate&&mode==='personal'&&<button aria-label="내 옷장으로 이동" onClick={()=>setConfirm(item.id)}><PiBagSimple/><small>옷장 이동</small></button>}
    </>}
  </GarmentTools>;
}
