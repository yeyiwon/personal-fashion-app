import {useLayoutEffect,useRef,useState} from 'react';
import {PiPushPin,PiPushPinFill,PiArrowsClockwise,PiMinusCircle,PiSparkle,PiCaretLeft} from 'react-icons/pi';
import {GarmentStack} from './StylingDock';
import type {StudioGarment} from '../studio';


type Props={
  item:StudioGarment;anchor:HTMLElement;pinned:boolean;choices:StudioGarment[];
  startReplace?:()=>void;shop?:()=>void;pin:()=>void;replace:(id:string)=>void;remove:()=>void;ask:()=>void;close:()=>void;
};
export function OutfitTools({item,anchor,pinned,choices,startReplace,pin,replace,remove,ask,shop}:Props){
  const [choosing,setChoosing]=useState('');
  const [preview,setPreview]=useState('');
  const candidate=choices.find(g=>g.id===preview)??choices[0];
  const swapping=choosing===item.id&&!pinned&&choices.length>0;
  const bar=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(anchor.matches(':focus-visible')||bar.current?.matches(':focus-within'))
      bar.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});
  },[anchor,swapping]);
  return <div className="flat-editor" ref={bar} data-hud role="group" aria-label={item.name+' 도구'}>
    {swapping&&candidate?<div className="tool-swap">
      <GarmentStack items={choices} value={candidate.id} change={setPreview}/>
      <div className="swap-confirm"><button type="button" onClick={()=>setChoosing('')}><PiCaretLeft/>취소</button>
      <button type="button" aria-label={candidate.name+' 교체'} onClick={()=>{setChoosing('');replace(candidate.id);}}>교체 적용</button></div>
    </div>:
    <><button className="tool-pin" aria-pressed={pinned} aria-label={pinned?'고정 해제':'이 옷 고정'} onClick={pin}>{pinned?<PiPushPinFill/>:<PiPushPin/>}<small>{pinned?'고정됨':'고정'}</small></button>
      <button disabled={pinned||!choices.length} aria-label="같은 분류로 교체" onClick={startReplace??(()=>{setPreview(choices[0]?.id??'');setChoosing(item.id);})}><PiArrowsClockwise/><small>교체</small></button>
      <button disabled={pinned} aria-label="코디에서 제거" onClick={remove}><PiMinusCircle/><small>제거</small></button>
      {shop&&item.ownership&&item.ownership!=='owned'&&item.ownership!=='archived'&&<button onClick={shop}>구매 판단</button>}
      <button aria-label="AI 수정 요청" onClick={ask}><PiSparkle/><small>AI 수정</small></button></>}
  </div>;
}
