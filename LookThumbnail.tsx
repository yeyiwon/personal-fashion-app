import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { composeLayout, fullShape } from './outfitLayout';
import { centerThumbnail, photoOutline, type PhotoOutline } from './thumbnailGeometry';
import { GarmentPhoto } from './presentation';
import type { StudioGarment } from './studio';
import type {Layout} from './outfitHistory';
import './ui/lookDrag.css';

type Lift={id:string;el:HTMLElement;pointer:number;x:number;y:number;lifted:boolean;out:boolean;timer?:number};
const HOLD_MS=280,SLOP=9;

export default function LookThumbnail({ items, layout, portrait=false, shared=false, select, selected, remove, removable }: {
  items: StudioGarment[];layout?:Layout;portrait?:boolean;shared?:boolean;
  select?:(id:string,el:HTMLElement)=>void;selected?:string;
  /** Drag a piece out of the look to drop it. Touch picks up after a short hold so a swipe still scrolls. */
  remove?:(id:string)=>void;removable?:(id:string)=>boolean;
}) {
  const host=useRef<HTMLDivElement>(null);
  const lift=useRef<Lift|null>(null),swallowClick=useRef(false);
  const [held,setHeld]=useState<{id:string;out:boolean}|null>(null);
  useEffect(()=>{
    const el=host.current;if(!el||!remove)return;
    // Once a piece is held, the page must not scroll under the finger.
    const block=(e:TouchEvent)=>{if(lift.current?.lifted&&e.cancelable)e.preventDefault();};
    el.addEventListener('touchmove',block,{passive:false});
    return ()=>el.removeEventListener('touchmove',block);
  },[remove]);
  useEffect(()=>()=>{if(lift.current?.timer)clearTimeout(lift.current.timer);},[]);
  function pickUp(l:Lift){
    l.lifted=true;l.el.dataset.lifted='';
    try{l.el.setPointerCapture(l.pointer);}catch{/* pointer already gone */}
    navigator.vibrate?.(8);setHeld({id:l.el.dataset.pieceId!,out:false});
  }
  function release(commit:boolean){
    const l=lift.current;lift.current=null;
    if(!l)return;
    if(l.timer)clearTimeout(l.timer);
    if(!l.lifted)return;
    swallowClick.current=true;setHeld(null);
    delete l.el.dataset.lifted;delete l.el.dataset.out;
    if(commit&&l.out){l.el.style.translate='';remove?.(l.id);return;}
    const from=l.el.style.translate||'0px 0px';l.el.style.translate='';
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)l.el.animate([{translate:from},{translate:'0px 0px'}],{duration:320,easing:'cubic-bezier(.2,.9,.25,1.12)'});
  }
  function down(e:ReactPointerEvent<HTMLElement>,id:string){
    if(!remove||e.button!==0||(removable&&!removable(id)))return;
    const l:Lift={id,el:e.currentTarget,pointer:e.pointerId,x:e.clientX,y:e.clientY,lifted:false,out:false};
    if(e.pointerType!=='mouse')l.timer=window.setTimeout(()=>{if(lift.current===l)pickUp(l);},HOLD_MS);
    lift.current=l;
  }
  function move(e:ReactPointerEvent<HTMLElement>){
    const l=lift.current;if(!l||e.pointerId!==l.pointer)return;
    const dx=e.clientX-l.x,dy=e.clientY-l.y;
    if(!l.lifted){
      if(Math.hypot(dx,dy)<SLOP)return;
      if(e.pointerType!=='mouse'){release(false);return;} // moved before the hold: it's a scroll
      pickUp(l);
    }
    l.el.style.translate=dx+'px '+dy+'px';
    const box=host.current!.getBoundingClientRect(),margin=Math.min(box.width,box.height)*.06;
    const out=e.clientX<box.left-margin||e.clientX>box.right+margin||e.clientY<box.top-margin||e.clientY>box.bottom+margin||Math.hypot(dx,dy)>Math.max(150,box.height*.48);
    if(out!==l.out){l.out=out;if(out)l.el.dataset.out='';else delete l.el.dataset.out;setHeld({id:l.id,out});if(out)navigator.vibrate?.(6);}
  }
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
  return (
    <div ref={host} onLoadCapture={e=>{
      const img=e.target;if(!(img instanceof HTMLImageElement)||!img.naturalHeight)return;
      const id=img.closest<HTMLElement>('[data-piece-id]')?.dataset.pieceId;
      if(!id)return;
      const outline=photoOutline(img);
      setOutlines(old=>old[id]===outline?old:{...old,[id]:outline});
    }} className="look-thumbnail" data-portrait={portrait||undefined}
      onDragStart={remove?e=>e.preventDefault():undefined}
      data-holding={held?(held.out?'out':'in'):undefined}
      role={select?"group":"img"} aria-label={items.map(g=>g.name).join(' · ')}>
      {items.map(g=>{
        const p=positions[g.id],Element=select?'button':'span';
        return <Element key={g.id} data-piece-id={g.id} type={select?'button':undefined}
          aria-label={select?g.name+' 선택':undefined} aria-pressed={select?g.id===selected:undefined}
          onClick={select?e=>{if(swallowClick.current){swallowClick.current=false;return;}select(g.id,e.currentTarget);}:undefined}
          onPointerDown={remove?e=>down(e,g.id):undefined} onPointerMove={remove?move:undefined}
          onPointerUp={remove?()=>release(true):undefined} onPointerCancel={remove?()=>release(false):undefined}
          onContextMenu={remove?e=>e.preventDefault():undefined}
          style={{
            left:p.x/width*100+'%', top:p.y/height*100+'%',
            width:p.width/width*100+'%', height:p.height/height*100+'%', zIndex:p.layer,
            transform:'translate(-50%,-50%) rotate('+p.angle+'deg)',
          }}><GarmentPhoto item={g} cutout shared={shared}/></Element>;
      })}
      {held&&<p className="look-drop-hint" aria-hidden="true">{held.out?'놓으면 이 코디에서 빠져요':'밖으로 끌어내면 빠져요'}</p>}
    </div>
  );
}
