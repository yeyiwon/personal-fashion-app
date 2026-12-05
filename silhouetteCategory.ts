import type {Category} from './domain';

/**
 * Category guess from the separated garment's outline only (no model, no network).
 * It reads a 48×48 mask of the cut-out: aspect, leg gap, handle opening and the width profile.
 * It never decides between tops and outerwear by itself: both are returned for the person to pick.
 * Measured on the 21 BELLO catalogue cut-outs: bags 2/2, shoes 3/3, bottoms 4/4, dress 1/1, tops 5/5;
 * outerwear 4/4 only as the second choice; scarf and bangle abstain.
 */
export type SilhouetteGuess={category:Category;alternatives:Category[];reason:string};
const N=48;

export function silhouetteCategory(alpha:ArrayLike<number>,width:number,height:number,stride=4,offset=3):SilhouetteGuess|null{
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(alpha[(y*width+x)*stride+offset]!>40){
    if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;
  }
  if(right-left<8||bottom-top<8)return null;
  const w=right-left+1,h=bottom-top+1,aspect=h/w;
  // Box-sample the garment's bounding box onto a square grid.
  const m=new Uint8Array(N*N);
  for(let gy=0;gy<N;gy++)for(let gx=0;gx<N;gx++){
    const x0=left+Math.floor(gx*w/N),x1=left+Math.max(Math.floor((gx+1)*w/N),Math.floor(gx*w/N)+1);
    const y0=top+Math.floor(gy*h/N),y1=top+Math.max(Math.floor((gy+1)*h/N),Math.floor(gy*h/N)+1);
    let on=0,all=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){all++;if(alpha[(y*width+x)*stride+offset]!>40)on++;}
    m[gy*N+gx]=on*2>=all?1:0;
  }
  const rowFill=(a:number,b:number)=>{let s=0;for(let y=a;y<b;y++)for(let x=0;x<N;x++)s+=m[y*N+x]!;return s/((b-a)*N);};
  const topW=rowFill(0,12),botW=rowFill(36,N);
  // Rows in the lower part that split into two or more runs: legs.
  let split=0;const from=Math.floor(N*.62);
  for(let y=from;y<N;y++){
    let runs=0,prev=0;for(let x=0;x<N;x++){const v=m[y*N+x]!;if(v&&!prev)runs++;prev=v;}
    if(runs>=2)split++;
  }
  const legGap=split/(N-from);
  // Enclosed openings (bag handles): background cells not reachable from the border.
  const outside=new Uint8Array(N*N),stack:number[]=[];
  for(let i=0;i<N;i++)for(const c of [i,(N-1)*N+i,i*N,i*N+N-1])if(!m[c]&&!outside[c]){outside[c]=1;stack.push(c);}
  while(stack.length){const c=stack.pop()!,x=c%N,y=(c-x)/N;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]] as const){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;const k=ny*N+nx;if(!m[k]&&!outside[k]){outside[k]=1;stack.push(k);}}}
  let filled=0,upperHole=0;
  for(let c=0;c<N*N;c++){if(m[c]||!outside[c]){filled++;if(!m[c]&&c<N*N/2)upperHole++;}}
  const handle=upperHole/Math.max(1,filled);
  let hole=0;for(let c=0;c<N*N;c++)if(!m[c]&&!outside[c])hole++;
  const anyHole=hole/Math.max(1,filled);

  if(handle>=.15)return {category:'가방',alternatives:[],reason:'손잡이처럼 뚫린 부분'};
  if(aspect<.85&&topW<.4&&anyHole<.05)return {category:'신발',alternatives:[],reason:'낮고 넓은 형태'};
  if(aspect>=1.6&&legGap>=.6)return {category:'하의',alternatives:[],reason:'두 다리로 갈라진 아랫부분'};
  if(aspect>=2.3&&legGap<.3)return {category:'원피스',alternatives:['하의'],reason:'길고 갈라지지 않은 형태'};
  if(aspect>=1.25&&aspect<1.8&&legGap<.3&&topW>0&&botW/topW>=1.5)return {category:'하의',alternatives:['원피스'],reason:'아래로 퍼지는 형태'};
  if(aspect>=.85&&aspect<1.7&&legGap<.5&&anyHole<.05)return {category:'상의',alternatives:['아우터'],reason:'어깨와 소매가 있는 형태'};
  return null;
}
