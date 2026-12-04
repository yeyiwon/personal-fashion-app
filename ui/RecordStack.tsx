import {useCallback,useEffect,useLayoutEffect,useRef,type PointerEvent,type ReactNode} from 'react';
import {animate,motion,useMotionValue,useReducedMotion,useTransform,type MotionValue} from 'motion/react';
import {PiCaretUp,PiCaretDown} from 'react-icons/pi';
import {IconButton} from './controls';
import './recordStack.css';

const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));
const spring={type:'spring' as const,stiffness:167,damping:23,mass:1,restDelta:.0015,restSpeed:.016};

function Layer({id,index,front,gallery,position,fold,open,children}:{
  id:string;index:number;front:boolean;gallery:boolean;position:MotionValue<number>;fold:MotionValue<number>;
  open:()=>void;children:ReactNode;
}){
  const reduced=useReducedMotion();
  const depth=useTransform(()=>clamp(index-position.get(),-1.1,3.5));
  const y=useTransform(()=>{const d=depth.get();return fold.get()*(d<0?d*166:-32*Math.min(d,1)-18*Math.max(0,d-1));});
  const z=useTransform(()=>-65*fold.get()*Math.max(0,depth.get()));
  const scale=useTransform(()=>1-fold.get()*(depth.get()<0?-.026*depth.get():.018*depth.get()));
  const rotateX=useTransform(()=>fold.get()*clamp(depth.get(),-1,2)*1.9);
  const opacity=useTransform(()=>{
    const d=depth.get();
    const visible=d<0?clamp(1+d,0,1):clamp(3.35-d,0,1);
    return 1-fold.get()*(1-visible);
  });
  const shadow=useTransform(()=>{
    const d=Math.max(0,depth.get())*fold.get(),lift=(1-clamp(d/3,0,1))*fold.get();
    return 'var(--collection-frame-rim, inset 0 0 0 1px #ffffffba), 0 '+(2+6*lift)+'px '+(6+16*lift)+'px '+(-3-7*lift)+'px rgb(33 39 44 / '+(.1+.15*lift)+')';
  });
  const zIndex=useTransform(()=>Math.round(10000-clamp(index-position.get(),-2,100)*20));
  return <motion.article className="record-slot" data-record-id={id}
    layout={!reduced} layoutId={reduced?undefined:'saved-card-'+id}
    transition={reduced?{duration:0}:spring} style={{zIndex}}>
    <motion.button className={gallery?'record-card collection-look':'record-card record-layer'}
      type="button" aria-haspopup="dialog" aria-pressed={front} aria-hidden={!gallery&&!front}
      tabIndex={gallery||front?0:-1} onClick={open}
      style={{y,z,scale,rotateX,opacity,boxShadow:shadow,pointerEvents:gallery||front?'auto':'none'}}>
      {children}
    </motion.button>
  </motion.article>;
}

type Drag={pointer:number;start:number;startX:number;startY:number;lastY:number;time:number;velocity:number;travel:number;moving:boolean};

export function RecordStack<T extends {id:string}>({rows,index,gallery,choose,open,render}:{
  rows:T[];index:number;gallery:boolean;choose:(i:number)=>void;open:(i:number)=>void;render:(row:T)=>ReactNode;
}){
  const position=useMotionValue(index),fold=useMotionValue(gallery?0:1),reduced=useReducedMotion();
  const drag=useRef<Drag|null>(null),suppress=useRef(false),target=useRef(index);
  const container=useRef<HTMLDivElement>(null);
  const snap=useCallback((next:number,velocity=position.getVelocity())=>{
    position.stop();
    target.current=next;
    if(reduced)position.jump(next);
    else animate(position,next,{...spring,velocity:clamp(velocity,-5,5)});
  },[position,reduced]);
  useLayoutEffect(()=>{
    if(target.current!==index)snap(index);
  },[index,snap]);
  useLayoutEffect(()=>{
    if(reduced){fold.jump(gallery?0:1);return;}
    const animation=animate(fold,gallery?0:1,spring);
    return ()=>animation.stop();
  },[fold,gallery,reduced]);
  useEffect(()=>()=>position.stop(),[position]);

  function down(e:PointerEvent<HTMLDivElement>){
    if(gallery||rows.length<2||!e.isPrimary||e.button!==0)return;
    suppress.current=false;
    const start=position.get();
    position.stop();
    drag.current={pointer:e.pointerId,start,startX:e.clientX,startY:e.clientY,lastY:e.clientY,time:e.timeStamp,velocity:0,
      travel:clamp(e.currentTarget.clientHeight*.60,140,225),moving:false};
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    const dy=e.clientY-d.startY;
    if(!d.moving){
      if(Math.abs(dy)<5||Math.abs(dy)<Math.abs(e.clientX-d.startX))return;
      d.moving=true;suppress.current=true;e.currentTarget.setPointerCapture(e.pointerId);
    }
    const dt=e.timeStamp-d.time;
    if(dt>0){
      const instant=(d.lastY-e.clientY)*1000/(dt*d.travel);
      d.velocity=d.velocity*.30+instant*.70;
    }
    d.lastY=e.clientY;d.time=e.timeStamp;
    const raw=d.start-dy/d.travel;
    const inside=clamp(raw,0,rows.length-1);
    position.set(inside+clamp((raw-inside)*.18,-.18,.18));
  }
  function finish(e:PointerEvent<HTMLDivElement>,cancelled=false){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    drag.current=null;
    const velocity=e.timeStamp-d.time>80?0:clamp(d.velocity,-5,5);
    let next=index;
    if(d.moving&&!cancelled){
      const base=Math.round(d.start);
      next=clamp(Math.round(position.get()+velocity*.15),Math.max(0,base-1),Math.min(rows.length-1,base+1));
    }
    snap(next,d.moving&&!cancelled?velocity:0);
    if(next!==index)choose(next);
  }
  function keyboard(next:number){
    if(next<0||next>=rows.length)return;
    choose(next);
    if(container.current?.contains(document.activeElement)){
      container.current.querySelectorAll<HTMLButtonElement>('.record-card')[next]?.focus({preventScroll:true});
    }
  }
  return <section className={gallery?'record-gallery':'record-stack'} aria-label={gallery?'저장 코디 갤러리':'저장 코디 스택'}
    onKeyDown={e=>{
      if(!gallery&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
        e.preventDefault();keyboard(index+(e.key==='ArrowDown'?1:-1));
      }
    }}>
    <div ref={container} className={gallery?'saved-gallery':'record-deck'}
      style={{touchAction:!gallery&&rows.length>1?'pan-x':'auto'}}
      onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e)}
      onPointerCancel={e=>finish(e,true)}
      onLostPointerCapture={e=>{
        // Touch first captures the hit child; its release bubbles when the deck takes over.
        if(e.target===e.currentTarget)finish(e,true);
      }}>
      {rows.map((row,i)=><Layer key={row.id} id={row.id} index={i} front={i===index} gallery={gallery} position={position} fold={fold}
        open={()=>{if(suppress.current){suppress.current=false;return;}open(i);}}>{render(row)}</Layer>)}
    </div>
    {!gallery&&rows.length>1&&<nav aria-label="코디 넘기기">
      <IconButton aria-label="이전 코디" disabled={!index} onClick={()=>choose(index-1)}><PiCaretUp/></IconButton>
      <small aria-live="polite">{index+1} / {rows.length}</small>
      <IconButton aria-label="다음 코디" disabled={index===rows.length-1} onClick={()=>choose(index+1)}><PiCaretDown/></IconButton>
    </nav>}
  </section>;
}
