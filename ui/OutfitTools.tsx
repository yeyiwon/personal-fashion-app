import {useState} from 'react';
import {PiPushPin,PiArrowsClockwise,PiMinus,PiChatCircle,PiCaretLeft} from 'react-icons/pi';
import {GarmentPhoto} from '../presentation';
import type {StudioGarment} from '../studio';
import {GarmentTools} from './GarmentTools';

type Props={
  item:StudioGarment;anchor:HTMLElement;pinned:boolean;choices:StudioGarment[];
  startReplace?:()=>void;pin:()=>void;replace:(id:string)=>void;remove:()=>void;ask:()=>void;close:()=>void;
};
export function OutfitTools({item,anchor,pinned,choices,startReplace,pin,replace,remove,ask,close}:Props){
  const [choosing,setChoosing]=useState('');
  const swapping=choosing===item.id&&!pinned&&choices.length>0;
  return <GarmentTools anchor={anchor} close={close} label={item.name+' 도구'}>
    {swapping?<><button aria-label="교체 취소" autoFocus onClick={()=>setChoosing('')}><PiCaretLeft/><small>취소</small></button>
      <div className="tool-candidates" aria-label="같은 분류의 의류">{choices.map(g=><button key={g.id} aria-label={g.name+' 교체'} onClick={()=>{setChoosing('');replace(g.id);}}><GarmentPhoto item={g} cutout/><span>{g.name}</span></button>)}</div></>:
    <><button aria-pressed={pinned} aria-label={pinned?'고정 해제':'이 옷 고정'} onClick={pin}><PiPushPin/><small>{pinned?'해제':'고정'}</small></button>
      <button disabled={pinned||!choices.length} aria-label="같은 분류로 교체" onClick={startReplace??(()=>setChoosing(item.id))}><PiArrowsClockwise/><small>교체</small></button>
      <button disabled={pinned} aria-label="코디에서 제거" onClick={remove}><PiMinus/><small>제거</small></button>
      <button aria-label="AI 수정 요청" onClick={ask}><PiChatCircle/><small>AI 수정</small></button></>}
  </GarmentTools>;
}
