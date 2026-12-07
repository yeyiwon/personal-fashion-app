// Context Builder (docs/ai/llm-step03.md): turns the work on screen and the person's data into the
// AgentContext the tools read. The model sees only the short brief (runAgent.contextBrief); the
// wardrobe, saved looks, records and trip are retrieved through read tools when a request needs them.
import { affinity, type Conditions } from '../../lookEngine';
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
}

export function buildAgentContext(i: BuildInput): AgentContext {
  const w = i.work, a = w?.actions;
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
      style: i.preferences?.style ?? '', color: i.preferences?.color ?? '',
      // Inferred taste comes from the person's own saved looks; it is off with personalization.
      signals: i.preferences ? affinity(i.outfits.map(o => ({ garmentIds: o.garmentIds })), []) : {},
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
