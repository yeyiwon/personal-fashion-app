// A control whose segments split and merge as one liquid form (core/shape: SDF + smooth-min + marching squares).
// The form is an SVG path redrawn per frame; the buttons are ordinary DOM elements placed on the SAME spring
// values, so what you see, what you can tap and what screen readers get never disagree. Targets can change at
// any moment (springs keep velocity); with reduced motion the form jumps to its target.
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {useReducedMotion} from 'motion/react';
import {unionField,type RoundRect} from '../core/shape/sdf';
import {marchingSquares,toPath} from '../core/shape/contour';
import {createMorph,retarget,settle,snapshot,step,type MorphState} from '../core/shape/morph';
import type {SpringConfig} from '../core/interaction/physics';

type Layer='light'|'lens'|'ink'|'ghost'; // ghost: placed and animated like the rest, but not part of the drawn form
export interface Segment { key:string; layer:Layer; x:number; w:number; weight?:number; content:ReactNode;
  as?:'button'|'div'; onClick?:()=>void; label?:string; disabled?:boolean; emergeFrom?:string; delay?:number }
const H=56,PAD=8;
export default function MorphBar({segments,className,label,k=14,spring,onPaint}:{segments:(w:number)=>Segment[];className?:string;label:string;k?:number;spring?:SpringConfig;
  /** receives the light layer's outline each frame (e.g. to clip a backdrop-filtered glass to the same shape) */ onPaint?:(lightPath:string)=>void}){
  const root=useRef<HTMLDivElement>(null),light=useRef<SVGPathElement>(null),lens=useRef<SVGPathElement>(null),ink=useRef<SVGPathElement>(null);
  const els=useRef(new Map<string,HTMLElement>()),morph=useRef<MorphState|null>(null),raf=useRef(0);
  const reduced=useReducedMotion();
  const [width,setWidth]=useState(0);
  useLayoutEffect(()=>{const el=root.current;if(!el)return;const ro=new ResizeObserver(()=>setWidth(el.clientWidth));ro.observe(el);setWidth(el.clientWidth);return()=>ro.disconnect();},[]);
  const segs=width?segments(width):[];
  const shapeOf=(s:Segment):RoundRect=>({cx:s.x+s.w/2,cy:PAD+H/2,hx:s.w/2,hy:H/2,r:H/2,weight:s.weight??1});
  const layers=useRef(new Map<string,Layer>());
  for(const s of segs)layers.current.set(s.key,s.layer);
  // one frame: contour each layer from the current spring values, move the DOM segments to the same values
  const paint=()=>{
    const m=morph.current;if(!m||!width)return;
    const cur=snapshot(m),byLayer={light:[] as RoundRect[],lens:[] as RoundRect[],ink:[] as RoundRect[],ghost:[] as RoundRect[]};
    for(const [key,s] of Object.entries(cur)){byLayer[layers.current.get(key)??'light'].push(s);
      const el=els.current.get(key);if(el){const w=Math.max(0,s.hx*2*(s.weight??1));el.style.transform=`translateX(${s.cx-w/2}px)`;el.style.width=w+'px';el.style.opacity=String(Math.max(0,Math.min(1,((s.weight??1)-.35)/.65)));}}
    const draw=(path:SVGPathElement|null,shapes:RoundRect[])=>{const d=shapes.length?toPath(marchingSquares(unionField(shapes,k),-32,0,width+32,H+PAD*2,2.5)):'';path?.setAttribute('d',d);return d;};
    const ld=draw(light.current,byLayer.light);draw(lens.current,byLayer.lens);draw(ink.current,byLayer.ink);onPaint?.(ld);
  };
  const targets=Object.fromEntries(segs.map(s=>[s.key,shapeOf(s)]));
  const sig=JSON.stringify(targets)+segs.map(s=>s.layer).join(); // a layer change (light → ink) must repaint too
  useLayoutEffect(()=>{
    if(!width)return;
    if(!morph.current){morph.current=createMorph(targets);paint();return;}
    const from=(key:string)=>{const s=segs.find(x=>x.key===key);const src=s?.emergeFrom&&morph.current!.cur[s.emergeFrom];return src?{...src,weight:0}:undefined;};
    // Staggered birth: a new segment with a delay is held at its source (weight 0) and released a moment later,
    // so a row of tools pops out one after another instead of all at once.
    const fresh=segs.filter(s=>s.delay&&!morph.current!.cur[s.key]);
    const held={...targets};for(const s of fresh){const src=from(s.key);if(src)held[s.key]={...src,weight:0};}
    retarget(morph.current,held,from);
    for(const key of Object.keys(morph.current.target))if(!(key in targets))morph.current.target[key]={...morph.current.target[key]!,weight:0};
    if(reduced){retarget(morph.current,targets);settle(morph.current);paint();return;}
    cancelAnimationFrame(raf.current);let last=performance.now();
    const tick=(t:number)=>{const dt=Math.min(1/30,(t-last)/1000);last=t;const moving=step(morph.current!,dt,spring);paint();if(moving)raf.current=requestAnimationFrame(tick);};
    const run=()=>{cancelAnimationFrame(raf.current);last=performance.now();raf.current=requestAnimationFrame(tick);};
    run();
    const timers=fresh.map(s=>window.setTimeout(()=>{if(!morph.current)return;const t=targets[s.key]!;if(morph.current.target[s.key])morph.current.target[s.key]={cx:t.cx,cy:t.cy,hx:t.hx,hy:t.hy,r:t.r,weight:t.weight??1};run();},s.delay));
    return()=>timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[sig,width,reduced]);
  useEffect(()=>()=>cancelAnimationFrame(raf.current),[]);
  return <div ref={root} className={'morph-bar '+(className??'')} role="toolbar" aria-label={label}>
    <svg className="morph-form" aria-hidden="true" width="100%" height={H+PAD*2} viewBox={`0 0 ${width||1} ${H+PAD*2}`} preserveAspectRatio="none">
      <path ref={light} className="morph-light"/><path ref={lens} className="morph-lens"/><path ref={ink} className="morph-ink"/>
    </svg>
    {segs.map(s=>{const ref=(el:HTMLElement|null)=>{if(el)els.current.set(s.key,el);else els.current.delete(s.key);};
      const style={top:PAD,height:H};
      return s.as==='button'
        ?<button key={s.key} ref={ref} type="button" className="morph-seg" data-seg={s.key} data-layer={s.layer} style={style} onClick={s.onClick} aria-label={s.label} disabled={s.disabled||(s.weight??1)<.5}>{s.content}</button>
        :<div key={s.key} ref={ref} className="morph-seg" data-seg={s.key} data-layer={s.layer} style={style}>{s.content}</div>;})}
  </div>;
}
