// Living Atelier · the gallery drum. Garments stand on an arc in perspective; you turn the arc with a finger and it
// keeps its momentum, then settles magnetically on the nearest piece (core physics `project`). Behind it the
// category is set as one very large word that slides against the garments (parallax) and spreads with speed.
// Transforms are written straight to the elements from one motion value, so turning costs no React renders.
import { haptic } from '../ui/haptics';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { project } from '../core/interaction/physics';
import type { StudioGarment } from '../studio';
import { Weighted } from './Weighted';

const STEP = 27, R = 470, PX = 128; // degrees between pieces, arc radius, finger pixels per piece

export default function Drum({ items, center, setCenter, open, picked, inLook, focusId, storeKey, word }: {
  items: StudioGarment[]; center: number; setCenter: (i: number) => void; open: (id: string) => void; picked: string | null; inLook: string[];
  focusId: string | null; storeKey: string; word: string;
}) {
  const reduced = useReducedMotion();
  const pos = useMotionValue(Math.min(items.length - 1, Number(sessionStorage.getItem(storeKey) ?? 0)));
  const els = useRef<(HTMLDivElement | null)[]>([]), type = useRef<HTMLSpanElement>(null), stage = useRef<HTMLDivElement>(null);
  const last = useRef({ x: 0, t: 0, v: 0, start: 0, moved: false, id: -1 });
  const shown = useRef(new Set<number>());

  const paint = (p: number) => {
    const v = pos.getVelocity();
    // Only pieces near the front are touched each frame; the ones that just left the window are hidden once.
    const lo = Math.max(0, Math.floor(p) - 5), hi = Math.min(els.current.length - 1, Math.ceil(p) + 5);
    for (const i of shown.current) if (i < lo || i > hi) { const el = els.current[i]; if (el) el.style.visibility = 'hidden'; }
    shown.current = new Set();
    for (let i = lo; i <= hi; i++) {
      const el = els.current[i]; if (!el) continue; const d = i - p, a = d * STEP * Math.PI / 180, far = Math.abs(d * STEP) > 96;
      el.style.visibility = far ? 'hidden' : 'visible'; if (far) continue; shown.current.add(i);
      const x = Math.sin(a) * R, z = (Math.cos(a) - 1) * R * 2.6, k = Math.min(1, Math.abs(d));
      el.style.transform = `translate3d(${x}px, ${-z * .06}px, ${z}px) rotateY(${-d * STEP * .5}deg) scale(${1 - Math.min(.4, Math.abs(d) * .16)})`;
      el.style.opacity = String(1 - Math.min(.8, Math.abs(d) * .3));
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.style.setProperty('--near', (1 - k).toFixed(3));
    }
    if (type.current) { type.current.style.transform = `translateX(${-p * 46}px)`; type.current.style.letterSpacing = `${Math.min(.5, Math.abs(v) * .012) - .06}em`; }
    const c = Math.max(0, Math.min(items.length - 1, Math.round(p)));
    if (c !== center) { setCenter(c); haptic('snap'); } // each piece passing the front ticks, like a detent
  };
  useLayoutEffect(() => { paint(pos.get()); return pos.on('change', paint); }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => sessionStorage.setItem(storeKey, String(Math.round(pos.get()))), [storeKey, pos]);
  useEffect(() => { if (pos.get() > items.length - 1) pos.set(Math.max(0, items.length - 1)); }, [items.length, pos]);

  const settle = (target: number, velocity = 0) => {
    const t = Math.max(0, Math.min(items.length - 1, Math.round(target)));
    sessionStorage.setItem(storeKey, String(t));
    if (reduced) { pos.set(t); return; }
    animate(pos, t, { type: 'spring', stiffness: 190, damping: 24, velocity });
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pos.stop(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    const hit = (e.target as HTMLElement).closest('[data-i]');
    last.current = { x: e.clientX, t: e.timeStamp, v: 0, start: e.clientX, moved: false, id: hit ? Number(hit.getAttribute('data-i')) : -1 };
  };
  const move = (e: PointerEvent) => {
    const l = last.current; if (!l.t) return;
    if (!l.moved && Math.abs(e.clientX - l.start) < 6) return; l.moved = true;
    const dx = e.clientX - l.x, dt = Math.max(1, e.timeStamp - l.t);
    let p = pos.get() - dx / PX; if (p < 0) p *= .5; if (p > items.length - 1) p = (items.length - 1) + (p - items.length + 1) * .5; // rubber at the ends
    pos.set(p); l.v = -dx / PX / dt * 1000; l.x = e.clientX; l.t = e.timeStamp;
  };
  const up = () => {
    const l = last.current; last.current = { ...l, t: 0 };
    if (!l.moved) { if (l.id < 0) return; if (l.id === Math.round(pos.get())) { haptic('selection'); open(items[l.id]!.id); } else settle(l.id); return; }
    settle(pos.get() + project(l.v, .985), l.v);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); settle(Math.round(pos.get()) + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); settle(Math.round(pos.get()) - 1); }
    if (e.key === 'Enter' && items[center]) open(items[center]!.id);
  };

  return <div className="lv-drum" ref={stage} role="listbox" tabIndex={0} aria-label={word + ' 옷, 좌우로 돌려 보기'} aria-activedescendant={items[center] ? 'lv-d-' + items[center]!.id : undefined}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
    <span className="lv-drum-word" aria-hidden="true"><span ref={type}>{word}</span></span>
    <i className="lv-plinth" aria-hidden="true" />
    <div className="lv-drum-space">
      {items.map((g, i) => <div key={g.id} id={'lv-d-' + g.id} role="option" aria-selected={i === center} aria-label={g.name} data-i={i} className="lv-drum-item" data-gid={g.id} data-picked={picked === g.id || undefined} data-in-look={inLook.includes(g.id) || undefined}
        ref={el => { els.current[i] = el; }}>
        {/* only the front piece carries a shared-layout id (it is the one that can open); 100+ projected nodes
            would be measured on every render */}
        {focusId !== g.id && (Math.abs(i - center) <= 1 ? <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={{ type: 'spring', stiffness: 380, damping: 38 }}><Weighted g={g} /></motion.span>
          : <span className="lv-photo"><Weighted g={g} /></span>)}
      </div>)}
    </div>
  </div>;
}
