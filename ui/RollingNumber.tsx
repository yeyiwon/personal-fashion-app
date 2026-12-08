// A number whose digits roll in the direction of change (count bumps in bars and badges).
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {useRef} from 'react';
export default function RollingNumber({value,suffix}:{value:number;suffix?:string}){
  const prev=useRef(value);const dir=value>=prev.current?1:-1;prev.current=value;
  const reduced=useReducedMotion();
  const digits=String(value).split('');
  return <span className="rolling-number" aria-label={value+(suffix??'')}>
    {digits.map((d,i)=><span key={digits.length-i} className="rolling-digit" aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span key={d} custom={dir} initial={reduced?false:{y:dir*14,opacity:0}} animate={{y:0,opacity:1}} exit={reduced?{opacity:0}:{y:-dir*14,opacity:0}}
          transition={{type:'spring',stiffness:520,damping:40}}>{d}</motion.span></AnimatePresence></span>)}
    {suffix&&<span aria-hidden="true">{suffix}</span>}
  </span>;
}
