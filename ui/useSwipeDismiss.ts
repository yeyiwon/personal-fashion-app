import {useLayoutEffect,useRef} from 'react';

type Point={x:number;y:number;t:number};

// Establish ownership before native scrolling starts. A scroll that reaches its
// top during a gesture still belongs to the scroll view until the finger lifts.
export function useSwipeDismiss(node:HTMLElement|null,enabled:boolean,close:()=>void,kind:'sheet'|'chat'='sheet'){
  const latest=useRef(close);
  latest.current=close;
  useLayoutEffect(()=>{
    if(!node||!enabled)return;
    const surface=node;
    let origin:Point|null=null,touchId=-1,offset=0,claimed=false,closing=false;
    let samples:Point[]=[];
    let settle:Animation|undefined;
    function clear(){
      origin=null;touchId=-1;offset=0;claimed=false;closing=false;samples=[];
      settle?.cancel();settle=undefined;
      surface.style.removeProperty('--dismiss-offset');
    }
    function animateTo(target:number,commit:boolean){
      const from=offset;
      origin=null;claimed=false;closing=commit;
      const finish=()=>{if(commit)latest.current();else clear();};
      if(kind!=='chat'||!from||matchMedia('(prefers-reduced-motion: reduce)').matches){
        if(!commit||kind==='sheet')clear();
        finish();return;
      }
      settle=surface.animate([{translate:'0 '+from+'px'},{translate:'0 '+target+'px'}],{
        duration:commit?190:220,easing:'cubic-bezier(.2,.75,.25,1)',fill:'forwards',
      });
      settle.onfinish=finish;
    }
    function begin(event:TouchEvent){
      if(closing)return;
      if(event.touches.length!==1){if(claimed)animateTo(0,false);else origin=null;return;}
      if(settle)return;
      const target=event.target;
      if(!(target instanceof Element)||target.closest('input,textarea,select,button,a,[contenteditable=true],.focus-input'))return;
      for(let el:Element|null=target;el&&surface.contains(el);el=el.parentElement){
        if(el.scrollTop>1&&/auto|scroll/.test(getComputedStyle(el).overflowY))return;
      }
      const touch=event.touches[0];
      touchId=touch.identifier;
      origin={x:touch.clientX,y:touch.clientY,t:event.timeStamp};
      samples=[origin];
    }
    function move(event:TouchEvent){
      if(!origin||event.touches.length!==1)return;
      const touch=event.touches[0];
      if(touch.identifier!==touchId)return;
      const dx=touch.clientX-origin.x,dy=touch.clientY-origin.y;
      if(!claimed&&(dy< -4||Math.abs(dx)>Math.max(7,dy))){clear();return;}
      if(!claimed&&dy<5)return;
      if(!event.cancelable){clear();return;}
      event.preventDefault();
      claimed=true;offset=Math.max(0,dy);
      samples.push({x:touch.clientX,y:touch.clientY,t:event.timeStamp});
      while(samples.length>2&&samples[1].t<event.timeStamp-100)samples.shift();
      surface.style.setProperty('--dismiss-offset',(kind==='chat'?offset:Math.min(100,offset*.55))+'px');
    }
    function end(event:TouchEvent){
      if(!origin)return;
      if(!claimed){clear();return;}
      const touch=Array.from(event.changedTouches).find(t=>t.identifier===touchId);
      if(!touch){animateTo(0,false);return;}
      const recent=samples.find(p=>event.timeStamp-p.t<=110);
      const velocity=recent?(touch.clientY-recent.y)/Math.max(1,event.timeStamp-recent.t):0;
      const height=surface.getBoundingClientRect().height;
      const threshold=kind==='sheet'?64:Math.min(128,Math.max(60,height*.14));
      const commit=offset>=threshold||(offset>=28&&velocity>.65);
      animateTo(commit?height:0,commit);
    }
    function cancel(){if(claimed)animateTo(0,false);else if(!settle)clear();}
    surface.addEventListener('touchstart',begin,{passive:true});
    surface.addEventListener('touchmove',move,{passive:false});
    surface.addEventListener('touchend',end);
    surface.addEventListener('touchcancel',cancel);
    return ()=>{clear();surface.removeEventListener('touchstart',begin);surface.removeEventListener('touchmove',move);
      surface.removeEventListener('touchend',end);surface.removeEventListener('touchcancel',cancel);};
  },[node,enabled,kind]);
}
