import {useEffect,useRef,useState} from 'react';
import {usePhoto} from '../presentation';

/** Where the cutout sits inside its photo, as fractions of the photo. */
export type CutoutFrame={x:number;y:number;width:number;height:number};
type Rect={x:number;y:number;w:number;h:number};
function contained(img:HTMLImageElement):Rect{
  const {clientWidth:w,clientHeight:h,naturalWidth:nw,naturalHeight:nh}=img;
  const scale=Math.min(w/nw,h/nh);
  return {x:(w-nw*scale)/2,y:(h-nh*scale)/2,w:nw*scale,h:nh*scale};
}

/** The garment leaves its own photo: it starts exactly where the camera saw it, the background recedes,
 *  then it settles as the object that will live in the wardrobe. Comparing plays the same path back. */
export function PhotoLift({photo,cutout,frame,lifted,working}:{photo:Blob|null;cutout:Blob|null;frame?:CutoutFrame;lifted:boolean;working:boolean}){
  const photoUrl=usePhoto(photo),cutoutUrl=usePhoto(cutout);
  const base=useRef<HTMLImageElement>(null),piece=useRef<HTMLImageElement>(null);
  const midway=useRef<{translate:string;scale:string}|null>(null);
  const [loaded,setLoaded]=useState('');
  const ready=!!cutoutUrl&&loaded===cutoutUrl;
  const up=lifted&&ready;
  useEffect(()=>{
    const from=base.current,to=piece.current;
    if(!ready||!frame||!from?.naturalWidth||!to?.naturalWidth||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const p=contained(from),c=contained(to);
    if(!c.w||!p.w)return;
    const inPhoto={translate:`${p.x+(frame.x+frame.width/2)*p.w-c.x-c.w/2}px ${p.y+(frame.y+frame.height/2)*p.h-c.y-c.h/2}px`,scale:String(frame.width*p.w/c.w)};
    const settled={translate:'0px 0px',scale:'1'};
    const turn=midway.current;midway.current=null;
    const run=to.animate(up
      ?[{...(turn??inPhoto),opacity:1,easing:'cubic-bezier(.3,.6,.25,1)'},{...settled,opacity:1}]
      :[{...(turn??settled),opacity:1,easing:'cubic-bezier(.3,.6,.25,1)'},{...inPhoto,opacity:1,offset:.8},{...inPhoto,opacity:0}],
      {duration:up?560:380,delay:up&&!turn?90:0,fill:'backwards'});
    return ()=>{
      // Turning back halfway continues from where the garment is now, not from either end.
      const now=run.playState==='running'?getComputedStyle(to):null;
      midway.current=now&&{translate:now.translate==='none'?'0px 0px':now.translate,scale:now.scale==='none'?'1':now.scale};
      run.cancel();
    };
  },[ready,up,frame]);
  return <div className="formPreview photo-lift" data-working={working||undefined} data-lifted={up||undefined}>
    {photoUrl?<img ref={base} className="lift-photo" src={photoUrl} alt={up?'':'등록할 의류'}/>:null}
    {cutoutUrl&&<img ref={piece} className="lift-piece" src={cutoutUrl} alt={up?'분리한 의류':''} onLoad={()=>setLoaded(cutoutUrl)}/>}
  </div>;
}
