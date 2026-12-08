import {useId} from 'react';

// CORE candidate (Data Visualization): a measured ratio as a ring. No product data, no copy, no colours:
// the caller passes a ratio it can stand behind and styles the three circles (track / glow / arc) through
// its own class, so each product keeps its own art direction. The glow covers only the last part of the arc,
// where the reading is, never the whole ring.
export function RingGauge({ratio,className,radius=46,glowShare=.14}:{ratio:number;className?:string;radius?:number;glowShare?:number}){
  const id='ring'+useId().replace(/[^a-zA-Z0-9_-]/g,''),r=radius,size=2*r+28,mid=size/2,c=2*Math.PI*r,v=Number.isFinite(ratio)?Math.max(0,Math.min(1,ratio)):0;
  const glow=Math.min(c*v,c*glowShare);
  return <svg className={className} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" data-ring-gauge="">
    <defs><filter id={id} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    <circle cx={mid} cy={mid} r={r} className="ring-track"/>
    {v>0&&<circle cx={mid} cy={mid} r={r} className="ring-glow" strokeDasharray={`${glow} ${c}`} strokeDashoffset={-Math.max(0,c*v-glow)} filter={`url(#${id})`}/>}
    {v>0&&<circle cx={mid} cy={mid} r={r} className="ring-arc" strokeDasharray={`${c*v} ${c}`}/>}
  </svg>;
}
