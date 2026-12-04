import {useId,useLayoutEffect,useRef,type RefObject} from 'react';
import {bindPlayer,duration,frame,gestureStart} from './brand/motion';

type Moment='greeting'|'typing'|'thinking'|'outfit'|'idle';

export function LivingSignature({moment,small=false,greeted}:{moment:Moment;small?:boolean;greeted?:RefObject<boolean>}){
  const host=useRef<HTMLSpanElement>(null);
  const bind=useRef<ReturnType<typeof bindPlayer>|null>(null);
  const id=useId();

  useLayoutEffect(()=>{
    const el=host.current!;
    el.innerHTML=frame(duration,id);
    const svg=el.querySelector('svg')!;
    svg.setAttribute('viewBox','84 65 152 94');
    bind.current=bindPlayer(svg);
    return ()=>{bind.current=null;};
  },[id]);
  useLayoutEffect(()=>{
    const el=host.current!,paint=bind.current!;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let raf=0,played=false,visible=false;
    function update(){
      cancelAnimationFrame(raf);
      const active=visible&&!document.hidden&&!motion.matches;
      el.dataset.active=String(active);
      el.dataset.settled='true';
      paint(duration);
      if(!active||played||(moment==='greeting'&&greeted?.current)||(moment!=='greeting'&&moment!=='outfit'))return;
      played=true;
      if(moment==='greeting'&&greeted)greeted.current=true;
      el.dataset.settled='false';
      const started=performance.now();
      function tick(now:number){
        const time=Math.min(duration,gestureStart+now-started);
        paint(time);
        if(time<duration)raf=requestAnimationFrame(tick);
        else el.dataset.settled='true';
      }
      raf=requestAnimationFrame(tick);
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
    observer.observe(el);
    motion.addEventListener('change',update);
    document.addEventListener('visibilitychange',update);
    return ()=>{observer.disconnect();cancelAnimationFrame(raf);motion.removeEventListener('change',update);document.removeEventListener('visibilitychange',update);};
  },[moment,greeted]);
  return <span ref={host} aria-hidden="true" className="living-signature" data-moment={moment} data-small={small||undefined}/>;
}
