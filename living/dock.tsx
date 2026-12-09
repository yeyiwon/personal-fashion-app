// One floating control for the whole atelier. At rest it is the dock: four places joined into one pearl body, an
// ink lens sliding to the current one. When a screen offers tools (a focused garment, a chosen day, the canvas),
// the places draw together into a single back circle and the tools grow out of it — the same body, so moving
// between "where am I" and "what can I do here" is one continuous change of shape (core/shape via MorphBar).
import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import type { Segment } from '../ui/MorphBar';

export type ToolSeg = Omit<Segment, 'x' | 'w'> & { w: number | 'fill' };
export type DockTools = { tools: ToolSeg[]; back?: () => void; backLabel?: string };
type Reg = { ref: { current: DockTools | null }; bump: (sig: string | null) => void };
export const DockCtx = createContext<Reg | null>(null);

/** A screen offers tools while `tools` is non-null. `sig` must change whenever labels, layout or disabled states do. */
export function useDock(tools: DockTools | null, sig: string) {
  const reg = useContext(DockCtx);
  useLayoutEffect(() => { if (reg) reg.ref.current = tools; });
  const on = tools ? sig : null;
  useEffect(() => { reg?.bump(on); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; if (reg) { reg.ref.current = null; reg.bump(null); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Lay tools out left to right after the back circle; 'fill' widths share what is left. */
export function layTools(tools: ToolSeg[], W: number, start: number, gap = 8): Segment[] {
  const fixed = tools.reduce((s, t) => s + (t.w === 'fill' ? 0 : t.w), 0), fills = tools.filter(t => t.w === 'fill').length;
  const fillW = fills ? Math.max(56, (W - start - fixed - gap * tools.length) / fills) : 0;
  let x = start + gap;
  return tools.map(t => { const w = t.w === 'fill' ? fillW : t.w; const s = { ...t, x, w } as Segment; x += w + gap; return s; });
}
