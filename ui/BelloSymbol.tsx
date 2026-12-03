import {useEffect,useId,useRef,useState} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {livingMaterial} from './livingMaterial';

type Phase='idle'|'thinking'|'streaming'|'complete';
// The corresponding cubic segments let each curved tip move independently.
const still='M19 5 C21 5 20 12 23 15 C26 18 32 17 32 20 C32 23 25 22 22 25 C19 28 20 34 17 34 C14 34 15 27 12 24 C9 21 3 22 3 19 C3 16 10 17 13 14 C16 11 16 5 19 5 Z';
const breathe='M18 5 C20 5 20 12 24 15 C27 17 33 17 33 20 C33 23 25 23 22 26 C19 29 18 33 16 33 C14 33 15 27 11 24 C8 22 4 22 4 19 C4 17 9 17 12 14 C15 11 16 5 18 5 Z';
const flow='M22 3 C24 3 20 12 23 15 C25 18 32 20 31 23 C30 26 24 23 20 26 C17 29 15 35 13 34 C11 33 15 26 12 23 C9 20 2 17 4 15 C6 13 11 16 15 12 C18 9 20 3 22 3 Z';
const shimmer='M6.8 18.2 C12 18.1 16.1 14.6 18.3 8';
const movingShimmer='M7.2 16.1 C13.7 17 18.4 11.9 21.6 5.9';
export function BelloSymbol({phase='idle',progress=0,sculpted=false}:{phase?:Phase;progress?:number;sculpted?:boolean}){
  const uid=useId(),el=useRef<SVGSVGElement>(null);
  const reduced=useReducedMotion(),[visible,setVisible]=useState(true);
  const [beat,setBeat]=useState(false);
  useEffect(()=>{
    if(!el.current||phase!=='thinking'&&phase!=='streaming')return;
    let inside=true;
    const update=()=>setVisible(inside&&!document.hidden);
    const observer=new IntersectionObserver(([entry])=>{inside=entry.isIntersecting;update();});
    observer.observe(el.current);update();document.addEventListener('visibilitychange',update);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);};
  },[phase]);
  useEffect(()=>{if(phase==='streaming')setBeat(b=>!b);},[phase,progress]);
  const moving=!reduced&&visible;
  const thinking=moving&&phase==='thinking',speaking=moving&&phase==='streaming';
  const shape=thinking?[still,breathe,still]:speaking?(beat?flow:breathe):still;
  const recover=phase==='complete'&&moving;
  const timing=thinking?{duration:2,repeat:Infinity,ease:'easeInOut' as const}:{duration:reduced?0:.32,ease:'easeOut' as const};
  return <svg ref={el} data-phase={phase} className="bello-pearl" viewBox="0 0 40 40" width="26" height="26" aria-hidden="true">
    <defs>
      <linearGradient id={uid+'pearl'} x1=".18" y1="0" x2=".75" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#effdf8"/><stop offset=".21" stopColor="#bce9e4"/><stop offset=".48" stopColor="#95d2d3"/>
        <stop offset=".76" stopColor="#579da5"/><stop offset="1" stopColor="var(--season-deep)"/>
      </linearGradient>
      {sculpted && <radialGradient id={uid+'nacre'} cx=".28" cy=".15" r=".97">
        <stop stopColor="#f6fffb"/><stop offset=".26" stopColor="#d5efea"/>
        <stop offset=".57" stopColor="#a3cfd0"/><stop offset=".86" stopColor="#70a5af"/>
        <stop offset="1" stopColor="#95bfbd"/>
      </radialGradient>}
      {sculpted && <radialGradient id={uid+'sheen'} cx=".36" cy=".27" r=".64">
        <stop stopColor="#f6fffa" stopOpacity=".75"/><stop offset=".64" stopColor="#e0f6ef" stopOpacity=".08"/>
        <stop offset="1" stopColor="#b7dbdc" stopOpacity="0"/>
      </radialGradient>}
      <radialGradient id={uid+'halo'}><stop stopColor="var(--season-aqua)" stopOpacity=".33"/><stop offset="1" stopColor="var(--season-aqua)" stopOpacity="0"/></radialGradient>
    </defs>
    {!sculpted && <ellipse cx="18" cy="19" rx="18" ry="19" fill={'url(#'+uid+'halo)'}/>}
    <motion.g initial={recover?{scaleX:1.045,scaleY:.965}:false} animate={{scaleX:1,scaleY:1}} transition={{duration:reduced?0:.36}}>
      <motion.path data-pearl-surface="" initial={recover?{d:flow}:false} d={still} animate={{d:shape}} transition={timing} fill={'url(#'+uid+(sculpted?'nacre':'pearl')+')'}/>
      {sculpted ? <path className="pearl-sheen" d={still} fill={'url(#'+uid+'sheen)'}/> :
      <motion.path initial={recover?{d:movingShimmer}:false} d={shimmer} animate={{d:speaking&&beat?movingShimmer:shimmer,opacity:thinking?[.58,.9,.58]:.83}} transition={timing}
        fill="none" stroke="#e4fcf8" strokeOpacity={livingMaterial.light} strokeWidth="1.15" strokeLinecap="round"/>}
    </motion.g>
    <motion.path initial={false} animate={{x:speaking&&beat?1.3*livingMaterial.organic:0,y:thinking?[0,-1,0]:speaking&&beat?-1:0}}
      transition={timing} d="M32.7 2 Q33.6 6.1 37.5 7.1 Q33.6 8.3 32.4 12 Q31.6 8.3 27.8 7 Q31.6 5.9 32.7 2Z" fill={'url(#'+uid+(sculpted?'nacre':'pearl')+')'}/>
  </svg>;
}

export function ProfilePortrait({photo}:{photo:string}) {
  return photo ? <img className="profile-photo" src={photo} alt=""/> :
    <span className="profile-pearl" aria-hidden="true"><BelloSymbol sculpted/></span>;
}
