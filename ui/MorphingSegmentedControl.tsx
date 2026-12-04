import {dockLensSpring,lensSpring,useSystemReducedMotion} from './livingMaterial';
import {Tab,TabList} from '@headlessui/react';
import {useLayoutEffect,useRef,type ReactNode} from 'react';
import {animate,motion,useMotionValue} from 'motion/react';

export type Segment = {value:string;label:ReactNode};
// A single interpolant retargets the moving lens from its current geometry.
export function MorphingSelection({value,scrollable=false,dock=false}:{value:string;scrollable?:boolean;dock?:boolean}){
  const marker=useRef<HTMLElement>(null),last=useRef<string|null>(null);
  const reduced=useSystemReducedMotion(),x=useMotionValue(0),y=useMotionValue(0),width=useMotionValue(0),height=useMotionValue(0);
  useLayoutEffect(()=>{
    const el=marker.current,host=el?.parentElement;
    const target=Array.from(host?.children??[]).find(c=>c.getAttribute('data-segment')===value) as HTMLElement|undefined;
    if(!el||!host||!target){if(el)el.hidden=true;last.current=null;return;}
    const moving=last.current!==null&&last.current!==value&&!reduced;
    last.current=value;el.hidden=false;
    const from={x:x.get(),y:y.get(),w:width.get(),h:height.get()};
    const rect=()=>({x:target.offsetLeft,y:target.offsetTop+1,w:target.offsetWidth,h:Math.max(0,target.offsetHeight-2)});
    let to=rect(),progress=moving?0:1;
    const draw=(t:number)=>{
      progress=t;const w=from.w+(to.w-from.w)*t;
      const pulse=Math.sin(Math.PI*Math.min(1,Math.max(0,t)));
      const extension=w*(dock ? .047 : .025)*pulse,direction=Math.sign(to.x-from.x);
      const compression=dock ? 2.4*pulse : 0;
      x.set(from.x+(to.x-from.x)*t-(direction<0?extension:0));y.set(from.y+(to.y-from.y)*t+compression/2);
      width.set(w+extension);height.set(from.h+(to.h-from.h)*t-compression);
    };
    draw(progress);
    const transition=moving?animate(0,1,{...(dock?dockLensSpring:lensSpring),onUpdate:draw}):null;
    const observer=new ResizeObserver(()=>{to=rect();draw(progress);});observer.observe(target);observer.observe(host);
    if(scrollable){const left=to.x-4,right=to.x+to.w+4;if(left<host.scrollLeft||right>host.scrollLeft+host.clientWidth)
      host.scrollTo({left:left<host.scrollLeft?left:right-host.clientWidth,behavior:reduced?'instant':'smooth'});}
    return ()=>{observer.disconnect();transition?.stop();};
  },[value,scrollable,dock,reduced,x,y,width,height]);
  return <motion.i ref={marker} aria-hidden="true" className="organic-selection" style={{x,y,width,height}}/>;
}

type Props={options:readonly Segment[];label:string;scrollable?:boolean;wrap?:boolean;className?:string} & (
  {value:string;change:(v:string)=>void;tabs?:boolean;multiple?:false} |
  {value:readonly string[];change:(v:string)=>void;multiple:true;tabs?:false}
);
export function MorphingSegmentedControl(props:Props){
  const {options,label,scrollable,wrap,className='',multiple,tabs,value,change}=props;
  const railClass='ui-segments morphing-control '+className;
  const items=options.map(opt=>{
    const selected=multiple?value.includes(opt.value):value===opt.value;
    const content=<>{multiple&&<i aria-hidden="true" className="multi-selection" data-selected={selected}/>}<span>{opt.label}</span></>;
    return tabs?<Tab key={opt.value} data-segment={opt.value}>{content}</Tab>:
      <button key={opt.value} type="button" data-ui="button" data-variant="custom" data-segment={opt.value} aria-pressed={selected} onClick={()=>change(opt.value)}>{content}</button>;
  });
  const marker=!multiple&&<MorphingSelection value={value} scrollable={scrollable}/>;
  return tabs?<TabList className={railClass} aria-label={label}>{marker}{items}</TabList>:
    <div className={railClass} data-wrap={wrap} data-scroll={scrollable||undefined} role="group" aria-label={label}>{marker}{items}</div>;
}
