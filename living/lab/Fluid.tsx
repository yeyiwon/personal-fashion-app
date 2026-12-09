// Design A — Fluid Optical. The interface is a few pieces of thin glass resting on a pearl field. Glass bends the
// light that passes through it (backdrop blur + saturation + a rim and a specular that follow the finger), and the
// controls are one liquid body that divides into tools and runs back together (SDF smooth-min, MorphBar).
// The wardrobe itself is never boxed: garments float on the field; the chosen one opens IN PLACE, the grid flows round it.
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import MorphBar, { type Segment } from '../../ui/MorphBar';
import { SPRINGS } from '../../core/interaction/physics';
import { fashionColor } from '../../fashionColors';
import { Weighted } from '../Weighted';
import { shortDate } from '../data';
import { useWorkbench } from './useWorkbench';
import { Glyph } from './glyphs';

const spring = { type: 'spring', stiffness: 420, damping: 34, mass: .9 } as const;
const wobble = { type: 'spring', stiffness: 520, damping: 14, mass: .6 } as const;

export default function Fluid() {
  const w = useWorkbench();
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null), glass = useRef<HTMLDivElement>(null), rim = useRef<SVGPathElement>(null);
  const [mode, setMode] = useState<'swap' | null>(null);
  const sel = w.sel ? w.facts(w.sel) : null;

  // Light follows the finger: one pair of variables on the root, read by every glass surface.
  useEffect(() => {
    const el = root.current; if (!el || reduced) return;
    const move = (e: PointerEvent) => { el.style.setProperty('--lx', (e.clientX / innerWidth * 2 - 1).toFixed(3)); el.style.setProperty('--ly', (e.clientY / innerHeight * 2 - 1).toFixed(3)); };
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', move, { passive: true });
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', move); };
  }, [reduced]);
  useEffect(() => { if (w.sel) document.querySelector(`[data-fx="${CSS.escape(w.sel)}"]`)?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); }, [w.sel, reduced]);
  useEffect(() => setMode(null), [w.sel]);

  const segments = (W: number): Segment[] => {
    const M = 10, gap = 12;
    if (!sel) {
      const main = W - M * 2 - (w.canUndo ? 56 + gap : 0);
      return [
        { key: 'main', layer: 'light', x: M, w: main, as: 'div', content: <span className="fx-dock-look">{w.lookItems.slice(-4).map(g => <i key={g.id}><Weighted g={g} /></i>)}<b>{w.lookItems.length ? `코디 ${w.lookItems.length}벌` : `${w.shown.length}벌`}</b></span> },
        ...(w.canUndo ? [{ key: 'undo', layer: 'light' as const, x: W - M - 56, w: 56, as: 'button' as const, label: '되돌리기', onClick: () => { w.back(); }, content: <Glyph name="undo" />, emergeFrom: 'main' }] : []),
      ];
    }
    const id = sel.g.id, small = 56, wide = W - M * 2 - small * 3 - gap * 3;
    return [
      { as: 'button', key: 'close', layer: 'light', x: M, w: small, label: '닫기', onClick: () => w.select(null), content: <Glyph name="close" />, emergeFrom: 'main' },
      { as: 'button', key: 'pin', layer: sel.pinned ? 'ink' : 'light', x: M + small + gap, w: small, label: sel.pinned ? '고정 해제' : '고정', onClick: () => w.togglePin(id), content: <Glyph name="pin" filled={sel.pinned} />, emergeFrom: 'main', delay: 50 },
      { as: 'button', key: 'main', layer: 'ink', x: M + (small + gap) * 2, w: wide, label: sel.inLook ? '코디에서 빼기' : '코디에 더하기', onClick: () => w.toggleLook(id), content: <span className="fx-dock-cta">{sel.inLook ? '코디에서 빼기' : '코디에 더하기'}</span> },
      { as: 'button', key: 'swap', layer: mode === 'swap' ? 'ink' : 'light', x: W - M - small, w: small, label: '바꾸기', onClick: () => setMode(m => (m ? null : 'swap')), content: <Glyph name="swap" />, emergeFrom: 'main', delay: 100 },
    ];
  };
  const alts = sel && mode === 'swap' ? w.alternatives(sel.g.id, 4) : [];

  return <div className="fx" ref={root}>
    <div className="fx-field" aria-hidden="true"><i /><i /><i /></div>
    <header className="fx-head">
      <h1>옷장</h1>
      <Categories cats={w.cats} cat={w.cat} set={c => { w.select(null); w.setCat(c); }} />
    </header>
    <LayoutGroup>
      <motion.main className="fx-grid" layout transition={spring}>
        {w.shown.map(g => {
          const open = g.id === w.sel, f = open ? sel : null, tone = g.color ? fashionColor(g.color, g) : null;
          return <motion.article key={g.id} data-fx={g.id} layout transition={spring} className="fx-item" data-open={open || undefined}
            data-in={w.look.includes(g.id) || undefined} data-pin={w.pins.includes(g.id) || undefined}>
            <motion.button type="button" className="fx-photo" layout="position" aria-label={g.name} aria-expanded={open}
              onClick={() => w.select(open ? null : g.id)} whileTap={reduced ? undefined : { scale: .94, transition: wobble }}>
              {open ? <Turntable><Weighted g={g} /></Turntable> : <Weighted g={g} />}
              <span className="fx-contact" />
            </motion.button>
            <AnimatePresence initial={false}>
              {open && f && <motion.div key="info" className="fx-info fx-glass" initial={{ opacity: 0, x: 18, filter: 'blur(6px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, x: 12, filter: 'blur(4px)', transition: { duration: .14 } }} transition={{ ...spring, delay: .08 }}>
                <h2>{g.name}</h2>
                {tone && <p className="fx-tone"><i style={{ background: g.color } as CSSProperties} />{tone.name}</p>}
                <dl><div><dt>입은 날</dt><dd>{f.worn ? `${f.worn}일` : '아직 없음'}</dd></div>{f.last && <div><dt>마지막</dt><dd>{shortDate(f.last)}</dd></div>}</dl>
                {(f.inLook || f.pinned) && <p className="fx-state">{f.inLook && '코디에 있음'}{f.inLook && f.pinned && ' · '}{f.pinned && '고정됨'}</p>}
              </motion.div>}
            </AnimatePresence>
          </motion.article>;
        })}
      </motion.main>
    </LayoutGroup>

    <AnimatePresence>
      {sel && mode === 'swap' && !alts.length && <motion.p key="none" className="fx-none fx-glass" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>같은 종류의 다른 옷이 없어요</motion.p>}
      {alts.length > 0 && <motion.div className="fx-alts" key="alts" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .12 } }}>
        {alts.map((g, i) => <motion.button key={g.id} type="button" className="fx-drop fx-glass" aria-label={`${g.name}로 바꾸기`}
          initial={reduced ? false : { opacity: 0, y: 40, scaleX: .4, scaleY: 1.5 }} animate={{ opacity: 1, y: 0, scaleX: 1, scaleY: 1 }}
          exit={{ opacity: 0, y: 30, scale: .5 }} transition={{ ...wobble, delay: i * .045 }}
          onClick={() => { if (sel && w.look.includes(sel.g.id)) w.swap(sel.g.id, g.id); else w.select(g.id); }}>
          <Weighted g={g} />
        </motion.button>)}
      </motion.div>}
    </AnimatePresence>

    <nav className="fx-dock" aria-label="도구">
      <svg className="fx-dock-rim" aria-hidden="true" width="100%" height="72"><defs><linearGradient id="fx-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="1" /><stop offset=".5" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#1d2129" stopOpacity=".18" /></linearGradient></defs><path ref={rim} /></svg>
      <div className="fx-dock-glass" ref={glass} aria-hidden="true" />
      <MorphBar k={18} spring={SPRINGS.bloom} label="도구" segments={segments}
        onPaint={d => { if (glass.current) glass.current.style.clipPath = d ? `path('${d}')` : 'none'; rim.current?.setAttribute('d', d); }} />
    </nav>
  </div>;
}

/** Category lens: a liquid droplet that stretches toward the next choice before it settles. */
function Categories({ cats, cat, set }: { cats: string[]; cat: string; set: (c: string) => void }) {
  return <div className="fx-cats fx-glass" role="tablist">
    {cats.map(c => <button key={c} type="button" role="tab" aria-selected={c === cat} onClick={() => set(c)}>
      {c === cat && <motion.i layoutId="fx-cat-drop" className="fx-cat-drop" transition={{ type: 'spring', stiffness: 520, damping: 30 }} />}
      <span>{c}</span>
    </button>)}
  </div>;
}

/** Drag sideways to turn the garment in space; it springs back to face you. */
function Turntable({ children }: { children: React.ReactNode }) {
  const x = useMotionValue(0);
  const rotateY = useTransform(x, [-50, 50], [-58, 58]);
  const dragged = useRef(false);
  // a turn is not a tap: swallow the click that ends a drag so the piece stays open
  return <motion.span className="fx-turn" drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={.45} dragTransition={{ bounceStiffness: 380, bounceDamping: 18 }}
    onDragStart={() => { dragged.current = true; }} onDragEnd={() => setTimeout(() => { dragged.current = false; }, 0)}
    onClickCapture={e => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); } }}
    style={{ x, rotateY, touchAction: 'pan-y' }}>
    {children}
  </motion.span>;
}
