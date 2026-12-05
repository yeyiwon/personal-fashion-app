import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PiMinus, PiPushPinFill } from 'react-icons/pi';
import { composeLayout, fullShape } from './outfitLayout';
import { centerThumbnail, photoOutline, type PhotoOutline } from './thumbnailGeometry';
import { GarmentPhoto, haptic } from './presentation';
import type { StudioGarment } from './studio';
import type {Layout} from './outfitHistory';
import './ui/lookDrag.css';

type Lift={id:string;el:HTMLElement;pointer:number;x:number;y:number;lifted:boolean;near:boolean;
  vx:number;lastX:number;lastT:number;timer?:number};
/** Hold before a touch picks a piece up, so a plain swipe still scrolls the page. */
const HOLD_MS=260,SLOP=9;
/** Distance (px) at which the drop well starts to notice the piece, and the radius that captures it. */
const SENSE=190,CAPTURE=62;
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const pinMorph={type:'spring',stiffness:520,damping:26,mass:.7} as const;

export default function LookThumbnail({ items, layout, portrait=false, shared=false, select, selected, remove, removable, pinned, arrive }: {
  items: StudioGarment[];layout?:Layout;portrait?:boolean;shared?:boolean;
  select?:(id:string,el:HTMLElement)=>void;selected?:string;
  /** Drag a piece into the drop well to take it out of the look. */
  remove?:(id:string)=>void;removable?:(id:string)=>boolean;
  /** Pieces that stay when the look changes; shown as a small glass pin on the piece. */
  pinned?:string[];
  /** A piece coming back (undo) flies in from this rect instead of appearing in place. */
  arrive?:{id:string;from:DOMRect}|null;
}) {
  const host=useRef<HTMLDivElement>(null),well=useRef<HTMLDivElement>(null);
  const lift=useRef<Lift|null>(null),swallowClick=useRef(false);
  const [holding,setHolding]=useState(false);
  const [size,measure]=useState({width:220,height:portrait?295:150});
  const [outlines,setOutlines]=useState<Record<string,PhotoOutline>>({});
  useLayoutEffect(()=>{
    const element=host.current;if(!element)return;
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width&&height)measure(old=>old.width===width&&old.height===height?old:{width,height});
    });
    observer.observe(element);return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=host.current;if(!el||!remove)return;
    // Once a piece is held, the page must not scroll under the finger.
    const block=(e:TouchEvent)=>{if(lift.current?.lifted&&e.cancelable)e.preventDefault();};
    el.addEventListener('touchmove',block,{passive:false});
    return ()=>el.removeEventListener('touchmove',block);
  },[remove]);
  useEffect(()=>()=>{if(lift.current?.timer)clearTimeout(lift.current.timer);},[]);
  const {width,height}=size;
  const positions=useMemo(()=>{
    const poses=composeLayout(items.map(item=>({...item,shape:fullShape(outlines[item.id]?.aspect??.72)})),width,height,1,{},'home');
    for(const [id,p] of Object.entries(poses)){
      const spot=layout?.[id];if(!spot)continue;
      p.x=spot.x*width/100;p.y=spot.y*height/100;
      p.width*=spot.scale??1;p.height*=spot.scale??1;
      p.angle=spot.angle??p.angle;p.layer=spot.layer??p.layer;
    }
    return centerThumbnail(poses,outlines,width,height);
  },[items,width,height,outlines,layout]);
  // Shared-element return: the restored piece grows out of the undo capsule.
  useLayoutEffect(()=>{
    if(!arrive||reducedMotion())return;
    const el=host.current?.querySelector<HTMLElement>(`[data-piece-id="${CSS.escape(arrive.id)}"]`);
    if(!el)return;
    const to=el.getBoundingClientRect(),from=arrive.from;
    const dx=from.left+from.width/2-(to.left+to.width/2),dy=from.top+from.height/2-(to.top+to.height/2);
    const s=Math.max(.12,Math.min(1,from.width/Math.max(1,to.width)));
    el.animate([{translate:`${dx}px ${dy}px`,scale:s,opacity:.4},{translate:'0px 0px',scale:1,opacity:1}],
      {duration:520,easing:'cubic-bezier(.2,1.25,.32,1)'});
  },[arrive]);

  function wellCenter(){
    const r=well.current?.getBoundingClientRect();
    return r?{x:r.left+r.width/2,y:r.top+r.height/2}:null;
  }
  function pickUp(l:Lift){
    l.lifted=true;l.el.dataset.lifted='';
    try{l.el.setPointerCapture(l.pointer);}catch{/* pointer already gone */}
    haptic('lift');setHolding(true);
    const frame=host.current?.parentElement;if(frame){frame.dataset.unclip='';}
  }
  function settle(l:Lift){
    const from=l.el.style.translate||'0px 0px',rot=l.el.style.rotate||'0deg';
    l.el.style.translate='';l.el.style.rotate='';
    if(!reducedMotion())l.el.animate([{translate:from,rotate:rot},{translate:'0px 0px',rotate:'0deg'}],{duration:460,easing:'cubic-bezier(.22,1.32,.36,1)'});
  }
  function reset(l:Lift){
    delete l.el.dataset.lifted;delete l.el.dataset.near;
    host.current?.style.removeProperty('--pull');host.current?.removeAttribute('data-near');
    if(host.current?.parentElement)delete host.current.parentElement.dataset.unclip;
    setHolding(false);
  }
  function release(commit:boolean){
    const l=lift.current;lift.current=null;
    if(!l)return;
    if(l.timer)clearTimeout(l.timer);
    if(!l.lifted)return;
    swallowClick.current=true;
    const c=wellCenter();
    if(commit&&l.near&&c&&remove){
      // Absorb: the piece shrinks into the well, then the look drops it.
      const box=l.el.getBoundingClientRect();
      const dx=c.x-(box.left+box.width/2),dy=c.y-(box.top+box.height/2);
      const base=l.el.style.translate.split(' ').map(v=>parseFloat(v)||0);
      haptic('snap');
      host.current?.setAttribute('data-absorbing','');
      const done=()=>{host.current?.removeAttribute('data-absorbing');reset(l);l.el.style.translate='';l.el.style.rotate='';remove(l.id);};
      if(reducedMotion()){done();return;}
      l.el.animate([{translate:`${base[0]}px ${base[1]??0}px`,scale:.5,opacity:.9},{translate:`${base[0]+dx}px ${(base[1]??0)+dy}px`,scale:.08,opacity:0}],
        {duration:240,easing:'cubic-bezier(.5,0,.75,.4)',fill:'forwards'}).finished.then(done,done);
      return;
    }
    reset(l);settle(l);
  }
  function down(e:ReactPointerEvent<HTMLElement>,id:string){
    if(!remove||e.button!==0||(removable&&!removable(id)))return;
    const now=performance.now();
    const l:Lift={id,el:e.currentTarget,pointer:e.pointerId,x:e.clientX,y:e.clientY,lifted:false,near:false,vx:0,lastX:e.clientX,lastT:now};
    if(e.pointerType!=='mouse'){
      l.el.dataset.pressing='';
      l.timer=window.setTimeout(()=>{delete l.el.dataset.pressing;if(lift.current===l)pickUp(l);},HOLD_MS);
    }
    lift.current=l;
  }
  function move(e:ReactPointerEvent<HTMLElement>){
    const l=lift.current;if(!l||e.pointerId!==l.pointer)return;
    let dx=e.clientX-l.x,dy=e.clientY-l.y;
    if(!l.lifted){
      if(Math.hypot(dx,dy)<SLOP)return;
      delete l.el.dataset.pressing;
      if(e.pointerType!=='mouse'){release(false);return;} // moved before the hold: it's a scroll
      pickUp(l);
    }
    const now=performance.now(),dt=Math.max(8,now-l.lastT);
    l.vx=l.vx*.6+((e.clientX-l.lastX)/dt)*.4;l.lastX=e.clientX;l.lastT=now;
    const c=wellCenter();
    let near=false;
    if(c){
      const dist=Math.hypot(e.clientX-c.x,e.clientY-c.y);
      host.current!.style.setProperty('--pull',Math.max(0,Math.min(1,1-(dist-CAPTURE)/SENSE)).toFixed(3));
      near=dist<CAPTURE+18;
      if(near){
        // Magnet: past the capture radius the well draws the piece in.
        const k=.42;dx+= (c.x-e.clientX)*k;dy+=(c.y-e.clientY)*k;
      }
    }
    l.el.style.translate=dx+'px '+dy+'px';
    l.el.style.rotate=near?'0deg':Math.max(-7,Math.min(7,l.vx*6)).toFixed(2)+'deg';
    if(near!==l.near){
      l.near=near;
      if(near){l.el.dataset.near='';haptic('snap');}else delete l.el.dataset.near;
      host.current?.toggleAttribute('data-near',near);
    }
  }
  return (
    <div ref={host} onLoadCapture={e=>{
      const img=e.target;if(!(img instanceof HTMLImageElement)||!img.naturalHeight)return;
      const id=img.closest<HTMLElement>('[data-piece-id]')?.dataset.pieceId;
      if(!id)return;
      const outline=photoOutline(img);
      setOutlines(old=>old[id]===outline?old:{...old,[id]:outline});
    }} className="look-thumbnail" data-portrait={portrait||undefined}
      onDragStart={remove?e=>e.preventDefault():undefined}
      data-holding={holding||undefined}
      role={select?"group":"img"} aria-label={items.map(g=>g.name).join(' · ')}>
      {items.map(g=>{
        const p=positions[g.id],Element=select?'button':'span',isPinned=!!pinned?.includes(g.id);
        return <Element key={g.id} data-piece-id={g.id} type={select?'button':undefined}
          aria-label={select?g.name+(isPinned?' (고정됨)':'')+' 선택':undefined} aria-pressed={select?g.id===selected:undefined}
          onClick={select?e=>{if(swallowClick.current){swallowClick.current=false;return;}select(g.id,e.currentTarget);}:undefined}
          onPointerDown={remove?e=>down(e,g.id):undefined} onPointerMove={remove?move:undefined}
          onPointerUp={remove?()=>release(true):undefined} onPointerCancel={remove?()=>release(false):undefined}
          onContextMenu={remove?e=>e.preventDefault():undefined}
          style={{
            left:p.x/width*100+'%', top:p.y/height*100+'%',
            width:p.width/width*100+'%', height:p.height/height*100+'%', zIndex:p.layer,
            transform:'translate(-50%,-50%) rotate('+p.angle+'deg)',
          }}><GarmentPhoto item={g} cutout shared={shared}/>
          <AnimatePresence>{isPinned&&<motion.span key="pin" className="piece-pin" aria-hidden="true"
            initial={{scale:0,opacity:0,borderRadius:'38% 62% 55% 45%'}} animate={{scale:1,opacity:1,borderRadius:'50%'}}
            exit={{scale:0,opacity:0,borderRadius:'62% 38% 45% 55%'}} transition={pinMorph}><PiPushPinFill/></motion.span>}</AnimatePresence>
        </Element>;
      })}
      {remove&&<div ref={well} className="drop-well" data-active={holding||undefined} aria-hidden="true"><PiMinus/></div>}
    </div>
  );
}
