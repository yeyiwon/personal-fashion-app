import {useLayoutEffect,useRef,type ReactNode} from 'react';
import {autoUpdate,computePosition,flip,shift,offset,hide} from '@floating-ui/dom';
import {motion,useReducedMotion} from 'motion/react';
import {lensSpring} from './livingMaterial';

export function GarmentTools({anchor,close,children,label}:{anchor:HTMLElement;close:()=>void;children:ReactNode;label:string}){
  const panel=useRef<HTMLDivElement>(null),dismiss=useRef(close);
  const reduced=useReducedMotion();
  dismiss.current=close;
  useLayoutEffect(()=>{
    const el=panel.current;
    if(!el)return;
    let live=true;
    const surface=anchor.querySelector<HTMLElement>('.wc-piece-photo')??anchor;
    const stop=autoUpdate(surface,el,async()=>{
      const {x,y,middlewareData}=await computePosition(surface,el,{strategy:'fixed',placement:'bottom',middleware:[offset(surface===anchor?4:-48),flip({padding:8}),shift({padding:8}),hide()]});
      if(!live)return;
      Object.assign(el.style,{left:x+'px',top:y+'px',visibility:middlewareData.hide?.referenceHidden?'hidden':'visible'});
    },{animationFrame:true});
    function outside(e:PointerEvent){if(e.target instanceof Node&&!el?.contains(e.target)&&!anchor.contains(e.target))dismiss.current();}
    function escape(e:KeyboardEvent){if(e.key==='Escape'){dismiss.current();anchor.focus({preventScroll:true});}}
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);
    return ()=>{live=false;stop();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);};
  },[anchor]);
  return <div className="garment-tools-position" ref={panel}><motion.div className="garment-tools" role="group" aria-label={label}
    initial={reduced?false:{scale:.9,opacity:0}} animate={{scale:1,opacity:1}} transition={lensSpring}>{children}</motion.div></div>;
}
