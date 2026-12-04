import {animate} from 'motion/react';

type Bounds={x:number;y:number;width:number;height:number};
const activePage=()=>document.querySelector<HTMLElement>('.route-layer:not([hidden])');
function pictureBounds(el:Element):Bounds{
  const r=el.getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};
}

// Move only the garment. Routing and buttons are immediately available, even on a second tap.
export function garmentTransition(next:string){
  const current=activePage();
  if(!current||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const outgoing=current.querySelector<HTMLImageElement>('.garment-hero img[data-shared-garment]');
  const enter=next==='garment'&&!outgoing;
  if(!enter&&!(outgoing&&(next==='closet'||next==='direct'||next==='account')))return;
  const origins=new Map<string,Bounds>();
  for(const el of enter?current.querySelectorAll<HTMLElement>('img[data-shared-garment]'):[outgoing!]){
    const id=el.dataset.sharedGarment;
    if(id&&el.clientWidth)origins.set(id,pictureBounds(el));
  }
  return ()=>{
    const target=enter?activePage()?.querySelector<HTMLImageElement>('.garment-hero img[data-shared-garment]'):
      activePage()?.querySelector<HTMLElement>('img[data-shared-garment="'+CSS.escape(outgoing!.dataset.sharedGarment??'')+'"]');
    if(!target)return;
    const from=origins.get(target.dataset.sharedGarment??''),to=pictureBounds(target);
    if(!from||!to.width||!to.height)return;
    const scale=Math.min(from.width/to.width,from.height/to.height);
    void animate(target,{x:[from.x-to.x,0],y:[from.y-to.y,0],scale:[scale,1]},
      {type:'spring',stiffness:385,damping:36,mass:.85});
  };
}
