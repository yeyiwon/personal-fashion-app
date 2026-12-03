import { useEffect, useRef } from 'react';
import { Liquid } from '../../spaceLiquid';
import { finishes, finishOf } from '../../glassMaterial';
import { fissionPose } from '../../homeCommands';
import { clothImages, type Cloth } from './catalog';
import type { Design } from '../tokens';

// The visible cloth and the refraction sampler share exactly the same crop.
export default function FabricLens({ cloth, design, pulse }: { cloth: Cloth; design: Design; pulse: number }) {
  const base = useRef<HTMLCanvasElement>(null), optics = useRef<HTMLCanvasElement>(null);
  const current = useRef(design), repaint = useRef<() => void>(() => {});
  useEffect(() => { current.current = design; repaint.current(); }, [design]);
  useEffect(() => {
    const fabric = base.current!, lens = optics.current!, ctx = fabric.getContext('2d');
    if (!ctx) return;
    const photo = new Image();
    const liquid = new Liquid(lens, () => current.current);
    const compact = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0, valid = true;
    const draw = () => {
      cancelAnimationFrame(frame);
      if (!valid || !photo.naturalWidth) return;
      const w = fabric.clientWidth, h = fabric.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (fabric.width !== Math.round(w * dpr) || fabric.height !== Math.round(h * dpr)) {
        fabric.width = Math.round(w * dpr); fabric.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const design = current.current, finish = finishes[finishOf(design, 'menu')];
      const t = compact || !pulse ? 1 : Math.min(1, (performance.now() - start) / design.duration);
      const p = fissionPose(t, design, 300)[0];
      const iw = photo.naturalWidth, ih = photo.naturalHeight;
      const scale = Math.max(w / iw, h / ih);
      const cropX = (w - iw * scale) / 2, cropY = (h - ih * scale) / 2;
      ctx.fillStyle = cloth === 'silk' ? '#d3d1c7' : '#323334';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(photo, cropX, cropY, iw * scale, ih * scale);
      liquid.resize(w, h);
      const cx = w - 35, cy = h - 35;
      const drop = { x: cx, y: cy, hx: 22, hy: 22, radius: 22, weight: 1, dye: 0,
        frost: finish.diffusion, clearRim: finish.clearRim, group: 0 };
      // A small satellite separates and rejoins during a chapter change.
      const reach = Math.sin(Math.PI * p.phase);
      liquid.draw([drop, { ...drop, x: cx + p.x * .49 * reach, y: cy - p.y * .17 * reach,
        hx: 11, hy: 11, radius: 11, weight: reach }], c => c.drawImage(fabric, 0, 0, w, h), design.join);
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    repaint.current = draw;
    const ro = new ResizeObserver(draw);
    ro.observe(fabric);
    photo.onload = draw;
    photo.src = clothImages[cloth];
    return () => { valid = false; ro.disconnect(); photo.onload = null; cancelAnimationFrame(frame); liquid.destroy(); repaint.current = () => {}; };
  }, [cloth, pulse]);
  return <span className="ms-fabric" aria-hidden="true"><canvas ref={base} /><canvas ref={optics} /></span>;
}
