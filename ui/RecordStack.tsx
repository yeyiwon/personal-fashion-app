import {useEffect,useRef,type ReactNode} from 'react';
import {animate,motion,useMotionValue,useReducedMotion,useTransform,type MotionValue} from 'motion/react';
import {PiCaretUp,PiCaretDown} from 'react-icons/pi';
import {IconButton} from './controls';
import './recordStack.css';

function Layer({index,front,position,children,open}:{index:number;front:boolean;position:MotionValue<number>;children:ReactNode;open:()=>void}){
  const delta=useTransform(position,n=>index-n);
  const y=useTransform(delta,d=>d<0?Math.max(-280,d*245):-Math.min(d,2)*16);
  const scale=useTransform(delta,d=>1-Math.min(Math.abs(d),2)*.065);
  const opacity=useTransform(delta,d=>d<0?Math.max(0,1+d):Math.max(0,1-d*.29));
  const zIndex=useTransform(delta,d=>100-Math.floor(Math.max(0,d)*10));
  return <motion.button type="button" tabIndex={front?0:-1} aria-hidden={!front} className="record-layer"
    style={{y,scale,opacity,zIndex,pointerEvents:front?'auto':'none'}} onClick={open}>{children}</motion.button>;
}

export function RecordStack<T extends {id:string}>({rows,index,choose,open,render}:{rows:T[];index:number;choose:(index:number)=>void;open:()=>void;render:(row:T)=>ReactNode}){
  const position=useMotionValue(index),reduced=useReducedMotion(),suppress=useRef(false);
  useEffect(()=>{
    if(reduced){position.set(index);return;}
    const animation=animate(position,index,{type:'spring',stiffness:310,damping:30});
    return ()=>animation.stop();
  },[index,position,reduced]);
  const bound=(n:number)=>Math.max(0,Math.min(rows.length-1,n));
  return <section className="record-stack" aria-label="저장 코디 스택" onKeyDown={e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();choose(bound(index+(e.key==='ArrowDown'?1:-1)));}
  }}>
    <motion.div className="record-deck" style={{touchAction:rows.length>1?'pan-x':'auto'}}
      onPointerDown={()=>{suppress.current=false;}} onPanStart={()=>{position.stop();}}
      onPan={(_,info)=>{if(rows.length>1&&Math.abs(info.offset.y)>6){suppress.current=true;position.set(bound(index-info.offset.y/220));}}}
      onPanEnd={(_,info)=>{
        const projection=info.offset.y+info.velocity.y*.12;
        const target=bound(index+(Math.abs(projection)>40?(projection<0?1:-1):0));
        if(target!==index)choose(target);
        else if(reduced)position.set(index);
        else animate(position,index,{type:'spring',stiffness:310,damping:30});
      }}>
      {rows.slice(Math.max(0,index-1),index+3).map((row,i)=><Layer key={row.id} index={Math.max(0,index-1)+i} front={row.id===rows[index].id} position={position}
        open={()=>{if(!suppress.current)open();}}>{render(row)}</Layer>)}
    </motion.div>
    {rows.length>1&&<nav aria-label="코디 넘기기"><IconButton aria-label="이전 코디" disabled={!index} onClick={()=>choose(index-1)}><PiCaretUp/></IconButton>
      <small aria-live="polite">{index+1} / {rows.length}</small><IconButton aria-label="다음 코디" disabled={index===rows.length-1} onClick={()=>choose(index+1)}><PiCaretDown/></IconButton></nav>}
  </section>;
}
