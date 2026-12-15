// Builds a LearningSession from what the app knows at recommendation time. Pure apart from the clock:
// no storage, no DOM, so it is unit-testable and cheap to run off the interaction path.
import type { Garment } from '../domain';
import { lookKey, colorPair, paletteEcho, stylePair, styleTags, seasonMismatch, type WearRow, type Feedback } from '../outfitHarmony';
import { lab } from '../colorScience';
import { matchesOccasion, matchesWeather, recommendLooks, type Conditions, type LookOptions } from '../lookEngine';
import { candidateFeatures } from './features';
import { FEATURE_VERSION, POLICY_VERSION, SCHEMA_VERSION, type Candidate, type Category, type GarmentSnapshot, type LearningSession, type SessionContext, type Surface } from './contract';

export interface SnapshotInput {
  surface: Surface;
  garments: readonly Garment[];
  /** candidate outfits in the order the policy ranked them */
  candidates: readonly (readonly string[])[];
  conditions: Conditions;
  weatherSource: 'forecast' | 'default';
  options: LookOptions;           // the production options (memory, prefs, pins) used for these candidates
  wear: readonly WearRow[];
  feedback: readonly Feedback[];
  tastePoints: Record<string, number>;
  personalize: boolean;
  now?: Date;
  modelVersion?: string | null;
  comparison?:LearningSession['comparison'];
}

const DAY = 86_400_000;
const localDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function garmentSnapshot(g: Garment, input: SnapshotInput, today: number): GarmentSnapshot {
  const t = lab(g.color);
  const worn = input.wear.filter(w => w.garmentIds.includes(g.id) && w.date).map(w => Date.parse(w.date! + 'T12:00:00'));
  const recent = worn.filter(at => today - at <= 60 * DAY && at <= today + DAY);
  const last = worn.length ? Math.max(...worn) : null;
  return {
    category: g.category as Category,
    lab: { l: t.light, a: t.a, b: t.b, c: t.chroma, h: t.hue },
    styles: [...styleTags(g)], material: g.material ?? '',
    occasionMatch: matchesOccasion(g, input.conditions.occasion),
    weatherMatch: matchesWeather(g, input.conditions.weather),
    seasonMismatch: seasonMismatch(g, input.conditions.weather),
    owned: !g.ownership || g.ownership === 'owned',
    wear60: recent.length,
    daysSinceWorn: last === null ? null : Math.max(0, Math.round((today - last) / DAY)),
    prior: input.tastePoints[g.id] ?? 0,
    swappedOut: input.feedback.filter(f => f.kind === 'swapped' && f.removed === g.id).length,
  };
}

/** Score one exact outfit with the engine: every piece pinned, so the engine scores that outfit only. */
export function engineScore(items: Garment[], conditions: Conditions, options: LookOptions) {
  const ids = items.map(g => g.id);
  const [look] = recommendLooks(items, conditions, { ...options, locked: ids, exclude: [] }, 1);
  return look && look.ids.length === ids.length ? look.score : 0;
}
function harmonyOf(items: Garment[]) {
  let sum = 0;
  for (let i = 0; i < items.length; i++) for (let j = 0; j < i; j++)
    for (const r of [colorPair(items[j]!, items[i]!), paletteEcho(items[j]!, items[i]!), stylePair(items[j]!, items[i]!)]) if (r) sum += r.points;
  return sum;
}

export function buildSession(input: SnapshotInput): LearningSession {
  const now = input.now ?? new Date();
  const today = Date.parse(localDay(now) + 'T12:00:00');
  const byId = new Map(input.garments.map(g => [g.id, g]));
  const base: LookOptions = { useWeather: input.options.useWeather, candidates: 'include' };
  const used = new Set(input.candidates.flat());
  const garments = Object.fromEntries([...used].flatMap(id => { const g = byId.get(id); return g ? [[id, garmentSnapshot(g, input, today)]] : []; }));
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  input.candidates.forEach((ids, rank) => {
    const items = ids.flatMap(id => byId.get(id) ?? []);
    const key = lookKey(items.map(g => g.id));
    if (!items.length || seen.has(key)) return;
    seen.add(key);
    const scores = { ruleScore: engineScore(items, input.conditions, { ...input.options, candidates: 'include' }), baseScore: engineScore(items, input.conditions, base), harmony: harmonyOf(items) };
    candidates.push({ candidateId: key, ids: items.map(g => g.id), rank, ...scores, features: candidateFeatures(items.map(g => g.id), garments, scores) });
  });
  const context: SessionContext = {
    occasion: input.conditions.occasion, weather: input.conditions.weather, weatherSource: input.weatherSource,
    date: localDay(now), hourBucket: Math.floor(now.getHours() / 4), pinnedIds: [...(input.options.locked ?? [])], personalize: input.personalize,
  };
  return { schemaVersion: SCHEMA_VERSION, sessionId: crypto.randomUUID(), surface: input.surface, comparison:input.comparison, createdAt: now.toISOString(),
    policyVersion: POLICY_VERSION, featureVersion: FEATURE_VERSION, modelVersion: input.modelVersion ?? null, context, candidates, garments };
}

/** Append one more candidate (e.g. a shuffle) to an existing session, with the next rank. */
export function addCandidate(session: LearningSession, ids: readonly string[], input: Omit<SnapshotInput, 'candidates' | 'surface'>) {
  const extra = buildSession({ ...input, surface: session.surface, candidates: [ids] });
  const c = extra.candidates[0];
  if (!c || session.candidates.some(x => x.candidateId === c.candidateId)) return { session, candidateId: c?.candidateId ?? null };
  return { session: { ...session, garments: { ...session.garments, ...extra.garments }, candidates: [...session.candidates, { ...c, rank: session.candidates.length }] }, candidateId: c.candidateId };
}
