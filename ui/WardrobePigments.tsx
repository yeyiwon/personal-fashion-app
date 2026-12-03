import {useMemo} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {PiCheckBold} from 'react-icons/pi';
import {PaintField} from './PaintField';
import {interactionSpring} from './controls';

type Group = {name:string;hex:string;items:readonly unknown[]};
type Dab = {x:number;y:number;r:number};

// Area encodes garment count. Pack tangent impressions into a low, wide field.
function composition(groups:readonly Group[]) {
  const dabs:Dab[]=[];
  for (const group of groups) {
    const r=Math.sqrt(group.items.length);
    if(!dabs.length){dabs.push({x:0,y:0,r});continue;}
    let best:Dab|undefined, cost=Infinity;
    for (const neighbor of dabs) {
      for(let step=0;step<36;step++){
        const angle=step*Math.PI/18;
        const gap=(neighbor.r+r)*.89;
        const x=neighbor.x+gap*Math.cos(angle), y=neighbor.y+gap*Math.sin(angle);
        if(dabs.some(d=>Math.hypot(x-d.x,y-d.y)<(r+d.r)*.87))continue;
        const score=(x/1.6)**2+y*y;
        if(score<cost){best={x,y,r};cost=score;}
      }
    }
    dabs.push(best??{x:Math.max(...dabs.map(d=>d.x+d.r))+r,y:0,r});
  }
  const left=Math.min(...dabs.map(d=>d.x-d.r)),top=Math.min(...dabs.map(d=>d.y-d.r));
  const width=Math.max(...dabs.map(d=>d.x+d.r))-left,height=Math.max(...dabs.map(d=>d.y+d.r))-top;
  return {ratio:width/height,dabs:dabs.map(({x,y,r})=>({
    left:100*(x-r-left)/width+'%',top:100*(y-r-top)/height+'%',
    width:200*r/width+'%',height:200*r/height+'%'
  }))};
}

export function WardrobePigments({groups,selected,choose}:{groups:Group[];selected:string;choose:(name:string)=>void}) {
  const map=useMemo(()=>composition(groups),[groups]);
  const reduced=useReducedMotion();
  return <div className="wardrobe-pigments" role="group" aria-label="보유 비중별 옷장 색상"
    style={{aspectRatio:map.ratio,maxWidth:'min(100%, '+(Math.min(340,map.ratio*245))+'px)'}}>
    {groups.map((g,i)=><motion.button type="button" key={g.name} aria-pressed={selected===g.name}
      aria-label={g.name+' '+g.items.length+'벌'} style={map.dabs[i]} onClick={()=>choose(g.name)}
      initial={false} animate={{scale:selected===g.name?1.045:1}} whileTap={reduced?undefined:{scale:.97}}
      transition={reduced?{duration:0}:interactionSpring}>
      <PaintField preset="wardrobe" variant={i%5} colors={[g.hex]}/>
      {selected===g.name && <span className="paint-check"><PiCheckBold/></span>}
    </motion.button>)}
  </div>;
}
