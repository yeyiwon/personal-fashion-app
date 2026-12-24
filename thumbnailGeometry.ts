import type {Pose} from './outfitLayout';

type Point = readonly [number, number];
export type PhotoOutline = {aspect: number; points: readonly Point[]};
const frame: readonly Point[] = [[0,0],[1,0],[1,1],[0,1]];
const outlines = new Map<string, PhotoOutline>();

export function photoOutline(image: HTMLImageElement): PhotoOutline {
  const key = image.currentSrc || image.src;
  const cached = outlines.get(key);
  if (cached) return cached;
  const aspect = image.naturalWidth / image.naturalHeight;
  let points: readonly Point[] = frame;
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 160 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (ctx) {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const {data} = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const edges: Point[] = [];
      // For a rotated silhouette every axis extreme lies on a row's first or last pixel.
      for (let y=0; y<canvas.height; y++) {
        let first=canvas.width, last=-1;
        for (let x=0; x<canvas.width; x++) {
          if (data[(y*canvas.width+x)*4+3] > 24) {
            first=Math.min(first,x);
            last=x;
          }
        }
        if (last<0) continue;
        const left=first/canvas.width, right=(last+1)/canvas.width;
        const top=y/canvas.height, bottom=(y+1)/canvas.height;
        edges.push([left,top],[right,top],[left,bottom],[right,bottom]);
      }
      if (!edges.length) return {aspect,points}; // Blank: not decoded yet, so not remembered.
      points=edges;
    }
  } catch { /* An opaque cross-origin image retains its natural frame. */ }
  const outline={aspect,points};
  if (outlines.size>=256) outlines.delete(outlines.keys().next().value!);
  outlines.set(key,outline);
  return outline;
}

export function centerThumbnail(poses: Record<string,Pose>, outlines: Record<string,PhotoOutline>, width: number, height: number) {
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for (const [id,p] of Object.entries(poses)) {
    const radians=p.angle*Math.PI/180, cos=Math.cos(radians), sin=Math.sin(radians);
    for (const [u,v] of outlines[id]?.points ?? frame) {
      const dx=(u-.5)*p.width, dy=(v-.5)*p.height;
      const x=p.x+cos*dx-sin*dy, y=p.y+sin*dx+cos*dy;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if (!Number.isFinite(left)) return poses;
  const cx=(left+right)/2, cy=(top+bottom)/2;
  const scale=Math.min(1,width*.94/(right-left),height*.94/(bottom-top));
  return Object.fromEntries(Object.entries(poses).map(([id,p])=>[id,{
    ...p, x:width/2+(p.x-cx)*scale, y:height/2+(p.y-cy)*scale,
    width:p.width*scale, height:p.height*scale,
  }]));
}
