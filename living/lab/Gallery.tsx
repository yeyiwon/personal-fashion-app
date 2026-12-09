// Design B — Spatial Gallery. The wardrobe is a curved rail in a lit room. Garments hang from hooks, swing with the
// rail's speed (a pendulum per piece), recede along the curve and cast soft shadows on the floor. Taking one off the
// rail brings it forward into the light; its tools hang from the hook as tags. Putting it back returns it to its hook.
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, useVelocity, type MotionValue } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { fashionColor } from '../../fashionColors';
import { fly } from '../../core/interaction/dom';
import type { StudioGarment } from '../../studio';
import { Weighted } from '../Weighted';
import { shortDate } from '../data';
import { useWorkbench } from './useWorkbench';
import { Glyph } from './glyphs';

const STEP = 11, R = 860, PX = 84;   // degrees between hooks, rail radius (px), drag px per hook

export default function Gallery() {
  const w = useWorkbench();
  const reduced = useReducedMotion();
  const offset = useMotionValue(0);
  const vel = useVelocity(offset);
  const swing = useSpring(useTransform(vel, v => Math.max(-16, Math.min(16, -v * 5))), { stiffness: 90, damping: 6, mass: .8 });
  const [front, setFront] = useState(0);
  const [swapFrom, setSwapFrom] = useState<string | null>(null);
  const items = w.shown, sel = w.sel ? w.facts(w.sel) : null;
  const alts = swapFrom ? new Set(w.alternatives(swapFrom, 4).map(g => g.id)) : null;
  useMotionValueEvent(offset, 'change', o => setFront(Math.max(0, Math.min(items.length - 1, Math.round(o)))));
  const to = (i: number) => animate(offset, Math.max(0, Math.min(items.length - 1, i)), reduced ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 24 });
  useEffect(() => { offset.set(0); setSwapFrom(null); }, [w.cat]); // eslint-disable-line react-hooks/exhaustive-deps

  // drag the rail; release keeps the momentum and comes to rest on a hook
  const drag = useRef<{ x: number; o: number; t: number; moved: boolean } | null>(null);
  const down = (e: React.PointerEvent) => { if (sel && !swapFrom) return; drag.current = { x: e.clientX, o: offset.get(), t: performance.now(), moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); offset.stop(); };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; const lim = items.length - 1, o = d.o - dx / PX; offset.set(o < 0 ? o * .35 : o > lim ? lim + (o - lim) * .35 : o); };
  const up = () => { const d = drag.current; drag.current = null; if (!d?.moved) return; const v = vel.get(); void to(Math.round(offset.get() + v * .22)); };

  const pick = (g: StudioGarment, i: number) => {
    if (drag.current?.moved) return;
    if (swapFrom) { if (alts?.has(g.id)) { if (w.look.includes(swapFrom)) w.swap(swapFrom, g.id); else w.select(g.id); setSwapFrom(null); } else void to(i); return; }
    if (i !== front) { void to(i); return; }
    w.select(g.id);
  };
  const addToLook = () => {
    if (!sel) return;
    const adding = !sel.inLook;
    const stage = document.querySelector('.gx-stage-photo'), slot = document.querySelector('.gx-shelf-end');
    w.toggleLook(sel.g.id);
    if (adding) { fly(stage, slot, { lift: 60, ms: 680 }); setTimeout(() => w.select(null), 120); }
  };
  const [none, setNone] = useState(false);
  const startSwap = () => { if (!sel) return; const id = sel.g.id; const first = w.alternatives(id, 1)[0]; if (!first) { setNone(true); setTimeout(() => setNone(false), 1800); return; } setSwapFrom(id); w.select(null); const i = items.findIndex(x => x.id === first?.id); if (i >= 0) void to(i); };

  return <div className="gx" data-stage={sel ? '' : undefined} data-swap={swapFrom ? '' : undefined}>
    <div className="gx-room" aria-hidden="true"><i className="gx-spot" /><i className="gx-floor" /></div>
    <header className="gx-wall">
      <p className="gx-kicker">옷장</p>
      <nav className="gx-cats">{w.cats.map(c => <button key={c} type="button" aria-pressed={c === w.cat} onClick={() => { w.select(null); w.setCat(c); }}>{c}</button>)}</nav>
      {swapFrom && <p className="gx-hint">비슷하게 어울리는 {w.byId.get(swapFrom)?.category}를 골라 주세요 <button type="button" onClick={() => setSwapFrom(null)}>그만두기</button></p>}
    </header>

    <section className="gx-scene" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="옷걸이">
      <svg className="gx-rail" viewBox="0 0 400 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 L400 6" /></svg>
      <div className="gx-stagewrap">
        {items.map((g, i) => <Hanger key={g.id} g={g} i={i} offset={offset} swing={swing} front={i === front} empty={g.id === w.sel}
          dim={!!alts && !alts.has(g.id)} cand={!!alts?.has(g.id)} inLook={w.look.includes(g.id)} pinned={w.pins.includes(g.id)} onPick={() => pick(g, i)} />)}
      </div>
    </section>

    <AnimatePresence>
      {sel && <motion.section key={sel.g.id} className="gx-stage" initial={false} exit={{ opacity: 0, transition: { duration: .2 } }}>
        <motion.div layoutId={'gx-' + sel.g.id} className="gx-stage-photo" transition={{ type: 'spring', stiffness: 210, damping: 24 }}>
          <Weighted g={sel.g} /><i className="gx-stage-shadow" />
        </motion.div>
        <div className="gx-tags">
          {([['pin', sel.pinned ? '고정됨' : '고정', () => w.togglePin(sel.g.id)], [sel.inLook ? 'remove' : 'add', sel.inLook ? '빼기' : '코디', addToLook], ['swap', '바꾸기', startSwap], ['close', '걸기', () => w.select(null)]] as const).map(([icon, label, act], k) =>
            <motion.button key={label} type="button" className="gx-tag" data-on={(icon === 'pin' && sel.pinned) || undefined} onClick={act}
              style={{ originX: .5, originY: 0 }} initial={reduced ? false : { rotate: -38 + k * 9, y: -30, opacity: 0 }} animate={{ rotate: 0, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 140, damping: 7, delay: .18 + k * .07 }} whileTap={{ rotate: 8 }}>
              <i className="gx-string" /><span><Glyph name={icon} variant="thread" filled={icon === 'pin' && sel.pinned} />{label}</span>
            </motion.button>)}
        </div>
        {none && <p className="gx-none">같은 종류의 다른 옷이 없어요</p>}
        <motion.div className="gx-placard" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .25, duration: .4 }}>
          <h2>{sel.g.name}</h2>
          <p>{[sel.g.color && fashionColor(sel.g.color, sel.g).name, sel.g.category, sel.worn ? `${sel.worn}일 입음` : '아직 안 입음', sel.last && `마지막 ${shortDate(sel.last)}`].filter(Boolean).join('   ')}</p>
        </motion.div>
      </motion.section>}
    </AnimatePresence>

    <footer className="gx-shelf" aria-label="이번 코디">
      <i className="gx-shelf-rail" aria-hidden="true" />
      <AnimatePresence initial={false}>
        {w.lookItems.map(g => <motion.button key={g.id} type="button" className="gx-mini" aria-label={g.name} layout initial={{ y: -20, opacity: 0, rotate: -10 }} animate={{ y: 0, opacity: 1, rotate: 0 }} exit={{ y: 30, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }} onClick={() => { const i = items.findIndex(x => x.id === g.id); if (i >= 0) { void to(i); setTimeout(() => w.select(g.id), 260); } }}>
          <Weighted g={g} />
        </motion.button>)}
      </AnimatePresence>
      <i className="gx-shelf-end" aria-hidden="true" />
      <span className="gx-shelf-label">{w.lookItems.length ? `코디 ${w.lookItems.length}` : '코디가 비어 있어요'}</span>
      {w.canUndo && <button type="button" className="gx-undo" onClick={() => w.back()} aria-label="되돌리기"><Glyph name="undo" variant="thread" /></button>}
    </footer>
  </div>;
}

function Hanger({ g, i, offset, swing, front, empty, dim, cand, inLook, pinned, onPick }: { g: StudioGarment; i: number; offset: MotionValue<number>; swing: MotionValue<number>; front: boolean; empty: boolean; dim: boolean; cand: boolean; inLook: boolean; pinned: boolean; onPick: () => void }) {
  const a = useTransform(offset, o => (i - o) * STEP);
  const transform = useTransform(a, d => { const r = d * Math.PI / 180; return `translate3d(${(R * Math.sin(r)).toFixed(1)}px, 0px, ${(-(R - R * Math.cos(r))).toFixed(1)}px) rotateY(${(-d * .45).toFixed(1)}deg)`; });
  const visible = useTransform(a, d => (Math.abs(d) > 84 ? 'hidden' : 'visible'));
  const shade = useTransform(a, d => Math.min(.5, Math.abs(d) / 160));
  const rot = useTransform(swing, s => s * (.8 + (i % 3) * .15));
  return <motion.div className="gx-hanger" style={{ transform, visibility: visible, '--shade': shade } as never} data-front={front || undefined} data-dim={dim || undefined} data-cand={cand || undefined}>
    <svg className="gx-hook" viewBox="0 0 40 30" aria-hidden="true"><path d="M20 2a4 4 0 1 1 3.6 4V10M20 10 3 26h34z" /></svg>
    <motion.button type="button" className="gx-garment" aria-label={g.name} onClick={onPick} style={{ rotate: rot, originY: 0 }}>
      {!empty && <motion.span layoutId={'gx-' + g.id} className="gx-photo" transition={{ type: 'spring', stiffness: 210, damping: 24 }}><Weighted g={g} hang floor={0} /></motion.span>}
      {(inLook || pinned) && !empty && <span className="gx-marks">{pinned && <i data-k="pin" />}{inLook && <i data-k="look" />}</span>}
    </motion.button>
    <i className="gx-floorshadow" />
  </motion.div>;
}
