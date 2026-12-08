// BELLO MCP server tools (PRODUCT). Read-only over a local BELLO export: no photos, no image data,
// no free-text notes beyond stated tastes. Wired to the CORE MCP server by scripts/bello-mcp.mjs.
import type { Garment } from '../domain';
import { fashionColor } from '../fashionColors';
import { analyzeShopping } from '../shoppingIntelligence';
import { executeOutfit } from './outfitAgent';
import { KnowledgeGraph, wardrobeIndex } from './knowledge';
import { matchProducts } from '../core/product/match';
import type { ServerTool } from '../core/mcp/server';
import type { JsonSchema } from '../core/mcp/schema';

export interface BelloData {
  garments: Garment[];
  outfits: { id: string; name: string; garmentIds: string[] }[];
  wear: { date: string; garmentIds: string[] }[];
  preferences: { style?: string; color?: string; fit?: string; tastes?: string[] };
}
/** Strips everything a tool must never return (photos, data URLs, purchase links with tracking). */
export function loadExport(json: unknown): BelloData {
  const j = (json ?? {}) as Record<string, unknown>;
  const garments = (Array.isArray(j.garments) ? j.garments : []).filter(g => g && typeof (g as Garment).id === 'string')
    .map(g => { const { image: _i, photo: _p, cutout: _c, ...rest } = g as Garment & { photo?: unknown; cutout?: unknown }; void _i; void _p; void _c; return rest as Garment; });
  const outfits = (Array.isArray(j.outfits) ? j.outfits : []).filter(o => o && Array.isArray((o as { garmentIds?: unknown }).garmentIds)) as BelloData['outfits'];
  const wear = (Array.isArray(j.wear) ? j.wear : []).filter(w => w && typeof (w as { date?: unknown }).date === 'string') as BelloData['wear'];
  const p = (j.preferences ?? {}) as BelloData['preferences'];
  return { garments, outfits, wear, preferences: { style: p.style, color: p.color, fit: p.fit, tastes: Array.isArray(p.tastes) ? p.tastes.slice(0, 20) : [] } };
}

const owned = (g: Garment) => (g.ownership ?? 'owned') === 'owned';
const brief = (g: Garment) => ({ id: g.id, name: g.name, category: g.category, color: fashionColor(g.color, g).name, ownership: g.ownership ?? 'owned' });
const str = (maxLength = 120): JsonSchema => ({ type: 'string', maxLength });
const obj = (properties: Record<string, JsonSchema>, required: string[] = []) => ({ type: 'object' as const, properties, required, additionalProperties: false });
const garmentList: JsonSchema = { type: 'array', maxItems: 40, items: obj({ id: str(80), name: str(), category: str(20), color: str(40), ownership: str(20) }, ['id', 'name']) };

export function belloServerTools(): ServerTool<BelloData>[] {
  return [
    { name: 'search_wardrobe', scope: 'read', description: '내 옷장(보유 옷)에서 이름·분류·색·소재·저장 코디로 찾는다. 사진은 반환하지 않는다.',
      inputSchema: obj({ query: str(), category: { type: 'string', enum: ['상의', '하의', '아우터', '원피스', '신발', '가방', '기타'] }, limit: { type: 'integer', minimum: 1, maximum: 40 } }, ['query']),
      outputSchema: obj({ count: { type: 'integer', minimum: 0 }, garments: garmentList }),
      handler: (a, d) => {
        const hits = wardrobeIndex(d).search(String(a.query), { k: Number(a.limit ?? 10), filter: m => m.ownership === 'owned' && (!a.category || m.category === a.category) })
          .filter(h => h.bm25 > 0 || h.vector >= 0.25);
        const list = hits.map(h => brief(d.garments.find(g => g.id === h.id)!));
        return { count: list.length, garments: list };
      } },
    { name: 'get_garment_details', scope: 'read', description: '옷 한 벌의 정보와 착용 횟수·마지막 착용일·저장 코디 수.',
      inputSchema: obj({ garment_id: str(80) }, ['garment_id']),
      handler: (a, d) => {
        const g = d.garments.find(x => x.id === a.garment_id); if (!g) throw new Error('없는 옷 id');
        const worn = d.wear.filter(w => w.garmentIds.includes(g.id)).map(w => w.date).sort();
        return { ...brief(g), material: g.material ?? null, season: g.season ?? null, brand: g.brand ?? null, worn: worn.length, last_worn: worn.at(-1) ?? null,
          saved_outfits: d.outfits.filter(o => o.garmentIds.includes(g.id)).length, price: g.price ?? null, price_note: g.price == null ? '가격 정보 없음' : '등록한 가격' };
      } },
    { name: 'search_saved_outfits', scope: 'read', description: '저장한 코디를 이름이나 포함된 옷으로 찾는다.',
      inputSchema: obj({ query: str() }),
      handler: (a, d) => {
        const q = String(a.query ?? '').trim();
        const rows = d.outfits.filter(o => !q || o.name.includes(q) || o.garmentIds.some(id => d.garments.find(g => g.id === id)?.name.includes(q))).slice(0, 20);
        return { count: rows.length, outfits: rows.map(o => ({ id: o.id, name: o.name, garments: o.garmentIds.flatMap(id => d.garments.find(g => g.id === id)?.name ?? []) })) };
      } },
    { name: 'get_wear_history', scope: 'read', description: '착용 기록(최근 순)과 많이 입은 옷.',
      inputSchema: obj({ days: { type: 'integer', minimum: 1, maximum: 365 } }),
      handler: (a, d) => {
        const days = Number(a.days ?? 90), from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
        const rows = d.wear.filter(w => w.date >= from).sort((x, y) => y.date.localeCompare(x.date));
        const count = new Map<string, number>(); for (const w of rows) for (const id of w.garmentIds) count.set(id, (count.get(id) ?? 0) + 1);
        return { days, records: rows.length, most_worn: [...count].sort((x, y) => y[1] - x[1]).slice(0, 8).flatMap(([id, n]) => { const g = d.garments.find(x => x.id === id); return g ? [{ ...brief(g), times: n }] : []; }) };
      } },
    { name: 'get_style_preferences', scope: 'read', description: '직접 말한 취향(stated)과 기록에서 추정한 취향(inferred)을 구분해 돌려준다.',
      inputSchema: obj({}),
      handler: (_a, d) => {
        const g = new KnowledgeGraph({ garments: d.garments, outfits: d.outfits, wear: d.wear, stated: { colors: d.preferences.color ? [fashionColor(d.preferences.color).name] : [], styles: d.preferences.style ? [d.preferences.style] : [] } });
        const p = g.preferences();
        return { stated: { ...p.stated.reduce((o, e) => ({ ...o, [e.rel]: [...((o as Record<string, string[]>)[e.rel] ?? []), e.to] }), {}), fit: d.preferences.fit ?? null, notes: d.preferences.tastes ?? [] },
          inferred: p.inferred.map(e => ({ relation: e.rel, value: e.to, share: +e.weight.toFixed(2) })), note: '추정은 기록 5일 이상일 때만, 사실처럼 말하지 말 것' };
      } },
    { name: 'search_wishlist', scope: 'read', description: '위시리스트(구매 후보)를 찾는다.',
      inputSchema: obj({ query: str() }),
      handler: (a, d) => {
        const q = String(a.query ?? '').trim();
        const rows = d.garments.filter(g => g.ownership === 'candidate' && (!q || [g.name, g.category, g.brand ?? ''].some(f => f.includes(q))));
        return { count: rows.length, items: rows.slice(0, 20).map(g => ({ ...brief(g), price: g.price ?? null })) };
      } },
    { name: 'compare_products', scope: 'read', description: '두 상품(옷 id)이 같은 상품·다른 색상·유사·같은 분류인지 판별한다(품번·페이지·이름 기준; 사진 비교는 앱에서).',
      inputSchema: obj({ a: str(80), b: str(80) }, ['a', 'b']),
      handler: (a, d) => {
        const x = d.garments.find(g => g.id === a.a), y = d.garments.find(g => g.id === a.b); if (!x || !y) throw new Error('없는 옷 id');
        const s = (g: Garment) => ({ url: g.product?.url, brand: g.brand ?? undefined, sku: g.product?.sku, title: g.name, category: g.category, color: fashionColor(g.color, g).name });
        const r = matchProducts(s(x), s(y));
        return { a: brief(x), b: brief(y), kind: r.kind, reasons: r.reasons };
      } },
    { name: 'analyze_compatibility', scope: 'read', description: '구매 후보와 보유 옷의 관계: 동일·유사·용도 겹침, 함께 만들 수 있는 코디. 점수나 만족도 예측은 없다.',
      inputSchema: obj({ candidate_id: str(80) }, ['candidate_id']),
      handler: (a, d) => {
        const c = d.garments.find(g => g.id === a.candidate_id); if (!c) throw new Error('없는 옷 id');
        const r = analyzeShopping(c, d.garments, {});
        const name = (id: string) => d.garments.find(g => g.id === id)?.name ?? id;
        return { candidate: brief(c), verdict: r.verdict, matches: r.matches.slice(0, 5).map(m => ({ kind: m.kind, garment: name(m.id), reasons: m.reasons })),
          looks: r.simulations.slice(0, 3).map(l => l.ids.map(name)), price: r.price ?? null, price_note: r.price ? '저장된 가격' : '확인된 가격 없음' };
      } },
    { name: 'recommend_outfits', scope: 'read', description: '보유 옷으로 코디를 만든다(제안만, 저장·변경하지 않음).',
      inputSchema: obj({ request: str(280), keep_ids: { type: 'array', maxItems: 6, items: str(80) } }, ['request']),
      handler: (a, d) => {
        const keep = ((a.keep_ids as string[] | undefined) ?? []).filter(id => d.garments.some(g => g.id === id && owned(g)));
        const out = executeOutfit(String(a.request), d.garments.filter(owned), { occasion: '일상', weather: '선선함' }, { style: d.preferences.style ?? '', color: d.preferences.color ?? '', signals: {} }, { lockedIds: keep });
        return { ok: out.ids.length > 0, garments: out.ids.flatMap(id => { const g = d.garments.find(x => x.id === id); return g ? [brief(g)] : []; }), message: out.message ?? '' };
      } },
  ];
}
