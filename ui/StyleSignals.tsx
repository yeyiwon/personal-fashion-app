// MY · taste drawn from records only: the palette ribbon is the share of each colour across worn looks,
// the rhythm is wear records per week for the last 12 weeks. Nothing is drawn without records.
import {motion,useReducedMotion} from 'motion/react';
import {dateAtNoon,localDate,shiftDate} from '../lookEngine';
export function PaletteRibbon({colors}:{colors:{name:string;hex:string;count:number}[]}){
  const reduced=useReducedMotion();const top=colors.slice(0,6);const total=top.reduce((s,c)=>s+c.count,0);
  if(total<2)return null;
  return <figure className="palette-ribbon" aria-label={'착장 색 비율: '+top.map(c=>`${c.name} ${Math.round(c.count/total*100)}%`).join(', ')}>
    <div className="ribbon-bar" aria-hidden="true">{top.map((c,i)=><motion.span key={c.name} style={{backgroundColor:c.hex}} title={c.name}
      initial={reduced?false:{flexGrow:0.001,opacity:0}} animate={{flexGrow:c.count,opacity:1}} transition={{type:'spring',stiffness:300,damping:32,delay:reduced?0:.06*i}}/>)}</div>
    <figcaption>{top.slice(0,3).map(c=><span key={c.name}><i style={{backgroundColor:c.hex}}/>{c.name} {Math.round(c.count/total*100)}%</span>)}</figcaption>
  </figure>;
}
export function WearRhythm({dates}:{dates:string[]}){
  const reduced=useReducedMotion();const today=localDate();
  const start=shiftDate(today,-(dateAtNoon(today).getDay())-7*11);
  const weeks=Array.from({length:12},(_,i)=>{const from=shiftDate(start,7*i),to=shiftDate(from,6);return {from,n:new Set(dates.filter(d=>d>=from&&d<=to)).size};});
  const max=Math.max(1,...weeks.map(w=>w.n));const total=weeks.reduce((s,w)=>s+w.n,0);
  if(!total)return null;
  return <figure className="wear-rhythm" aria-label={`최근 12주 착장 기록 ${total}일`}>
    <div className="rhythm-bars" aria-hidden="true">{weeks.map((w,i)=><motion.span key={w.from} data-now={i===11||undefined}
      initial={reduced?false:{scaleY:0}} animate={{scaleY:Math.max(.06,w.n/max)}} transition={{type:'spring',stiffness:380,damping:30,delay:reduced?0:.025*i}}/>)}</div>
    <figcaption><span>12주 전</span><span>최근 12주 {total}일 기록</span><span>이번 주</span></figcaption>
  </figure>;
}
