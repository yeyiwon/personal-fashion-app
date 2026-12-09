// One state for the three design directions, so they differ in form and motion only — never in what they can do.
// Every action writes the same stored state the product uses (living.look, living.pins, look.wear), with an undo stack.
import { useMemo, useState } from 'react';
import { useScopedState, useStudio, type StudioGarment } from '../../studio';
import { rankReplacements } from '../../replacementRanking';
import { haptic } from '../../ui/haptics';
import { wearStats, type WearEntry } from '../data';

type Snap = { look: string[]; pins: string[]; sel: string | null };

export function useWorkbench() {
  const { garments } = useStudio();
  const owned = useMemo(() => garments.filter(g => g.ownership !== 'candidate'), [garments]);
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [look, setLook] = useScopedState<string[]>('living.look', []);
  const [pins, setPins] = useScopedState<string[]>('living.pins', []);
  const [sel, setSel] = useState<string | null>(null);
  const [cat, setCat] = useState<string>('전체');
  const [undo, setUndo] = useState<Snap[]>([]);

  const byId = useMemo(() => new Map(owned.map(g => [g.id, g])), [owned]);
  const cats = useMemo(() => ['전체', ...Array.from(new Set(owned.map(g => g.category)))], [owned]);
  const shown = cat === '전체' ? owned : owned.filter(g => g.category === cat);
  const lookItems = look.map(id => byId.get(id)).filter(Boolean) as StudioGarment[];
  const save = () => setUndo(u => [...u.slice(-40), { look, pins, sel }]);

  const select = (id: string | null) => { if (id !== sel) haptic(id ? 'selection' : 'lightImpact'); setSel(id); };
  const togglePin = (id: string) => { save(); haptic('snap'); setPins(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); };
  const toggleLook = (id: string) => {
    save(); haptic(look.includes(id) ? 'lightImpact' : 'commit');
    setLook(l => (l.includes(id) ? l.filter(x => x !== id) : [...l.filter(x => byId.get(x)?.category !== byId.get(id)?.category || byId.get(id)?.category === '기타'), id]));
  };
  /** Best same-category replacement for `id`, ranked against the rest of the look (pinned pieces are never replaced). */
  const alternatives = (id: string, n = 4) => {
    const g = byId.get(id); if (!g) return [];
    const kept = lookItems.filter(x => x.id !== id);
    return rankReplacements(owned.filter(x => x.category === g.category && x.id !== id), kept).slice(0, n).map(r => r.item as StudioGarment);
  };
  const swap = (from: string, to?: string) => {
    if (pins.includes(from)) { haptic('warning'); return null; }
    const next = to ?? alternatives(from, 1)[0]?.id; if (!next) return null;
    save(); haptic('snap');
    setLook(l => (l.includes(from) ? l.map(x => (x === from ? next : x)) : l));
    setSel(next);
    return next;
  };
  const back = () => {
    const s = undo.at(-1); if (!s) return false;
    haptic('lightImpact'); setUndo(u => u.slice(0, -1)); setLook(s.look); setPins(s.pins); setSel(s.sel);
    return true;
  };
  const facts = (id: string) => {
    const g = byId.get(id); if (!g) return null;
    const w = wearStats(id, entries);
    return { g, worn: w.count, last: w.last, inLook: look.includes(id), pinned: pins.includes(id) };
  };
  return { owned, shown, cats, cat, setCat, byId, look, lookItems, pins, sel, select, togglePin, toggleLook, swap, alternatives, back, canUndo: undo.length > 0, facts };
}
export type Workbench = ReturnType<typeof useWorkbench>;
