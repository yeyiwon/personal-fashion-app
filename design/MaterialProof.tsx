import { useEffect, useRef, useState } from 'react';
import { Liquid, type Drop } from '../spaceLiquid';
import { mediaUrl } from '../media';
import type { Design } from './tokens';

const width = 240,
  height = 174;
function Comparison({ values }: { values: Design }) {
  const surfaces = useRef<HTMLDivElement>(null),
    latest = useRef(values),
    redraw = useRef<() => void>(() => {});
  const [backend, setBackend] = useState('');
  useEffect(() => {
    latest.current = values;
    redraw.current();
  }, [values]);
  useEffect(() => {
    const canvases = surfaces.current!.querySelectorAll('canvas');
    const scene = document.createElement('canvas');
    scene.width = width * 2;
    scene.height = height * 2;
    const ctx = scene.getContext('2d')!,
      photo = new Image();
    const liquid = new Liquid(canvases[3], () => latest.current);
    liquid.resize(width, height);
    setBackend(liquid.renderer);
    const lens: Drop = {
      x: 126,
      y: 86,
      hx: 70,
      hy: 44,
      radius: 44,
      weight: 1,
      dye: 0,
      frost: 0.035,
      group: 0,
    };
    const render = () => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.fillStyle = '#f7f6f1';
      ctx.fillRect(0, 0, width, height);
      if (photo.naturalWidth) ctx.drawImage(photo, 4, -4, 139, 184);
      const colors = ['#c57064', '#ced6cd', '#475968', '#e4bd83'];
      colors.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(138 + 6 * i, 0, 4, height);
      });
      ctx.fillStyle = '#242623';
      ctx.font = '550 14px system-ui';
      ctx.fillText('원단과 빛', 128, 82);
      for (let x = 172; x < 240; x += 5) {
        ctx.fillStyle = '#68706e';
        ctx.fillRect(x, 96, 0.8, 32);
      }
      for (let i = 0; i < 3; i++) {
        const canvas = canvases[i];
        canvas.width = width * 2;
        canvas.height = height * 2;
        const c = canvas.getContext('2d')!;
        c.setTransform(2, 0, 0, 2, 0, 0);
        c.drawImage(scene, 0, 0, width, height);
        if (i === 2) continue;
        c.save();
        c.beginPath();
        c.roundRect(56, 42, 140, 88, 44);
        if (i === 0) {
          c.shadowColor = '#726b674c';
          c.shadowBlur = 18;
          c.shadowOffsetY = 5;
          const g = c.createLinearGradient(104, 42, 130, 130);
          g.addColorStop(0, '#fff');
          g.addColorStop(1, '#d9d7d4');
          c.fillStyle = g;
          c.fill();
        } else {
          c.clip();
          c.filter = 'blur(7px)';
          c.drawImage(scene, 0, 0, width, height);
          c.filter = 'none';
          c.fillStyle = '#ffffff68';
          c.fillRect(0, 0, width, height);
        }
        c.restore();
      }
      liquid.draw([lens], (c) => c.drawImage(scene, 0, 0, width, height));
    };
    photo.onload = render;
    photo.src = mediaUrl('/media/stage/trucker.webp');
    redraw.current = render;
    render();
    return () => {
      redraw.current = () => {};
      photo.onload = null;
      liquid.destroy();
    };
  }, []);
  return (
    <div className="proof-grid" ref={surfaces}>
      {['클레이', '확산 유리', '광학 유리'].map((name, i) => (
        <figure key={name}>
          <div>
            <canvas aria-label={name} />
            {i === 2 && <canvas aria-hidden="true" />}
          </div>
          <figcaption>
            {name}
            {i === 2 && (
              <small>
                {backend === 'flat'
                  ? '렌더러 미지원'
                  : backend === 'webgl2'
                    ? 'WebGL 2'
                    : 'Canvas 2D'}
              </small>
            )}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
export default function MaterialProof({ values }: { values: Design }) {
  const [visible, setVisible] = useState(false);
  return (
    <details
      className="ds-proof"
      onToggle={(e) => setVisible(e.currentTarget.open)}
    >
      <summary>같은 배경에서 재질 비교</summary>
      {visible && <Comparison values={values} />}
    </details>
  );
}
