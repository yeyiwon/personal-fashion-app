import {useLayoutEffect,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {autoUpdate,computePosition,flip,shift,offset,hide} from '@floating-ui/dom';
import {motion} from 'motion/react';
import {lensSpring,useSystemReducedMotion} from './livingMaterial';
import './garmentTools.css';

const targets='[data-tool-target]';
export function GarmentTools({anchor,close,children,label}:{anchor:HTMLElement;close:()=>void;children:ReactNode;label:string}){
  const panel=useRef<HTMLDivElement>(null),dismiss=useRef(close);
  const interrupted=useRef<DOMRect|null>(null);
  const reduced=useSystemReducedMotion();
  dismiss.current=close;
  useLayoutEffect(()=>{
    const el=panel.current;
    if(!el)return;
    const surface=anchor.querySelector<HTMLElement>('.wc-piece-photo')??anchor;
    const keyboard=anchor.matches(':focus-visible') && document.activeElement===anchor;
    let live=true,first=true,revision=0;
    let flight:Animation|undefined;
    anchor.dataset.toolsOpen='';
    const stop=autoUpdate(surface,el,async()=>{
      if(!anchor.isConnected||anchor.closest('[hidden]')){dismiss.current();return;}
      const ticket=++revision;
      const safe=getComputedStyle(el);
      const px=(side:string)=>8+(parseFloat(safe.getPropertyValue('--tool-safe-'+side))||0);
      const vv=window.visualViewport;
      const bottom=(vv?.offsetTop??0)+(vv?.height??innerHeight);
      const padding={top:px('top'),left:px('left'),right:px('right'),bottom:px('bottom')};
      // Keep the menu above persistent controls, including a raised keyboard composer.
      if(!anchor.closest('[role=dialog]')){
        for(const dock of document.querySelectorAll('.adaptive-dock,.agent-composer,.canvas-footer')){
          const box=dock.getBoundingClientRect();
          if(box.height&&box.top>bottom*.55&&box.top<bottom)padding.bottom=Math.max(padding.bottom,bottom-box.top+6);
        }
      }
      const opts={padding,rootBoundary:'viewport' as const};
      let pos=await computePosition(surface,el,{strategy:'fixed',placement:'bottom',middleware:[
        offset(7),flip({...opts,fallbackPlacements:['top','right','left']}),shift({...opts,crossAxis:true}),hide(),
      ]});
      if(!live||revision!==ticket)return;
      if(pos.middlewareData.hide?.referenceHidden){el.style.visibility='hidden';return;}
      const scene=anchor.closest('.space,.wc-editor,.living-wardrobe');
      if(scene){
        const obstacles=Array.from(scene.querySelectorAll<HTMLElement>(targets+',.wc-hint,.look-actions,.canvas-context')).filter(node=>node!==anchor&&!node.inert&&node.style.pointerEvents!=='none');
        const bounds=[surface.getBoundingClientRect(),...obstacles.map(node=>(node.querySelector('.wc-piece-photo')??node).getBoundingClientRect())];
        const area=(point:{x:number;y:number})=>bounds.reduce((sum,r)=>sum+
          Math.max(0,Math.min(point.x+el.offsetWidth,r.right)-Math.max(point.x,r.left))*
          Math.max(0,Math.min(point.y+el.offsetHeight,r.bottom)-Math.max(point.y,r.top)),0);
        if(area(pos)>1){
          const alternatives=await Promise.all((['top','bottom','right','left'] as const).filter(side=>side!==pos.placement).map(placement=>
            computePosition(surface,el,{strategy:'fixed',placement,middleware:[offset(7),shift({...opts,crossAxis:true})]})));
          if(!live||revision!==ticket)return;
          for(const candidate of alternatives)if(area(candidate)+1<area(pos))pos=candidate;
        }
      }
      const prior=interrupted.current??el.getBoundingClientRect(),wasVisible=el.style.visibility==='visible';
      el.style.left=pos.x+'px';el.style.top=pos.y+'px';el.style.visibility='visible';
      el.style.setProperty('--tool-origin',({top:'50% 100%',bottom:'50% 0%',left:'100% 50%',right:'0% 50%'})[pos.placement as 'top'|'bottom'|'left'|'right']);
      if(first){
        interrupted.current=null;
        if(wasVisible&&!reduced)flight=el.animate([{translate:(prior.left-pos.x)+'px '+(prior.top-pos.y)+'px'},{translate:'0px 0px'}],{duration:245,easing:'cubic-bezier(.2,.86,.28,1)'});
        if(keyboard)el.querySelector<HTMLElement>('button:enabled,a[href]')?.focus({preventScroll:true});
        first=false;
      }
    },{animationFrame:true});
    function outside(e:PointerEvent){
      const target=e.target;
      if(target instanceof Element&&!el?.contains(target)&&!anchor.contains(target)&&!target.closest(targets))dismiss.current();
    }
    function escape(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss.current();anchor.focus({preventScroll:true});}
    }
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);
    return ()=>{live=false;stop();if(flight?.playState==='running')interrupted.current=el.getBoundingClientRect();flight?.cancel();delete anchor.dataset.toolsOpen;document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);};
  },[anchor,reduced]);
  return createPortal(<div data-hud className="garment-tools-position" ref={panel}><motion.div className="garment-tools" role="group" aria-label={label}
    initial={reduced?false:{scaleX:.78,scaleY:.65,opacity:.3}} animate={{scaleX:1,scaleY:1,opacity:1}} transition={lensSpring}>{children}</motion.div></div>,anchor.closest('[role=dialog]')??document.body);
}
