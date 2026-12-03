import { perimeterMask } from './images';

type Pixels = {width:number;height:number;data:Uint8ClampedArray};
const clamp = (n:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,n));

// Only inspect the uncertain band. The interior keeps the RGB of the source photograph.
export function refineMatte(image:Pixels, guide?:Uint8ClampedArray, handleOpenings=false) {
  const {width:w,height:h,data}=image, size=w*h;
  if(w<8 || h<8 || guide && guide.length!==data.length)return false;
  const border:number[]=[];
  for(let x=0;x<w;x+=4)border.push(x,(h-1)*w+x);
  for(let y=0;y<h;y+=4)border.push(y*w,y*w+w-1);
  const bg=[0,1,2].map(c=>border.map(i=>data[i*4+c]).sort((a,b)=>a-b)[Math.floor(border.length/2)]);
  const distance=(i:number)=>Math.max(Math.abs(data[i*4]-bg[0]),Math.abs(data[i*4+1]-bg[1]),Math.abs(data[i*4+2]-bg[2]));
  const uniform=border.filter(i=>distance(i)<20).length>border.length*.87;
  const alpha=new Uint8Array(size);
  if(guide){
    for(let i=0;i<size;i++)alpha[i]=guide[i*4+3];
  }else{
    // A wall under directional light can vary strongly in brightness while retaining its hue.
    // Only use this path if all four sides agree on a distinctly chromatic backdrop.
    const chroma=(i:number,c:number)=>{
      const o=i*4,sum=data[o]+data[o+1]+data[o+2];
      return data[o+c]/Math.max(1,sum);
    };
    const center=[0,1,2].map(c=>border.map(i=>chroma(i,c)).sort((a,b)=>a-b)[Math.floor(border.length/2)]!);
    const chromatic=Math.max(...center)-Math.min(...center)>.06;
    const similarHue=(i:number)=>Math.max(...center.map((v,c)=>Math.abs(chroma(i,c)-v)))<.044;
    if(!uniform && (!chromatic || border.filter(similarHue).length<border.length*.94))return false;
    const byLight=[...border].sort((a,b)=>data[a*4+1]-data[b*4+1]);
    const tones=Array.from({length:16},(_,k)=>{
      const part=byLight.slice(Math.floor(k*byLight.length/16),Math.ceil((k+1)*byLight.length/16));
      return [0,1,2].map(c=>part.map(i=>data[i*4+c]!).sort((a,b)=>a-b)[Math.floor(part.length/2)]!);
    });
    const nearBackdrop=(i:number)=>tones.some(([r,g,b])=>Math.abs(data[i*4]-r)<15 && Math.abs(data[i*4+1]-g)<15 && Math.abs(data[i*4+2]-b)<15);
    const {mask,count}=perimeterMask(w,h,uniform?i=>distance(i)<18:nearBackdrop);
    if(count<size*.08 || count>size*.97)return false;
    for(let i=0;i<size;i++)alpha[i]=mask[i]?0:255;
  }
  if(uniform && handleOpenings){
    // Enclosed regions of the same backdrop, surrounded by a contrasting handle.
    const seen=new Uint8Array(size),queue=new Int32Array(size);
    for(let p=0;p<size;p++){
      if(!alpha[p]||seen[p]||distance(p)>16)continue;
      let count=1,contrast=0,edge=0,exact=0,touchesOutside=false;
      queue[0]=p;seen[p]=1;
      for(let k=0;k<count;k++){
        const i=queue[k],x=i%w;
        if(distance(i)<6)exact++;
        for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w]){
          if(j<0||j>=size||!alpha[j]){touchesOutside=true;continue;}
          if(distance(j)>16){edge++;if(distance(j)>32)contrast++;continue;}
          if(!seen[j]){seen[j]=1;queue[count++]=j;}
        }
      }
      if(!touchesOutside && count>size*.003 && count<size*.4 && edge && (contrast/edge>.35 || exact/count>.86))
        for(let k=0;k<count;k++)alpha[queue[k]]=0;
    }
  }
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  const radius=Math.max(2,Math.round(Math.max(w,h)/320));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,o=i*4,prior=alpha[i]/255;
    let fg=-1,back=-1,score=0,backDist=Infinity;
    if(!prior && !uniform){data[o+3]=0;continue;}
    // Test a short stencil before estimating the foreground/background pair.
    if(x>=radius&&x<w-radius&&y>=radius&&y<h-radius && (prior===0||prior===1)
      && dirs.every(([dx,dy])=>alpha[i+radius*(dx+dy*w)]===alpha[i])){
      data[o+3]=alpha[i];continue;
    }
    for(const [dx,dy] of dirs)for(let step=1;step<=radius*2;step++){
      const xx=x+dx*step,yy=y+dy*step;
      if(xx<0||xx>=w||yy<0||yy>=h)break;
      const j=yy*w+xx;
      if(alpha[j]<=8 && step<backDist){back=j;backDist=step;}
      if(alpha[j]>=247){
        const strength=uniform?distance(j)/(1+.08*step):1/step;
        if(strength>score){score=strength;fg=j;}
      }
    }
    let a=prior;
    if(fg>=0 && back>=0){
      const background=uniform?bg:[data[back*4],data[back*4+1],data[back*4+2]];
      let dot=0,norm=0;
      for(let c=0;c<3;c++){const v=data[fg*4+c]-background[c];dot+=(data[o+c]-background[c])*v;norm+=v*v;}
      if(norm>1600){
        const estimate=clamp(dot/norm,0,1);
        a=guide?clamp(estimate,Math.max(0,prior-.38),Math.min(1,prior+.38)):estimate;
        if(a<.025)a=0;else if(a>.985)a=1;
        if(a>0 && a<1)for(let c=0;c<3;c++)data[o+c]=clamp((data[o+c]-(1-a)*background[c])/a,0,255);
      }
    }
    data[o+3]=Math.round(a*255);
  }
  return true;
}

// Some product PNGs already have transparency but were cut out against white.
// Recover coverage against the local opaque fabric, leaving pale fabrics untouched.
export function cleanTransparentMatte({width:w,height:h,data}:Pixels,bag=false) {
  const src=new Uint8ClampedArray(data),n=w*h;
  const steps=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]];
  const reach=Math.max(2,Math.round(Math.max(w,h)/180));
  let dark=0,total=0;
  for(let i=0;i<n;i+=11)if(src[4*i+3]>240){total++;if(Math.max(src[4*i],src[4*i+1],src[4*i+2])<155)dark++;}
  const darkBag=bag && dark>total*.72;
  const lastFabric=new Int32Array(w).fill(-1);
  if(darkBag)for(let y=Math.floor(h*.86);y<h;y++)for(let x=0;x<w;x++){
    const j=(y*w+x)*4;
    if(src[j+3]>225 && Math.max(src[j],src[j+1],src[j+2])<105)lastFabric[x]=y;
  }
  for(let i=0;i<n;i++){
    const p=4*i,old=src[p+3]/255;
    if(old===0)continue;
    const bright=Math.min(src[p],src[p+1],src[p+2]),max=Math.max(src[p],src[p+1],src[p+2]);
    const x=i%w,y=Math.floor(i/w);
    if(darkBag && y>h*.92 && y>lastFabric[x]+1 && bright>110 && max-bright<19){data[p+3]=0;continue;}
    if(bright<55 || max-bright>72)continue;
    const radius=darkBag && y>h*.88 && bright>145?reach*6:reach;
    let foreground=-1,low=bright,hasOutside=false;
    for(const [dx,dy] of steps){
      for(let step=1;step<=radius;step++){
        const xx=x+dx*step,yy=y+dy*step;
        if(xx<0||xx>=w||yy<0||yy>=h){hasOutside=true;break;}
        const j=(yy*w+xx)*4;
        if(src[j+3]<12){hasOutside=true;break;}
        const l=Math.min(src[j],src[j+1],src[j+2]);
        if(src[j+3]>242 && l<low){foreground=j;low=l;}
      }
    }
    if(!hasOutside||foreground<0||bright-low<37||low>148)continue;
    // Project the observed pixel onto the line between white matte and nearby fabric.
    let dot=0,denom=0;
    for(let c=0;c<3;c++){const d=255-src[foreground+c];dot+=(255-src[p+c])*d;denom+=d*d;}
    let a=clamp(dot/Math.max(1,denom),0,1);
    if(darkBag && y>h*.88 && radius>reach && a<.48)a=0;
    data[p+3]=Math.round(old*a*255);
    if(a>0&&a<1)for(let c=0;c<3;c++)data[p+c]=clamp(255-(255-src[p+c])/a,0,255);
  }
}
