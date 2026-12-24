// Optical sizing. Product cutouts arrive with very different transparent margins, so drawing every file at the
// same box size makes a coat with tight margins look huge next to a shirt with wide ones. Once an image is
// decoded we read its visible silhouette (outfitLayout.silhouette — one small alpha scan, cached per image),
// then scale and shift the picture so the VISIBLE garment fills a category-relative share of the box and stands
// on the box floor. A bangle still reads smaller than a coat (WEIGHT), but by intent, not by file accident.
import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { GarmentPhoto } from '../presentation';
import { readPhoto, silhouette, type Silhouette } from '../outfitLayout';
import type { StudioGarment } from '../studio';

export const WEIGHT: Record<string, number> = { 아우터: .96, 원피스: .96, 하의: .92, 상의: .86, 가방: .66, 신발: .58, 기타: .46 };
const cache = new Map<string, Silhouette>();

export const Weighted = memo(function Weighted({ g, floor = .04, hang }: { g: StudioGarment; floor?: number; /** align to the top of the box (hanging) instead of standing on its floor */ hang?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<CSSProperties | undefined>(undefined);
  const k = WEIGHT[g.category] ?? .82;
  const measure = (img: HTMLImageElement | null) => {
    const el = box.current; if (!img || !el || !img.naturalWidth) return;
    const s = cache.get(g.id + img.currentSrc) ?? silhouette(img);
    if (s.width < 1 || s.height < 1) cache.set(g.id + img.currentSrc, s); // a full frame may be a photo not decoded yet
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const nw = img.naturalWidth, nh = img.naturalHeight, s0 = Math.min(W / nw, H / nh);
    const vw = s.width * nw * s0, vh = s.height * nh * s0;
    const sc = Math.min((W * k) / vw, (H * k) / vh, 3);
    const cx = (s.left + s.width / 2 - .5) * nw * s0, cy = (s.top + s.height / 2 - .5) * nh * s0;
    const targetY = hang ? -H / 2 + H * floor + (vh * sc) / 2 : H / 2 - H * floor - (vh * sc) / 2; // hang from the top, or stand on the floor
    const t = `translate(${((-cx * sc) / W * 100).toFixed(2)}%, ${((targetY - cy * sc) / H * 100).toFixed(2)}%) scale(${sc.toFixed(3)})`;
    setFit(f => (f?.transform === t ? f : { transform: t }));
  };
  // measure once per piece (and when its photo loads); never on every render — that would thrash layout
  useLayoutEffect(() => { const img = box.current?.querySelector('img'); if (img?.complete) readPhoto(img, () => measure(img)); }, [g.id, g.image, hang]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="lv-w" ref={box} data-fit={fit ? '' : undefined} style={fit ? ({ '--fit': fit.transform } as CSSProperties) : undefined}
    onLoadCapture={e => { const img = e.target as HTMLImageElement; readPhoto(img, () => measure(img)); }}>
    <GarmentPhoto item={g} cutout />
  </span>;
});
