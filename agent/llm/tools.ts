import type { Garment } from '../../domain';
import { fashionColor } from '../../fashionColors';
import { occasions, climates, type Conditions } from '../../lookEngine';
import { executeOutfit, garmentTerms, match, wardrobeTools, type OutfitMemory } from '../outfitAgent';
import type { FieldSchema, ToolCall, ToolKind, ToolSchema, ToolSpec } from './contract';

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
    } },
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
export const approvalKey = (tool: 'save_outfit', garmentIds: string[]) => tool + ':' + [...garmentIds].sort().join(',');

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

const brief = (g: Garment) => ({ id: g.id, name: g.name, category: g.category, color: fashionColor(g.color).name, condition: g.condition });

/** Validated tool execution against one context. Keeps the latest verified proposal for the UI. */
export class ToolRegistry {
  proposal: Proposal | null = null;
  readonly log: Executed[] = [];
  private byId: Map<string, Garment>;
  constructor(private ctx: AgentContext) {
    this.byId = new Map(ctx.garments.map(g => [g.id, g]));
  }
  private look() { return this.proposal?.ids ?? this.ctx.current; }
  private pins() { return this.proposal?.pins ?? this.ctx.pins; }
  private reject(code: Exclude<ToolResult, { ok: true }>['code'], error: string): ToolResult { return { ok: false, code, error }; }
  private missing(list: string[]) { return list.filter(x => !this.byId.has(x)); }

  async execute(call: ToolCall): Promise<ToolResult> {
    const spec = specs.get(call.name);
    const result = spec ? await this.run(spec, call) : this.reject('unknown_tool', `없는 도구: ${call.name}`);
    this.log.push({ call, kind: spec?.kind ?? 'unknown', result });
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
        if (a.category) found = found.filter(g => g.category === a.category);
        return { ok: true, data: { count: found.length, garments: found.slice(0, 20).map(brief) } };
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
        const out = executeOutfit(String(a.request), c.garments, conditions, c.memory, { lockedIds: locked });
        if (!out.ids.length) return this.reject('no_result', out.message);
        if (!locked.every(x => out.ids.includes(x))) return this.reject('pin_violation', '고정한 옷을 유지하는 코디를 만들지 못했습니다.');
        this.proposal = { ids: out.ids, pins: this.pins(), source: 'recommend_outfit' };
        return { ok: true, data: { garments: out.ids.map(x => brief(this.byId.get(x)!)), kept: locked } };
      }
      case 'replace_garment': {
        const look = this.look(), pins = this.pins();
        const target = String(a.target_id), replacement = a.replacement_id === undefined ? undefined : String(a.replacement_id);
        const unknown = this.missing([target, ...(replacement ? [replacement] : [])]);
        if (unknown.length) return this.reject('unknown_garment', `옷장에 없는 id: ${unknown.join(', ')}`);
        if (!look.includes(target)) return this.reject('invalid_arguments', '바꿀 옷이 현재 코디에 없습니다.');
        if (pins.includes(target)) return this.reject('pin_violation', `${this.byId.get(target)!.name}은(는) 고정되어 있어 바꿀 수 없습니다.`);
        const category = this.byId.get(target)!.category;
        const candidates = c.garments.filter(g => g.category === category && !look.includes(g.id) && g.condition !== '수선 필요');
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
