import { useMemo } from 'react';
import { useScopedState, useStudio } from './studio';
import { localDate } from './lookEngine';
import { buildStyleMemory, recordSwap } from './styleMemory';
import { buildTaste, eventsFrom, inferredPoints, logTaste, type TasteEvent } from './tasteModel';
import type { Feedback, WearRow } from './outfitHarmony';
import { learnFeedback } from './learning/feedback';

/** Inferred taste from everything BELLO stores (tasteModel.ts). Off when personalization is off. */
export function useTasteModel(enabled = true) {
  const { garments, stylingGarments, outfits, mode } = useStudio();
  const [learn] = useScopedState('agent.learnEdits', false);
  const [wear] = useScopedState<WearRow[]>('look.wear', []);
  const [feedback] = useScopedState<Feedback[]>('look.feedback', []);
  const [manual] = useScopedState<Record<string, number>>('agent.manual', {});
  const [favorites] = useScopedState<string[][]>('agent.favorites', []);
  const [omitted] = useScopedState<string[]>('agent.omittedMemories', []);
  const [logged, setLogged] = useScopedState<TasteEvent[]>('taste.events', []);
  const [suppressed, setSuppressed] = useScopedState<string[]>('taste.suppressed', []);
  const today = localDate();
  const pool = stylingGarments.length ? stylingGarments : garments;
  const model = useMemo(() => buildTaste(enabled ? eventsFrom({ outfits, favorites, wear, feedback, manual: learn ? manual : undefined, garments: pool, logged, omittedLooks: omitted }) : [],
    pool, { today, suppressed }), [enabled, outfits, favorites, wear, feedback, learn, manual, pool, logged, omitted, today, suppressed]);
  const points = useMemo(() => inferredPoints(model, pool), [model, pool]);
  return {
    model, points,
    log: (event: Omit<TasteEvent, 'at'>) => { if (enabled) setLogged(list => logTaste(list, { ...event, at: localDate() })); learnFeedback(mode, event); },
    suppress: (key: string) => setSuppressed(list => [...new Set([...list, key])]),
    restore: (key: string) => setSuppressed(list => list.filter(k => k !== key)),
    suppressed,
  };
}

// Stated taste (agent.notes), learned taste (tasteModel), wear dates and the user's swaps, kept apart.
// `legacyInferred` is ignored: inferred taste now comes from the weighted, decaying taste model.
export function useStyleMemory(enabled: boolean, _legacyInferred?: Record<string, number>) {
  void _legacyInferred;
  const [notes] = useScopedState<string[]>('agent.notes', []);
  const [omitted] = useScopedState<string[]>('agent.omittedMemories', []);
  const [wear] = useScopedState<WearRow[]>('look.wear', []);
  const [feedback, setFeedback] = useScopedState<Feedback[]>('look.feedback', []);
  const { points: inferred } = useTasteModel(enabled);
  const today = localDate();
  const memory = useMemo(
    () => (enabled ? buildStyleMemory({ notes, omitted, wear, feedback, inferred, today }) : undefined),
    [enabled, notes, omitted, wear, feedback, inferred, today],
  );
  const swapped = (look: string[], removed: string, added: string) => {
    if (enabled) setFeedback(recordSwap(feedback, look, removed, added));
  };
  return { memory, swapped };
}
