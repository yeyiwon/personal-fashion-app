import {useLayoutEffect,useRef} from 'react';

type Point={x:number;y:number;t:number};

// Last drag offset per surface, read by exit animations that continue from the released position.
export const dismissOffsets=new WeakMap<HTMLElement,number>();

const restingOpacity=(kind:'sheet'|'chat')=>kind==='chat'?.82:.45;

// The gesture belongs to the scroll view if it started below its top edge.
// Movement is written straight to the surface's translate and the backdrop's opacity: no inherited
// custom properties, so a drag restyles two elements instead of the whole subtree.
export function useSwipeDismiss(node:HTMLElement|null,enabled:boolean,close:()=>void,kind:'sheet'|'chat'='sheet'){
  const callback=useRef(close);callback.current=close;
  useLayoutEffect(()=>{
    if(!node||!enabled)return;
    const surface=node;
    const backdrop=()=>kind==='chat'?surface.querySelector<HTMLElement>('.focus-glass'):surface.closest('.ui-dialog')?.querySelector<HTMLElement>('.ui-backdrop')??null;
    let start:Point|null=null,last:Point|null=null,id=-1,offset=0,base=0,claimed=false,held=false,suppressUntil=0;
    let samples:Point[]=[];
    let rebound:Animation|undefined,fade:Animation|undefined;
    const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
    function paint(value:number){
      offset=value;dismissOffsets.set(surface,value);
      surface.style.translate=value>0?'0 '+value+'px':'';
      const veil=backdrop();
      if(veil){const progress=Math.min(1,value/Math.max(1,surface.clientHeight*.5));veil.style.opacity=value>0?String(1-progress*(1-restingOpacity(kind))):'';}
    }
    function stopAnimations(){rebound?.cancel();fade?.cancel();rebound=fade=undefined;}
    function clear(){
      start=last=null;id=-1;base=0;claimed=false;held=false;samples=[];
      stopAnimations();paint(0);dismissOffsets.delete(surface);
    }
    function settle(){
      // Spring back from wherever the surface is; a new touch can take it over mid-way.
      const from=offset;held=false;start=last=null;id=-1;claimed=false;samples=[];
      if(from<=0||still()){clear();return;}
      const veil=backdrop(),from_opacity=veil?.style.opacity;
      surface.style.translate='';
      rebound=surface.animate([{translate:'0 '+from+'px'},{translate:'0 0'}],{duration:255,easing:'cubic-bezier(.18,.83,.26,1.06)'});
      if(veil&&from_opacity){veil.style.opacity='';fade=veil.animate([{opacity:from_opacity},{opacity:1}],{duration:255,easing:'ease-out'});}
      offset=0;rebound.onfinish=()=>{rebound=fade=undefined;dismissOffsets.delete(surface);};
    }
    function begin(target:EventTarget|null,x:number,y:number,t:number,identifier:number){
      if(!(target instanceof Element)||target.closest('button,input,textarea,select,a,[contenteditable=true],[data-no-dismiss],.focus-input,.reference-image'))return;
      for(let el:Element|null=target;el&&surface.contains(el);el=el.parentElement){
        if(el.scrollTop>1&&/auto|scroll/.test(getComputedStyle(el).overflowY))return;
      }
      // Catch a surface that is still springing back at its current position instead of snapping to rest.
      let current=0;
      if(rebound&&rebound.playState==='running'){
        const value=getComputedStyle(surface).translate;current=Math.max(0,parseFloat(value.split(' ')[1]??'0')||0);
        const veilOpacity=fade?getComputedStyle(backdrop()!).opacity:'';
        stopAnimations();paint(current);if(veilOpacity){const veil=backdrop();if(veil)veil.style.opacity=veilOpacity;}
      }else clear();
      start=last={x,y,t};samples=[last];id=identifier;base=current;held=current>0;
    }
    function move(e:Event,x:number,y:number){
      if(!start||!last)return;
      const dy=y-start.y;
      if(!claimed&&!held&&(dy< -4||Math.abs(x-start.x)>Math.max(7,dy))){clear();return;}
      if(!claimed&&!held&&dy<5)return;
      if(!e.cancelable){if(held)settle();else clear();return;}
      e.preventDefault();claimed=true;
      last={x,y,t:e.timeStamp};samples.push(last);
      while(samples.length>2&&last.t-samples[0].t>100)samples.shift();
      paint(Math.max(0,base+dy));
    }
    function velocity(){
      if(samples.length<2)return 0;
      const a=samples[0],b=samples[samples.length-1];return (b.y-a.y)/Math.max(1,b.t-a.t);
    }
    function end(t:number,cancelled=false){
      if(!claimed){if(held)settle();else clear();return;}
      const height=surface.clientHeight,threshold=kind==='sheet'?64:Math.min(128,Math.max(60,height*.14));
      const fast=last!==null&&t-last.t<90&&velocity()>.65&&offset>28;
      const commit=!cancelled&&(offset>=threshold||fast);
      suppressUntil=performance.now()+350;
      if(commit){start=last=null;id=-1;claimed=false;held=false;samples=[];callback.current();return;}
      settle();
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
