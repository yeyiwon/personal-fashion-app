import {useEffect,useRef} from 'react';

// A fixed, low-resolution light map under the interface. No animation loop or garment filtering.

export default function PearlField(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext('2d',{alpha:false});
    if(!canvas||!ctx)return;
    let previousAspect=0;
    const paint=()=>{
      const aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1);
      if(!aspect||Math.abs(previousAspect-aspect)<.035)return;
      previousAspect=aspect;
      const width=Math.round(156*Math.min(1,aspect));
      const height=Math.round(156/Math.max(1,aspect));
      canvas.width=width;canvas.height=height;
      const pixels=ctx.createImageData(width,height);
      // Key Light: pearl light enters from the upper left. Luminance stays near white and only the chroma
      // shifts, so the field never pools into grey: cool opal on the right, warm iris toward the lower
      // right and left edge, a faint silver depth along the bottom. No periodic waves, so no banding.
      const glow=(u:number,v:number,x:number,y:number,r:number)=>Math.exp(-((u-x)**2+(v-y)**2)/(r*r));
      const ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t);
      for(let y=0;y<height;y++){
        for(let x=0;x<width;x++){
          const u=x/width,v=y/height;
          const lift=glow(u,v,.08,0,.6);
          const opal=1.1*glow(u,v,.95,.38,.45);
          const iris=1.2*glow(u,v,.82,.98,.5)+.5*glow(u,v,0,.7,.35);
          const silver=.6*ease((v-.75)/.25);
          const index=(y*width+x)*4;
          pixels.data[index]=248+7*lift-9*opal-2*iris-7*silver;
          pixels.data[index+1]=248+7*lift-3*opal-12*iris-6*silver;
          pixels.data[index+2]=247+8*lift+5*opal+3*iris-3*silver;
          pixels.data[index+3]=255;
        }
      }
      ctx.putImageData(pixels,0,0);
    };
    paint();
    const observer=new ResizeObserver(paint);
    observer.observe(canvas);
    return ()=>observer.disconnect();
  },[]);
  return <canvas className="pearl-field" ref={ref}/>;
}
