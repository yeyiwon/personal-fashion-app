import {useLayoutEffect,useRef} from 'react';
import {DISMISS} from './motionTokens';

type Point={x:number;y:number;t:number};

// The gesture belongs to the scroll view if it started below its top edge.
export function useSwipeDismiss(node:HTMLElement|null,enabled:boolean,close:()=>void,kind:'sheet'|'chat'='sheet'){
  const callback=useRef(close);callback.current=close;
  useLayoutEffect(()=>{
    if(!node||!enabled)return;
    const surface=node;
    let start:Point|null=null,last:Point|null=null,id=-1,offset=0,velocity=0,claimed=false,suppressUntil=0;
    let rebound:Animation|undefined;
    function clear(){
      start=last=null;id=-1;offset=velocity=0;claimed=false;
      rebound?.cancel();rebound=undefined;
      surface.style.removeProperty('--dismiss-offset');
      surface.style.removeProperty('--dismiss-progress');
    }
    function begin(target:EventTarget|null,x:number,y:number,t:number,identifier:number){
      if(!(target instanceof Element)||target.closest('button,input,textarea,select,a,[contenteditable=true],[data-no-dismiss],.focus-input,.reference-image'))return;
      for(let el:Element|null=target;el&&surface.contains(el);el=el.parentElement){
        if(el.scrollTop>1&&/auto|scroll/.test(getComputedStyle(el).overflowY))return;
      }
      clear();start=last={x,y,t};id=identifier;
    }
    function move(e:Event,x:number,y:number){
      if(!start||!last)return;
      const dy=y-start.y;
      if(!claimed&&(dy< -4||Math.abs(x-start.x)>Math.max(7,dy))){clear();return;}
      if(!claimed&&dy<5)return;
      if(!e.cancelable){clear();return;}
      e.preventDefault();claimed=true;
      velocity=(y-last.y)/Math.max(1,e.timeStamp-last.t);
      offset=Math.max(0,dy);last={x,y,t:e.timeStamp};
      surface.style.setProperty('--dismiss-offset',offset+'px');
      surface.style.setProperty('--dismiss-progress',String(Math.min(.9,offset/Math.max(1,surface.clientHeight))));
    }
    function end(t:number,cancelled=false){
      if(!claimed){clear();return;}
      const height=surface.clientHeight,threshold=kind==='sheet'?DISMISS.distance:Math.min(128,Math.max(60,height*.14));
      const fast=last&&t-last.t<90&&velocity>DISMISS.velocity&&offset>DISMISS.minFlick;
      const commit=!cancelled&&(offset>=threshold||fast);
      suppressUntil=performance.now()+350;start=last=null;id=-1;claimed=false;
      if(commit){callback.current();return;}
      if(matchMedia('(prefers-reduced-motion:reduce)').matches){clear();return;}
      rebound=surface.animate([{translate:'0 '+offset+'px'},{translate:'0 0'}],{duration:255,easing:'cubic-bezier(.18,.83,.26,1.06)',fill:'forwards'});
      rebound.onfinish=clear;
    }
    const listeners=new AbortController(),signal=listeners.signal;
    surface.addEventListener('touchstart',e=>{if(e.touches.length!==1){end(e.timeStamp,true);return;}const p=e.touches[0];begin(e.target,p.clientX,p.clientY,e.timeStamp,p.identifier);},{passive:true,signal});
    surface.addEventListener('touchmove',e=>{const p=e.touches[0];if(e.touches.length===1&&p.identifier===id)move(e,p.clientX,p.clientY);},{passive:false,signal});
    surface.addEventListener('touchend',e=>{if(Array.from(e.changedTouches).some(p=>p.identifier===id))end(e.timeStamp);},{signal});
    surface.addEventListener('touchcancel',e=>end(e.timeStamp,true),{signal});
    surface.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&e.button===0)begin(e.target,e.clientX,e.clientY,e.timeStamp,e.pointerId);},{signal});
    window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'&&e.pointerId===id)move(e,e.clientX,e.clientY);},{signal});
    window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'&&e.pointerId===id)end(e.timeStamp);},{signal});
    window.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch'&&e.pointerId===id)end(e.timeStamp,true);},{signal});
    surface.addEventListener('click',e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopPropagation();}},{capture:true,signal});
    return ()=>{listeners.abort();clear();};
  },[node,enabled,kind]);
}
