import { chooseComposition, type Box, type Frame } from './core/layout/composition.ts';
// HYBRID (see docs/core/core-inventory.md): collision search, balance and fit are generic; anchors and layering rules are fashion.
// Work in physical stage pixels. The returned rectangle includes transparent image padding.
export type Silhouette = {
  aspect: number;
  left: number;
  top: number;
  width: number;
  height: number;
};
export type Piece = { id: string; category: string; shape?: Silhouette };
export type Pose = {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  layer: number;
};
type Anchor = [number, number, number, number, number, number];
const anchors: Record<string, Anchor> = {
  아우터:[.33,.35,.54,.58,0,1],상의:[.64,.34,.48,.46,0,3],
  하의:[.58,.66,.45,.53,0,2],원피스:[.48,.48,.55,.77,0,3],
  가방:[.77,.68,.29,.24,0,4],신발:[.36,.84,.32,.19,0,5],기타:[.21,.64,.21,.18,0,6],
};
// Align the top and trousers on a shared axis, balancing the coat with smaller accessories.
const homeAnchors:Record<string,Anchor>={
  ...anchors,
  아우터:[.30,.34,.50,.60,0,1],상의:[.60,.27,.43,.43,0,3],
  하의:[.61,.64,.42,.59,0,2],원피스:[.49,.48,.52,.78,0,3],
  가방:[.79,.55,.26,.22,0,4],신발:[.31,.83,.33,.19,0,5],
};
export const fullShape = (aspect = 0.85): Silhouette => ({
  aspect,
  left: 0,
  top: 0,
  width: 1,
  height: 1,
});
const shapes = new WeakMap<
  HTMLImageElement,
  { url: string; shape: Silhouette }
>();
/** Safari fires load before a decoding="async" photo is decoded, and a canvas read is then blank: read again once decoded. */
export function readPhoto(img: HTMLImageElement, read: () => void) {
  read();
  void img.decode().then(read, () => {});
}
export function silhouette(img: HTMLImageElement): Silhouette {
  const known = shapes.get(img);
  if (known?.url === img.currentSrc) return known.shape;
  const shape = fullShape(img.naturalWidth / img.naturalHeight || 0.85);
  // A single small alpha scan per decoded image. Opaque photographs use their entire frame.
  try {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(Math.min(64, 64 * shape.aspect)));
    c.height = Math.max(1, Math.round(c.width / shape.aspect));
    c.height = Math.min(64, c.height);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      let l = c.width,
        r = -1,
        t = c.height,
        b = -1;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++)
          if (rgba[(y * c.width + x) * 4 + 3] > 32) {
            l = Math.min(l, x);
            r = Math.max(r, x);
            t = Math.min(t, y);
            b = Math.max(b, y);
          }
      if (r < l || b < t) return shape; // Blank: not decoded yet, so not remembered.
      Object.assign(shape, {
        left: l / c.width,
        top: t / c.height,
        width: (r - l + 1) / c.width,
        height: (b - t + 1) / c.height,
      });
    }
  } catch {
    /* Cross-origin photos still have a usable aspect ratio. */
  }
  shapes.set(img, { url: img.currentSrc, shape });
  return shape;
}
const clamp = (x: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, x));
export function composeLayout(
  items: Piece[],
  width: number,
  height: number,
  spread = 1,
  fixed: Record<string, { x: number; y: number }> = {},
  composition: 'studio' | 'home' = 'studio',
): Record<string, Pose> {
  const result: Record<string, Pose> = {};
  if (!items.length || width <= 0 || height <= 0) return result;
  const dense = items.length > 7,
    columns = Math.ceil(Math.sqrt((items.length * width) / height)),
    rows = Math.ceil(items.length / columns);
  const hasOuter = items.some((p) => p.category === '아우터'),
    hasLower = items.some((p) => p.category === '하의');
  const seen = new Set<string>(),
    placed: { x: number; y: number; w: number; h: number; cat: string }[] = [];
  const placement = composition === 'home' ? homeAnchors : anchors;
  const ordered = [...items].sort(
    (a, b) =>
      Number(!!fixed[b.id]) - Number(!!fixed[a.id]) ||
      (anchors[a.category]?.[5] ?? 6) - (anchors[b.category]?.[5] ?? 6) ||
      a.id.localeCompare(b.id),
  );
  ordered.forEach((piece, i) => {
    const [ax, ay, aw, ah, angle, layer] =
      placement[piece.category] ?? placement.기타!;
    let u = ax,
      v = ay,
      w = aw * width,
      h = ah * height;
    if (items.length === 1) {
      u = v = 0.5;
      w = (composition === 'home' ? 0.59 : 0.72) * width;
      h = (composition === 'home' ? 0.56 : 0.79) * height;
    } else if (dense) {
      // A short last row is centred under the others instead of hanging off the left edge.
      const row = Math.floor(i / columns), inRow = row === rows - 1 ? items.length - row * columns : columns;
      u = ((i % columns) + 0.5 + (columns - inRow) / 2) / columns;
      v = (Math.floor(i / columns) + 0.5) / rows;
      w = (width * 0.84) / columns;
      h = (height * 0.86) / rows;
    } else {
      if (piece.category === '상의' && !hasOuter) {
        u = composition==='home'&&hasLower ? .50 : .46;
        v = hasLower ? 0.28 : 0.44;
      }
      if (
        piece.category === '아우터' &&
        !items.some((p) => p.category === '상의' || p.category === '원피스')
      ) {
        u = 0.43;
        v = 0.34;
      }
      if(composition==='home'&&!hasOuter&&piece.category==='하의')u=.50;
      if (seen.has(piece.category)) {
        u = 1 - u;
        v += 0.12;
        w *= 0.82;
        h *= 0.82;
      }
    }
    seen.add(piece.category);
    const shape = piece.shape ?? fullShape(),
      ratio = (shape.aspect * shape.width) / shape.height;
    w = Math.min(w, h * ratio);
    h = w / ratio;
    const pad = Math.min(width, height) * 0.032,
      a = ((dense ? 0 : angle) * Math.PI) / 180;
    const bw = Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h,
      bh = Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h;
    const preferred = fixed[piece.id],
      baseX = preferred?.x ?? width * (0.5 + (u - 0.5) * spread),
      baseY = preferred?.y ?? height * v;
    let best = Infinity,
      x = baseX,
      y = baseY;
    for (const [dx, dy] of preferred || dense
      ? [[0, 0]]
      : [
          [0, 0],
          [-0.09, 0],
          [0.09, 0],
          [0, -0.07],
          [0, 0.07],
          [-0.14, 0.09],
          [0.14, -0.09],
        ]) {
      const cx = clamp(baseX + dx! * width, pad + bw / 2, width - pad - bw / 2),
        cy = clamp(baseY + dy! * height, pad + bh / 2, height - pad - bh / 2);
      let cost = Math.hypot((cx - baseX) / width, (cy - baseY) / height) * 0.46;
      for (const p of placed) {
        const ix = Math.max(
          0,
          Math.min(cx + bw / 2, p.x + p.w / 2) -
            Math.max(cx - bw / 2, p.x - p.w / 2),
        );
        const iy = Math.max(
          0,
          Math.min(cy + bh / 2, p.y + p.h / 2) -
            Math.max(cy - bh / 2, p.y - p.h / 2),
        );
        const layered =
          (p.cat === '아우터' && ['상의', '원피스'].includes(piece.category)) ||
          (composition === 'home' && p.cat === '하의' && piece.category === '상의');
        cost += Math.max(
          0,
          (ix * iy) / Math.min(bw * bh, p.w * p.h) - (layered ? 0.26 : 0.045),
        );
      }
      if (cost < best) {
        best = cost;
        x = cx;
        y = cy;
      }
    }
    placed.push({ x, y, w: bw, h: bh, cat: piece.category });
    const iw = w / shape.width,
      ih = h / shape.height;
    result[piece.id] = {
      x: x + (0.5 - shape.left - shape.width / 2) * iw,
      y: y + (0.5 - shape.top - shape.height / 2) * ih,
      width: iw,
      height: ih,
      angle: dense ? 0 : angle,
      layer,
    };
  });
  // Translate the group together to balance visible fabric, never moving a manual anchor.
  const groupShift={x:0,y:0};
  if(items.length>1&&!dense&&!Object.keys(fixed).length){
    let area=0,wx=0,wy=0;
    for(const p of placed){const weight=p.w*p.h;area+=weight;wx+=p.x*weight;wy+=p.y*weight;}
    const dx=clamp((width*.5-wx/area)*.64,-Math.min(...placed.map(p=>p.x-p.w/2)),width-Math.max(...placed.map(p=>p.x+p.w/2)));
    const dy=clamp((height*.5-wy/area)*.64,-Math.min(...placed.map(p=>p.y-p.h/2)),height-Math.max(...placed.map(p=>p.y+p.h/2)));
    for(const p of Object.values(result)){p.x+=dx;p.y+=dy;}
    groupShift.x=dx;groupShift.y=dy;
  }
  if (!Object.keys(fixed).length && placed.length) {
    // Fit the visible silhouette as one composition, including the space between pieces. The group is
    // measured after the balancing shift, centred on the frame (vertically by its bounds, so a short look no
    // longer sits in the top half with an empty band below), and a small group may grow a little to use the
    // frame. Relative placement and overlaps are unchanged: one uniform scale about one point.
    const left=Math.min(...placed.map(p=>p.x-p.w/2))+groupShift.x,right=Math.max(...placed.map(p=>p.x+p.w/2))+groupShift.x;
    const top=Math.min(...placed.map(p=>p.y-p.h/2))+groupShift.y,bottom=Math.max(...placed.map(p=>p.y+p.h/2))+groupShift.y;
    const fill=composition==='home'?.84:.86;
    const scale=Math.min(dense?1:1.12,width*fill/(right-left),height*fill/(bottom-top));
    const cx=(left+right)/2,cy=(top+bottom)/2;
    for(const pose of Object.values(result)){
      pose.x=width/2+(pose.x-(dense?width/2:cx*.35+width/2*.65))*scale;
      pose.y=height/2+(pose.y-cy)*scale;
      pose.width*=scale;pose.height*=scale;
    }
  }
  return result;
}

/** Visible boxes of a layout (image boxes cut down to their silhouettes), for composition scoring. */
export function visibleBoxes(items: Piece[], poses: Record<string, Pose>): Box[] {
  return items.flatMap(p => { const q = poses[p.id]; if (!q) return []; const s = p.shape ?? fullShape();
    const w = q.width * s.width, h = q.height * s.height;
    const x = q.x + (s.left + s.width / 2 - .5) * q.width, y = q.y + (s.top + s.height / 2 - .5) * q.height;
    return [{ id: p.id, x, y, w, h, overlapAllowance: p.category === '아우터' || p.category === '상의' || p.category === '원피스' ? .26 : .05 }]; });
}
/**
 * Composition engine: score several candidate layouts and keep the best. Candidates are the anchored layout at
 * three spreads and, when a previous layout exists, a CONTINUITY candidate where every piece that was already on
 * the stage stays exactly where it was (only new pieces are placed). Changing the layout has a cost, so a swap
 * moves the rest only when keeping them in place would look clearly worse.
 */
export function composeBest(items: Piece[], width: number, height: number, spread = 1, fixed: Record<string, { x: number; y: number }> = {},
  composition: 'studio' | 'home' = 'studio', previous?: Record<string, Pose>, reserved: Frame['reserved'] = [], weights?: Partial<import('./core/layout/composition.ts').Weights>) {
  const frame: Frame = { w: width, h: height, reserved };
  const prevBoxes = previous ? visibleBoxes(items.filter(p => previous[p.id]), previous) : undefined;
  const candidates: { layout: Record<string, Pose>; boxes: Box[]; name: string }[] = [];
  if (previous && items.some(p => previous[p.id])) {
    const keep = { ...Object.fromEntries(items.filter(p => previous[p.id]).map(p => [p.id, { x: previous[p.id]!.x, y: previous[p.id]!.y }])), ...fixed };
    const kept = composeLayout(items, width, height, spread, keep, composition);
    for (const p of items) if (previous[p.id] && !fixed[p.id]) kept[p.id] = { ...previous[p.id]! };
    candidates.push({ layout: kept, boxes: visibleBoxes(items, kept), name: 'continuity' });
  }
  for (const s of [spread, spread * .92, spread * 1.08]) { const l = composeLayout(items, width, height, s, fixed, composition); candidates.push({ layout: l, boxes: visibleBoxes(items, l), name: 'spread ' + s.toFixed(2) }); }
  const r = chooseComposition(candidates, frame, prevBoxes, weights);
  return { layout: r.layout, chosen: candidates[r.index]!.name, scores: r.scores };
}
