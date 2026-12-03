import { design } from './design/runtime';
import { useEffect, useRef, useState } from 'react';

// Only the curved rim bends the backdrop. The flat center has neutral R/G displacement.
export default function DockLens() {
  const ref = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(design.refraction / 2);
  const [map, setMap] = useState('');
  useEffect(() => {
    const dock = ref.current?.parentElement;
    if (!dock) return;
    let last = '';
    function shape() {
      if (!dock) return;
      const surface = dock.querySelector('b');
      if (!surface) return;
      const w = surface.clientWidth,
        h = surface.clientHeight;
      if (!w || !h) return;
      setScale(design.refraction / 2);
      const key = [w, h, design.thickness].join('|');
      if (key === last) return;
      last = key;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const pixels = ctx.createImageData(w, h),
        radius = h / 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x + 0.5 - Math.max(radius, Math.min(w - radius, x + 0.5));
          const dy = y + 0.5 - radius;
          const distance = Math.hypot(dx, dy),
            depth = radius - distance;
          const bend =
            Math.max(
              0,
              1 - Math.abs(depth - 3) / ((design.thickness * 6) / 7),
            ) ** 2;
          const i = (y * w + x) * 4;
          pixels.data[i] = 128 - (120 * bend * dx) / (distance || 1);
          pixels.data[i + 1] = 128 - (120 * bend * dy) / (distance || 1);
          pixels.data[i + 2] = 128;
          pixels.data[i + 3] = 255;
        }
      }
      ctx.putImageData(pixels, 0, 0);
      setMap(canvas.toDataURL());
    }
    const observer = new ResizeObserver(shape);
    observer.observe(dock);
    window.addEventListener('bello-design-change', shape);
    return () => {
      observer.disconnect();
      window.removeEventListener('bello-design-change', shape);
    };
  }, []);
  return (
    <svg
      ref={ref}
      className="dock-filter"
      aria-hidden="true"
      width="0"
      height="0"
    >
      <defs>
        <filter
          id="bello-dock-optics"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          {map && (
            <>
              <feImage
                href={map}
                x="0%"
                y="0%"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="normals"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="normals"
                scale={scale}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </>
          )}
        </filter>
      </defs>
    </svg>
  );
}
