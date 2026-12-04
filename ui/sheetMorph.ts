import {useCallback,useLayoutEffect,useRef,useState} from 'react';
import {livingMaterial} from './livingMaterial';

const resting={translate:'0 0',scale:'1 1',borderRadius:'26px 26px 19px 19px',opacity:1};
const folded={translate:'0 calc(100% + 10px)',scale:'.92 .88',borderRadius:'38px 38px 26px 26px',opacity:.65};

export function useSheetMorph(reduced:boolean|null,close:()=>void,measured:boolean){
  const [node,ref]=useState<HTMLElement|null>(null);
  const animation=useRef<Animation|null>(null),closing=useRef(false);
  const finish=useRef(close);finish.current=close;
  useLayoutEffect(()=>{
    if(!node||!measured||reduced||closing.current)return;
    const entry=node.animate([folded,resting],{duration:livingMaterial.sheetTravel,easing:'cubic-bezier(.18,.84,.24,1.02)'});
    animation.current=entry;
    return ()=>entry.cancel();
  },[node,measured,reduced]);
  useLayoutEffect(()=>()=>{animation.current?.cancel();},[]);
  const dismiss=useCallback(()=>{
    if(closing.current)return;
    closing.current=true;
    if(!node||reduced){finish.current();return;}
    node.dataset.closing='true';
    const entry=animation.current;
    if(entry?.playState==='running'){entry.reverse();entry.onfinish=()=>finish.current();return;}
    const exit=node.animate([{...resting,translate:getComputedStyle(node).translate},folded],{duration:livingMaterial.sheetTravel,easing:'cubic-bezier(.36,.02,.65,1)',fill:'forwards'});
    animation.current=exit;exit.onfinish=()=>finish.current();
  },[node,reduced]);
  return {node,ref,dismiss};
}
