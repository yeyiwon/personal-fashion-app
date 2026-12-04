import {useEffect,useRef} from 'react';

// A fixed, low-resolution light map under the interface. No animation loop or garment filtering.
function band(position:number,center:number,spread:number){
  return Math.exp(-((position-center)**2)/spread);
}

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
          // A broad silver fold passes behind the controls and opens to warm white at the left.
          const slope=u*.73+v*.43+.14*Math.cos(v*4.1+u*.7)+.04*Math.sin(u*5.8-v*3);
          const silver=band(slope,.69,.049),light=band(slope,.34,.037)+band(slope,1.09,.011);
          const opal=band(slope,.87,.020)*(.25+.75*v);
          const ice=band(slope,.98,.018)*(.3+.7*v);
          const index=(y*width+x)*4;
          pixels.data[index]=249-19*silver+7*light+2*opal-12*ice;
          pixels.data[index+1]=248-20*silver+8*light-4*opal-4*ice;
          pixels.data[index+2]=246-12*silver+9*light+5*opal+4*ice;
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
