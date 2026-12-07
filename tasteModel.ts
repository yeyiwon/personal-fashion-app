// Preference Intelligence (docs/ai/personal-intelligence.md).
// Turns what the person did into inferred taste, kept apart from what they said (agent.notes).
// - Each kind of action has its own weight: saving a look says more than wearing it, and wearing
//   something often may only mean it is the only coat; swaps and rejections count against.
// - Every event fades with a 45-day half-life, so taste can change.
// - Scores pass through tanh, so one action moves a piece a few points, never the whole ranking.
// - A feature the person removed ("이건 내 취향 아니야") is suppressed and never comes back.
// No model is trained; everything is derived from data BELLO already stores.
import { fashionColor } from './fashionColors';
import { josa, styleTags } from './outfitHarmony';
import type { Garment } from './domain';

export type TasteEventKind = 'saved' | 'worn' | 'accepted' | 'rejected' | 'pinned' | 'swapped_in' | 'swapped_out' | 'wishlisted' | 'liked' | 'disliked';
export interface TasteEvent {
  kind: TasteEventKind;
  ids: string[];
  /** YYYY-MM-DD; undated events (old data) fade as if a month old */
  at?: string;
  occasion?: string;
}

/** Per-action strength. Positive = towards, negative = away. Wearing is deliberately weak. */
export const EVENT_WEIGHT: Record<TasteEventKind, number> = {
  liked: 1, saved: 0.6, accepted: 0.5, swapped_in: 0.4, pinned: 0.35, wishlisted: 0.2, worn: 0.15,
  rejected: -0.5, swapped_out: -0.35, disliked: -1,
};
const HALF_LIFE_DAYS = 45, UNDATED_AGE = 30;

type Piece = Pick<Garment, 'id' | 'name' | 'category' | 'color'> & Partial<Pick<Garment, 'material' | 'style' | 'ownership'>>;
export type FeatureKind = 'garment' | 'color' | 'style' | 'material';
export interface Feature { key: string; kind: FeatureKind; label: string }

const day = (iso: string) => Date.parse(iso.slice(0, 10) + 'T12:00:00Z') / 86400000;
const STYLE_LABEL: Record<string, string> = { formal: '단정한 스타일', casual: '캐주얼', sporty: '스포티', dressy: '드레시한 스타일' };

export function featuresOf(g: Piece): Feature[] {
  const out: Feature[] = [{ key: 'g:' + g.id, kind: 'garment', label: g.name }];
  const color = fashionColor(g.color, g as Garment).name;
  if (color) out.push({ key: 'color:' + color, kind: 'color', label: color + ' 계열' });
  // STEP 05: a visible secondary color (stripes, color block) also says something about color taste.
  for (const c of ((g as Garment).palette ?? []).slice(1)) if (c.role === 'secondary' && c.ratio >= 0.2) {
    const name = fashionColor(c.hex).name;
    if (name && name !== color && !out.some(f => f.key === 'color:' + name)) out.push({ key: 'color:' + name, kind: 'color', label: name + ' 계열' });
  }
  for (const t of styleTags(g as Garment)) out.push({ key: 'style:' + t, kind: 'style', label: STYLE_LABEL[t] ?? t });
  if (g.style?.trim()) out.push({ key: 'style:' + g.style.trim(), kind: 'style', label: g.style.trim() });
  if (g.material?.trim()) out.push({ key: 'material:' + g.material.trim(), kind: 'material', label: g.material.trim() + ' 소재' });
  return out;
}

export interface TasteScore {
  key: string; kind: FeatureKind; label: string;
  /** decayed weighted sum */
  score: number;
  /** 0..1: how much evidence there is and how consistent it is */
  confidence: number;
  events: number;
  lastAt?: string;
  /** kinds of actions behind it, for the explanation */
  sources: TasteEventKind[];
}

export interface TasteModel {
  scores: Map<string, TasteScore>;
  /** events counted (after suppression) */
  evidence: number;
}

export function buildTaste(events: readonly TasteEvent[], garments: readonly Piece[], options: { today: string; suppressed?: readonly string[] }): TasteModel {
  const byId = new Map(garments.map(g => [g.id, g]));
  const suppressed = new Set(options.suppressed ?? []);
  const acc = new Map<string, { f: Feature; sum: number; abs: number; n: number; last?: string; sources: Set<TasteEventKind> }>();
  let evidence = 0;
  for (const e of events) {
    const pieces = e.ids.flatMap(id => byId.get(id) ?? []);
    if (!pieces.length) continue;
    evidence++;
    const age = e.at ? Math.max(0, day(options.today) - day(e.at)) : UNDATED_AGE;
    const w = EVENT_WEIGHT[e.kind] * 0.5 ** (age / HALF_LIFE_DAYS);
    // A look's attributes are shared among its pieces so a five-piece look does not count five colors fully.
    const share = 1 / Math.sqrt(pieces.length);
    for (const g of pieces) for (const f of featuresOf(g)) {
      if (suppressed.has(f.key)) continue;
      const part = f.kind === 'garment' ? w : w * share;
      const a = acc.get(f.key) ?? { f, sum: 0, abs: 0, n: 0, sources: new Set() };
      a.sum += part; a.abs += Math.abs(part); a.n++; a.sources.add(e.kind);
      if (e.at && (!a.last || e.at > a.last)) a.last = e.at;
      acc.set(f.key, a);
    }
  }
  const scores = new Map<string, TasteScore>();
  for (const [key, a] of acc) {
    const consistency = a.abs ? Math.abs(a.sum) / a.abs : 0;
    scores.set(key, { key, kind: a.f.kind, label: a.f.label, score: a.sum, confidence: (1 - Math.exp(-a.n / 3)) * consistency,
      events: a.n, lastAt: a.last, sources: [...a.sources] });
  }
  return { scores, evidence };
}

/** Engine points per garment (StyleMemory.inferred): garment evidence dominates, its color and style add a little. */
export function inferredPoints(model: TasteModel, garments: readonly Piece[]): Record<string, number> {
  const out: Record<string, number> = {};
  const s = (key: string) => model.scores.get(key)?.score ?? 0;
  for (const g of garments) {
    const fs = featuresOf(g);
    const styles = fs.filter(f => f.kind === 'style');
    const points = 16 * Math.tanh(s('g:' + g.id) / 2)
      + 4 * Math.tanh((fs.find(f => f.kind === 'color') ? s(fs.find(f => f.kind === 'color')!.key) : 0) / 3)
      + (styles.length ? 2 * styles.reduce((n, f) => n + Math.tanh(s(f.key) / 3), 0) / styles.length : 0);
    const clamped = Math.max(-12, Math.min(24, points));
    if (Math.abs(clamped) >= 0.5) out[g.id] = Math.round(clamped * 10) / 10;
  }
  return out;
}

/** What the profile may say: enough evidence, not suppressed, strongest first. */
export function inferredTastes(model: TasteModel, options: { minEvents?: number; minConfidence?: number; kinds?: FeatureKind[] } = {}) {
  const minEvents = options.minEvents ?? 3, minConfidence = options.minConfidence ?? 0.45;
  return [...model.scores.values()]
    .filter(t => t.events >= minEvents && t.confidence >= minConfidence && Math.abs(t.score) >= 0.4 && (!options.kinds || options.kinds.includes(t.kind)))
    .sort((a, b) => Math.abs(b.score) * b.confidence - Math.abs(a.score) * a.confidence);
}

// ---------------------------------------------------------------- events from data BELLO already stores
export interface StoredSignals {
  outfits?: readonly { garmentIds: string[]; createdAt?: string }[];
  favorites?: readonly string[][];
  wear?: readonly { date?: string; garmentIds: string[] }[];
  feedback?: readonly ({ kind: 'rejected' | 'accepted'; ids: string[]; at?: string } | { kind: 'swapped'; ids: string[]; removed: string; added: string; at?: string })[];
  /** agent.manual: how often the person picked a piece by hand (undated) */
  manual?: Record<string, number>;
  garments?: readonly Piece[];
  /** taste.events: actions logged from STEP 04 on (pins, likes, chat rejections) */
  logged?: readonly TasteEvent[];
  /** remembered looks the person excluded from recommendations */
  omittedLooks?: readonly string[];
}

export function eventsFrom(s: StoredSignals): TasteEvent[] {
  const out: TasteEvent[] = [];
  const omitted = new Set(s.omittedLooks ?? []);
  for (const o of s.outfits ?? []) out.push({ kind: 'saved', ids: o.garmentIds, at: o.createdAt?.slice(0, 10) });
  for (const ids of s.favorites ?? []) if (!omitted.has('look:' + ids.join('/'))) out.push({ kind: 'saved', ids });
  for (const w of s.wear ?? []) out.push({ kind: 'worn', ids: w.garmentIds, at: w.date });
  for (const f of s.feedback ?? []) {
    if (f.kind === 'swapped') {
      out.push({ kind: 'swapped_in', ids: [f.added], at: f.at }, { kind: 'swapped_out', ids: [f.removed], at: f.at });
    } else out.push({ kind: f.kind, ids: f.ids, at: f.at });
  }
  for (const [id, n] of Object.entries(s.manual ?? {})) for (let i = 0; i < Math.min(n, 6); i++) out.push({ kind: 'swapped_in', ids: [id] });
  for (const g of s.garments ?? []) if (g.ownership === 'candidate') out.push({ kind: 'wishlisted', ids: [g.id], at: (g as Garment).createdAt?.slice(0, 10) });
  out.push(...(s.logged ?? []));
  return out;
}

export const TASTE_LOG_LIMIT = 200;
export function logTaste(list: readonly TasteEvent[], event: TasteEvent): TasteEvent[] {
  return [...list, event].slice(-TASTE_LOG_LIMIT);
}

/** Plain-language statement and its basis, never stated as fact. */
const ACTION: Partial<Record<TasteEventKind, string>> = { saved: '저장', worn: '착용', accepted: '추천 수락', rejected: '추천 거절', pinned: '고정', swapped_in: '직접 고름', swapped_out: '교체해서 뺌', wishlisted: '위시리스트', liked: '좋아요', disliked: '싫어요' };
export function tasteStatement(t: TasteScore) {
  return t.score > 0 ? josa(t.label, '를을') + ' 자주 골라요' : josa(t.label, '는은') + ' 자주 바꾸거나 빼요';
}
export function tasteBasis(t: TasteScore) {
  const basis = t.sources.map(k => ACTION[k]).filter(Boolean).join('·');
  return `추정 · ${basis} ${t.events}건${t.lastAt ? ` · 최근 ${Number(t.lastAt.slice(5, 7))}/${Number(t.lastAt.slice(8))}` : ''}`;
}
export function explainTaste(t: TasteScore) {
  return `${tasteStatement(t)} · ${tasteBasis(t)}`;
}
