import {updateGarment} from '../storage';
import {message} from '../presentation';
import {PiDotsThree,PiCoatHanger,PiSparkle,PiBagSimple,PiArrowSquareOut} from 'react-icons/pi';
import {useScopedState,useStudio,type StudioGarment} from '../studio';
import {requestGarmentChat,tryOnHome} from '../agent/homeSelection';
import {productLinkDetails} from '../purchaseReview';
import {GarmentTools} from './GarmentTools';

export function useGarmentStyling(go:(page:string)=>void){
  const {mode,selectedIds,setSelectedIds,setEditLookId}=useStudio();
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setAnchor]=useScopedState('agent.anchor','');
  return function style(item:StudioGarment,chat:boolean,look=selectedIds){
    const ids=Array.from(new Set([...look,item.id]));
    setSelectedIds(ids);setEditLookId(null);
    if(chat){setAnchor(item.id);setPins(previous=>Array.from(new Set([...previous,item.id])));tryOnHome(mode,ids);requestGarmentChat(mode,item.id);}
    go(chat?'home':'direct');
  };
}
export function GarmentActions({item,anchor,close,go}:{item:StudioGarment;anchor:HTMLElement;close:()=>void;go:(page:string)=>void}){
  const style=useGarmentStyling(go);
  const {mode,setActiveGarmentId,refresh,notify}=useStudio();
  const url=item.product?.url||item.purchase?.url;
  const openProduct=url&&productLinkDetails(url)?url:undefined;
  return <GarmentTools anchor={anchor} close={close} label={item.name+' 도구'}>
    <button onClick={()=>{close();style(item,true);}} aria-label="이 옷으로 AI 코디" title="AI 코디"><PiSparkle/></button>
    <button onClick={()=>{close();style(item,false);}} aria-label="직접 코디" title="직접 코디"><PiCoatHanger/></button>
    {openProduct&&<a href={openProduct} target="_blank" rel="noreferrer" aria-label="원본 상품 보기" title="원본 상품 보기"><PiArrowSquareOut/></a>}
    {item.ownership==='candidate'&&mode==='personal'&&<button title="내 옷장으로 이동" aria-label="내 옷장으로 이동" onClick={async()=>{try{await updateGarment(item.id,{...item,ownership:'owned'});await refresh();close();notify('내 옷장으로 옮겼어요.');}catch(e){notify(message(e));}}}><PiBagSimple/></button>}
    <button onClick={()=>{setActiveGarmentId(item.id);close();go('garment');}} aria-label="의류 상세" title="의류 상세"><PiDotsThree/></button>
  </GarmentTools>;
}
