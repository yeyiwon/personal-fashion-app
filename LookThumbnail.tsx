import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { composeLayout, fullShape, readPhoto } from './outfitLayout';
import { centerThumbnail, photoOutline, type PhotoOutline } from './thumbnailGeometry';
import { GarmentPhoto } from './presentation';
import type { StudioGarment } from './studio';
import type {Layout} from './outfitHistory';
import {PiPushPinFill} from 'react-icons/pi';

export default function LookThumbnail({ items, layout, portrait=false, shared=false, select, selected, pinned }: {
  items: StudioGarment[];layout?:Layout;portrait?:boolean;shared?:boolean;
  select?:(id:string,el:HTMLElement)=>void;selected?:string;
  /** Pieces the person fixed. Marked so the state stays visible after the edit bar closes. */
  pinned?:readonly string[];
}) {
  const host=useRef<HTMLDivElement>(null);
  const [size,measure]=useState({width:220,height:portrait?295:150});
  const [outlines,setOutlines]=useState<Record<string,PhotoOutline>>({});
  useLayoutEffect(()=>{
    const element=host.current;if(!element)return;
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width&&height)measure(old=>old.width===width&&old.height===height?old:{width,height});
    });
    observer.observe(element);return ()=>observer.disconnect();
  },[]);
  const {width,height}=size;
  const positions=useMemo(()=>{
    const poses=composeLayout(items.map(item=>({...item,shape:fullShape(outlines[item.id]?.aspect??.72)})),width,height,1,{},'home');
    for(const [id,p] of Object.entries(poses)){
      const spot=layout?.[id];if(!spot)continue;
      p.x=spot.x*width/100;p.y=spot.y*height/100;
      p.width*=spot.scale??1;p.height*=spot.scale??1;
      p.angle=spot.angle??p.angle;p.layer=spot.layer??p.layer;
    }
    return centerThumbnail(poses,outlines,width,height);
  },[items,width,height,outlines,layout]);
  return (
    <div ref={host} onLoadCapture={e=>{
      const img=e.target;if(!(img instanceof HTMLImageElement)||!img.naturalHeight)return;
      const id=img.closest<HTMLElement>('[data-piece-id]')?.dataset.pieceId;
      if(!id)return;
      readPhoto(img,()=>{
        const outline=photoOutline(img);
        setOutlines(old=>old[id]===outline?old:{...old,[id]:outline});
      });
    }} className="look-thumbnail" data-portrait={portrait||undefined}
      role={select?"group":"img"} aria-label={items.map(g=>g.name).join(' · ')}>
      {items.map(g=>{
        const p=positions[g.id],Element=select?'button':'span',fixed=!!pinned?.includes(g.id);
        return <Element key={g.id} data-piece-id={g.id} type={select?'button':undefined}
          aria-label={select?g.name+(fixed?' 선택 · 고정됨':' 선택'):undefined} data-pinned={fixed||undefined} aria-pressed={select?g.id===selected:undefined}
          onClick={select?e=>select(g.id,e.currentTarget):undefined}
          style={{
            left:p.x/width*100+'%', top:p.y/height*100+'%',
            width:p.width/width*100+'%', height:p.height/height*100+'%', zIndex:p.layer,
            transform:'translate(-50%,-50%) rotate('+p.angle+'deg)',
          }}><GarmentPhoto item={g} cutout shared={shared}/>{fixed&&<span className="look-pin" aria-hidden="true"><PiPushPinFill/></span>}</Element>;
      })}
    </div>
  );
}
