// Local low-resolution preview samples. Do not treat visual similarity as garment identity.
export const frameWidth=64, frameHeight=80;
/** The part of a camera frame an object-fit:cover preview actually shows, so the saved photo is what was framed. */
export function visibleCrop(width:number,height:number,boxWidth:number,boxHeight:number){
  if(!boxWidth||!boxHeight)return {x:0,y:0,w:width,h:height};
  const scale=Math.max(boxWidth/width,boxHeight/height);
  const w=Math.min(width,Math.round(boxWidth/scale)),h=Math.min(height,Math.round(boxHeight/scale));
  return {x:Math.round((width-w)/2),y:Math.round((height-h)/2),w,h};
}
function difference(a:Uint8ClampedArray,b:Uint8ClampedArray){
  let delta=0;
  for(let i=0;i<a.length;i+=4)
    delta+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
  return delta/(a.length*.75);
}

// A global exposure step changes the background too. Retain local color and silhouette changes.
function sameShot(a:Uint8ClampedArray,b:Uint8ClampedArray){
  let shift=0;
  for(let i=0;i<a.length;i+=4)shift+=a[i+1]-b[i+1];
  shift=Math.max(-32,Math.min(32,shift/(a.length/4)));
  const budget=4.5*a.length*.75;
  let residual=0;
  for(let i=0;i<a.length;i+=4){
    for(let channel=i;channel<i+3;channel++)
      residual+=Math.abs(a[channel]-Math.min(255,Math.max(0,b[channel]+shift)));
    if(residual>=budget)return false;
  }
  return true;
}

export function quality(p:Uint8ClampedArray){
  let sum=0,sq=0,edges=0;
  const luminance=(i:number)=>(p[i]+2*p[i+1]+p[i+2])/4;
  const stride=frameWidth*4;
  for(let i=0;i<p.length;i+=4){
    const y=luminance(i);
    sum+=y;sq+=y*y;
    if(i>=stride&&i%stride&&Math.max(Math.abs(y-luminance(i-4)),Math.abs(y-luminance(i-stride)))>19)edges++;
  }
  const mean=sum/(p.length/4);
  if(mean<25)return '조금 더 밝게 해주세요';
  if(mean>245)return '빛을 줄여주세요';
  const variance=sq/(p.length/4)-mean*mean;
  if(variance<55||(variance<100&&edges<120))return '옷을 화면에 맞춰주세요';
  return edges<40?'초점을 맞춰주세요':'';
}

export function createMeter(){
  let anchor:Uint8ClampedArray|undefined;
  let since=0,last=0;
  const history=new Map<File,Uint8ClampedArray>();
  function reset(){anchor=undefined}
  return {
    reset,
    remember(file:File,pixels:Uint8ClampedArray){history.set(file,pixels);reset()},
    forget(file:File){history.delete(file);reset()},
    read(pixels:Uint8ClampedArray,now:number){
      const hint=quality(pixels);
      const moved=!anchor||now-last>350||difference(pixels,anchor)>6;
      last=now;
      if(hint||moved){
        anchor=hint?undefined:pixels;since=now;
        return {hint:hint||'잠시 멈춰주세요',ready:false};
      }
      if(now-since<900)return {hint:'촬영 준비 중',ready:false};
      for(const previous of history.values()){
        if(sameShot(pixels,previous))return {hint:'비슷한 컷이 있어요 · 다음 옷으로',ready:false};
      }
      reset();
      return {hint:'촬영 중',ready:true};
    }
  };
}
