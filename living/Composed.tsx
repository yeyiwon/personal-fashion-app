// A look laid out by the composition engine (outfitLayout.composeBest) and drawn with optical sizing. Pieces
// arrive with a staggered spring (from below, or from wherever `from` says), so a result appears in the space
// instead of being swapped in. Used wherever a whole look is shown: home, saved looks, travel days.
import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { composeBest } from '../outfitLayout';
import type { StudioGarment } from '../studio';
import { Weighted } from './Weighted';

export default function Composed({ items, height = 300, from = 'below', onPiece, selected, dim }: {
  items: StudioGarment[]; height?: number; from?: 'below' | 'none'; onPiece?: (id: string) => void; selected?: string | null; dim?: string[];
}) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(340);
  const reduced = useReducedMotion();
  useLayoutEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, []);
  const layout = useMemo(() => items.length ? composeBest(items.map(g => ({ id: g.id, category: g.category })), w, height, 1, {}, 'studio').layout : {}, [items.map(g => g.id).join(), w, height]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="lv-composed" ref={box} style={{ height }}>
    {items.map((g, i) => { const p = layout[g.id]; if (!p) return null; const Tag = onPiece ? motion.button : motion.span;
      return <Tag key={g.id} data-gid={g.id} className="lv-composed-piece" data-selected={selected === g.id || undefined} data-dim={dim?.includes(g.id) || undefined}
        {...(onPiece ? { type: 'button' as const, onClick: () => onPiece(g.id), 'aria-label': g.name, 'aria-pressed': selected === g.id } : { 'aria-hidden': true })}
        style={{ left: p.x - p.width / 2, top: p.y - p.height / 2, width: p.width, height: p.height, zIndex: p.layer }}
        initial={reduced || from === 'none' ? false : { opacity: 0, y: 60, scale: .6 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: p.angle }}
        transition={{ type: 'spring', stiffness: 260, damping: 19, delay: i * .07 }}><Weighted g={g} /></Tag>; })}
  </div>;
}
