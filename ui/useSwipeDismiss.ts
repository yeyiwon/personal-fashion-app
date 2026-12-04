import {useEffect,useRef} from 'react';

// Decide ownership at touch-down. A scroll that reaches the top midway stays a scroll.
export function useSwipeDismiss(node:HTMLElement|null, enabled:boolean, close:()=>void){
  const latest=useRef(close);
  latest.current=close;
  useEffect(()=>{
    if(!node||!enabled)return;
    const surface=node;
    let start:Touch|undefined, distance=0,claimed=false;
    function reset(){
      start=undefined;distance=0;claimed=false;
      surface.style.removeProperty('--dismiss-offset');
    }
    function begin(e:TouchEvent){
      reset();
      if(e.touches.length!==1||!(e.target instanceof Element)||
        e.target.closest('input,textarea,select,button,a,[contenteditable=true],.focus-input'))return;
      for(let el:Element|null=e.target;el&&surface.contains(el);el=el.parentElement){
        if(el.scrollTop>1 && /auto|scroll/.test(getComputedStyle(el).overflowY))return;
      }
      start=e.touches[0];
    }
    function move(e:TouchEvent){
      if(!start||e.touches.length!==1){reset();return;}
      const dx=e.touches[0].clientX-start.clientX,dy=e.touches[0].clientY-start.clientY;
      if(!claimed && (dy< -4 || Math.abs(dx)>Math.max(8,dy))){reset();return;}
      if(!claimed && dy<8)return;
      if(!e.cancelable){reset();return;}
      e.preventDefault();claimed=true;distance=Math.max(0,dy);
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        surface.style.setProperty('--dismiss-offset',Math.min(100,distance*.55)+'px');
    }
    function end(){const commit=claimed&&distance>=64;reset();if(commit)latest.current();}
    surface.addEventListener('touchstart',begin,{passive:true});
    surface.addEventListener('touchmove',move,{passive:false});
    surface.addEventListener('touchend',end);
    surface.addEventListener('touchcancel',reset);
    return ()=>{reset();surface.removeEventListener('touchstart',begin);surface.removeEventListener('touchmove',move);
      surface.removeEventListener('touchend',end);surface.removeEventListener('touchcancel',reset);};
  },[node,enabled]);
}
