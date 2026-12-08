// HYBRID (docs/core/core-inventory.md): ranking candidates by the summed relations they form with the
// pieces that stay is generic (`rankByRelations`); the relations themselves (colour pairs, palette echo,
// style tags, saved/worn history) are fashion and come from outfitHarmony / lookEngine.
//
// Used by the coordination workspace for "AI 수정" on one piece: the rest of the look and every pinned
// piece stay; only the chosen slot is re-ranked. No model call, no invented score: every point carries the
// reason string and the garment IDs it is about, so the interface can show why a candidate is first.
import { colorPair, josa, paletteEcho, stylePair, type Reason } from './outfitHarmony.ts';
import type { Garment } from './domain.ts';

export type Relation<T> = (candidate: T, kept: T) => Reason | null;
export type Ranked<T> = { item: T; score: number; reasons: Reason[] };

/** CORE: score each candidate by the relations it forms with every kept item, plus optional per-item terms. */
export function rankByRelations<T extends { id: string }>(
  candidates: readonly T[],
  kept: readonly T[],
  relations: readonly Relation<T>[],
  extra: (candidate: T) => Reason[] = () => [],
): Ranked<T>[] {
  return candidates
    .map((item, index) => {
      const reasons: Reason[] = [];
      for (const other of kept) for (const relate of relations) {
        const reason = relate(item, other);
        if (reason) reasons.push(reason);
      }
      reasons.push(...extra(item));
      return { item, index, score: reasons.reduce((sum, r) => sum + r.points, 0), reasons };
    })
    // Stable: equal scores keep the closet order the person already knows.
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item, score, reasons }) => ({ item, score, reasons: [...reasons].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)) }));
}

type Piece = Pick<Garment, 'id' | 'name' | 'category' | 'color'> & Partial<Pick<Garment, 'material' | 'style' | 'season' | 'ownership' | 'palette' | 'colorLocked'>>;

/** PRODUCT: replacement candidates for one slot of a look, explained by colour, style and history. */
export function rankReplacements<T extends Piece>(
  candidates: readonly T[],
  kept: readonly T[],
  history: Record<string, number> = {},
): Ranked<T>[] {
  return rankByRelations(candidates, kept, [colorPair, paletteEcho, stylePair], item => {
    const times = history[item.id] ?? 0;
    // affinity(): +3 per saved look, +5 per worn record. Shown as a count, capped as a tie-breaker.
    return times > 0 ? [{ kind: 'inferred', text: `${josa(item.name, '는은')} 저장한 코디·착용 기록에 자주 들어갔어요`, ids: [item.id], points: Math.min(6, Math.round(times / 3)) }] : [];
  });
}
