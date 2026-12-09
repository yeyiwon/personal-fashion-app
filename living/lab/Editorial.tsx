// Design C — Experimental Editorial. The wardrobe is set like a printed spread: one huge kinetic word, an
// asymmetric composition whose rhythm comes from the content (category weight, how often a piece is worn),
// garments that break out of the grid, and selection shown graphically — an ink field the piece stands on.
// Tools are words. They come out of one black rule and go back into it.
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { fashionColor } from '../../fashionColors';
import type { StudioGarment } from '../../studio';
import { Weighted } from '../Weighted';
import { shortDate } from '../data';
import { useWorkbench } from './useWorkbench';
import { Glyph } from './glyphs';

const spring = { type: 'spring', stiffness: 300, damping: 32 } as const;

/** Content-driven rhythm: heavy pieces (coats, dresses) and the most-worn ones get the large slots. */
function rhythm(items: StudioGarment[], worn: (id: string) => number) {
  return items.map((g, i) => {
    const heavy = g.category === '아우터' || g.category === '원피스', hot = worn(g.id) >= 3;
    const size = i === 0 || (heavy && hot) ? 'L' : heavy || hot ? 'M' : 'S';
    return { g, size, shift: i % 3 === 1 ? 'down' : i % 5 === 3 ? 'up' : '' };
  });
}

export default function Editorial() {
  const w = useWorkbench();
  const reduced = useReducedMotion();
  const [swap, setSwap] = useState(false);
  const sel = w.sel ? w.facts(w.sel) : null;
  const laid = useMemo(() => rhythm(w.shown, id => w.facts(id)?.worn ?? 0), [w.shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const word = w.cat === '전체' ? '옷장' : w.cat;
  useEffect(() => setSwap(false), [w.sel]);
  useEffect(() => { if (w.sel) document.querySelector(`[data-ex="${CSS.escape(w.sel)}"]`)?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); }, [w.sel, reduced]);

  const tools = sel ? [
    { k: 'pin', label: sel.pinned ? '고정 풀기' : '고정', icon: 'pin' as const, on: sel.pinned, act: () => w.togglePin(sel.g.id) },
    { k: 'look', label: sel.inLook ? '코디에서 빼기' : '코디에 넣기', icon: sel.inLook ? 'remove' as const : 'add' as const, on: sel.inLook, act: () => w.toggleLook(sel.g.id) },
    { k: 'swap', label: '바꾸기', icon: 'swap' as const, on: swap, act: () => setSwap(s => !s) },
    { k: 'close', label: '접기', icon: 'close' as const, on: false, act: () => w.select(null) },
  ] : [];

  return <div className="ex">
    <header className="ex-mast">
      <KineticWord text={word} />
      <p className="ex-count"><b>{w.shown.length}</b><span>벌</span></p>
      <nav className="ex-cats">{w.cats.map(c => <button key={c} type="button" aria-pressed={c === w.cat} onClick={() => { w.select(null); w.setCat(c); }}>{c}</button>)}</nav>
    </header>

    <LayoutGroup>
      <main className="ex-spread">
        {laid.map(({ g, size, shift }) => {
          const open = g.id === w.sel, tone = g.color ? fashionColor(g.color, g) : null;
          return <motion.figure key={g.id} layout transition={spring} data-ex={g.id} className="ex-piece" data-size={open ? 'F' : size} data-shift={open ? '' : shift}
            data-in={w.look.includes(g.id) || undefined} data-pin={w.pins.includes(g.id) || undefined}>
            <AnimatePresence>{open && <motion.i key="field" className="ex-field" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} exit={{ scaleY: 0, transition: { duration: .2 } }} transition={{ type: 'spring', stiffness: 220, damping: 26 }} />}</AnimatePresence>
            <motion.button type="button" layout="position" className="ex-img" onClick={() => w.select(open ? null : g.id)} aria-expanded={open} aria-label={g.name}>
              <Weighted g={g} />
            </motion.button>
            <motion.figcaption layout="position">
              {open ? <KineticWord text={g.name} small /> : <span className="ex-cap">{g.name}</span>}
              {open && sel && <motion.dl className="ex-facts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .2 }}>
                <div><dt>입은 날</dt><dd>{sel.worn}</dd></div>
                {tone && <div><dt>색</dt><dd className="ex-tone"><i style={{ background: g.color }} />{tone.name}</dd></div>}
                <div><dt>마지막</dt><dd className="ex-small">{sel.last ? shortDate(sel.last) : '—'}</dd></div>
              </motion.dl>}
            </motion.figcaption>
            {open && <div className="ex-rule" role="toolbar" aria-label="도구">
              {tools.map((t, k) => <motion.button key={t.k} type="button" className="ex-tool" data-on={t.on || undefined} onClick={t.act}
                initial={reduced ? false : { x: -k * 78, scaleX: .2, opacity: 0 }} animate={{ x: 0, scaleX: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30, delay: .12 + k * .05 }}>
                <Glyph name={t.icon} variant="block" filled={t.on} /><span>{t.label}</span>
              </motion.button>)}
            </div>}
            {open && swap && <SwapList from={g.id} w={w} />}
          </motion.figure>;
        })}
      </main>
    </LayoutGroup>

    <section className="ex-look" aria-label="이번 코디">
      <h2>이번 코디<span>{w.lookItems.length}</span></h2>
      {w.lookItems.length ? <div className="ex-collage">
        <AnimatePresence initial={false}>{w.lookItems.map((g, i) => <motion.button key={g.id} type="button" layout className="ex-col" onClick={() => w.select(g.id)}
          style={{ zIndex: 10 - i }} initial={{ opacity: 0, y: 30, rotate: 6 }} animate={{ opacity: 1, y: 0, rotate: (i % 2 ? 3 : -2.5) }} exit={{ opacity: 0, scale: .8 }} transition={spring}>
          <Weighted g={g} /><span>{g.name}</span>{w.pins.includes(g.id) && <em>고정</em>}
        </motion.button>)}</AnimatePresence>
      </div> : <p className="ex-empty">옷을 펼치고 ‘코디에 넣기’를 누르면 여기에 모입니다.</p>}
    </section>

    <AnimatePresence>{w.canUndo && <motion.button key="undo" type="button" className="ex-undo" onClick={() => w.back()} initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} transition={spring}>
      <Glyph name="undo" variant="block" /><span>되돌리기</span></motion.button>}</AnimatePresence>
  </div>;
}

function SwapList({ from, w }: { from: string; w: ReturnType<typeof useWorkbench> }) {
  const alts = w.alternatives(from, 4);
  if (!alts.length) return <p className="ex-swap-empty">같은 종류의 다른 옷이 없어요.</p>;
  return <motion.ol className="ex-swap" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    {alts.map((g, i) => <motion.li key={g.id} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * .05, ...spring }}>
      <button type="button" onClick={() => { if (w.look.includes(from)) w.swap(from, g.id); else w.select(g.id); }}>
        <span className="ex-swap-img"><Weighted g={g} /></span><b>{g.name}</b>
      </button>
    </motion.li>)}
  </motion.ol>;
}

/** Letters rise into place one after another; a new word replaces the old one the same way. */
function KineticWord({ text, small }: { text: string; small?: boolean }) {
  const reduced = useReducedMotion();
  return <span className={small ? 'ex-word ex-word-s' : 'ex-word'} aria-label={text}>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={text} className="ex-word-in" aria-hidden="true">
        {text.split(' ').map((word, wi, all) => { const base = all.slice(0, wi).join(' ').length + (wi ? 1 : 0);
          return <span key={wi} className="ex-wd">{[...word].map((ch, j) => <motion.span key={j} className="ex-ch" initial={reduced ? false : { y: '105%', rotate: 8 }} animate={{ y: '0%', rotate: 0 }} exit={{ y: '-105%', transition: { duration: .18, delay: (base + j) * .015 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, delay: (base + j) * .035 }}>{ch}</motion.span>)}</span>; })}
      </motion.span>
    </AnimatePresence>
  </span>;
}
