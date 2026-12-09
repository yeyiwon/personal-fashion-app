// Living Atelier · the hanging rail. A metal ring rail seen from slightly above; garments hang from it on hangers
// and travel round it with your finger. The rail never ends (it is a ring), the front piece faces you, the ones at
// the sides turn edge-on, every piece swings on its hook when the rail starts or stops (core/interaction/rail).
// Transforms are written straight to the DOM from one motion value + one rAF loop: turning costs no React renders,
// and only the pieces near the front are mounted (100+ garments stay cheap).
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { haptic } from '../ui/haptics';
import { project as fling } from '../core/interaction/physics';
import { anchor, railPath, swingStep, wrapDelta, type RailGeom, type Swing } from '../core/interaction/rail';
import type { StudioGarment } from '../studio';
import { Weighted } from './Weighted';

const STEP = 29, PX = 104, WINDOW = 4;   // degrees between hangers · finger px per hanger · pieces mounted each side
/** Hanging length by kind: a dress hangs longer than a shirt, trousers hang from a clip at the waist. */
const DROP: Record<string, number> = { 원피스: 300, 아우터: 250, 하의: 262, 상의: 214 };
/** Hanger width as a share of the garment box — roughly the shoulder (or waistband) width of that kind. */
const SPAN: Record<string, number> = { 원피스: .34, 아우터: .5, 상의: .5, 하의: .44 };
export const HANGABLE = new Set(['아우터', '상의', '하의', '원피스']);

export default function Rail({ items, center, setCenter, open, picked, inLook, focusId, storeKey, word }: {
  items: StudioGarment[]; center: number; setCenter: (i: number) => void; open: (id: string) => void; picked: string | null; inLook: string[];
  focusId: string | null; storeKey: string; word: string;
}) {
  const reduced = useReducedMotion();
  const n = items.length;
  const pos = useMotionValue(Number(sessionStorage.getItem(storeKey) ?? 0) % Math.max(1, n));
  const stage = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLDivElement>()), bobs = useRef(new Map<string, HTMLDivElement>());
  const swings = useRef(new Map<string, Swing>());
  const [W, setW] = useState(390);
  useLayoutEffect(() => { const el = stage.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  const geom: RailGeom = useMemo(() => ({ R: Math.min(300, W * .78), step: STEP, perspective: 620, originX: W / 2, originY: -40, railY: 46 }), [W]);
  const rail = useMemo(() => railPath(geom), [geom]);
  const ci = ((Math.round(pos.get()) % n) + n) % n;
  const mounted = useMemo(() => { const s: number[] = []; for (let k = -WINDOW; k <= WINDOW; k++) s.push(((center + k) % n + n) % n); return [...new Set(s)]; }, [center, n]);

  // geometry pass: hooks on the ring, garments radial, depth fading
  const paint = (p: number) => {
    for (const i of mounted) {
      const g = items[i]; const el = g && els.current.get(g.id); if (!el) continue;
      const d = wrapDelta(i, p, n), { a, x, z } = anchor(d, geom), deg = a * 180 / Math.PI;
      const hidden = Math.abs(deg) > 104;
      el.style.visibility = hidden ? 'hidden' : 'visible'; if (hidden) continue;
      el.style.transform = `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${deg.toFixed(1)}deg)`;
      el.style.zIndex = String(1000 - Math.round(Math.abs(d) * 10));
      el.style.setProperty('--near', Math.max(0, 1 - Math.abs(d)).toFixed(3));
      el.style.setProperty('--side', Math.min(1, Math.abs(deg) / 90).toFixed(3));
    }
    const c = ((Math.round(p) % n) + n) % n;
    if (c !== center) { setCenter(c); haptic('snap'); } // a detent as each hanger passes the front
  };
  useLayoutEffect(() => { paint(pos.get()); return pos.on('change', paint); }); // eslint-disable-line react-hooks/exhaustive-deps

  // physics pass: one loop, every visible hanger is a pendulum driven by the rail's acceleration
  useEffect(() => {
    if (reduced) return;
    let raf = 0, last = performance.now(), lastV = 0;
    const tick = (t: number) => {
      const dt = Math.min(1 / 30, (t - last) / 1000); last = t;
      const v = pos.getVelocity() * STEP;                     // deg/s along the ring
      const acc = (v - lastV) / Math.max(dt, 1e-3); lastV = v;
      let moving = Math.abs(v) > .5;
      for (const [id, bob] of bobs.current) {
        const s = swings.current.get(id) ?? { th: 0, w: 0 }; swings.current.set(id, s);
        const th = swingStep(s, acc, dt);
        if (Math.abs(th) > .05 || Math.abs(s.w) > .05) moving = true;
        bob.style.transform = `rotateZ(${th.toFixed(2)}deg) rotateY(${(th * .6).toFixed(2)}deg)`;
      }
      raf = requestAnimationFrame(tick); void moving;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pos, reduced]);
  useEffect(() => () => sessionStorage.setItem(storeKey, String(Math.round(pos.get()))), [storeKey, pos]);

  const settle = (target: number, velocity = 0) => {
    const t = Math.round(target);
    sessionStorage.setItem(storeKey, String(((t % n) + n) % n));
    if (reduced) { pos.set(t); return; }
    animate(pos, t, { type: 'spring', stiffness: 170, damping: 22, velocity });
  };
  const drag = useRef({ x: 0, t: 0, v: 0, start: 0, moved: false, id: '' });
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pos.stop(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-hid]');
    drag.current = { x: e.clientX, t: e.timeStamp, v: 0, start: e.clientX, moved: false, id: hit?.dataset.hid ?? '' };
  };
  const move = (e: PointerEvent) => {
    const l = drag.current; if (!l.t) return;
    if (!l.moved && Math.abs(e.clientX - l.start) < 6) return; l.moved = true;
    const dx = e.clientX - l.x, dt = Math.max(1, e.timeStamp - l.t);
    pos.set(pos.get() - dx / PX); l.v = -dx / PX / dt * 1000; l.x = e.clientX; l.t = e.timeStamp;
  };
  const up = () => {
    const l = drag.current; drag.current = { ...l, t: 0 };
    if (!l.moved) {
      if (!l.id) return; const i = items.findIndex(g => g.id === l.id); if (i < 0) return;
      const d = wrapDelta(i, pos.get(), n);
      if (Math.abs(d) < .5) { haptic('selection'); open(l.id); } else settle(pos.get() + d);
      return;
    }
    settle(pos.get() + fling(l.v, .985), l.v);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); settle(Math.round(pos.get()) + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); settle(Math.round(pos.get()) - 1); }
    if (e.key === 'Enter' && items[ci]) open(items[ci]!.id);
  };

  return <div className="lv-rail" ref={stage} role="listbox" tabIndex={0} aria-label={word + ' 옷걸이, 좌우로 돌려 보기'} aria-activedescendant={items[center] ? 'lv-r-' + items[center]!.id : undefined}
    style={{ perspectiveOrigin: `${geom.originX}px ${geom.originY}px`, perspective: geom.perspective + 'px' }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
    <i className="lv-rail-light" aria-hidden="true" />
    <svg className="lv-rail-bar" aria-hidden="true" width={W} height="160" viewBox={`0 0 ${W} 160`}>
      <defs><linearGradient id="lv-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6f7f9" /><stop offset=".35" stopColor="#b9bec7" /><stop offset=".6" stopColor="#7d838e" /><stop offset="1" stopColor="#c9cdd4" /></linearGradient></defs>
      <path d={rail} className="lv-rail-shadow" /><path d={rail} className="lv-rail-tube" /><path d={rail} className="lv-rail-shine" />
    </svg>
    <div className="lv-rail-ring" style={{ top: geom.railY }}>
      {mounted.map(i => { const g = items[i]!; const drop = DROP[g.category] ?? 230;
        return <div key={g.id} id={'lv-r-' + g.id} role="option" aria-selected={i === center} aria-label={g.name} data-hid={g.id} className="lv-hanger" data-gid={g.id} data-kind={g.category === '하의' ? 'clip' : 'wire'}
          data-picked={picked === g.id || undefined} data-in-look={inLook.includes(g.id) || undefined} style={{ ['--drop' as string]: drop + 'px', ['--span' as string]: String(SPAN[g.category] ?? .55) }}
          ref={el => { if (el) els.current.set(g.id, el); else els.current.delete(g.id); }}>
          <div className="lv-bob" ref={el => { if (el) bobs.current.set(g.id, el); else bobs.current.delete(g.id); }}>
            <Hook />
            {g.category !== '하의' && <Shoulders />}
            {focusId !== g.id && (i === center ? <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={{ type: 'spring', stiffness: 300, damping: 32 }}><Weighted g={g} hang floor={0} /></motion.span>
              : <span className="lv-photo"><Weighted g={g} hang floor={0} /></span>)}
            {g.category === '하의' && <Clips />}
          </div>
          <i className="lv-hanger-shadow" aria-hidden="true" />
        </div>; })}
    </div>
  </div>;
}

/* A hanger is three pieces so it can sit IN the garment instead of floating over it:
   the chrome hook wraps the rail and drops into the neckline; the wooden shoulders sit BEHIND the photo
   (seen only through the collar, as on a real rack); trousers get a bar with two clips over the waistband. */
function Hook() {
  return <svg className="lv-hook-svg" viewBox="0 0 24 40" aria-hidden="true">
    <defs><linearGradient id="lv-chrome" x1="0" x2="1"><stop offset="0" stopColor="#6d737c" /><stop offset=".45" stopColor="#e9ecf0" /><stop offset="1" stopColor="#80868f" /></linearGradient></defs>
    <path d="M12 40V17c0-2.4 1.6-3.6 3.4-4.8 2-1.3 3.1-2.9 3.1-5.2A6.5 6.5 0 0 0 6 7" />
  </svg>;
}
function Shoulders() {
  return <svg className="lv-shoulders" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="lv-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b88a5e" /><stop offset=".5" stopColor="#8a5f3b" /><stop offset="1" stopColor="#5e3e25" /></linearGradient></defs>
    <path d="M100 3C84 3 30 22 8 30c-6 2-6 8 0 8h184c6 0 6-6 0-8C170 22 116 3 100 3z" />
  </svg>;
}
function Clips() {
  return <span className="lv-clips" aria-hidden="true"><i /><b /><b /></span>;
}
