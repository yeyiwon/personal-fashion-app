import {
  names,
  presets,
  validDesign,
  type Design,
  type Variant,
} from './tokens';
import type { Note } from './Preview';
export type Draft = {
  variant: Variant;
  designs: Record<Variant, Design>;
  notes: Record<Variant, Note[]>;
};
export const initial: Draft = {
  variant: 'A',
  designs: presets,
  notes: { A: [], B: [], C: [] },
};
export type Named = { id: string; name: string; draft: Draft };
export const draftKey = 'bello.design.draft.v1',
  libraryKey = 'bello.design.presets.v1';
function validNote(v: unknown): v is Note {
  if (!v || typeof v !== 'object') return false;
  const n = v as Note;
  return (
    typeof n.id === 'string' &&
    typeof n.text === 'string' &&
    [n.x, n.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    ['home', 'closet', 'wear', 'palette', 'menu-study'].includes(n.surface)
  );
}
export function validDraft(v: unknown): v is Draft {
  if (!v || typeof v !== 'object') return false;
  const d = v as Draft;
  return (
    Object.hasOwn(names, d.variant) &&
    Object.keys(presets).every((k) => {
      const key = k as Variant;
      return (
        validDesign(d.designs?.[key]) &&
        Array.isArray(d.notes?.[key]) &&
        d.notes[key].every(validNote)
      );
    })
  );
}
function upgrade(d: Draft): Draft {
  const designs = { ...d.designs };
  for (const key of Object.keys(presets) as Variant[])
    designs[key] = { ...presets[key], ...designs[key] };
  return { ...d, designs };
}
export function getDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
    return validDraft(d) ? upgrade(d) : initial;
  } catch {
    return initial;
  }
}
export function getLibrary(): Named[] {
  try {
    const v = JSON.parse(localStorage.getItem(libraryKey) ?? '[]');
    return Array.isArray(v)
      ? v.filter(
          (e) =>
            e &&
            typeof e.name === 'string' &&
            typeof e.id === 'string' &&
            validDraft(e.draft),
        ).map((e: Named) => ({ ...e, draft: upgrade(e.draft) }))
      : [];
  } catch {
    return [];
  }
}
export type History = { past: Draft[]; now: Draft; future: Draft[] };
export type Action =
  { type: 'edit'; value: Draft; merge?: boolean } | { type: 'undo' | 'redo' };
export function historyReducer(h: History, a: Action): History {
  if (a.type === 'edit')
    return {
      ...h,
      past: a.merge ? h.past : [...h.past.slice(-79), h.now],
      now: a.value,
      future: [],
    };
  if (a.type === 'undo' && h.past.length)
    return {
      past: h.past.slice(0, -1),
      now: h.past.at(-1)!,
      future: [h.now, ...h.future],
    };
  if (a.type === 'redo' && h.future.length)
    return {
      past: [...h.past, h.now],
      now: h.future[0],
      future: h.future.slice(1),
    };
  return h;
}
