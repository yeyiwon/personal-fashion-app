import { useMemo } from 'react';
import { useScopedState } from './studio';
import { localDate } from './lookEngine';
import { buildStyleMemory, recordSwap } from './styleMemory';
import type { Feedback, WearRow } from './outfitHarmony';

// Stated taste (agent.notes), learned affinity, wear dates and the user's swaps, kept apart.
export function useStyleMemory(enabled: boolean, inferred?: Record<string, number>) {
  const [notes] = useScopedState<string[]>('agent.notes', []);
  const [omitted] = useScopedState<string[]>('agent.omittedMemories', []);
  const [wear] = useScopedState<WearRow[]>('look.wear', []);
  const [feedback, setFeedback] = useScopedState<Feedback[]>('look.feedback', []);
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

