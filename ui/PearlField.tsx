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
      for(let y=0;y<height;y++){
        for(let x=0;x<width;x++){
          const u=x/width,v=y/height;
          // Two crossing reflections spread the pearl, cool opal and iris across the whole surface.
          const opal=.5+.5*Math.cos((u*1.22+v*.77)*Math.PI*2+.65*Math.sin(v*4.8));
          const iris=.5+.5*Math.sin((v*.95-u*.83)*Math.PI*2+.7*Math.cos(u*4.2));
          const glint=.5+.5*Math.cos((u*1.07+v*1.34)*Math.PI*2+.8);
          const index=(y*width+x)*4;
          pixels.data[index]=248-10*opal-2*iris+5*glint;
          pixels.data[index+1]=248-4*opal-11*iris+5*glint;
          pixels.data[index+2]=246+3*opal+2*iris+5*glint;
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
