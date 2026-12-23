import {canWear} from "../../availability.ts";
import type { Garment } from '../../domain';
import { fashionColor } from '../../fashionColors';
import { matchesOccasion, occasions, climates, type Conditions } from '../../lookEngine';
import { analyzeShopping, purchaseFit } from '../../shoppingIntelligence';
import { executeOutfit, garmentTerms, match, wardrobeTools, type OutfitMemory } from '../outfitAgent';
import type { FieldSchema, ToolCall, ToolKind, ToolSchema, ToolSpec } from './contract';
import { KnowledgeGraph, wardrobeIndex } from '../knowledge';
import { stepKey } from '../../core/agent/taskState';
import { comparePrices, type PriceObservation } from '../../core/product/price';
import { matchProducts } from '../../core/product/match';
import { parseShopping } from '../shoppingQuery';
import { productKeyOf } from '../priceLog';

/** What a tool may see and change. Built by the UI from the current studio state. */
export interface AgentContext {
  garments: Garment[];
  /** garment IDs of the look on screen */
  current: string[];
  /** IDs the person pinned; every proposal must keep them */
  pins: string[];
  conditions: Conditions;
  memory: OutfitMemory;
  /** taste notes the person declared */
  tastes: string[];
  /** approvals issued by the UI for exact write payloads (see approvalKey) */
  approvals: ReadonlySet<string>;
  /** persists a saved look; supplied only by the UI */
  saveOutfit?: (name: string, ids: string[]) => Promise<{ id: string }>;
  // ---- STEP 03: data the read tools retrieve on demand (never sent to the model wholesale)
  /** saved looks */
  outfits?: { id: string; name: string; garmentIds: string[] }[];
  /** dated wear records */
  wear?: { date: string; garmentIds: string[] }[];
  /** the work on screen (agent/workContext.ts) */
  work?: { kind: string; label: string; selectionId?: string; revision: string };
  trip?: { id: string; destination: string; start: string; end: string; date: string; period: 'day' | 'night'; days: string[]; locked: string[];
    /** the look planned for a date */
    lookOn: (date: string, period: 'day' | 'night') => string[] };
  weather?: { label: string; climate: Conditions['weather'] } | null;
  /** applies a verified look to a trip date; supplied by the travel screen */
  applyToTrip?: (date: string, period: 'day' | 'night', ids: string[]) => { ok: boolean; message: string };
  /** steps the work on screen back once; supplied by screens with an undo history */
  undo?: () => { ok: boolean; message: string };
  // ---- STEP 04: personal intelligence (tasteModel, styleProfile, memoryRecords)
  today?: string;
  /** inferred lean (-1..1) for a garment's color and style; null without enough evidence */
  leanOf?: (garmentId: string) => number | null;
  /** profile lines with their basis (stated / inferred / record) and whether there is enough evidence */
  profile?: () => { section: string; text: string; basis: string; enough: boolean }[];
  /** relevant memories only; muted or deleted ones never appear */
  /** up to three memories relevant to this request, for the model brief */
  briefMemories?: string[];
  // ---- Shopping: price observations seen on seller pages, purchase registration, external search status
  prices?: PriceObservation[];
  /** turns a wishlist piece into an owned one; supplied by the UI */
  markPurchased?: (id: string, date: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  /** whether a verified external product search is connected (it is not, today) */
  externalSearch?: { available: boolean; reason: string };
  recall?: (query: string) => { type: string; text: string; confirmed: boolean; confidence: number; source: string }[];
}

export type ToolResult =
  | { ok: true; data: unknown }
  | { ok: false; code: 'invalid_arguments' | 'unknown_tool' | 'unknown_garment' | 'pin_violation' | 'needs_approval' | 'no_result' | 'not_allowed'; error: string };

/** A look the registry verified against the wardrobe and the pins. */
export interface Proposal {
  ids: string[];
  pins: string[];
  source: string;
}
/** Display data a tool result may carry; validated again by agent/uiBlocks.ts before it is shown. */
export type ToolBlock = Record<string, unknown> & { type: string };

export interface Executed {
  call: ToolCall;
  kind: ToolKind | 'unknown';
  result: ToolResult;
}

const id = (description: string): FieldSchema => ({ type: 'string', description, maxLength: 80 });
const ids = (description: string, maxItems = 8): FieldSchema => ({ type: 'array', description, items: { type: 'string', maxLength: 80 }, maxItems });

export const toolSpecs: ToolSpec[] = [
  {
    name: 'search_wardrobe',
    kind: 'read',
    description: '내 옷장에서 옷을 찾는다. 반환된 id만 다른 도구에 쓸 수 있다.',
    parameters: { type: 'object', properties: {
      query: { type: 'string', description: '한국어 검색어(예: "네이비 니트", "청바지 빼고")', maxLength: 120 },
      category: { type: 'string', enum: ['상의', '하의', '아우터', '원피스', '신발', '가방', '기타'] },
    } },
  },
  {
    name: 'get_preferences',
    kind: 'read',
    description: '저장된 취향(스타일, 선호 색, 핏, 자주 입은 옷, 직접 말한 취향)을 읽는다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'recommend_outfit',
    kind: 'propose',
    description: '옷장에서 코디를 만든다. 고정한 옷은 항상 유지된다. 결과 id가 화면에 표시된다.',
    parameters: { type: 'object', required: ['request'], properties: {
      request: { type: 'string', description: '사용자 요청 원문', maxLength: 280 },
      occasion: { type: 'string', enum: occasions },
      weather: { type: 'string', enum: climates },
      keep_ids: ids('반드시 포함할 옷 id(search_wardrobe 결과)', 6),
      exclude_recent_days: { type: 'string', enum: ['7', '14', '30'], description: '최근 n일 안에 입은 옷은 빼고 고른다(고정·keep_ids는 유지)' },
    } },
  },
  {
    name: 'plan_trip',
    kind: 'propose',
    description: '보고 있는 여행의 날짜별 코디 초안과 준비물(중복 없이)을 만든다. 잠긴 날짜는 그대로 둔다. 적용은 사용자가 화면에서 한다.',
    parameters: { type: 'object', properties: {
      request: { type: 'string', maxLength: 280 },
    } },
  },
  {
    name: 'get_packing_list',
    kind: 'read',
    description: '여행 날짜별 코디에 들어간 옷을 중복 없이 모은 준비물과 각 옷을 입는 날짜.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'replace_garment',
    kind: 'propose',
    description: '현재 코디의 옷 한 벌을 같은 분류의 다른 옷으로 바꾼다. 고정한 옷은 바꿀 수 없다.',
    parameters: { type: 'object', required: ['target_id'], properties: {
      target_id: id('바꿀 현재 코디의 옷 id'),
      replacement_id: id('대신 입을 옷 id(생략하면 같은 분류에서 고른다)'),
    } },
  },
  {
    name: 'set_pin',
    kind: 'propose',
    description: '현재 코디의 옷을 고정하거나 고정을 푼다.',
    parameters: { type: 'object', required: ['garment_id', 'pinned'], properties: {
      garment_id: id('현재 코디의 옷 id'),
      pinned: { type: 'boolean' },
    } },
  },
  {
    name: 'get_garment_details',
    kind: 'read',
    description: '옷 한 벌의 정보(분류, 색, 소재, 시즌, 보유 상태, 착용 횟수, 마지막 착용일, 저장 코디 수)를 읽는다.',
    parameters: { type: 'object', required: ['garment_id'], properties: { garment_id: id('옷 id') } },
  },
  {
    name: 'get_current_outfit',
    kind: 'read',
    description: '지금 화면의 작업 공간, 선택한 옷, 현재 코디와 고정한 옷을 읽는다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_saved_outfits',
    kind: 'read',
    description: '저장한 코디를 찾는다. 검색어는 코디 이름이나 옷 이름에 맞춘다. 여행·출근 같은 상황은 occasion으로 거른다.',
    parameters: { type: 'object', properties: {
      query: { type: 'string', maxLength: 80 },
      occasion: { type: 'string', enum: occasions },
    } },
  },
  {
    name: 'get_wear_history',
    kind: 'read',
    description: '착장 기록을 읽는다. garment_id를 주면 그 옷의 기록만, 없으면 최근 기록과 자주 입은 옷(most_worn), 가장 적게 입은 옷(least_worn)을 돌려준다. 한 종류만 물으면 category를, 적게 입은 옷을 물으면 rank=least를 준다.',
    parameters: { type: 'object', properties: { garment_id: id('옷 id'), rank: { type: 'string', enum: ['most', 'least'] }, category: { type: 'string', enum: ['상의', '하의', '아우터', '원피스', '신발', '가방', '기타'] }, limit: { type: 'string', enum: ['5', '10', '30'] } } },
  },
  {
    name: 'get_weather',
    kind: 'read',
    description: '앱이 이미 확인한 날씨를 읽는다. 확인한 날씨가 없으면 unknown을 돌려준다. 날씨를 지어내지 않는다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_trip_context',
    kind: 'read',
    description: '지금 보고 있는 여행의 목적지, 기간, 날짜별 코디, 선택한 날짜와 잠긴 날짜를 읽는다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_wishlist',
    kind: 'read',
    description: '위시리스트(아직 사지 않은 구매 후보) 상품을 읽는다. 보유한 옷과 구분된다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'add_garment',
    kind: 'propose',
    description: '현재 코디에 옷 한 벌을 더한다. 같은 분류의 옷이 있으면 고정되지 않은 쪽과 바꾼다.',
    parameters: { type: 'object', required: ['garment_id'], properties: { garment_id: id('더할 옷 id') } },
  },
  {
    name: 'remove_garment_from_outfit',
    kind: 'propose',
    description: '현재 코디에서 옷 한 벌을 뺀다. 옷장에서 지우는 것이 아니다. 고정한 옷은 뺄 수 없다.',
    parameters: { type: 'object', required: ['garment_id'], properties: { garment_id: id('뺄 옷 id') } },
  },
  {
    name: 'lock_garment',
    kind: 'propose',
    description: '현재 코디의 옷을 고정한다. 고정한 옷은 추천과 교체에서 바뀌지 않는다.',
    parameters: { type: 'object', required: ['garment_id'], properties: { garment_id: id('고정할 옷 id') } },
  },
  {
    name: 'unlock_garment',
    kind: 'propose',
    description: '옷의 고정을 푼다.',
    parameters: { type: 'object', required: ['garment_id'], properties: { garment_id: id('고정을 풀 옷 id') } },
  },
  {
    name: 'compare_garments',
    kind: 'read',
    description: '옷 2~3벌을 나란히 비교한다(색, 소재, 착용 횟수, 보유 상태).',
    parameters: { type: 'object', required: ['garment_ids'], properties: { garment_ids: ids('비교할 옷 id', 3) } },
  },
  {
    name: 'analyze_purchase',
    kind: 'read',
    description: '위시리스트 상품이 내 옷과 얼마나 어울리는지 본다: 함께 만들 수 있는 코디, 비슷한 보유 옷. 가격이나 재고는 다루지 않는다.',
    parameters: { type: 'object', required: ['candidate_id'], properties: { candidate_id: id('위시리스트 상품 id') } },
  },
  {
    name: 'apply_outfit_to_trip',
    kind: 'write',
    description: '코디를 여행의 한 날짜에 적용한다. 사용자가 화면에서 승인해야 한다. 날짜는 YYYY-MM-DD 또는 여행 n일차(day_number).',
    parameters: { type: 'object', properties: {
      date: { type: 'string', maxLength: 10 },
      day_number: { type: 'string', enum: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
      period: { type: 'string', enum: ['day', 'night'] },
      garment_ids: ids('적용할 옷 id(생략하면 현재 코디)', 8),
    } },
  },
  {
    name: 'undo_action',
    kind: 'write',
    description: '지금 화면의 마지막 코디 변경을 한 번 되돌린다.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_style_profile',
    kind: 'read',
    description: '사용자의 스타일 프로필(직접 말한 취향, 행동에서 추정한 취향, 착용 기록, 상황·계절별 경향). 근거와 데이터 충분 여부가 함께 온다. 추정은 사실처럼 말하지 말 것.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'recall_memory',
    kind: 'read',
    description: '이 요청과 관련된 기억만 찾는다(취향, 핏, 착장, 구매, 여행, 기억한 코디). 사용자가 지우거나 제외한 기억은 나오지 않는다.',
    parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string', maxLength: 120 } } },
  },
  {
    name: 'find_products',
    kind: 'read',
    description: '자연어 쇼핑 조건(분류·색·가격·소재·스타일·상황·보유 옷과의 관계·제외)을 읽고 확인된 상품(위시리스트·등록한 링크)에서 찾는다. 외부 판매처 검색이 연결되지 않았으면 그렇다고 돌려준다. 상품을 지어내지 말 것.',
    parameters: { type: 'object', required: ['request'], properties: { request: { type: 'string', maxLength: 280 } } },
  },
  {
    name: 'check_owned_similar',
    kind: 'read',
    description: '구매 후보와 같은 상품·다른 색상·비슷한 옷을 이미 갖고 있는지 확인한다(품번·상품 페이지·이름·분류·색).',
    parameters: { type: 'object', required: ['candidate_id'], properties: { candidate_id: id('위시리스트 상품 id') } },
  },
  {
    name: 'compare_prices',
    kind: 'read',
    description: '같은 상품(같은 품번 또는 같은 상품 페이지)으로 확인된 판매처 가격만 비교한다. 비슷한 상품 가격은 섞지 않는다. 확인 시각과 오래된 가격을 표시한다.',
    parameters: { type: 'object', required: ['candidate_id'], properties: { candidate_id: id('위시리스트 상품 id') } },
  },
  {
    name: 'add_purchase_to_wardrobe',
    kind: 'write',
    description: '구매한 위시리스트 상품을 보유 옷으로 옮긴다. 사용자가 화면에서 승인해야 한다.',
    parameters: { type: 'object', required: ['candidate_id'], properties: { candidate_id: id('위시리스트 상품 id'), date: { type: 'string', maxLength: 10 } } },
  },
  {
    name: 'save_outfit',
    kind: 'write',
    description: '코디를 저장한다. 사용자가 화면에서 저장을 승인한 경우에만 실행된다.',
    parameters: { type: 'object', required: ['name', 'garment_ids'], properties: {
      name: { type: 'string', maxLength: 40 },
      garment_ids: ids('저장할 옷 id', 8),
    } },
  },
];
const specs = new Map(toolSpecs.map(s => [s.name, s]));

/** Approval keys bind a write to its exact payload, so an approval cannot be reused for other garments. */
export const approvalKey = (tool: 'save_outfit' | 'apply_outfit_to_trip' | 'add_purchase_to_wardrobe', garmentIds: string[], target = '') => tool + ':' + (target ? target + ':' : '') + [...garmentIds].sort().join(',');

function validate(schema: ToolSchema, raw: string): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (raw.length > 4000) return { ok: false, error: '인자가 너무 깁니다.' };
  let value: unknown;
  try { value = raw.trim() ? JSON.parse(raw) : {}; } catch { return { ok: false, error: '인자가 JSON이 아닙니다.' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: '인자는 객체여야 합니다.' };
  const args = value as Record<string, unknown>;
  for (const key of Object.keys(args)) if (!schema.properties[key]) return { ok: false, error: `알 수 없는 인자: ${key}` };
  for (const key of schema.required ?? []) if (args[key] === undefined) return { ok: false, error: `필수 인자 누락: ${key}` };
  for (const [key, field] of Object.entries(schema.properties)) {
    const v = args[key];
    if (v === undefined) continue;
    if (field.type === 'boolean' && typeof v !== 'boolean') return { ok: false, error: `${key}는 true/false여야 합니다.` };
    if (field.type === 'string') {
      if (typeof v !== 'string') return { ok: false, error: `${key}는 문자열이어야 합니다.` };
      if (field.maxLength && v.length > field.maxLength) return { ok: false, error: `${key}가 너무 깁니다.` };
      if (field.enum && !field.enum.includes(v)) return { ok: false, error: `${key}는 ${field.enum.join(', ')} 중 하나여야 합니다.` };
    }
    if (field.type === 'array') {
      if (!Array.isArray(v) || v.length > field.maxItems || v.some(x => typeof x !== 'string' || (field.items.maxLength && x.length > field.items.maxLength)))
        return { ok: false, error: `${key}는 최대 ${field.maxItems}개의 문자열 배열이어야 합니다.` };
    }
  }
  return { ok: true, value: args };
}

/** Pieces across days, each once, in category order, with the dates it is worn. */
function packingOf(days: { date: string; ids: string[] }[], byId: Map<string, Garment>) {
  const order = ['아우터', '상의', '원피스', '하의', '신발', '가방', '기타'];
  const map = new Map<string, string[]>();
  for (const d of days) for (const id of new Set(d.ids)) if (byId.has(id)) (map.get(id) ?? map.set(id, []).get(id)!).push(d.date);
  return [...map].map(([id, dates]) => ({ id, days: dates })).sort((a, b) => order.indexOf(byId.get(a.id)!.category) - order.indexOf(byId.get(b.id)!.category));
}

const brief = (g: Garment) => ({ id: g.id, name: g.name, category: g.category, color: fashionColor(g.color).name, condition: g.condition });

/** Validated tool execution against one context. Keeps the latest verified proposal for the UI. */
export class ToolRegistry {
  proposal: Proposal | null = null;
  /** display blocks from successful tools, in call order */
  readonly blocks: ToolBlock[] = [];
  readonly log: Executed[] = [];
  private byId: Map<string, Garment>;
  constructor(private ctx: AgentContext) {
    this.byId = new Map(ctx.garments.map(g => [g.id, g]));
  }
  private look() { return this.proposal?.ids ?? this.ctx.current; }
  private pins() { return this.proposal?.pins ?? this.ctx.pins; }
  private reject(code: Exclude<ToolResult, { ok: true }>['code'], error: string): ToolResult { return { ok: false, code, error }; }
  private missing(list: string[]) { return list.filter(x => !this.byId.has(x)); }
  private _graph?: KnowledgeGraph; private _index?: ReturnType<typeof wardrobeIndex>;
  /** Built once per run, only when a tool needs it. */
  private graph() { return this._graph ??= new KnowledgeGraph({ garments: this.ctx.garments, outfits: this.ctx.outfits, wear: this.ctx.wear }); }
  private index() { return this._index ??= wardrobeIndex({ garments: this.ctx.garments, outfits: this.ctx.outfits, wear: this.ctx.wear }); }

  private done = new Map<string, ToolResult>();
  async execute(call: ToolCall): Promise<ToolResult> {
    const spec = specs.get(call.name);
    // The same call (name + arguments) in one run is answered from the first result, never executed twice.
    let key = call.name + ':' + call.arguments;
    try { key = stepKey(call.name, call.arguments.trim() ? JSON.parse(call.arguments) : {}); } catch { /* invalid JSON is rejected by run() */ }
    const repeat = this.done.get(key);
    if (repeat) { this.log.push({ call, kind: spec?.kind ?? 'unknown', result: repeat }); return repeat; }
    const result = spec ? await this.run(spec, call) : this.reject('unknown_tool', `없는 도구: ${call.name}`);
    if (result.ok || result.code !== 'needs_approval') this.done.set(key, result);
    this.log.push({ call, kind: spec?.kind ?? 'unknown', result });
    if (result.ok && spec?.kind === 'propose' && this.proposal) {
      // One look block per run: the latest verified proposal replaces earlier ones.
      const at = this.blocks.findIndex(b => b.type === 'outfit');
      const block = { type: 'outfit', ids: this.proposal.ids, pinned: this.proposal.pins.filter(x => this.proposal!.ids.includes(x)), revision: this.ctx.work?.revision ?? '' };
      if (at >= 0) this.blocks.splice(at, 1);
      this.blocks.push(block);
    }
    return result;
  }

  private async run(spec: ToolSpec, call: ToolCall): Promise<ToolResult> {
    const parsed = validate(spec.parameters, call.arguments);
    if (!parsed.ok) return this.reject('invalid_arguments', parsed.error);
    const a = parsed.value;
    const c = this.ctx;
    switch (spec.name) {
      case 'search_wardrobe': {
        const query = String(a.query ?? '');
        const terms = garmentTerms(query, c.garments);
        let found = wardrobeTools.search_wardrobe(c.garments, terms);
        const wanted = terms.filter(t => !t.exclude);
        if (wanted.length) found = found.filter(g => wanted.some(t => match(g, t) || (!t.color && g.category === t.value)));
        // Words the vocabulary does not know (데님, 울, a brand) still narrow the result; nothing matching means none.
        // Words the vocabulary does not know (데님, 울, a brand, a typo) go through the hybrid index
        // (BM25 + n-gram vector over name·category·color·material·saved looks); hits keep their real ids.
        let retrieved = false;
        if (!wanted.length && query.trim()) {
          const words = query.split(/[\s,·]+/).map(w => w.replace(/(이|가|은|는|을|를|도|만|랑|하고)$/, '').replace(/[?!.]/g, '')).filter(w => w.length >= 1 && !/^(아이템|옷|뭐|있어|있었나|찾아줘|보여줘|어떤|무슨|내|전부|다|있나|있니|몇|벌|소재|좀|혹시)$/.test(w));
          if (words.length) {
            const pool = new Set(found.map(g => g.id));
            const hits = this.index().search(words.join(' '), { k: 20, filter: m => m.ownership === 'owned' })
              .filter(h => pool.has(h.id) && (h.bm25 > 0 || h.vector >= 0.25));
            found = hits.map(h => this.byId.get(h.id)!);
            retrieved = true;
          }
        }
        if (a.category) found = found.filter(g => g.category === a.category);
        return { ok: true, data: { count: found.length, garments: found.slice(0, 20).map(brief), ...(retrieved ? { source: '옷장 검색(이름·분류·색·소재·저장 코디)' } : {}) } };
      }
      case 'get_preferences': {
        const signals = Object.entries(c.memory.signals).sort((x, y) => y[1] - x[1]).slice(0, 5)
          .flatMap(([gid]) => this.byId.get(gid)?.name ?? []);
        return { ok: true, data: { style: c.memory.style, color: fashionColor(c.memory.color).name, fit: c.memory.fit ?? null, likes: c.tastes.slice(-8), often_worn: signals } };
      }
      case 'recommend_outfit': {
        const keep = (a.keep_ids as string[] | undefined) ?? [];
        const unknown = this.missing(keep);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}. search_wardrobe 결과의 id만 쓸 수 있습니다.`);
        const conditions: Conditions = { occasion: (a.occasion as Conditions['occasion']) ?? c.conditions.occasion, weather: (a.weather as Conditions['weather']) ?? c.conditions.weather };
        const locked = [...new Set([...this.pins(), ...keep])];
        // Recently worn pieces leave the pool (never a pinned or requested one); the graph reads the wear records.
        const recent = a.exclude_recent_days ? this.graph().recentlyWorn(c.today ?? new Date().toISOString().slice(0, 10), Number(a.exclude_recent_days)).filter(x => !locked.includes(x)) : [];
        // Looks are made from owned clothes only; a wishlist piece is never recommended as if owned.
        const pool = c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && !recent.includes(g.id));
        const out = executeOutfit(String(a.request), pool, conditions, c.memory, { lockedIds: locked });
        if (!out.ids.length) return this.reject('no_result', recent.length ? `최근 ${a.exclude_recent_days}일 동안 입은 옷 ${recent.length}벌을 빼면 코디를 만들 옷이 부족합니다.` : out.message);
        if (!locked.every(x => out.ids.includes(x))) return this.reject('pin_violation', '고정한 옷을 유지하는 코디를 만들지 못했습니다.');
        this.proposal = { ids: out.ids, pins: this.pins(), source: 'recommend_outfit' };
        return { ok: true, data: { garments: out.ids.map(x => brief(this.byId.get(x)!)), kept: locked,
          ...(recent.length ? { excluded_recent: recent.flatMap(x => this.byId.get(x)?.name ?? []), excluded_days: Number(a.exclude_recent_days) } : {}) } };
      }
      case 'replace_garment': {
        const look = this.look(), pins = this.pins();
        const target = String(a.target_id), replacement = a.replacement_id === undefined ? undefined : String(a.replacement_id);
        const unknown = this.missing([target, ...(replacement ? [replacement] : [])]);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}`);
        if (!look.includes(target)) return this.reject('invalid_arguments', '바꿀 옷이 현재 코디에 없습니다.');
        if (pins.includes(target)) return this.reject('pin_violation', `${this.byId.get(target)!.name}은(는) 고정되어 있어 바꿀 수 없습니다.`);
        const category = this.byId.get(target)!.category;
        const candidates = c.garments.filter(g => g.category === category && !look.includes(g.id) && canWear(g));
        const next = replacement ? candidates.find(g => g.id === replacement) : candidates[0];
        if (!next) return this.reject('no_result', replacement ? '같은 분류의 입을 수 있는 다른 옷이 아닙니다.' : '같은 분류의 교체 후보가 없습니다.');
        const result = look.map(x => (x === target ? next.id : x));
        this.proposal = { ids: result, pins, source: 'replace_garment' };
        return { ok: true, data: { replaced: brief(this.byId.get(target)!), with: brief(next), garments: result.map(x => brief(this.byId.get(x)!)) } };
      }
      case 'set_pin': {
        const look = this.look(), gid = String(a.garment_id);
        if (!this.byId.has(gid)) return this.reject('unknown_garment', `옷장에 없는 id: ${gid}`);
        if (!look.includes(gid)) return this.reject('invalid_arguments', '현재 코디에 있는 옷만 고정할 수 있습니다.');
        const pins = a.pinned ? [...new Set([...this.pins(), gid])] : this.pins().filter(x => x !== gid);
        this.proposal = { ids: look, pins, source: 'set_pin' };
        return { ok: true, data: { garment: brief(this.byId.get(gid)!), pinned: a.pinned, pins } };
      }
      case 'get_garment_details': {
        const g = this.byId.get(String(a.garment_id));
        if (!g) return this.reject('unknown_garment', `옷장에 없는 id: ${a.garment_id}`);
        const worn = (c.wear ?? []).filter(w => w.garmentIds.includes(g.id)).map(w => w.date).sort();
        return { ok: true, data: { ...brief(g), material: g.material ?? null, season: g.season ?? null, brand: g.brand ?? null,
          owned: (g.ownership ?? 'owned') === 'owned', wishlist: g.ownership === 'candidate', worn_count: worn.length, last_worn: worn.at(-1) ?? null,
          saved_looks: (c.outfits ?? []).filter(o => o.garmentIds.includes(g.id)).length } };
      }
      case 'get_current_outfit': {
        const look = this.look();
        return { ok: true, data: { workspace: c.work ? { kind: c.work.kind, label: c.work.label } : null,
          selected: c.work?.selectionId && this.byId.get(c.work.selectionId) ? brief(this.byId.get(c.work.selectionId)!) : null,
          garments: look.flatMap(x => this.byId.get(x) ? [brief(this.byId.get(x)!)] : []), pinned: this.pins() } };
      }
      case 'get_saved_outfits': {
        const query = String(a.query ?? '').trim();
        const occasion = a.occasion as Conditions['occasion'] | undefined;
        let found = (c.outfits ?? []).filter(o => o.garmentIds.every(x => this.byId.has(x)));
        if (query) found = found.filter(o => o.name.includes(query) || o.garmentIds.some(x => this.byId.get(x)!.name.includes(query)));
        if (occasion) found = found.filter(o => o.name.includes(occasion) || o.garmentIds.filter(x => matchesOccasion(this.byId.get(x)!, occasion)).length >= 2);
        const top = found.slice(0, 6);
        if (top.length) this.blocks.push({ type: 'saved-looks', outfitIds: top.map(o => o.id) });
        return { ok: true, data: { count: found.length, outfits: top.map(o => ({ id: o.id, name: o.name, garments: o.garmentIds.map(x => this.byId.get(x)!.name) })) } };
      }
      case 'get_wear_history': {
        const limit = Number(a.limit ?? '10');
        const rows = [...(c.wear ?? [])].filter(w => !a.garment_id || w.garmentIds.includes(String(a.garment_id))).sort((x, y) => y.date.localeCompare(x.date));
        if (a.garment_id && !this.byId.has(String(a.garment_id))) return this.reject('unknown_garment', `옷장에 없는 id: ${a.garment_id}`);
        const counts = new Map<string, number>();
        for (const w of c.wear ?? []) for (const x of w.garmentIds) if (this.byId.has(x)) counts.set(x, (counts.get(x) ?? 0) + 1);
        const asked = (g: Garment) => !a.category || g.category === a.category;
        const often = [...counts].filter(([x]) => asked(this.byId.get(x)!)).sort((x, y) => y[1] - x[1]).slice(0, 5);
        const least = counts.size ? c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && asked(g)).map(g => ({ ...brief(g), times: counts.get(g.id) ?? 0 })).sort((x, y) => x.times - y.times).slice(0, 5) : [];
        if (often.length && a.rank !== 'least') this.blocks.push({ type: 'wear-summary', counts: Object.fromEntries(often), days: (c.wear ?? []).length });
        return { ok: true, data: { total_days: (c.wear ?? []).length,
          recent: rows.slice(0, limit).map(w => ({ date: w.date, garments: w.garmentIds.flatMap(x => this.byId.get(x)?.name ?? []) })),
          most_worn: often.map(([x, n]) => ({ ...brief(this.byId.get(x)!), times: n })), rank: a.rank === 'least' ? 'least' : 'most', least_worn: least } };
      }
      case 'get_weather':
        return { ok: true, data: c.weather ? { known: true, label: c.weather.label, climate: c.weather.climate } : { known: false, note: '확인한 날씨가 없다. 날씨를 추측하지 말 것.' } };
      case 'get_trip_context': {
        if (!c.trip) return this.reject('not_allowed', '지금 보고 있는 여행이 없습니다.');
        const t = c.trip;
        return { ok: true, data: { destination: t.destination, start: t.start, end: t.end, selected: { date: t.date, period: t.period },
          locked_dates: t.locked, days: t.days.map((d, i) => ({ day: i + 1, date: d, garments: t.lookOn(d, 'day').flatMap(x => this.byId.get(x)?.name ?? []) })) } };
      }
      case 'plan_trip': {
        if (!c.trip) return this.reject('not_allowed', '지금 보고 있는 여행이 없습니다. 여행 화면에서 요청해 주세요.');
        const t = c.trip, owned = c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && canWear(g));
        const days: { date: string; ids: string[]; locked: boolean }[] = [];
        let previous: string[] = [];
        for (const date of t.days) {
          if (t.locked.includes(date)) { days.push({ date, ids: t.lookOn(date, 'day').filter(x => this.byId.has(x)), locked: true }); continue; }
          // Variety: tops, bottoms and dresses already planned step aside while the category has an unused piece;
          // once every piece was used, only yesterday's step aside.
          const used = new Set(days.filter(d => !d.locked).flatMap(d => d.ids));
          const rest = owned.filter(g => {
            if (!['상의', '하의', '원피스'].includes(g.category)) return true;
            const same = owned.filter(o => o.category === g.category);
            if (same.some(o => !used.has(o.id))) return !used.has(g.id);
            return !previous.includes(g.id) || same.length < 2;
          });
          const out = executeOutfit(String(a.request ?? '여행 코디'), rest, c.conditions, c.memory, {});
          if (!out.ids.length) return this.reject('no_result', `${date} 코디를 만들 옷이 부족합니다.`);
          days.push({ date, ids: out.ids, locked: false });
          previous = out.ids;
        }
        const packing = packingOf(days, this.byId);
        this.blocks.push({ type: 'trip-plan', tripId: t.id, days: days.map(d => ({ date: d.date, ids: d.ids, locked: d.locked })), packing, revision: c.work?.revision ?? '' });
        return { ok: true, data: { destination: t.destination, days: days.map((d, i) => ({ day: i + 1, date: d.date, locked: d.locked, garments: d.ids.map(x => this.byId.get(x)!.name) })),
          packing: packing.map(p => ({ name: this.byId.get(p.id)!.name, days: p.days.length })), applied: false, note: '초안이다. 날짜에 적용하려면 사용자가 화면에서 적용을 눌러야 한다.' } };
      }
      case 'get_packing_list': {
        if (!c.trip) return this.reject('not_allowed', '지금 보고 있는 여행이 없습니다.');
        const t = c.trip;
        const packing = packingOf(t.days.map(date => ({ date, ids: [...t.lookOn(date, 'day'), ...t.lookOn(date, 'night')].filter(x => this.byId.has(x)) })), this.byId);
        if (!packing.length) return this.reject('no_result', '날짜별 코디가 아직 없어 준비물을 모을 수 없습니다.');
        this.blocks.push({ type: 'packing', tripId: t.id, items: packing });
        return { ok: true, data: { count: packing.length, items: packing.map(p => ({ id: p.id, name: this.byId.get(p.id)!.name, category: this.byId.get(p.id)!.category, days: p.days })) } };
      }
      case 'find_products': {
        const q = parseShopping(String(a.request));
        const wish = c.garments.filter(g => g.ownership === 'candidate');
        const ownedAll = c.garments.filter(g => (g.ownership ?? 'owned') === 'owned');
        const color = (g: Garment) => fashionColor(g.color, g).name;
        const notes: string[] = [];
        let pool = wish.filter(g => (!q.category || g.category === q.category) && !q.excludes.categories.includes(g.category) && !q.excludes.colors.includes(color(g)));
        if (q.colors.length) pool = pool.filter(g => q.colors.includes(color(g)));
        if (q.materials.length) pool = pool.filter(g => q.materials.some(m => (g.material ?? '').includes(m) || g.name.includes(m)));
        if (q.priceMax !== null || q.priceMin !== null) {
          const unknown = pool.filter(g => g.price == null).length;
          pool = pool.filter(g => g.price != null && (q.priceMax === null || g.price <= q.priceMax) && (q.priceMin === null || g.price >= q.priceMin));
          if (unknown) notes.push(`가격이 확인되지 않은 ${unknown}개는 가격 조건에서 뺐어요`);
        }
        // Relation to owned clothes is checked with real looks (the same analysis as the wishlist), not by colour words alone.
        const rel = q.relation;
        const ranked = pool.map(g => {
          const r = analyzeShopping(g, c.garments, { conditions: c.conditions });
          const partners = rel?.kind === 'goes_with' ? ownedAll.filter(o => (!rel.category || o.category === rel.category) && (!rel.colors.length || rel.colors.includes(color(o)))).map(o => o.id) : [];
          const looks = r.simulations.filter(l => !partners.length || l.ids.some(id => partners.includes(id)));
          const dup = r.matches.filter(m => m.kind === 'duplicate' || m.kind === 'similar');
          return { g, looks: looks.length, dup: dup.length, reason: [rel?.kind === 'goes_with' ? (looks.length ? `조건의 보유 옷과 확인한 코디 ${looks.length}개` : '조건의 보유 옷과 맞는 코디를 찾지 못함') : `보유 옷과 확인한 코디 ${r.simulations.length}개`, dup.length ? `비슷한 보유 옷 ${dup.length}벌` : ''].filter(Boolean).join(' · ') };
        }).filter(x => rel?.kind !== 'not_duplicate' || x.dup === 0).filter(x => rel?.kind !== 'goes_with' || x.looks > 0)
          .sort((x, y) => y.looks - x.looks || x.dup - y.dup);
        const external = c.externalSearch ?? { available: false, reason: '외부 판매처 상품 검색이 연결되지 않았어요. 상품 링크를 붙여 넣으면 확인할 수 있어요.' };
        if (ranked.length) this.blocks.push({ type: 'products', ids: ranked.slice(0, 6).map(x => x.g.id), notes: Object.fromEntries(ranked.slice(0, 6).map(x => [x.g.id, x.reason])), source: 'wishlist' });
        return { ok: true, data: { constraints: q, searched: '위시리스트·등록한 상품', count: ranked.length, items: ranked.slice(0, 6).map(x => ({ ...brief(x.g), price: x.g.price ?? null, reason: x.reason })),
          external, notes, note: '목록에 없는 상품이나 판매처를 지어내지 말 것' } };
      }
      case 'check_owned_similar': {
        const cand = this.byId.get(String(a.candidate_id));
        if (!cand) return this.reject('unknown_garment', `옷장에 없는 id: ${a.candidate_id}`);
        const sig = (g: Garment) => ({ url: g.product?.url, brand: g.brand ?? undefined, sku: g.product?.sku, title: g.name, category: g.category, color: fashionColor(g.color, g).name });
        const label = { same: '같은 상품', same_other_color: '같은 상품 · 다른 색', similar: '비슷한 옷', same_category: '같은 분류', different: '' } as const;
        const shop = new Map(analyzeShopping(cand, c.garments, {}).matches.map(m => [m.id, m]));
        const rows = c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && g.id !== cand.id).map(g => {
          const m = matchProducts(sig(cand), sig(g)), s0 = shop.get(g.id);
          // The wishlist engine (photo distance, confirmed options) can only raise the level.
          const kind = s0?.kind === 'duplicate' ? 'same' : s0?.kind === 'similar' && (m.kind === 'same_category' || m.kind === 'different') ? 'similar' : m.kind;
          return { g, kind, reasons: [...m.reasons, ...(s0?.reasons ?? [])] };
        }).filter(r => r.kind !== 'different' && r.kind !== 'same_category');
        const order = ['same', 'same_other_color', 'similar'];
        rows.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
        if (rows.length) this.blocks.push({ type: 'compare', ids: [cand.id, ...rows.slice(0, 2).map(r => r.g.id)], notes: { [cand.id]: '구매 후보', ...Object.fromEntries(rows.slice(0, 2).map(r => [r.g.id, label[r.kind as keyof typeof label]])) } });
        return { ok: true, data: { candidate: brief(cand), found: rows.length, items: rows.slice(0, 5).map(r => ({ ...brief(r.g), relation: label[r.kind as keyof typeof label], reasons: [...new Set(r.reasons)].slice(0, 3) })),
          same_category_owned: c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && g.category === cand.category).length } };
      }
      case 'compare_prices': {
        const cand = this.byId.get(String(a.candidate_id));
        if (!cand) return this.reject('unknown_garment', `옷장에 없는 id: ${a.candidate_id}`);
        const key = productKeyOf(cand as never);
        if (!key) return this.reject('no_result', '상품 페이지나 품번이 연결되지 않아 같은 상품의 가격을 판별할 수 없습니다. 상품 링크를 연결해 주세요.');
        const cmp = comparePrices(c.prices ?? [], key, Date.now());
        const sellers = new Set(cmp.offers.map(o => o.seller));
        if (cmp.offers.length) this.blocks.push({ type: 'prices', candidateId: cand.id, offers: cmp.offers.slice(0, 8).map(o => ({ seller: o.seller, amount: o.amount, currency: o.currency, shipping: o.shipping, option: o.option, stock: o.stock, checkedAt: o.checkedAt, freshness: o.freshness })), notes: cmp.notes });
        return { ok: true, data: { product_key: key, sellers: sellers.size, offers: cmp.offers.map(o => ({ seller: o.seller, amount: o.amount, currency: o.currency, shipping: o.shipping ?? '미확인', checked_at: o.checkedAt, freshness: o.freshness, stock: o.stock })),
          cheapest: cmp.cheapest ? { seller: cmp.cheapest.seller, total: cmp.cheapest.total, currency: cmp.cheapest.currency } : null, notes: cmp.notes,
          note: sellers.size < 2 ? '다른 판매처의 같은 상품 가격 기록이 없다. 더 싼 곳이 있다고 말하지 말 것.' : '확인 시각 기준. 쿠폰·회원가는 포함하지 않음.' } };
      }
      case 'add_purchase_to_wardrobe': {
        const cand = this.byId.get(String(a.candidate_id));
        if (!cand) return this.reject('unknown_garment', `옷장에 없는 id: ${a.candidate_id}`);
        if (cand.ownership !== 'candidate') return this.reject('invalid_arguments', '위시리스트 상품이 아닙니다.');
        const date = /^\d{4}-\d{2}-\d{2}$/.test(String(a.date ?? '')) ? String(a.date) : (c.today ?? new Date().toISOString().slice(0, 10));
        this.blocks.push({ type: 'purchase-add', candidateId: cand.id, date });
        if (!c.approvals.has(approvalKey('add_purchase_to_wardrobe', [cand.id], date))) return this.reject('needs_approval', '옷장 추가는 사용자가 화면에서 승인해야 합니다. 추가했다고 말하지 말 것.');
        if (!c.markPurchased) return this.reject('not_allowed', '이 화면에서는 옷장에 추가할 수 없습니다.');
        const r = await c.markPurchased(cand.id, date);
        return r.ok ? { ok: true, data: { added: brief(cand), date } } : this.reject('not_allowed', r.message);
      }
      case 'get_wishlist': {
        const list = c.garments.filter(g => g.ownership === 'candidate');
        return { ok: true, data: { count: list.length, items: list.slice(0, 20).map(brief) } };
      }
      case 'add_garment': {
        const g = this.byId.get(String(a.garment_id));
        if (!g) return this.reject('unknown_garment', `옷장에 없는 id: ${a.garment_id}`);
        const look = this.look(), pins = this.pins();
        if (look.includes(g.id)) return { ok: true, data: { unchanged: true, garments: look.map(x => brief(this.byId.get(x)!)) } };
        const same = look.find(x => this.byId.get(x)?.category === g.category && g.category !== '기타');
        if (same && pins.includes(same)) return this.reject('pin_violation', `같은 분류의 ${this.byId.get(same)!.name}이(가) 고정되어 있습니다.`);
        const next = same ? look.map(x => (x === same ? g.id : x)) : [...look, g.id];
        this.proposal = { ids: next, pins, source: 'add_garment' };
        return { ok: true, data: { added: brief(g), replaced: same ? brief(this.byId.get(same)!) : null, garments: next.map(x => brief(this.byId.get(x)!)) } };
      }
      case 'remove_garment_from_outfit': {
        const gid = String(a.garment_id), look = this.look(), pins = this.pins();
        if (!this.byId.has(gid)) return this.reject('unknown_garment', `옷장에 없는 id: ${gid}`);
        if (!look.includes(gid)) return this.reject('invalid_arguments', '현재 코디에 없는 옷입니다.');
        if (pins.includes(gid)) return this.reject('pin_violation', '고정한 옷은 뺄 수 없습니다. 먼저 고정을 풀어야 합니다.');
        const next = look.filter(x => x !== gid);
        this.proposal = { ids: next, pins, source: 'remove_garment_from_outfit' };
        return { ok: true, data: { removed_from_outfit: brief(this.byId.get(gid)!), still_in_wardrobe: true, garments: next.map(x => brief(this.byId.get(x)!)) } };
      }
      case 'lock_garment':
      case 'unlock_garment': {
        const gid = String(a.garment_id), look = this.look();
        if (!this.byId.has(gid)) return this.reject('unknown_garment', `옷장에 없는 id: ${gid}`);
        if (spec.name === 'lock_garment' && !look.includes(gid)) return this.reject('invalid_arguments', '현재 코디에 있는 옷만 고정할 수 있습니다.');
        const pins = spec.name === 'lock_garment' ? [...new Set([...this.pins(), gid])] : this.pins().filter(x => x !== gid);
        this.proposal = { ids: look, pins, source: spec.name };
        return { ok: true, data: { garment: brief(this.byId.get(gid)!), pinned: spec.name === 'lock_garment', pins } };
      }
      case 'compare_garments': {
        const list = a.garment_ids as string[];
        const unknown = this.missing(list);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}`);
        if (new Set(list).size < 2) return this.reject('invalid_arguments', '서로 다른 옷 두 벌 이상이 필요합니다.');
        const rows = list.map(x => { const g = this.byId.get(x)!; const worn = (c.wear ?? []).filter(w => w.garmentIds.includes(x)).length;
          return { ...brief(g), material: g.material ?? null, owned: (g.ownership ?? 'owned') === 'owned', worn }; });
        this.blocks.push({ type: 'compare', ids: list, notes: Object.fromEntries(rows.map(r => [r.id, [r.color, r.material, r.owned ? r.worn + '번 착용' : '위시리스트'].filter(Boolean).join(' · ')])) });
        return { ok: true, data: { garments: rows } };
      }
      case 'analyze_purchase': {
        const cand = this.byId.get(String(a.candidate_id));
        if (!cand) return this.reject('unknown_garment', `옷장에 없는 id: ${a.candidate_id}`);
        if (cand.ownership !== 'candidate') return this.reject('invalid_arguments', '위시리스트 상품이 아닙니다.');
        // The same analysis the wishlist uses (shoppingIntelligence.ts); a candidate is never treated as owned.
        const fit = purchaseFit(cand, c.garments, { conditions: c.conditions, notes: c.tastes, outfits: (c.outfits ?? []) as never, wear: (c.wear ?? []) as never,
          today: c.today, inferredLean: c.leanOf?.(cand.id) ?? null });
        const looks = fit.expectedLooks ? analyzeShopping(cand, c.garments, { conditions: c.conditions }).simulations.slice(0, 3).map(l => l.ids) : [];
        this.blocks.push({ type: 'purchase-fit', candidateId: cand.id, looks, pairs: c.garments.filter(g => (g.ownership ?? 'owned') === 'owned' && g.category !== cand.category).length,
          categories: [...new Set(looks.flat().filter(x => x !== cand.id).map(x => this.byId.get(x)?.category ?? ''))].filter(Boolean), notes: fit.notes });
        return { ok: true, data: { candidate: brief(cand), same_category_owned: fit.sameCategory, fills_gap: fit.fillsGap, duplicates: fit.duplicates.map(x => brief(this.byId.get(x)!)),
          similar: fit.similar.map(x => brief(this.byId.get(x)!)), season: fit.season, stated_taste: fit.stated, inferred_lean: fit.inferred, expected_looks: fit.expectedLooks,
          expected_note: '예상 활용도이며 실제 착용 기록이 아님', verdict: fit.verdict, price: fit.price ?? null, notes: fit.notes,
          note: fit.price ? '가격은 상품 페이지에서 확인된 값만 사용' : '가격·할인 정보 없음. 지어내지 말 것.' } };
      }
      case 'apply_outfit_to_trip': {
        if (!c.trip || !c.applyToTrip) return this.reject('not_allowed', '여행 화면에서만 적용할 수 있습니다.');
        const t = c.trip;
        const date = a.day_number ? t.days[Number(a.day_number) - 1] : a.date ? String(a.date) : t.date;
        if (!date || !t.days.includes(date)) return this.reject('invalid_arguments', '여행 기간에 없는 날짜입니다.');
        const period = (a.period as 'day' | 'night' | undefined) ?? 'day';
        const list = (a.garment_ids as string[] | undefined) ?? this.look();
        const unknown = this.missing(list);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}`);
        if (t.locked.includes(date)) return this.reject('pin_violation', '그 날짜는 잠겨 있습니다.');
        this.blocks.push({ type: 'trip-day', tripId: t.id, date, period, ids: list, revision: c.work?.revision ?? '' });
        if (!c.approvals.has(approvalKey('apply_outfit_to_trip', list, date))) return this.reject('needs_approval', `${date} 적용은 사용자가 화면에서 승인해야 합니다. 적용했다고 말하지 말 것.`);
        const r = c.applyToTrip(date, period, list);
        return r.ok ? { ok: true, data: { applied: date, period } } : this.reject('not_allowed', r.message);
      }
      case 'undo_action': {
        if (!c.undo) return this.reject('not_allowed', '이 화면에는 되돌릴 기록이 없습니다.');
        const r = c.undo();
        return r.ok ? { ok: true, data: { undone: true } } : this.reject('no_result', r.message);
      }
      case 'get_style_profile': {
        const lines = c.profile?.() ?? [];
        if (lines.length) this.blocks.push({ type: 'profile', lines: lines.slice(0, 8).map(l => ({ section: l.section, text: l.text, basis: l.basis, enough: l.enough })) });
        return { ok: true, data: { lines, note: lines.some(l => !l.enough) ? '데이터가 부족한 항목은 추정하지 말 것' : undefined } };
      }
      case 'recall_memory': {
        const rows = c.recall?.(String(a.query)) ?? [];
        return { ok: true, data: { count: rows.length, memories: rows } };
      }
      case 'save_outfit': {
        const list = a.garment_ids as string[];
        const unknown = this.missing(list);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}`);
        if (!wardrobeTools.verify_outfit(list, c.garments, this.pins())) return this.reject('pin_violation', '고정한 옷이 빠졌거나 상의·하의(또는 원피스)가 없는 코디는 저장할 수 없습니다.');
        if (!c.approvals.has(approvalKey('save_outfit', list))) return this.reject('needs_approval', '사용자가 화면에서 이 코디 저장을 승인해야 합니다. 저장하지 말고 승인을 요청하세요.');
        if (!c.saveOutfit) return this.reject('not_allowed', '이 화면에서는 저장할 수 없습니다.');
        const saved = await c.saveOutfit(String(a.name).trim() || '저장한 코디', list);
        return { ok: true, data: { saved: saved.id, garments: list.map(x => brief(this.byId.get(x)!)) } };
      }
    }
    return this.reject('unknown_tool', `없는 도구: ${spec.name}`);
  }
}
