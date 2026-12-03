import {useEffect,useRef} from 'react';
import {useReducedMotion} from 'motion/react';
import {useHomeDesign} from '../design/runtime';
import type {Design} from '../design/tokens';
import {loadAtlas,mix,place,prepareStamp,rgb,type Material,type PaintPreset} from './pigment/material';

type Props={colors:string[];preset?:PaintPreset;variant?:number;strip?:boolean;material?:Material;settings?:Design};
export function PaintField({colors,strip=false,preset=strip?'home':'studio',variant=0,material,settings}:Props){
  const live=useHomeDesign(), d=settings??live, mode=material??d.pigmentMaterial??'creamy';
  const host=useRef<HTMLSpanElement>(null);
  const ref=useRef<HTMLCanvasElement>(null);
  const reduced=!!useReducedMotion();
  const palette=colors.slice(0,5).join(',');
  const activeColors=useRef(palette);
  activeColors.current=palette;
  const change=useRef<null|((colors:string)=>void)>(null);
  const {pigmentRelief,pigmentDiffusion,pigmentThickness,pigmentShape,pigmentOverlap,pigmentLight}=d;
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext('2d');
    const surface=host.current;
    if(!canvas||!ctx||!surface)return;
    let failed=false,disposed=false,visible=false,loading=false,frame=0,started=0,stamps:ReturnType<typeof prepareStamp>[]=[];
    let width=0,height=0,step:1|2=1;
    let paletteKey=activeColors.current;
    let target=paletteKey.split(',').filter(Boolean).map(rgb), display=target,from=target;
    const finish={pigmentRelief,pigmentDiffusion,pigmentThickness,pigmentShape,pigmentOverlap,pigmentLight};
    function draw(now:number){
      if(!canvas||!ctx||!visible||disposed||!width||!height)return;
      const elapsed=started?Math.min(1,(now-started)/420):1;
      const blend=elapsed*elapsed*(3-2*elapsed), wet=Math.sin(Math.PI*blend);
      display=target.map((color,i)=>mix(from[i]??color,color,blend));
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
      ctx.clearRect(0,0,width,height);
      display.forEach((color,i)=>{
        const pose=place(i,display.length,preset,pigmentOverlap,variant);
        const pigment=mix(color,display[(i+1)%display.length],wet*.105*(.4+pigmentDiffusion));
        const morph=(pigment[0]-pigment[2])*.035 + (pigment[1]-127)*.017;
        const stamp=stamps[i]?.(pigment,morph,wet);
        ctx.save();
        ctx.translate(pose.x*width,pose.y*height);
        ctx.rotate((pose.angle+wet*(i%2===0?2:-2))*Math.PI/180);
        let w=pose.w*width*(1+wet*.022),h=pose.h*height*(1+wet*.024);
        if(preset==='studio' && stamp){
          const aspect=stamp.width/stamp.height;
          w=Math.min(w,h*aspect*1.12);
          h=Math.min(h,w/aspect);
        }
        if(stamp)ctx.drawImage(stamp,-w/2,-h/2,w,h);
        else if(failed){ctx.fillStyle='rgb('+pigment.join(' ')+')';ctx.beginPath();ctx.ellipse(0,0,w*.4,h*.38,0,0,Math.PI*2);ctx.fill();}
        ctx.restore();
      });
      if(stamps.length)canvas.dataset.rendered=mode;
      if(elapsed<1)frame=requestAnimationFrame(draw);
      else {started=0;frame=0;}
    }
    function render(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}
    async function prepare(){
      if(loading||disposed||!visible)return;
      loading=true;
      try{
        const atlas=await loadAtlas(mode);
        if(disposed)return;
        stamps=Array.from({length:target.length},(_,i)=>prepareStamp(atlas,(i+variant)%5,mode,finish,step));
        render();
      }catch{failed=true;if(!disposed)render();}finally{loading=false;}
    }
    function size(){
      if(!canvas||!surface)return;
      width=surface.clientWidth;height=surface.clientHeight;
      if(!width||!height)return;
      const ratio=Math.min(2,window.devicePixelRatio||1,820/Math.max(width,height));
      const sampleStep=preset==='studio'||(preset==='wardrobe' && width*ratio>210)?1:2;
      if(step!==sampleStep){step=sampleStep;stamps=[];if(visible)void prepare();}
      const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      render();
    }
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){size();if(stamps.length!==target.length)void prepare();}
      else {cancelAnimationFrame(frame);started=0;}
    });
    const resize=new ResizeObserver(size);resize.observe(surface);observer.observe(surface);
    // Zoom or a display handoff can change pixel density without changing the CSS box.
    let density:MediaQueryList;
    function watchDensity(){
      density?.removeEventListener('change',watchDensity);
      density=window.matchMedia('(resolution: '+window.devicePixelRatio+'dppx)');
      density.addEventListener('change',watchDensity);
      size();
    }
    watchDensity();
    window.addEventListener('resize',size);
    change.current=key=>{
      if(key===paletteKey)return;
      paletteKey=key;
      from=display;target=key.split(',').filter(Boolean).map(rgb);
      if(target.length!==stamps.length)void prepare();
      started=visible&&!reduced?performance.now():0;
      render();
    };
    return ()=>{disposed=true;change.current=null;cancelAnimationFrame(frame);resize.disconnect();observer.disconnect();density.removeEventListener('change',watchDensity);window.removeEventListener('resize',size);};
  },[mode,preset,variant,reduced,pigmentRelief,pigmentDiffusion,pigmentThickness,pigmentShape,pigmentOverlap,pigmentLight]);
  useEffect(()=>{change.current?.(palette);},[palette]);
  return <span ref={host} className="paint-host" data-preset={preset} aria-hidden="true"><canvas ref={ref} className="paint-field" data-material={mode}/></span>;
}
