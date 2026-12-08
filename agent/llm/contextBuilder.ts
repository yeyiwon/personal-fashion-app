// Context Builder (docs/ai/llm-step03.md): turns the work on screen and the person's data into the
// AgentContext the tools read. The model sees only the short brief (runAgent.contextBrief); the
// wardrobe, saved looks, records and trip are retrieved through read tools when a request needs them.
import { readPrices } from '../priceLog';
import { localDate, type Conditions } from '../../lookEngine';
import { buildTaste, eventsFrom, featuresOf, inferredPoints, type TasteEvent } from '../../tasteModel';
import { styleProfile } from '../../styleProfile';
import { memoryLines, memoryRecords, recall, type NoteMeta } from '../../memoryRecords';
import type { Garment } from '../../domain';
import type { WorkContext } from '../workContext';
import type { AgentContext } from './tools';
import { estimateTokens } from './router';
import type { ChatMessage } from './contract';

export interface BuildInput {
  work: WorkContext | null;
  garments: Garment[];
  outfits: { id: string; name: string; garmentIds: string[] }[];
  wear: { date: string; garmentIds: string[] }[];
  conditions: Conditions;
  /** explicit preferences; null when personalization is off */
  preferences: { style?: string; color?: string; tastes: string[] } | null;
  approvals: ReadonlySet<string>;
  /** STEP 04: what personal intelligence reads. Leave out when personalization is off. */
  personal?: {
    notes: string[]; muted: string[]; meta?: Record<string, NoteMeta>;
    favorites?: string[][]; manual?: Record<string, number>; learnEdits?: boolean;
    wear?: { id?: string; date: string; name?: string; note?: string; garmentIds: string[] }[];
    feedback?: { kind: 'rejected' | 'accepted'; ids: string[]; at?: string }[] | { kind: string; ids: string[]; removed?: string; added?: string; at?: string }[];
    trips?: { id: string; destination: string; start: string; end: string }[];
    logged?: TasteEvent[]; suppressed?: string[]; fit?: string; today?: string;
  };
  /** the request, so only relevant memories go into the brief */
  request?: string;
}

export function buildAgentContext(i: BuildInput): AgentContext {
  const w = i.work, a = w?.actions;
  const p = i.preferences ? i.personal : undefined;
  const today = p?.today ?? localDate();
  const taste = p ? buildTaste(eventsFrom({ outfits: i.outfits as never, favorites: p.favorites, wear: p.wear ?? i.wear, feedback: p.feedback as never,
    manual: p.learnEdits ? p.manual : undefined, garments: i.garments, logged: p.logged, omittedLooks: p.muted }), i.garments, { today, suppressed: p.suppressed }) : undefined;
  const name = (id: string) => i.garments.find(g => g.id === id)?.name;
  const records = p ? memoryRecords({ notes: p.notes, meta: p.meta, muted: p.muted, preferences: { style: i.preferences?.style, color: i.preferences?.color, fit: p.fit },
    favorites: p.favorites, wear: p.wear, trips: p.trips, purchases: i.garments, taste, garmentName: name }) : [];
  const focus = [w?.selection?.garmentId, ...(w?.outfit?.ids ?? [])].filter((x): x is string => !!x);
  const recalled = p && i.request ? recall(records, i.request, { today, garmentIds: focus, occasion: i.conditions.occasion, k: 3 }) : [];
  const pins = w?.outfit?.pinned ?? [];
  const tripData = w?.trip && a?.trip ? {
    id: w.trip.id, destination: w.label.replace(/^여행\s*·\s*/, '').split(' · ')[0] ?? '', start: a.trip.start, end: a.trip.end,
    date: w.trip.date, period: w.trip.period, days: a.trip.days, locked: a.trip.locked, lookOn: a.trip.lookOn,
  } : undefined;
  return {
    garments: i.garments,
    current: w?.outfit?.ids ?? [],
    pins,
    conditions: i.conditions,
    memory: {
      style: i.preferences?.style ?? '', color: i.preferences?.color ?? '', fit: p?.fit,
      // Inferred taste: weighted, decaying taste model (tasteModel.ts); off with personalization.
      signals: taste ? inferredPoints(taste, i.garments) : {},
    },
    tastes: i.preferences?.tastes ?? [],
    approvals: i.approvals,
    outfits: i.outfits,
    wear: i.wear,
    work: w ? { kind: w.kind, label: w.label, selectionId: w.selection?.garmentId, revision: w.revision } : undefined,
    trip: tripData,
    // Only weather the app actually knows: the trip's forecast climate or the condition the person set.
    weather: w?.trip?.climate ? { label: `여행지 예보 ${w.trip.climate}`, climate: w.trip.climate }
      : { label: `직접 설정한 날씨 ${i.conditions.weather}`, climate: i.conditions.weather },
    applyToTrip: a?.applyToTrip,
    undo: a?.undo,
    today,
    prices: readPrices(),
    leanOf: taste ? id => {
      const g = i.garments.find(x => x.id === id); if (!g) return null;
      const fs = featuresOf(g).filter(f => f.kind !== 'garment').map(f => taste.scores.get(f.key)).filter(x => !!x && x.events >= 3);
      return fs.length ? Math.round(Math.tanh(fs.reduce((n, x) => n + x!.score, 0) / 3) * 100) / 100 : null;
    } : undefined,
    profile: p ? () => {
      const prof = styleProfile({ garments: i.garments, wear: p.wear ?? [], notes: p.notes, muted: p.muted, preferences: { style: i.preferences?.style, fit: p.fit }, taste,
        trips: p.trips, feedback: p.feedback as never, today });
      return [
        ...prof.stated.map(l => ({ section: '직접 말한 취향', ...l })),
        ...prof.inferred.map(l => ({ section: '행동에서 추정', ...l })),
        ...prof.oftenWorn.map(l => ({ section: '자주 입은 옷', ...l })),
        ...Object.values(prof.byOccasion).map(l => ({ section: '상황별', ...l! })),
        ...Object.values(prof.bySeason).map(l => ({ section: '계절별', ...l! })),
        ...prof.avoid.map(l => ({ section: '자주 바꾼 옷', ...l })),
        ...[prof.shopping, prof.utilization, prof.recent].filter(Boolean).map(l => ({ section: '패턴', ...l! })),
      ].map(({ section, text, basis, enough }) => ({ section, text, basis, enough }));
    } : undefined,
    recall: p ? q => recall(records, q, { today, garmentIds: focus, occasion: i.conditions.occasion }).map(r => ({ type: r.record.type, text: r.record.text,
      confirmed: r.record.confirmed, confidence: r.record.confidence, source: r.record.source })) : undefined,
    briefMemories: memoryLines(recalled),
  };
}

/** Earlier turns for the model: user/assistant text only, newest first within a token budget. */
export function historyFrom(turns: { question: string; answer: string }[], budget = 1200): ChatMessage[] {
  const out: ChatMessage[] = [];
  let used = 0;
  for (const t of [...turns].reverse()) {
    const cost = estimateTokens(t.question) + estimateTokens(t.answer);
    if (used + cost > budget) break;
    used += cost;
    out.unshift({ role: 'user', content: t.question }, { role: 'assistant', content: t.answer });
  }
  return out;
}
