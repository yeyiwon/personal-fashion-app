import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { composeLayout, fullShape } from './outfitLayout';
import { GarmentPhoto } from './presentation';
import type { StudioGarment } from './studio';

export default function LookThumbnail({ items, layout, portrait=false, shared=false, select, selected }: { items: StudioGarment[];layout?:import("./outfitHistory").Layout;portrait?:boolean;shared?:boolean;select?:(id:string,el:HTMLElement)=>void;selected?:string }) {
  const host=useRef<HTMLDivElement>(null);
  const [size,measure]=useState({width:220,height:portrait?295:150});
  const [aspects,setAspects]=useState<Record<string,number>>({});
  useLayoutEffect(()=>{
    const element=host.current;if(!element)return;
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width&&height)measure(old=>old.width===width&&old.height===height?old:{width,height});
    });
    observer.observe(element);return ()=>observer.disconnect();
  },[]);
  const {width,height}=size;
  const positions=useMemo(()=>composeLayout(items.map(item=>({...item,shape:fullShape(aspects[item.id]??.72)})),width,height,1,{},'home'),[items,width,height,aspects]);
  return (
    <div
      ref={host} onLoadCapture={e=>{const img=e.target;if(!(img instanceof HTMLImageElement)||!img.naturalHeight)return;
        const id=img.closest<HTMLElement>('[data-piece-id]')?.dataset.pieceId;
        const aspect=img.naturalWidth/img.naturalHeight;
        if(id)setAspects(old=>old[id]===aspect?old:{...old,[id]:aspect});
      }} className="look-thumbnail" data-portrait={portrait||undefined}
      role={select?"group":"img"}
      aria-label={items.map((g) => g.name).join(' · ')}
    >
      {items.map((g) => {
        const p = positions[g.id];
        const spot=layout?.[g.id];
        const Element=select ? "button":"span";
        return (
          <Element data-piece-id={g.id} type={select?"button":undefined} aria-label={select?g.name+" 선택":undefined} aria-pressed={select?g.id===selected:undefined} onClick={select?e=>select(g.id,e.currentTarget):undefined}
            key={g.id}
            style={{
              left: (spot?.x ?? p.x / width * 100) + '%',
              top: (spot?.y ?? p.y / height * 100) + '%',
              width: (spot?.scale??1) * p.width / width * 100 + '%',
              height: (spot?.scale??1) * p.height / height * 100 + '%',
              zIndex: spot?.layer??p.layer,
              transform: 'translate(-50%,-50%) rotate(' + (spot?.angle??p.angle) + 'deg)',
            }}
          >
            <GarmentPhoto item={g} cutout shared={shared} />
          </Element>
        );
      })}
    </div>
  );
}
