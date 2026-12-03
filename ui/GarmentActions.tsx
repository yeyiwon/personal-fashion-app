import {PiDotsThree,PiCoatHanger,PiSparkle} from 'react-icons/pi';
import {useScopedState,useStudio,type StudioGarment} from '../studio';
import {requestGarmentChat,tryOnHome} from '../agent/homeSelection';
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
  const {setActiveGarmentId}=useStudio();
  return <GarmentTools anchor={anchor} close={close} label={item.name+' 도구'}>
    <button onClick={()=>{close();style(item,true);}} aria-label="이 옷으로 AI 코디" title="AI 코디"><PiSparkle/></button>
    <button onClick={()=>{close();style(item,false);}} aria-label="직접 코디" title="직접 코디"><PiCoatHanger/></button>
    <button onClick={()=>{setActiveGarmentId(item.id);close();go('garment');}} aria-label="의류 상세" title="의류 상세"><PiDotsThree/></button>
  </GarmentTools>;
}
