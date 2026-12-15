import {daylight} from './daylight';
import {useEffect,useRef} from 'react';
import './daylightFloor.css';

// Generate one seamless matte surface tile, independent of the user's photos.
function texture(node:HTMLDivElement){
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const ctx=tile.getContext('2d');
  if(!ctx)return;
  const pixels=ctx.createImageData(256,256);
  let seed=137;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain=(seed>>>24)/255;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=60;
    pixels.data[i+3]=Math.round(8*grain*grain);
  }
  ctx.putImageData(pixels,0,0);
  node.style.backgroundImage='url('+tile.toDataURL()+')';
}

export function DaylightFloor(){
  const surface=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=surface.current;
    const root=canvas?.parentElement;
    if(!canvas||!root)return;
    let active=true;
    let release:(()=>void)|undefined;
    import('./renderStudio').then(({renderStudio})=>{
      if(active)release=renderStudio(canvas,root);
    }).catch(error=>console.warn('Cloth unavailable',error));
    return ()=>{active=false;release?.()};
  },[]);
  const floor=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=floor.current;
    if(!node?.parentElement)return;
    texture(node);
    const style=node.parentElement.style;
    let timer:number;
    function update(){
      clearTimeout(timer);
      if(document.hidden)return;
      const now=new Date();
      const hour=now.getHours()+now.getMinutes()/60;
      if(surface.current)surface.current.dataset.hour=String(hour);
      const {sun,side,heat}=daylight(hour);
      style.setProperty('--light-x',50+side*54+'%');
      style.setProperty('--sun-level',String(sun));
      style.setProperty('--cast-x',-side*7+'px');
      style.setProperty('--sun-heat',String(heat));
      timer=window.setTimeout(update,60000-Date.now()%60000);
    }
    update();
    document.addEventListener('visibilitychange',update);
    window.addEventListener('pageshow',update);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',update);
      window.removeEventListener('pageshow',update);
      for(const key of ['--light-x','--sun-level','--cast-x','--sun-heat'])style.removeProperty(key);
    };
  },[]);
  return <>
    <div ref={floor} className="daylight-floor" aria-hidden="true"/>
    <canvas className="cloth-plane" ref={surface} aria-hidden="true"/>
  </>;
}
