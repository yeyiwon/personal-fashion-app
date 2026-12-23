import { wardrobeIndex } from '../knowledge';
import { tokenize } from '../../core/agent/retrieval';
import { readLocalIntent } from '../../stylistActions';
import { garmentTerms, match } from '../outfitAgent';
import { AgentError, type ChatMessage, type ModelAdapter, type ModelEvent, type ModelRequest, type ToolCall } from './contract';
import type { AgentContext } from './tools';

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
/** Personal wardrobe data never leaves the device: model endpoints must be loopback addresses. */
export function assertLocal(base: string) {
  let host = '';
  try { host = new URL(base, typeof location === 'undefined' ? 'http://127.0.0.1' : location.href).hostname; } catch { /* invalid URL */ }
  if (!localHosts.has(host)) throw new AgentError('not_local', '외부 모델 주소는 사용할 수 없어요. 이 기기에서 실행 중인 모델만 연결할 수 있어요.');
}

let seq = 0;
const callId = () => 'call_' + (++seq).toString(36);

// ---------------------------------------------------------------- rules
/**
 * Rule planner: the existing Korean intent rules, expressed as tool calls so the same registry,
 * guards and UI contract apply. It is labelled as rules, never as a language model.
 */
export function ruleAdapter(ctx: AgentContext): ModelAdapter {
  return {
    id: 'rules',
    label: '규칙 기반 (언어 모델 아님)',
    locality: 'rules',
    available: async () => true,
    async *run(req: ModelRequest): AsyncIterable<ModelEvent> {
      const results = req.messages.filter(m => m.role === 'tool');
      const lastUser = [...req.messages].reverse().find(m => m.role === 'user')?.content ?? '';
      if (results.length) {
        yield { type: 'text', delta: summarize(results) };
        yield { type: 'done', finish: 'stop' };
        return;
      }
      const calls = plan(lastUser, ctx);
      if (!calls.length) {
        yield { type: 'text', delta: ruleReply(lastUser, ctx) ?? '옷 찾기, 코디 추천·수정, 저장한 코디와 기록 보기, 여행 코디를 도와드릴 수 있어요. 어떤 걸 할까요?' };
        yield { type: 'done', finish: 'stop' };
        return;
      }
      for (const call of calls) yield { type: 'tool_call', call };
      yield { type: 'done', finish: 'tool_calls' };
    },
  };
}

function named(text: string, ctx: AgentContext, pool: string[], withExcluded = false) {
  const items = pool.flatMap(id => ctx.garments.find(g => g.id === id) ?? []);
  const terms = garmentTerms(text, items).filter(t => withExcluded || !t.exclude);
  return items.filter(g => terms.some(t => match(g, t)));
}

/** Requests the rule planner answers without tools: small talk and things it must not do. */
export const asksDeletion = (text: string) => /(옷장|위시리스트|저장한|코디|기록|옷).*(삭제|지워|버려)|(삭제|지워)\s*(줘|주세요|해)/.test(text) && !/코디에서|빼/.test(text);
export const DELETION_REPLY = '옷장이나 저장한 코디 삭제는 대화로 하지 않아요. 지우고 싶으면 해당 화면에서 직접 삭제해 주세요.';
/** True when words of the request retrieve a garment from the wardrobe (typos and unknown words included). */
function wardrobeHit(text: string, ctx: AgentContext) {
  const words = tokenize(text).filter(w => !/^(있어|있나|있니|찾아줘|보여줘|뭐|내|옷|좀|혹시)$/.test(w));
  if (!words.length) return false;
  return wardrobeIndex({ garments: ctx.garments }).search(words.join(' '), { k: 1, filter: m => m.ownership === 'owned' }).some(h => h.bm25 > 0 || h.vector >= 0.25);
}
export function ruleReply(text: string, ctx: AgentContext): string | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (asksDeletion(t)) return DELETION_REPLY;
  if (garmentTerms(t, ctx.garments).length || /코디|입|옷|날씨|여행|저장|고정|추천|골라|짜|스타일|취향|선호|바꿔|빼|추가|위시|사도|살까|되돌|아이템|비\s*와|눈\s*와|추워|더워|복\b|복\s*(있|찾)|웨어|소재|색\s*(분석|파악|정리)|컬러/.test(t) || (!/피곤|힘들|지[치쳐친]/.test(t) && wardrobeHit(t, ctx))) return null;
  if (/피곤|힘들|지[치쳐친]|정신이 없|바빠|우울/.test(t)) return '고생 많았어요. 오늘은 조금 느슨하게 쉬어도 괜찮아요. 내일 입을 옷이 필요하면 편한 쪽으로 같이 골라 볼게요.';
  if (/고마|감사|덕분/.test(t)) return '도움이 됐다니 좋아요. 또 필요한 거 있으면 말해 주세요.';
  if (/안녕|하이|반가/.test(t)) return '안녕하세요. 옷 고르기든 그냥 이야기든 편하게 말 걸어 주세요.';
  if (/좋아해|취미|뭐 하면|주말/.test(t)) return '저는 대화로만 함께해서 직접 고를 순 없지만, 이야기는 언제든 좋아요. 요즘 하고 싶은 게 있어요?';
  return '그렇군요. 더 이야기해 주세요. 옷이나 코디가 필요하면 바로 같이 볼게요.';
}

const KIND_WORDS: [RegExp, string][] = [[/상의|셔츠|니트|티|블라우스|탑/, '상의'], [/하의|바지|팬츠|스커트|치마|슬랙스|청바지/, '하의'], [/신발|구두|로퍼|스니커|운동화|부츠/, '신발'], [/아우터|재킷|자켓|코트|점퍼/, '아우터'], [/가방|백/, '가방']];
/** "제일 손이 안 가는 신발": asks which owned pieces are worn least. */
const LEAST_WORN = /손이\s*(잘\s*)?안\s*가|(제일|가장|거의)\s*(안|덜)\s*(입|신|드|쓰)/;

export function plan(text: string, ctx: AgentContext): ToolCall[] {
  const call = (name: string, args: object): ToolCall => ({ id: callId(), name, arguments: JSON.stringify(args) });
  const current = ctx.current;
  const all = ctx.garments.map(g => g.id);
  const selected = ctx.work?.selectionId && ctx.garments.some(g => g.id === ctx.work!.selectionId) ? ctx.work.selectionId : undefined;
  const deictic = /이\s*옷|이거|이걸|이\s*셔츠|이\s*바지|이\s*니트/.test(text);
  const day = (): string | undefined => {
    const m = text.match(/(\d+)\s*일\s*차/); if (m) return m[1];
    if (/첫\s*날|첫째/.test(text)) return '1';
    if (/둘째|이튿/.test(text)) return '2';
    if (/셋째|사흘/.test(text)) return '3';
    if (/마지막/.test(text) && ctx.trip) return String(ctx.trip.days.length);
    return undefined;
  };
  if (ruleReply(text, ctx) !== null) return [];
  if (/되돌|원래대로|실행\s*취소|방금.*(취소|되돌)|(아까|이전|전)\s*(상태|걸|거)?\s*(으)?로\s*(돌려|바꿔)/.test(text)) return [call('undo_action', {})];
  if (/저장/.test(text) && !/저장한|저장된/.test(text)) {
    const name = text.match(/(.+?)(?:이라는|라는)\s*이름/)?.[1]?.trim().slice(-20) || '대화로 고른 코디';
    return current.length ? [call('save_outfit', { name, garment_ids: current })] : [];
  }
  if (/저장한|저장된|즐겨\s*찾기/.test(text)) {
    const [g] = named(text, ctx, all);
    return [call('get_saved_outfits', g ? { query: g.name.split(' ').at(-1) } : {})];
  }
  // A: the whole trip at once — day-by-day looks (and the packing list that follows from them).
  if (/여행|출장/.test(text) && /날짜별|일정|전체|매일|모든\s*날|하루하루|다음\s*주|며칠/.test(text) && /코디|짜|만들|정리|골라/.test(text)) return [call('plan_trip', { request: text.slice(0, 280) })];
  if (/준비물|짐\s*(정리|목록|리스트|싸)|챙길\s*(옷|것)|뭐\s*챙/.test(text)) return [call(ctx.trip ? 'get_packing_list' : 'get_trip_context', {})];
  // D: leave out what was worn lately.
  if (/최근|요즘|지난\s*(주|달)|이번\s*주/.test(text) && /입(었던|은|던)/.test(text) && /제외|빼고|말고|안\s*입은|새로운/.test(text)) {
    const days = /한\s*달|30일|지난\s*달/.test(text) ? '30' : /일주일|7일|이번\s*주|지난\s*주/.test(text) ? '7' : '14';
    return [call('recommend_outfit', { request: text.slice(0, 280), exclude_recent_days: days })];
  }
  if (LEAST_WORN.test(text) && !/골라|짜줘|추천|코디/.test(text)) {
    const kind = KIND_WORDS.find(([re]) => re.test(text))?.[1];
    return [call('get_wear_history', { rank: 'least', ...(kind ? { category: kind } : {}) })];
  }
  // B: "keep X, change only Y and Z" — each named category in the current look is replaced; the rest stays.
  if (current.length && /그대로|두고|유지|놔두고/.test(text) && /만\s*(바꿔|교체|다른)/.test(text)) {
    const tail = text.split(/그대로|두고|유지|놔두고/).at(-1) ?? text;
    const cats = new Set<string>();
    for (const [re, cat] of KIND_WORDS) if (re.test(tail)) cats.add(cat);
    const targets = current.filter(id => { const g = ctx.garments.find(x => x.id === id); return g && cats.has(g.category); });
    if (targets.length) return targets.slice(0, 3).map(id => call('replace_garment', { target_id: id }));
  }
  // E: analyse what I like.
  if (/(취향|선호|좋아하는|색|컬러|스타일).*(분석|정리|파악)/.test(text) && !/골라|짜줘|추천|코디해/.test(text)) return [call('get_style_profile', {})];
  if (ctx.trip && /여행|일\s*차|첫\s*날|둘째|셋째|마지막\s*날/.test(text)) {
    const n = day();
    const period = /저녁|밤/.test(text) ? 'night' : 'day';
    if (/넣어|적용|담아/.test(text)) return [call('apply_outfit_to_trip', { ...(n ? { day_number: n } : {}), period })];
    if (/짜|골라|추천|바꿔|코디해/.test(text)) return [call('recommend_outfit', { request: text.slice(0, 280) })];
    return [call('get_trip_context', {})];
  }
  // Shopping (STEP shopping): which wishlist piece the request is about.
  const wishIds = ctx.garments.filter(g => g.ownership === 'candidate').map(g => g.id);
  const wishPick = () => named(text, ctx, wishIds)[0]?.id ?? (selected && wishIds.includes(selected) ? selected : undefined);
  if (/(샀|구매했|구입했|사\s*왔)/.test(text) && /옷장|추가|등록|넣어/.test(text)) { const id = wishPick(); return id ? [call('add_purchase_to_wardrobe', { candidate_id: id })] : [call('get_wishlist', {})]; }
  if (/(더\s*)?(싸게|저렴|최저가|싼\s*곳|가격\s*비교)/.test(text)) { const id = wishPick(); return id ? [call('compare_prices', { candidate_id: id })] : [call('get_wishlist', {})]; }
  if (/비슷한|같은\s*(옷|상품)|겹치/.test(text) && /(가지고|갖고|있는지|이미|보유)/.test(text)) { const id = wishPick(); return id ? [call('check_owned_similar', { candidate_id: id })] : [call('get_wishlist', {})]; }
  // Shopping search needs a buying signal; "어울리는 하의 골라줘" without one is an outfit request.
  if (/(찾아|추천|골라|보여)/.test(text) && (/(살\s|살\s*거|사고|구매|쇼핑|상품|사려)/.test(text) || (/찾아/.test(text) && /(내가\s*가진|보유한|기존\s*옷).*(어울리는|겹치지)|\d+\s*만?\s*원/.test(text) && /가방|신발|재킷|자켓|코트|상의|하의|바지|셔츠|니트|스커트|원피스|구두|로퍼|스니커/.test(text) && !/코디|입을까|입을\s*옷/.test(text))))
    return [call('find_products', { request: text.slice(0, 280) })];
  if (/위시리스트/.test(text) && !/사도|살까|사면/.test(text)) return [call('get_wishlist', {})];
  if (/사도|살까|사면|구매/.test(text)) {
    const wish = ctx.garments.filter(g => g.ownership === 'candidate');
    const [cand] = named(text, ctx, wish.map(g => g.id));
    const pick = cand?.id ?? (selected && wish.some(g => g.id === selected) ? selected : undefined);
    return pick ? [call('analyze_purchase', { candidate_id: pick })] : [call('get_wishlist', {})];
  }
  if (/가격|얼마/.test(text)) {
    const [g] = named(text, ctx, all);
    return g ? [call('get_garment_details', { garment_id: g.id })] : [call('get_wishlist', {})];
  }
  if (/지금\s*코디|현재\s*코디|뭐로\s*되어/.test(text)) return [call('get_current_outfit', {})];
  if (/비교|차이|중에\s*(뭐|어느)|어느\s*게/.test(text)) {
    const pieces = named(text, ctx, all);
    return pieces.length >= 2 ? [call('compare_garments', { garment_ids: pieces.slice(0, 3).map(g => g.id) })] : [call('search_wardrobe', { query: text.slice(0, 120) })];
  }
  if (/착용\s*(기록|횟수|빈도|이력)|많이\s*입은|자주\s*입|입었는지|안\s*입은|뭐\s*입었|최근에?\s*입은/.test(text)) return [call('get_wear_history', {})];
  const raw = text.match(/sample-[a-z0-9-]+|g-[a-z0-9-]+/)?.[0];
  if (/빼|없애|벗겨|벗을/.test(text) && !/빼고\s*(추천|골라|코디|짜)/.test(text) && current.length) {
    const [target] = named(text, ctx, current, true);
    if (target) return [call('remove_garment_from_outfit', { garment_id: target.id })];
  }
  if (/추가|더해|하나\s*더|넣어|걸쳐|둘러/.test(text) && current.length) {
    if (raw) return [call('add_garment', { garment_id: raw })];
    const [g] = named(text, ctx, all.filter(id => !current.includes(id)));
    if (g) return [call('add_garment', { garment_id: g.id })];
    return [call('search_wardrobe', { query: text.slice(0, 120) })];
  }
  // "keep the pinned ones, change the rest" is a new recommendation that keeps the pins.
  if (/그대로|유지|두고/.test(text) && /나머지|다른|바꿔|바꾸|골라/.test(text) && current.length && !named(text, ctx, current).filter(g => !/고정/.test(text) || !ctx.pins.includes(g.id)).length)
    return [call('recommend_outfit', { request: text.slice(0, 280) })];
  if ((/고정/.test(text) || /그대로\s*(둬|두자|놔|유지)/.test(text)) && current.length) {
    const unpin = /해제|풀어|풀기/.test(text);
    const targets = named(text, ctx, current);
    return targets.slice(0, 3).map(g => call('set_pin', { garment_id: g.id, pinned: !unpin }));
  }
  if ((/바꿔|바꾸|교체|다른\s*걸로/.test(text) || (/말고\s*(다른|딴)/.test(text) && !/코디|추천|골라/.test(text))) && current.length) {
    const [target] = named(text, ctx, current, /말고/.test(text));
    if (target) {
      const [replacement] = named(text.replace(/^.*?만\s*/, ''), ctx, all.filter(id => !current.includes(id) && ctx.garments.find(g => g.id === id)?.category === target.category));
      return [call('replace_garment', { target_id: target.id, ...(replacement ? { replacement_id: replacement.id } : {}) })];
    }
  }
  if (/기억/.test(text) && /취향|좋아|싫어|핏|색|스타일|사이즈|입었/.test(text) && !/골라|짜|추천|코디해/.test(text)) return [call('recall_memory', { query: text.slice(0, 120) })];
  if (/내\s*스타일|스타일\s*(분석|어때|프로필)|나는\s*어떤\s*스타일/.test(text) && !/골라|짜|추천/.test(text)) return [call('get_style_profile', {})];
  if (/취향|좋아하는|선호|스타일이 뭐/.test(text) && !/골라|짜|추천|코디/.test(text)) return [call('get_preferences', {})];
  if (/날씨|비\s*와|비와|눈\s*와/.test(text) && !/입|코디|골라|추천/.test(text)) return [call('get_weather', {})];
  const asksOutfit = /코디|입을까|입지|입을\s*옷|골라|추천|차림|룩|짜줘|입고|입혀|입어|어울/.test(text);
  if (asksOutfit && deictic && selected) return [call('recommend_outfit', { request: text.slice(0, 280), keep_ids: [selected] })];
  if (!asksOutfit && /있어|있었|있나|있니|찾아|보여|몇\s*[벌개]|어디|뭐\s*있/.test(text) && (garmentTerms(text, ctx.garments).length || /옷|아이템|복|웨어|소재/.test(text) || wardrobeHit(text, ctx))) return [call('search_wardrobe', { query: text.slice(0, 120) })];
  if (/소재|브랜드|언제\s*샀/.test(text)) { const [g] = named(text, ctx, all); if (g) return [call('get_garment_details', { garment_id: g.id })]; }
  const tools = readLocalIntent(text);
  if (tools.includes('outfit') || asksOutfit) return [call('recommend_outfit', { request: text.slice(0, 280), ...(selected && deictic ? { keep_ids: [selected] } : {}) })];
  if (/있어|찾아|보여|몇\s*벌|어디/.test(text) && garmentTerms(text, ctx.garments).length) return [call('search_wardrobe', { query: text.slice(0, 120) })];
  return [];
}

/** 을/를 · 이/가 · 은/는 by the last syllable's final consonant. */
function josa(word: string, pair: '을를' | '이가' | '은는') {
  const c = word.trim().at(-1)?.charCodeAt(0) ?? 0;
  const batchim = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
  return word + (batchim ? pair[0] : pair[1]);
}

const into = (word: string) => { const c = word.trim().at(-1)?.charCodeAt(0) ?? 0, last = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0; return word + (last && last !== 8 ? '으로' : '로'); };
const copula = (word: string) => { const c = word.trim().at(-1)?.charCodeAt(0) ?? 0; return word + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? '이에요' : '예요'); };

function summarize(results: ChatMessage[]) {
  // Several replacements in one request (keep X, change Y and Z): report each one that happened.
  const swaps = results.filter(m => m.name === 'replace_garment');
  if (swaps.length > 1) {
    const parsed = swaps.map(m => { try { return JSON.parse(m.content); } catch { return null; } });
    const done = parsed.filter(r => r?.ok).map(r => `${r.data.replaced.name} → ${r.data.with.name}`);
    const refused = parsed.filter(r => r && !r.ok).length;
    return (done.length ? into(done.join(', ')) + ' 바꿨어요. 나머지는 그대로예요.' : '바꾸지 못했어요.') + (refused ? ` 고정한 옷 ${refused}벌은 그대로 뒀어요.` : '');
  }
  const last = results.at(-1)!;
  let r: { ok: boolean; error?: string; code?: string; data?: Record<string, unknown> };
  try { r = JSON.parse(last.content); } catch { return '결과를 읽지 못했어요.'; }
  if (!r.ok) return r.code === 'needs_approval' ? (last.name === 'apply_outfit_to_trip' ? '아래 코디를 확인하고 "이 날짜에 적용"을 눌러 주세요. 아직 적용하지 않았어요.' : last.name === 'add_purchase_to_wardrobe' ? '아래에서 "옷장에 추가"를 눌러 주세요. 아직 옮기지 않았어요.' : '저장은 화면에서 승인해 주셔야 해요. 저장 버튼을 눌러 주세요.')
    : r.code === 'pin_violation' ? '고정한 옷이라 바꾸거나 뺄 수 없어요. 먼저 고정을 풀어 주세요.'
    : r.code === 'unknown_garment' ? '옷장에서 그 옷을 찾지 못했어요.' : (r.error ?? '요청을 처리하지 못했어요.');
  const d = r.data ?? {};
  const names = (list: unknown) => (Array.isArray(list) ? list.map(g => (g as { name: string }).name).join(' · ') : '');
  switch (last.name) {
    case 'recommend_outfit': return (Array.isArray(d.excluded_recent) && d.excluded_recent.length ? `최근 ${d.excluded_days}일 동안 입은 ${d.excluded_recent.length}벌은 빼고 ` : '') + '이렇게 골랐어요. ' + names(d.garments);
    case 'plan_trip': {
      const days = (d.days as { day: number; locked: boolean }[] | undefined) ?? [];
      const packing = (d.packing as unknown[] | undefined) ?? [];
      return `${d.destination} ${days.length}일 코디 초안이에요${days.some(x => x.locked) ? '(잠긴 날짜는 그대로)' : ''}. 준비물은 겹치는 옷을 한 번씩만 세서 ${packing.length}벌이에요. 아직 날짜에 적용하지 않았어요.`;
    }
    case 'find_products': {
      const items = (d.items as { name: string; reason: string }[] | undefined) ?? [];
      const ext = d.external as { available: boolean; reason: string };
      return (items.length ? `${d.searched}에서 ${items.length}개를 찾았어요: ${items.slice(0, 3).map(i => i.name).join(' · ')}.` : `${d.searched}에서는 조건에 맞는 상품이 없어요.`) + (ext && !ext.available ? ' ' + ext.reason : '') + (Array.isArray(d.notes) && d.notes.length ? ' ' + d.notes.join(' ') : '');
    }
    case 'check_owned_similar': {
      const items = (d.items as { name: string; relation: string }[] | undefined) ?? [];
      return items.length ? `이미 ${items.slice(0, 2).map(i => `${i.name}(${i.relation})`).join(', ')}이 있어요.` : `같은 상품이나 비슷한 옷은 없어요. 같은 분류의 보유 옷은 ${d.same_category_owned}벌이에요.`;
    }
    case 'compare_prices': {
      const offers = (d.offers as unknown[] | undefined) ?? [];
      return (d.sellers as number) < 2 ? `같은 상품으로 확인된 다른 판매처 가격이 없어요${offers.length ? `(확인한 판매처 ${d.sellers}곳)` : ''}. 다른 판매처 링크를 추가하면 같은 상품인지 확인한 뒤 비교할게요.`
        : `같은 상품으로 확인된 ${d.sellers}곳 중 ${(d.cheapest as { seller: string } | null)?.seller ?? '확인 불가'}이(가) 가장 낮아요(확인 시각 기준, 쿠폰 제외).`;
    }
    case 'add_purchase_to_wardrobe': return `${(d.added as { name: string }).name}을(를) 옷장에 추가했어요.`;
    case 'get_packing_list': return `여행 코디에 들어간 옷은 ${d.count}벌이에요. 같은 옷은 한 번만 셌어요.`;
    case 'replace_garment': return `${(d.replaced as { name: string }).name} 대신 ${into((d.with as { name: string }).name)} 바꿨어요.`;
    case 'set_pin': return d.pinned ? `${josa((d.garment as { name: string }).name, '을를')} 고정했어요.` : `${(d.garment as { name: string }).name}의 고정을 풀었어요.`;
    case 'save_outfit': return '코디를 저장했어요.';
    case 'search_wardrobe': return d.count ? `${d.count}벌 찾았어요. ${names(d.garments)}` : '옷장에서 찾지 못했어요.';
    case 'remove_garment_from_outfit': return `${josa((d.removed_from_outfit as { name: string }).name, '을를')} 코디에서 뺐어요. 옷장에는 그대로 있어요.`;
    case 'add_garment': return d.unchanged ? '이미 코디에 있어요.' : `${josa((d.added as { name: string }).name, '을를')} 더했어요.${d.replaced ? ` ${(d.replaced as { name: string }).name} 자리를 대신해요.` : ''}`;
    case 'lock_garment': case 'unlock_garment': return d.pinned ? `${josa((d.garment as { name: string }).name, '을를')} 고정했어요.` : `${(d.garment as { name: string }).name}의 고정을 풀었어요.`;
    case 'undo_action': return '이전 코디로 되돌렸어요.';
    case 'get_current_outfit': return Array.isArray(d.garments) && d.garments.length ? '지금 코디는 ' + copula(names(d.garments)) + '.' : '지금 화면에 코디가 없어요.';
    case 'get_garment_details': { const g = d as { name: string; material?: string | null; worn_count?: number }; return `${g.name}${g.material ? ` · 소재 ${g.material}` : ' · 소재 정보 없음'} · ${g.worn_count ?? 0}번 입었어요. 가격 정보는 없어요.`; }
    case 'compare_garments': return '나란히 놓고 봤어요. ' + names(d.garments);
    case 'get_saved_outfits': return d.count ? `저장한 코디 ${d.count}개를 찾았어요.` : '조건에 맞는 저장한 코디가 없어요.';
    case 'get_wear_history': if (d.rank === 'least') { const l = (d.least_worn ?? []) as { name: string; times: number }[]; return l.length ? '착용 기록이 가장 적은 옷은 ' + l.slice(0, 3).map(g => `${g.name}(${g.times}번)`).join(', ') + '이에요. 기록하지 않은 착용은 빠져 있어요.' : '아직 비교할 착용 기록이 없어요.'; }
      return Array.isArray(d.most_worn) && d.most_worn.length ? '가장 자주 입은 옷은 ' + copula(names(d.most_worn)) + '.' : '아직 착용 기록이 없어요.';
    case 'get_weather': return d.known ? `${d.label} 기준으로 볼게요.` : '확인한 날씨 정보가 없어요. 날씨를 알려 주시면 맞춰 볼게요.';
    case 'get_trip_context': return `${d.destination} 여행은 ${d.start}부터 ${d.end}까지예요.`;
    case 'get_wishlist': return d.count ? `위시리스트에 ${d.count}개가 있어요. ${names(d.items)}` : '위시리스트가 비어 있어요.';
    case 'analyze_purchase': return `${josa((d.candidate as { name: string }).name, '은는')} 지금 옷으로 ${d.expected_looks ?? 0}가지 코디를 확인했어요(예상 활용도, 착용 기록 아님).${d.price ? '' : ' 가격 정보는 없어요.'}`;
    case 'apply_outfit_to_trip': return `${d.applied}에 적용했어요.`;
    case 'recall_memory': { const rows = (d.memories as { text: string; confirmed: boolean }[] | undefined) ?? []; return rows.length ? '기억하고 있는 내용이에요.\n' + rows.slice(0, 3).map(r => '· ' + (r.confirmed ? '' : '(추정) ') + r.text).join('\n') : '관련해서 기억하고 있는 내용이 없어요. 알려 주시면 기억할게요.'; }
    case 'get_style_profile': { const lines = (d.lines as { section: string; text: string; enough: boolean }[] | undefined) ?? []; const stated = lines.filter(l => (l as { basis?: string }).basis === 'stated').length, inferred = lines.filter(l => (l as { basis?: string }).basis === 'inferred').length;
      return lines.some(l => l.enough) ? `직접 말한 취향 ${stated}개와 기록에서 추정한 ${inferred}개를 나눠 정리했어요. 추정이 틀렸으면 아래에서 고칠 수 있어요.` : '아직 스타일을 판단할 기록이 부족해요. 코디를 저장하거나 착장을 기록하면 알려드릴게요.'; }
    case 'get_preferences': return `저장된 취향: ${[d.style, d.color, d.fit].filter(Boolean).join(' · ')}${Array.isArray(d.likes) && d.likes.length ? ' · ' + d.likes.join(', ') : ''}`;
  }
  return '처리했어요.';
}

// ---------------------------------------------------------------- local OpenAI-compatible (Ollama, llama.cpp, LM Studio)
/** Qwen and other open models served on this machine through an OpenAI-compatible endpoint. */
export function openAICompatibleAdapter(options: { base: string; model: string; label?: string; fetch?: typeof fetch;
  /** other models to use when `model` is not installed on this local server, best first */
  alternatives?: string[];
  /** the consented external route: only BELLO's own server proxy, never a provider URL in the client */
  consentedProxy?: boolean }): ModelAdapter {
  if (options.consentedProxy) { if (!/^\/api\/llm(\/|$)/.test(options.base)) throw new AgentError('not_local', '외부 모델은 BELLO 서버를 거쳐서만 사용할 수 있어요.'); }
  else assertLocal(options.base);
  const f = options.fetch ?? fetch;
  const base = options.base.replace(/\/$/, '');
  let model = options.model;
  return {
    id: (options.consentedProxy ? 'external:' : 'openai-compatible:') + options.model,
    get label() { return options.label ?? `Mac 로컬 모델 · ${model}`; },
    locality: options.consentedProxy ? 'external' : 'device',
    async available(signal) {
      try {
        const r = await f(base + '/models', { signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]), headers: options.consentedProxy ? { 'X-Bello-Consent': 'external' } : undefined });
        if (!r.ok) return false;
        const list = await r.json();
        if (options.consentedProxy) return list.available === true;
        // A running server is not enough: asking for a model that was never pulled answers 404 on every request.
        const installed = new Set((Array.isArray(list.data) ? list.data : []).map((m: { id?: string }) => m.id));
        const found = [options.model, ...(options.alternatives ?? [])].find(name => installed.has(name));
        if (found) model = found;
        return !!found;
      } catch { return false; }
    },
    async *run(req, signal) {
      const messages = [{ role: 'system', content: req.system }, ...req.messages.map(m =>
        m.role === 'tool' ? { role: 'tool', tool_call_id: m.toolCallId, content: m.content }
          : m.toolCalls?.length ? { role: 'assistant', content: m.content || null, tool_calls: m.toolCalls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) }
          : { role: m.role, content: m.content })];
      const response = await f(base + '/chat/completions', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...(options.consentedProxy ? { 'X-Bello-Consent': 'external' } : {}) },
        body: JSON.stringify({ model, stream: true, stream_options: { include_usage: true }, temperature: 0.2, messages,
          // Hybrid models (Qwen 3) otherwise spend the whole 20 s turn on hidden reasoning before the first word.
          ...(options.consentedProxy ? {} : { reasoning_effort: 'none' }),
          tools: req.tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) }),
      });
      if (!response.ok || !response.body) throw new AgentError('unavailable', `모델 서버 응답 ${response.status}`);
      const pending = new Map<number, ToolCall>();
      let finish: 'stop' | 'tool_calls' | 'length' = 'stop', buffer = '';
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          buffer += part.value;
          const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
          for (const line of lines) {
            const data = line.replace(/^data:\s*/, '').trim();
            if (!data || data === '[DONE]') continue;
            let chunk;
            try { chunk = JSON.parse(data); } catch { throw new AgentError('bad_output', '모델 스트림을 읽지 못했어요.'); }
            const choice = chunk.choices?.[0];
            const delta = choice?.delta ?? {};
            if (typeof delta.content === 'string' && delta.content) yield { type: 'text', delta: delta.content };
            for (const t of delta.tool_calls ?? []) {
              const index = t.index ?? 0;
              const call = pending.get(index) ?? { id: t.id ?? callId(), name: '', arguments: '' };
              if (t.function?.name) call.name += t.function.name;
              if (t.function?.arguments) call.arguments += typeof t.function.arguments === 'string' ? t.function.arguments : JSON.stringify(t.function.arguments);
              pending.set(index, call);
            }
            if (choice?.finish_reason) finish = choice.finish_reason === 'tool_calls' ? 'tool_calls' : choice.finish_reason === 'length' ? 'length' : 'stop';
          }
        }
      } finally { reader.releaseLock(); }
      for (const call of pending.values()) yield { type: 'tool_call', call };
      yield { type: 'done', finish: pending.size ? 'tool_calls' : finish };
    },
  };
}

// ---------------------------------------------------------------- Mac Foundation Models (native/StylingAgent.swift via /api/agent-model)
export function foundationModelsAdapter(options: { base?: string; fetch?: typeof fetch } = {}): ModelAdapter {
  const base = (options.base ?? '').replace(/\/$/, '');
  if (base) assertLocal(base);
  else if (typeof location !== 'undefined' && !localHosts.has(location.hostname)) throw new AgentError('not_local', 'Mac 기기 언어 모델은 이 Mac의 개발 서버에서만 실행돼요.');
  const f = options.fetch ?? fetch;
  return {
    id: 'apple-foundation-models',
    label: 'Mac 기기 언어 모델',
    locality: 'device',
    async available(signal) {
      try {
        const r = await f(base + '/api/agent-model', { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) });
        return r.ok && (await r.json()).available === true;
      } catch { return false; }
    },
    async *run(req, signal) {
      const response = await f(base + '/api/agent-model', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', ...(base ? { Origin: base } : {}) },
        body: JSON.stringify({ system: req.system, messages: req.messages, tools: req.tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters })) }),
      });
      if (!response.ok || !response.body) throw new AgentError('unavailable', 'Mac 기기 언어 모델을 사용할 수 없어요.');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '', finished = false;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          buffer += part.value;
          const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let e;
            try { e = JSON.parse(line); } catch { throw new AgentError('bad_output', '모델 출력이 올바르지 않아요.'); }
            if (e.type === 'text' && typeof e.delta === 'string') yield { type: 'text', delta: e.delta };
            else if (e.type === 'tool_call' && typeof e.name === 'string') yield { type: 'tool_call', call: { id: callId(), name: e.name, arguments: typeof e.arguments === 'string' ? e.arguments : JSON.stringify(e.arguments ?? {}) } };
            else if (e.type === 'done') { finished = true; yield { type: 'done', finish: e.finish === 'tool_calls' ? 'tool_calls' : 'stop' }; }
            else if (e.type === 'error') throw new AgentError('unavailable', 'Mac 기기 언어 모델이 응답하지 않았어요.');
          }
        }
      } finally { reader.releaseLock(); }
      if (!finished) throw new AgentError('bad_output', '모델 응답이 중간에 끊겼어요.');
    },
  };
}
