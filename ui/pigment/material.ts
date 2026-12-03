import creamyMap from './creamy.png';
import watercolorMap from './watercolor.png';
import impastoMap from './impasto.png';
import type {Design} from '../../design/tokens';

export const materials = {creamy:'Creamy Pigment',watercolor:'Watercolor Diffusion',impasto:'Soft Impasto'} as const;
export type Material = keyof typeof materials;
export type Finish = Pick<Design,'pigmentRelief'|'pigmentDiffusion'|'pigmentThickness'|'pigmentShape'|'pigmentOverlap'|'pigmentLight'>;
type Atlas = {pixels:Uint8ClampedArray;width:number;height:number;stride:number};
const sources = {creamy:creamyMap,watercolor:watercolorMap,impasto:impastoMap};
const atlases = new Map<Material,Promise<Atlas>>();

export function loadAtlas(material:Material) {
  const cached=atlases.get(material);
  if(cached)return cached;
  const promise=(async()=>{
    const image=new Image();
    image.src=sources[material];
    await image.decode();
    const sheet=document.createElement('canvas');
    sheet.width=image.naturalWidth;sheet.height=image.naturalHeight;
    const ctx=sheet.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Canvas 2D unavailable');
    ctx.drawImage(image,0,0);
    return {pixels:ctx.getImageData(0,0,sheet.width,sheet.height).data,width:sheet.width/5,height:sheet.height,stride:sheet.width*4};
  })().catch(error=>{atlases.delete(material);throw error;});
  atlases.set(material,promise);
  return promise;
}

const unit=(x:number)=>Math.max(0,Math.min(1,x));
export const rgb=(hex:string)=>[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16));
export const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export const mix=(a:number[],b:number[],t:number)=>a.map((v,i)=>lerp(v,b[i],t));

// The distance field is in paint-local coordinates. Height derivatives supply a
// normal for raking light; absorbency and paper pooling have their own channel.
export function prepareStamp(atlas:Atlas,slot:number,material:Material,finish:Finish,step:1|2=1) {
  const {stride,pixels}=atlas;
  const w=atlas.width/step,h=atlas.height/step;
  const tile=document.createElement('canvas');tile.width=w;tile.height=h;
  const ctx=tile.getContext('2d')!;
  const bitmap=ctx.createImageData(w,h), out=bitmap.data;
  const n=w*h, distance=new Float32Array(n), density=new Float32Array(n), shape=new Float32Array(n), light=new Float32Array(n);
  const water=material==='watercolor', impasto=material==='impasto';
  const angle=(finish.pigmentLight-90)*Math.PI/180;
  const lx=Math.cos(angle), ly=Math.sin(angle);
  const gain=(water?.32:impasto?1.02:.72)*finish.pigmentRelief*(.56+finish.pigmentThickness*.9);
  const feather=(water?4.3:1.4) + finish.pigmentDiffusion*(water?12:3);
  let interiorLight=0, interiorSamples=0;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++) {
    const p=y*step*stride+(slot*atlas.width+x*step)*4;
    distance[k]=pixels[p]-127.5;
    const level=pixels[p+1]/255;
    const nx=(pixels[p+1+(x===0?0:-4)]-pixels[p+1+(x===w-1?0:4)])/255;
    const ny=(pixels[p+1+(y===0?0:-stride)]-pixels[p+1+(y===h-1?0:stride)])/255;
    const side=(nx*lx+ny*ly)/Math.sqrt(.16+nx*nx+ny*ny);
    light[k]=gain*(side*1.3+(level-.46)*(impasto?1.1:.89));
    if(distance[k]>feather){interiorLight+=light[k];interiorSamples++;}
    const deposit=pixels[p+2]/255;
    density[k]=water?unit(.52+deposit*.55-finish.pigmentDiffusion*.10):unit(.89+.10*deposit+.013*finish.pigmentThickness);
    shape[k]=Math.sin(x/w*7.1+slot)*.53+Math.cos(y/h*8.5+x/w*3.1-slot)*.35+(deposit-.65)*.72;
  }
  // Centre the lit interior on the garment colour. Only a narrow raised edge catches clear light.
  const midpoint=interiorLight/Math.max(1,interiorSamples);
  const rimWidth=water?0:feather*(impasto?2.8:2.1);
  let last='';
  return (color:number[],morph:number,wet:number)=>{
    const key=color.join(',')+'/'+morph+'/'+wet;
    if(last===key)return tile;
    last=key;
    const minEdge=-feather-11;
    for(let k=0,p=0;k<n;k++,p+=4){
      if(distance[k]<minEdge){out[p+3]=0;continue;}
      const edge=distance[k]+shape[k]*(morph*finish.pigmentShape+wet*7);
      const cover=unit(.5+edge/feather);
      if(!cover){out[p+3]=0;continue;}
      const alpha=cover*cover*(3-2*cover)*density[k];
      const shade=light[k]-midpoint;
      const rim=rimWidth && edge>0 && edge<rimWidth
        ? (1-edge/rimWidth)*unit(shade*2.4)*.12 : 0;
      for(let c=0;c<3;c++){
        const channel=color[c];
        const lit=channel+shade*(shade>0?(255-channel)*.53+25:channel*.68+9);
        out[p+c]=lit+(255-lit)*rim;
      }
      out[p+3]=255*alpha;
    }
    ctx.putImageData(bitmap,0,0);
    return tile;
  };
}

// Coordinates are relative to the usable field, including clearance for a rotated edge.
export type PaintPreset='home'|'chat'|'studio'|'wardrobe'|'profile';
const stripProfiles={
  home:{overlap:.54,height:.82,angle:1},
  chat:{overlap:.41,height:.80,angle:.65},
  profile:{overlap:.74,height:.83,angle:.40},
};
export function place(slot:number,count:number,preset:PaintPreset,overlap:number,variant:number) {
  if(preset==='wardrobe'){
    return {x:.5,y:.5,w:1.06,h:1.01,angle:[-12,8,-4,15,-9][variant%5]};
  }
  if(preset!=='studio'){
    const profile=stripProfiles[preset],stride=1-overlap*profile.overlap;
    const w=.97/(1+(count-1)*stride);
    return {x:.015+w/2+slot*w*stride,y:[.48,.54,.46,.54,.48][slot],w,
      h:profile.height*[1,.94,1,.89,.86][slot],angle:[-10,6,-6,9,-7][slot]*profile.angle};
  }
  if(count===3){
    // A short sheet shows the three colour roles at the stroke's natural aspect.
    const x=[.26,.50,.74][slot],y=[.46,.53,.48][slot];
    return {x:.5+(x-.5)*(1.15-overlap*.25),y,w:.40,h:.86,angle:[-14,9,-9][slot]};
  }
  const poses=[[.35,.26,.62,.43,-10],[.70,.29,.54,.41,12],[.48,.50,.68,.44,-7],[.70,.73,.53,.39,8],[.32,.76,.52,.36,-12]];
  const [x,y,w,h,angle]=poses[slot];
  const spread=1.13-overlap*.26;
  return {x:.5+(x-.5)*spread,y:.5+(y-.5)*spread,w,h,angle};
}
