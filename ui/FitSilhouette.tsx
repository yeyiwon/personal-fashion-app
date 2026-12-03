import {motion,useReducedMotion} from 'motion/react';
import {softTransition} from './livingMaterial';

// Flat garment patterns illustrate ease, without guessing body measurements.
export function FitSilhouette({fit}:{fit?:string}) {
  const ease=fit==='슬림'?0:fit==='오버핏'?9:4;
  const side=23-ease, hem=24-ease;
  const outline=`M39 12 Q46 21 53 12 L${68+ease} 19 L${77+ease} 37 L${65+ease} 43 L${92-side} 36 L${92-hem} 73 Q46 77 ${hem} 73 L${side} 36 L${27-ease} 43 L${15-ease} 37 L${24-ease} 19 Z`;
  const reduced=useReducedMotion();
  return <svg className="fit-pattern" viewBox="0 0 92 88" aria-hidden="true">
    <motion.path initial={false} animate={{d:outline}} transition={reduced?{duration:0}:softTransition} fill="#e2eae2" stroke="#55736c" strokeWidth="1.3" strokeLinejoin="round"/>
    <path d="M38 13 Q46 25 54 13 M46 24 V68" fill="none" stroke="#81978f" strokeDasharray="2 3" strokeWidth="1"/>
    <motion.path initial={false} animate={{d:`M${hem+2} 69 Q46 72 ${90-hem} 69`}} transition={{duration:reduced?0:.35}} fill="none" stroke="#81978f" strokeDasharray="2 2"/>
  </svg>;
}
