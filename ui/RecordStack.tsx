import {useCallback,useEffect,useLayoutEffect,useRef,type PointerEvent,type ReactNode} from 'react';
import {animate,motion,useMotionValue,useReducedMotion,useTransform,type MotionValue} from 'motion/react';
import './recordStack.css';

const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));
const cardStep=.67;
const spring={type:'spring' as const,stiffness:240,damping:30,mass:1,restDelta:.0015,restSpeed:.016};

function Layer({id,index,activeIndex,gallery,position,fold,label,activate,children}:{
  id:string;index:number;activeIndex:number;gallery:boolean;position:MotionValue<number>;fold:MotionValue<number>;
  label:string;activate:()=>void;children:ReactNode;
}){
  const reduced=useReducedMotion(),front=index===activeIndex,adjacent=Math.abs(index-activeIndex)===1;
  const x=useTransform(()=>clamp(index-position.get(),-2,2)*cardStep*100*fold.get()+'%');
  // Coverflow, restrained: the look in the middle faces you; its neighbours turn in perspective and step
  // back, so you read the one you are on and still see what is next on either side.
  const rotateY=useTransform(()=>clamp(index-position.get(),-1,1)*-26*fold.get());
  const scale=useTransform(()=>1-.17*Math.min(1.6,Math.abs(index-position.get()))*fold.get());
  const opacity=useTransform(()=>{
    const depth=Math.abs(index-position.get());
    const peek=clamp(1.92-depth,0,1);
    return 1-fold.get()*(1-peek);
  });
  const zIndex=useTransform(()=>Math.round(1000-80*Math.min(10,Math.abs(index-position.get()))*fold.get()));
  return <motion.article className="record-slot" data-record-id={id}
    layout={!reduced} layoutId={reduced?undefined:'saved-card-'+id}
    transition={reduced?{duration:0}:spring} style={{zIndex}}>
    <motion.button className={gallery?'record-card collection-look':'record-card record-layer'}
      type="button" aria-label={label+(gallery?' 스택에서 보기':front?' 상세 보기':' 가운데로 이동')}
      aria-haspopup={!gallery&&front?'dialog':undefined} aria-current={front?'true':undefined}
      aria-keyshortcuts={!gallery&&front?'ArrowLeft ArrowRight Home End':undefined}
      aria-hidden={!gallery&&!front&&!adjacent||undefined} tabIndex={gallery||front?0:-1} onClick={activate}
      style={{x,rotateY,scale,opacity,transformPerspective:900,pointerEvents:gallery||adjacent||front?'auto':'none'}}>
      {children}
    </motion.button>
  </motion.article>;
}

type Drag={pointer:number;start:number;startX:number;startY:number;lastX:number;time:number;velocity:number;travel:number;moving:boolean};

export function RecordStack<T extends {id:string}>({rows,index,gallery,title,choose,open,render}:{
  rows:T[];index:number;gallery:boolean;title:(row:T)=>string;choose:(i:number)=>void;open:(i:number)=>void;render:(row:T)=>ReactNode;
}){
  const position=useMotionValue(index),fold=useMotionValue(gallery?0:1),reduced=useReducedMotion();
  const drag=useRef<Drag|null>(null),suppressClick=useRef(false),target=useRef(index);
  const previous=useRef({id:rows[index].id,index,gallery});
  const container=useRef<HTMLDivElement>(null);
  const snap=useCallback((next:number,velocity=0)=>{
    position.stop();
    target.current=next;
    if(reduced)position.jump(next);
    else animate(position,next,{...spring,velocity:clamp(velocity,-5,5)});
  },[position,reduced]);
  const activeId=rows[index].id;
  useLayoutEffect(()=>{
    const old=previous.current;
    if(gallery||old.gallery||old.id===activeId&&old.index!==index){
      target.current=index;
      position.jump(index);
    }else if(target.current!==index)snap(index);
    previous.current={id:activeId,index,gallery};
  },[index,activeId,gallery,position,snap]);
  useLayoutEffect(()=>{
    if(reduced){fold.jump(gallery?0:1);return;}
    const animation=animate(fold,gallery?0:1,spring);
    return ()=>animation.stop();
  },[fold,gallery,reduced]);
  useEffect(()=>()=>position.stop(),[position]);

  // One change per trackpad gesture, including its momentum tail.
  const wheel=useRef({time:-Infinity,delta:0,committed:false});
  function scrollDeck(e:React.WheelEvent<HTMLDivElement>){
    if(gallery||rows.length<2||drag.current||e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
    const w=wheel.current;
    if(e.timeStamp-w.time>160){w.delta=0;w.committed=false;}
    w.time=e.timeStamp;
    if(w.committed)return;
    w.delta+=e.deltaX*(e.deltaMode===1?16:e.deltaMode===2?e.currentTarget.clientWidth:1);
    if(Math.abs(w.delta)<32)return;
    w.committed=true;
    const next=clamp(index+Math.sign(w.delta),0,rows.length-1);
    if(next!==index)choose(next);
  }
  function down(e:PointerEvent<HTMLDivElement>){
    if(!e.isPrimary||e.button!==0)return;
    suppressClick.current=false;
    if(gallery||rows.length<2)return;
    const start=position.get();
    if(e.target instanceof Element)e.target.setPointerCapture(e.pointerId);
    position.stop();
    drag.current={pointer:e.pointerId,start,startX:e.clientX,startY:e.clientY,lastX:e.clientX,time:e.timeStamp,
      velocity:0,travel:Math.max(1,e.currentTarget.querySelector('.record-slot')?.clientWidth??e.currentTarget.clientWidth)*cardStep,moving:false};
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    const dx=e.clientX-d.startX;
    if(!d.moving){
      if(Math.abs(dx)<4||Math.abs(dx)<Math.abs(e.clientY-d.startY))return;
      d.moving=true;suppressClick.current=true;e.currentTarget.setPointerCapture(e.pointerId);
    }
    const dt=e.timeStamp-d.time;
    if(dt>0){
      const instant=(d.lastX-e.clientX)*1000/(dt*d.travel);
      d.velocity=.3*d.velocity+.7*instant;
    }
    d.lastX=e.clientX;d.time=e.timeStamp;
    const raw=d.start-dx/d.travel,inside=clamp(raw,0,rows.length-1);
    position.set(inside+clamp((raw-inside)*.22,-.18,.18));
  }
  function finish(e:PointerEvent<HTMLDivElement>,cancelled=false){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    drag.current=null;
    const velocity=e.timeStamp-d.time>100?0:clamp(d.velocity,-5,5);
    let next=index;
    if(d.moving&&!cancelled){
      const offset=(d.startX-e.clientX)/d.travel;
      const projected=Math.abs(offset)>=.16?offset:offset+velocity*.11;
      if(Math.abs(projected)>=.16)next=clamp(index+Math.sign(projected),0,rows.length-1);
    }
    snap(next,d.moving&&!cancelled?velocity:0);
    if(next!==index)choose(next);
  }
  function keyboard(next:number){
    if(next===index||next<0||next>=rows.length)return;
    choose(next);
    container.current?.querySelectorAll<HTMLButtonElement>('.record-card')[next]?.focus({preventScroll:true});
  }
  return <section className={gallery?'record-gallery':'record-stack'} aria-label={gallery?'저장 코디 갤러리':'저장 코디 스택'}
    onKeyDown={e=>{
      if(gallery)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();keyboard(index+(e.key==='ArrowRight'?1:-1));
      }else if(e.key==='Home'||e.key==='End'){
        e.preventDefault();keyboard(e.key==='Home'?0:rows.length-1);
      }
    }}>
    <div ref={container} className={gallery?'saved-gallery':'record-deck'}
      onWheel={scrollDeck} onDragStart={e=>e.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e)}
      onPointerCancel={e=>finish(e,true)} onPointerLeave={e=>{if(!drag.current?.moving)finish(e,true);}}
      onLostPointerCapture={e=>{if(e.target===e.currentTarget)finish(e,true);}}
      onClickCapture={e=>{if(e.detail&&suppressClick.current){e.stopPropagation();suppressClick.current=false;}}}>
      {rows.map((row,i)=><Layer key={row.id} id={row.id} index={i} activeIndex={index} gallery={gallery}
        position={position} fold={fold} label={title(row)}
        activate={()=>{if(gallery||index===i)open(i);else choose(i);}}>{render(row)}</Layer>)}
    </div>
    {!gallery&&rows.length>1&&<div className="record-position" role="status">
      {/* Page dots while they fit; a long collection keeps the count. */}
      {rows.length<=9
        ?<span aria-hidden="true" className="record-dots">{rows.map((row,i)=><i key={row.id} data-current={i===index||undefined}/>)}</span>
        :<><span aria-hidden="true" className="record-progress"><i style={{width:100/rows.length+'%',transform:'translateX('+index*100+'%)'}}/></span>
          <span aria-hidden="true">{index+1} / {rows.length}</span></>}
      <span className="visually-hidden">{title(rows[index])}, 전체 {rows.length}개 중 {index+1}번째</span>
    </div>}
  </section>;
}
