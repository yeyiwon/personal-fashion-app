import {useEffect,useRef,useState} from 'react';
import type {Direction,Tuning} from './material';

export function Atmosphere({direction,tuning,paused}:{direction:Direction;tuning:Tuning;paused:boolean}){
  const ref=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const [visible,setVisible]=useState(!document.hidden);
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const node=ref.current!, media=matchMedia('(prefers-reduced-motion: reduce)');
    let inView=true;
    const sync=()=>{setVisible(inView&&!document.hidden);setReduced(media.matches);};
    const observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync();});observer.observe(node);
    document.addEventListener('visibilitychange',sync);media.addEventListener('change',sync);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',sync);media.removeEventListener('change',sync);};
  },[]);
  const animate=visible&&!paused&&!reduced&&tuning.values.speed>0;
  useEffect(()=>{
    const el=canvas.current;if(!el||tuning.renderer!=='Canvas'||!visible)return;
    const ctx=el.getContext('2d');if(!ctx)return;
    const v=tuning.values;
    const rgb=tuning.material==='Ocean'?'96,161,161':tuning.material==='Pearl'?'186,161,148':'151,162,150';
    let tick=0,elapsed=0,previous=performance.now();
    const paint=()=>{
      const w=el.width,h=el.height;
      const time=elapsed/(65000-v.speed*520)*Math.PI*2;
      ctx.clearRect(0,0,w,h);
      const wash=(x:number,y:number,r:number,color:string,alpha:number)=>{
        const glow=ctx.createRadialGradient(x*w,y*h,0,x*w,y*h,r);
        glow.addColorStop(0,'rgba('+color+','+alpha+')');glow.addColorStop(1,'rgba('+color+',0)');
        ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      };
      const shift=Math.sin(time)*.07*v.depth/100;
      const reach=Math.max(w,h)*(.45+v.diffusion*.006);
      wash((direction==='C'?.7:.18)+shift,.16,reach,rgb,v.ambient*.009);
      wash(.78-shift,.8,reach*.8,'214,193,169',v.ambient*.006);
      wash(direction==='A'?.42:.69,.48+shift,reach*.74,'255,255,250',.55+v.reflection*.003);
    };
    const resize=()=>{el.width=Math.ceil(el.clientWidth*.35);el.height=Math.ceil(el.clientHeight*.35);paint();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    const step=()=>{const now=performance.now();elapsed+=now-previous;previous=now;paint();tick=window.setTimeout(step,1000/18);};
    if(animate)tick=window.setTimeout(step,1000/18);
    return ()=>{observer.disconnect();clearTimeout(tick);};
  },[direction,tuning,animate,visible]);
  return <div className="atmosphere" data-run={animate} data-renderer={tuning.renderer} ref={ref} aria-hidden="true">
    {tuning.renderer==='Canvas'?<canvas ref={canvas}/>:<><i className="ambient-light"/><i className="ambient-bounce"/></>}
  </div>;
}
