// BELLO · Personal knowledge graph (PRODUCT). Built on demand from the records the app already
// keeps (garments, saved looks, wear, trips, stated tastes); no graph database. Every edge says
// where it comes from: `record` (a saved fact), `stated` (the person said it) or `inferred`
// (computed from records; may be wrong and is never presented as a fact).
import type { Garment } from '../domain';
import { fashionColor } from '../fashionColors';
import { HybridIndex, type RetrievalDoc } from '../core/agent/retrieval';

export type Basis = 'record' | 'stated' | 'inferred';
export type Relation = 'in_category' | 'has_color' | 'in_outfit' | 'worn_on' | 'worn_with' | 'similar_to' | 'planned_on' | 'prefers_color' | 'prefers_style';
export interface Edge { from: string; rel: Relation; to: string; basis: Basis; weight: number }
export interface GraphInput {
  garments: readonly Garment[];
  outfits?: readonly { id: string; name: string; garmentIds: string[] }[];
  wear?: readonly { date: string; garmentIds: string[] }[];
  trips?: readonly { id: string; days: string[]; lookOn: (date: string, period: 'day' | 'night') => string[] }[];
  /** colors / styles the person stated (preferences, memory notes) */
  stated?: { colors?: string[]; styles?: string[] };
}

const owned = (g: Garment) => (g.ownership ?? 'owned') === 'owned';

export class KnowledgeGraph {
  readonly edges: Edge[] = [];
  private out = new Map<string, Edge[]>();
  private byId: Map<string, Garment>;
  constructor(readonly input: GraphInput) {
    this.byId = new Map(input.garments.map(g => [g.id, g]));
    const add = (e: Edge) => { this.edges.push(e); (this.out.get(e.from) ?? this.out.set(e.from, []).get(e.from)!).push(e); };
    for (const g of input.garments) {
      add({ from: g.id, rel: 'in_category', to: g.category, basis: 'record', weight: 1 });
      add({ from: g.id, rel: 'has_color', to: fashionColor(g.color, g).name, basis: 'record', weight: 1 });
    }
    for (const o of input.outfits ?? []) for (const id of o.garmentIds) if (this.byId.has(id)) add({ from: id, rel: 'in_outfit', to: o.id, basis: 'record', weight: 1 });
    const pair = new Map<string, number>();
    for (const w of input.wear ?? []) {
      const ids = w.garmentIds.filter(id => this.byId.has(id));
      for (const id of ids) add({ from: id, rel: 'worn_on', to: w.date, basis: 'record', weight: 1 });
      for (const a of ids) for (const b of ids) if (a < b) pair.set(a + '|' + b, (pair.get(a + '|' + b) ?? 0) + 1);
    }
    for (const [k, n] of pair) { const [a, b] = k.split('|'); add({ from: a, rel: 'worn_with', to: b, basis: 'record', weight: n }); add({ from: b, rel: 'worn_with', to: a, basis: 'record', weight: n }); }
    for (const t of input.trips ?? []) for (const d of t.days) for (const id of t.lookOn(d, 'day')) if (this.byId.has(id)) add({ from: id, rel: 'planned_on', to: d, basis: 'record', weight: 1 });
    for (const c of input.stated?.colors ?? []) add({ from: 'me', rel: 'prefers_color', to: c, basis: 'stated', weight: 1 });
    for (const s of input.stated?.styles ?? []) add({ from: 'me', rel: 'prefers_style', to: s, basis: 'stated', weight: 1 });
    // Inferred color lean: share of worn days per color. Only with enough records (≥5 wear days).
    const days = input.wear?.length ?? 0;
    if (days >= 5) {
      const byColor = new Map<string, number>();
      for (const w of input.wear!) for (const c of new Set(w.garmentIds.flatMap(id => (this.byId.get(id) ? [fashionColor(this.byId.get(id)!.color, this.byId.get(id)!).name] : []))))
        byColor.set(c, (byColor.get(c) ?? 0) + 1);
      for (const [c, n] of byColor) if (n / days >= 0.4) add({ from: 'me', rel: 'prefers_color', to: c, basis: 'inferred', weight: n / days });
    }
  }
  neighbors(id: string, rel?: Relation) { return (this.out.get(id) ?? []).filter(e => !rel || e.rel === rel); }
  /** Garment ids worn within `days` before `today` (inclusive), most recent first. */
  recentlyWorn(today: string, days: number) {
    const from = shift(today, -days);
    const rows = [...(this.input.wear ?? [])].filter(w => w.date >= from && w.date <= today).sort((a, b) => b.date.localeCompare(a.date));
    return [...new Set(rows.flatMap(w => w.garmentIds.filter(id => this.byId.has(id))))];
  }
  /** Pieces most often worn together with `id` (record basis). */
  wornWith(id: string, k = 5) { return this.neighbors(id, 'worn_with').sort((a, b) => b.weight - a.weight).slice(0, k); }
  /** Stated and inferred preferences, kept apart; a stated one wins where both name the same color. */
  preferences() {
    const me = this.neighbors('me');
    const stated = me.filter(e => e.basis === 'stated');
    const inferred = me.filter(e => e.basis === 'inferred' && !stated.some(s => s.rel === e.rel && s.to === e.to));
    return { stated, inferred };
  }
  ownedIds() { return this.input.garments.filter(owned).map(g => g.id); }
}
function shift(date: string, days: number) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }

// ---- Wardrobe retrieval: the hybrid index over real garments; hits carry the real id.
export interface GarmentMeta { category: string; ownership: string; worn: number; lastWorn: string | null; outfits: number }
export function wardrobeIndex(input: GraphInput) {
  const wornCount = new Map<string, number>(), last = new Map<string, string>(), inLooks = new Map<string, string[]>();
  for (const w of input.wear ?? []) for (const id of w.garmentIds) { wornCount.set(id, (wornCount.get(id) ?? 0) + 1); if ((last.get(id) ?? '') < w.date) last.set(id, w.date); }
  for (const o of input.outfits ?? []) for (const id of o.garmentIds) (inLooks.get(id) ?? inLooks.set(id, []).get(id)!).push(o.name);
  const docs: RetrievalDoc<GarmentMeta>[] = input.garments.map(g => ({
    id: g.id,
    fields: {
      name: [g.name, 3], category: [g.category, 2], color: [fashionColor(g.color, g).name, 2],
      material: [g.material ?? '', 1], season: [g.season ?? '', 1], style: [g.style ?? '', 1], brand: [g.brand ?? '', 1],
      looks: [(inLooks.get(g.id) ?? []).join(' '), 1],
    },
    meta: { category: g.category, ownership: g.ownership ?? 'owned', worn: wornCount.get(g.id) ?? 0, lastWorn: last.get(g.id) ?? null, outfits: (inLooks.get(g.id) ?? []).length },
  }));
  return new HybridIndex(docs);
}
