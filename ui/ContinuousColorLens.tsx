import {useLayoutEffect,useRef,type CSSProperties} from 'react';
import {livingMaterial} from './livingMaterial';
import './continuousLens.css';

export type LensColor={id?:string;name:string;hex:string;count?:number};

export function ContinuousColorLens({colors,selected,choose,label,total,marked,compact=false,showNames=false}:{
  colors:LensColor[];selected:string;choose:(name:string)=>void;label:string;total?:number;marked?:readonly string[];compact?:boolean;showNames?:boolean;
}){
  const strip=useRef<HTMLDivElement>(null);
  const focused=useRef<HTMLButtonElement>(null);
  function keepVisible(){
    const el=focused.current,track=strip.current;
    if(!el||!track)return;
    const bounds=track.getBoundingClientRect(),tile=el.getBoundingClientRect();
    const distance=tile.right>bounds.right?tile.right-bounds.right:tile.left<bounds.left?tile.left-bounds.left:0;
    if(Math.abs(distance)>1)track.scrollBy({left:distance,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  useLayoutEffect(keepVisible,[selected,colors.length]);
  return <div ref={strip} className="continuous-lens" role="group" aria-label={label} data-compact={compact||undefined}
    style={{'--lens-duration':livingMaterial.colorTravel+'ms'} as CSSProperties}>
    {colors.map((c,i)=>{
      const key=c.id??c.name;
      const active=selected===key;
      const pct=total&&c.count!==undefined?Math.round(c.count*100/total):undefined;
      return <button type="button" key={key} aria-label={[c.name,pct===undefined?'':pct+'%',c.count===undefined?'':c.count+'벌'].filter(Boolean).join(' ')}
        data-focused={active||undefined} aria-pressed={marked?marked.includes(key):active} ref={active?focused:undefined} onClick={()=>choose(key)}
        onTransitionEnd={e=>{if(active&&e.target===e.currentTarget&&e.propertyName==='flex-basis')keepVisible();}} title={c.name}
        style={{'--lens-color':c.hex,'--lens-step':[4,17,8,24,12][i%5]+'px'} as CSSProperties}>
        <span aria-hidden="true" className="pearl-color"/>
        {(marked||showNames)&&<span className="lens-name">{marked?.includes(key)?'✓ ':''}{c.name}</span>}
        {active&&pct!==undefined&&<span className="lens-share">{pct}%</span>}
      </button>;
    })}
  </div>;
}
