// Builds the look engine's StyleMemory from what BELLO already stores, keeping what the user said
// (agent.notes) apart from what was learned (saved and worn looks) and from corrections (swaps).
import { stylingMemories } from './agent/declaredTaste';
import { fashionColor } from './fashionColors';
import type { Feedback, StyleMemory, WearRow } from './outfitHarmony';

export const FEEDBACK_LIMIT = 60;

export function buildStyleMemory(input: {
  notes?: string[];
  omitted?: string[];
  wear?: WearRow[];
  feedback?: Feedback[];
  inferred?: Record<string, number>;
  today?: string;
}): StyleMemory {
  const active = (input.notes ?? []).filter((note) => !(input.omitted ?? []).includes(note));
  return {
    explicit: stylingMemories(active),
    inferred: input.inferred,
    wear: input.wear,
    feedback: input.feedback,
    today: input.today,
    colorName: (g) => fashionColor(g.color, g).name,
  };
}

/** Record that the user replaced one piece of a suggested look. Newest last, bounded. */
export function recordSwap(list: Feedback[], look: string[], removed: string, added: string): Feedback[] {
  if (!removed || !added || removed === added) return list;
  const ids = look.map((id) => (id === removed ? added : id));
  return [...list, { kind: 'swapped' as const, ids, removed, added, at: new Date().toISOString().slice(0, 10) }].slice(-FEEDBACK_LIMIT);
}
