import {useId, useLayoutEffect, useRef} from 'react';
import {bindPlayer, duration, frame, gestureStart} from './brand/motion';

export function BelloMotion({gesture = false}: {gesture?: boolean}) {
  const host = useRef<HTMLSpanElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const container = host.current;
    if (!container) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const start = gesture ? gestureStart : 0;
    // The markup comes exclusively from the local, fixed-coordinate brand module.
    container.innerHTML = frame(start, id);
    const svg = container.querySelector('svg')!;
    svg.setAttribute('viewBox', gesture ? '84 65 152 94' : '67 61 186 115');
    const paint = bindPlayer(svg);
    let request = 0;
    const started = performance.now();
    function finish() {
      cancelAnimationFrame(request);
      paint(duration);
    }
    function tick(now:number) {
      const t = Math.min(duration, start + now - started);
      paint(t);
      if (t < duration) request = requestAnimationFrame(tick);
    }
    function checkVisibility() {
      if (document.hidden || reduced.matches) finish();
    }
    if (reduced.matches || document.hidden) finish();
    else request = requestAnimationFrame(tick);
    reduced.addEventListener('change', checkVisibility);
    document.addEventListener('visibilitychange', checkVisibility);
    return () => {
      cancelAnimationFrame(request);
      reduced.removeEventListener('change', checkVisibility);
      document.removeEventListener('visibilitychange', checkVisibility);
    };
  }, [id, gesture]);

  return <span ref={host} className="bello-motion" aria-hidden="true"/>;
}
