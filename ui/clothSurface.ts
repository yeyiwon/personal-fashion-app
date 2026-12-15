import {textile} from './textile.ts';
import * as T from 'three';

const nx=44,ny=54,row=nx+1;
const count=row*(ny+1);
export function clothSurface(image:HTMLImageElement,kind:string,label=''){
  const {gsm,mm,bend,roughness}=textile(label);
  const cloth=!['가방','신발','기타'].includes(kind);
  const geometry=new T.PlaneGeometry(1,1,nx,ny);
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true;
  const probe=document.createElement('canvas');
  probe.width=row;probe.height=ny+1;
  const ctx=probe.getContext('2d')!;
  ctx.drawImage(image,0,0,row,ny+1);
  const pixels=ctx.getImageData(0,0,row,ny+1).data;
  // A distance field from the cut edge gives each sleeve and trouser leg
  // its own cross section. No unseen back surface is inferred.
  const depth=new Float32Array(count);
  for(let i=0;i<count;i++)depth[i]=pixels[i*4+3]>65?12:0;
  for(let pass=0;pass<10;pass++){
    for(let i=0;i<count;i++){
      const x=i%row;
      depth[i]=Math.min(depth[i],1+Math.min(x?depth[i-1]:0,x<nx?depth[i+1]:0,depth[i-row]??0,depth[i+row]??0));
    }
  }
  const pos=geometry.getAttribute('position');
  for(let i=0;i<count;i++){
    // Use local contrast within the cutout to retain existing creases.
    const value=(k:number)=>(pixels[4*k]+pixels[4*k+1]+pixels[4*k+2])/765;
    let light=0,n=0;
    for(const k of [i-2,i+2,i-row*2,i+row*2])if(depth[k]){light+=value(k);n++}
    const relief=n&&depth[i]>1?Math.max(-.12,Math.min(.12,value(i)-light/n)):0;
    const bulk=cloth?(kind==='아우터'?.048:.032):.066;
    pos.setZ(i,depth[i]?Math.max(.003,bulk*Math.sqrt(depth[i]/12)+.063*relief):0);
  }
  geometry.computeVertexNormals();
  const rest=new Float32Array(pos.array);
  const vel=new Float32Array(count*3);
  const material=new T.MeshPhysicalMaterial({
    map,shadowSide:T.FrontSide,alphaTest:.42,roughness:cloth?roughness:.52,metalness:0,
    sheen:cloth?.38:0,sheenRoughness:.72,sheenColor:0xd8deef,
    clearcoat:kind==='가방'?.18:0,clearcoatRoughness:.49,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.castShadow=true;mesh.receiveShadow=true;
  let gripX=0,gripY=0,prevX=0,prevY=0;
  let flex=false;
  function grip(u:number,v:number){gripX=u-.5;gripY=.5-v}
  let cs=1,sn=0;
  function heightAt(x:number,y:number){
    const col=Math.round((((x-mesh.position.x)*cs+(y-mesh.position.y)*sn)/mesh.scale.x+.5)*nx);
    const r=Math.round((.5-((y-mesh.position.y)*cs-(x-mesh.position.x)*sn)/mesh.scale.y)*ny);
    if(col<0||col>nx||r<0||r>ny)return 0;
    const i=r*row+col;
    return depth[i]?mesh.position.z+pos.getZ(i)*mesh.scale.z:0;
  }
  // Position based dynamics. Links join only occupied samples. Long links resist bending.
  const links:number[]=[];
  for(let i=0;i<count;i++){
    if(!depth[i])continue;
    const x=i%row;
    for(const [dx,dy,k] of [[1,0,.82],[0,1,.82],[1,1,.38],[-1,1,.38],[2,0,.15],[0,2,.15]]){
      const j=i+dx+dy*row;
      if(x+dx<0||x+dx>nx||!depth[j]||((dx===2||dy===2)&&!depth[(i+j)/2]))continue;
      const a=3*i,b=3*j;
      links.push(a,b,Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2]),Math.min(.98,k*Math.sqrt(bend)));
    }
  }
  const edges=new Float32Array(links);
  const p=pos.array;
  const old=new Float32Array(rest);
  const contact=new Uint8Array(count);
  const support=new Float32Array(count);
  let settle=18;
  function step(dt:number,x:number,y:number,held:boolean,below:{heightAt:(x:number,y:number)=>number}[]){
    cs=Math.cos(mesh.rotation.z);sn=Math.sin(mesh.rotation.z);
    const dx=Math.max(-.04,Math.min(.04,(x-prevX)/mesh.scale.x));
    const dy=Math.max(-.04,Math.min(.04,(y-prevY)/mesh.scale.y));
    prevX=x;prevY=y;
    if(held!==flex||dx||dy)settle=24;
    flex=held;
    const gap=(.0012+mm*.0015)/mesh.scale.z;
    let rigidLift=0;
    for(let i=0;i<count;i++){
      if(!depth[i])continue;
      const a=3*i,u=p[a]*mesh.scale.x,v=p[a+1]*mesh.scale.y;
      let floor=0;
      for(const other of below)floor=Math.max(floor,other.heightAt(x+cs*u-sn*v,y+sn*u+cs*v));
      const height=floor/mesh.scale.z+gap;
      if(Math.abs(support[i]-height)>.0005)settle=24;
      support[i]=height;
      rigidLift=Math.max(rigidLift,support[i]);
    }
    if(!cloth){
      mesh.position.z=rigidLift*mesh.scale.z+(held?.035:0);
      return false;
    }
    if(!settle)return false;
    const n=Math.max(1,Math.min(3,Math.ceil(dt*90))),h=Math.min(1/90,dt/n);
    const weight=Math.sqrt(200/gsm);
    for(let t=0;t<n;t++){
      old.set(p);contact.fill(0);
      for(let i=0;i<count;i++){
        if(!depth[i])continue;
        const a=i*3;
        const pull=held?Math.exp(-18*((rest[a]-gripX)**2+(rest[a+1]-gripY)**2)):0;
        const z=rest[a+2]+support[i]+pull*.18;
        for(let j=0;j<3;j++){
          const b=a+j;
          const target=j===2?z:rest[b];
          const force=(target-p[b])*(j===2?320+900*pull:210)*weight-(j===2?2.8:0);
          vel[b]=(vel[b]+force*h)*Math.exp(-16*h);
          p[b]+=vel[b]*h-(held&&t===0&&j!==2?(j===0?dx:dy)*.32*(1-pull):0);
        }
      }
      for(let iter=0;iter<3;iter++){
        for(let k=0;k<edges.length;k+=4){
          const a=edges[k],b=edges[k+1];
          const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
          const l=Math.sqrt(u*u+v*v+w*w)||1;
          const f=.5*edges[k+3]*(1-edges[k+2]/l);
          p[a]+=u*f;p[b]-=u*f;
          p[a+1]+=v*f;p[b+1]-=v*f;
          p[a+2]+=w*f;p[b+2]-=w*f;
        }
        for(let i=0;i<count;i++)if(depth[i]){
          const b=3*i+2;
          const limit=support[i]+rest[b]*.76;
          if(p[b]<limit){p[b]=limit;contact[i]=1}
        }
      }
      if(h>0)for(let j=0;j<p.length;j++)vel[j]=j%3===2&&contact[(j-2)/3]?0:Math.max(-2,Math.min(2,(p[j]-old[j])/h));
    }
    pos.needsUpdate=true;geometry.computeVertexNormals();
    if(settle>0){settle--;return true}
    return false;
  }
  return {mesh,step,heightAt,grip,dispose(){geometry.dispose();material.dispose();map.dispose()}};
}
