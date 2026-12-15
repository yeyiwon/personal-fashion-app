import {fullShape,type Piece,type Pose} from '../outfitLayout.ts';

// Arrange visible cutouts rather than the photo rectangle. Unusual layered
// looks still use the existing multi-piece composition solver.
export function flatLay(pieces:Piece[],width:number,height:number){
  const kinds=new Set(pieces.map(p=>p.category));
  if(kinds.size!==pieces.length||pieces.length<2||kinds.has('원피스')&&(kinds.has('상의')||kinds.has('하의')))return;
  const result:Record<string,Pose>={};
  const span=Math.min(width,height*1.08),cx=width/2;
  const hasBody=kinds.has('상의')||kinds.has('원피스');

  function place(kind:string,x:number,edge:number,w:number,h:number,anchor:number,layer:number){
    const item=pieces.find(p=>p.category===kind);
    if(!item)return 0;
    const s=item.shape??fullShape(),r=s.aspect*s.width/s.height;
    const visibleH=Math.min(h,w/r),visibleW=visibleH*r;
    const iw=visibleW/s.width,ih=visibleH/s.height;
    result[item.id]={x:x+(.5-s.left-s.width/2)*iw,y:edge+(.5-s.top-anchor*s.height)*ih,width:iw,height:ih,layer,angle:0};
    return visibleH;
  }
  const split=hasBody&&kinds.has('아우터');
  const dress=kinds.has('원피스');
  const paired=kinds.has('하의')||dress&&split;
  const right=cx+span*.265;
  const left=cx-span*.205;
  const accessories=kinds.has('가방')||kinds.has('신발')||kinds.has('기타');
  const row=height*(accessories ? .635 :.93);
  const center=height*.035+row/2;
  // A jacket sits behind the shirt, leaving its shoulder and sleeve available to tap.
  place('아우터',split?cx-span*(dress ? .235 :.26):paired?left:cx,height*.025,span*(split ? .47 :.56),row*.82,0,1);
  place('상의',paired?left+(split?span*.065:0):cx,center+row*(split ? .115 :0),span*(split ? .49 :.56),row*(split ? .77 :1),.5,4);
  place('원피스',split?right:cx,center,span*.45,row,.5,4);
  place('하의',hasBody||split||kinds.has('아우터')?right:cx,center,span*.44,row,.5,2);
  place('가방',left,height*.827,span*.427,height*.296,.5,5);
  place('신발',right,height*.827,span*.39,height*.295,.5,6);
  place('기타',cx+span*.045,height*.81,span*.145,height*.16,.5,7);
  return Object.keys(result).length===pieces.length?result:undefined;
}
