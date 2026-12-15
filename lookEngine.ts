import {comfortScorer} from './wearComfort.ts';
import {canWear,unavailable} from "./availability.ts";
import type { Garment, Category } from './domain';
import { lab } from './colorScience.ts';
import { colorPair, feedbackPair, josa, lookKey, paletteEcho, patternLoad, pieceMemory, saturationLoad, seasonMismatch, stylePair, type Reason, type StyleMemory } from './outfitHarmony.ts';
export type { Reason, StyleMemory, Feedback } from './outfitHarmony.ts';

export const occasions = ['일상', '출근', '데이트', '여행'] as const;
export const climates = ['선선함', '따뜻함', '추움', '비·눈'] as const;
export type Occasion = (typeof occasions)[number];
export type Climate = (typeof climates)[number];
export type Conditions = { occasion: Occasion; weather: Climate };
export const harmonyNotes = {
  톤온톤: '비슷한 색상에서 밝기 차이를 찾습니다.',
  톤인톤: '밝기와 채도가 가까운 다른 색을 찾습니다.',
  유사색: '색상환에서 가까운 두 색을 이어요.',
  보색: '기준색 맞은편에 있는 색으로 대비를 만들어요.',
  '삼색 배색': '색상환을 세 등분한 색을 찾아 조합해요.',
  '포인트 컬러': '기준색 한 벌과 채도가 낮은 옷을 함께 골라요.',
} as const;
export type Harmony = keyof typeof harmonyNotes;
export const firstConditions: Conditions = {
  occasion: '일상',
  weather: '선선함',
};
export const firstPreferences = { style: '미니멀', color: '#839aad' };

export {lab} from './colorScience.ts';

function colorScore(
  hex: string,
  target: string,
  harmony: Harmony | undefined,
  index: number,
) {
  const color = lab(hex),
    base = lab(target);
  const light = Math.abs(color.light - base.light),
    chroma = Math.abs(color.chroma - base.chroma);
  const hue =
    Math.abs(
      Math.atan2(
        Math.sin(color.hue - base.hue),
        Math.cos(color.hue - base.hue),
      ),
    ) / Math.PI;
  if (!harmony || !index)
    return 100 - Math.hypot(light, color.a - base.a, color.b - base.b);
  if (harmony === '포인트 컬러') return 100 - color.chroma * 1.5;
  if (harmony === '보색' || harmony === '삼색 배색' || harmony === '유사색') {
    const goal =
      harmony === '보색' ? 1 : harmony === '삼색 배색' ? 2 / 3 : 0.16;
    return (
      100 -
      Math.abs(hue - goal) * Math.min(color.chroma + 10, 50) * 2 -
      Math.abs(color.chroma - base.chroma) * 0.5
    );
  }
  if (harmony === '톤인톤')
    return (
      100 -
      light * 1.3 -
      chroma * 0.75 +
      hue * Math.min(color.chroma, base.chroma) * 0.35
    );
  return (
    100 -
    hue * Math.min(color.chroma, base.chroma) * 2.2 -
    chroma * 0.7 -
    Math.abs(light - 25) * 0.22
  );
}

const occasionTerms: Record<Occasion, RegExp> = {
  일상: /데님|진|티셔츠|스니커|니트|셔츠/,
  출근: /재킷|블레이저|셔츠|슬랙스|트라우저|로퍼|토트|코트/,
  데이트: /원피스|드레스|니트|스커트|슬링백|실크|숄더/,
  여행: /데님|티셔츠|스니커|백팩|운동화|팬츠|패딩/,
};
const weatherTerms: Record<Climate, RegExp> = {
  따뜻함: /리넨|반팔|슬리브리스|탱크|샌들|린넨/,
  선선함: /니트|셔츠|데님|재킷|가디건/,
  추움: /코트|울|메리노|패딩|부츠|니트|기모/,
  '비·눈': /부츠|파카|재킷|트렌치|나일론|레인/,
};
/** Weather word match used by pieceReasons (exported for learning features, same rule). */
export function matchesWeather(item: Garment & { material?: string }, climate: Climate) {
  return weatherTerms[climate].test(item.name + ' ' + (item.material ?? ''));
}
export function matchesOccasion(item: Garment & { material?: string }, occasion: Occasion) {
  return occasionTerms[occasion].test(item.name + ' ' + (item.material ?? ''));
}
export const paletteChoices = [
  { name: '슬레이트 블루', hex: '#71899b' },
  { name: '버터 옐로', hex: '#decc8b' },
  { name: '올리브', hex: '#808966' },
  { name: '로즈', hex: '#b98796' },
  { name: '잉크', hex: '#373b47' },
  { name: '오트', hex: '#c5b9a6' },
];

export function colorFamily(hex: string) {
  const c = lab(hex);
  if (c.light < 22) return '블랙';
  if (c.chroma < 10) return c.light > 81 ? '화이트' : '그레이';
  let angle = (c.hue * 180) / Math.PI;
  if (angle < 0) angle += 360;
  if (angle < 50 || angle >= 325) return '레드·핑크';
  if (angle < 105) return c.chroma < 33 ? '베이지·브라운' : '옐로·오렌지';
  if (angle < 200) return '그린';
  if (angle < 305) return '블루';
  return '퍼플';
}

type Item = Garment & { material?: string };
export type LookOptions = {
  planned?: string[];
  rotateFrom?: ReadonlySet<string>;
  locked?: string[];
  variation?: number;
  walking?: boolean;
  useWeather?: boolean;
  color?: string;
  harmony?: Harmony;
  style?: string;
  fit?: string;
  /** Learned affinity (saved and worn looks). Treated as inferred taste. */
  signals?: Record<string, number>;
  memory?: StyleMemory;
  /**
   * Wishlist and temporary pieces. 'fallback' (default): only for a slot with no owned piece.
   * 'include': compete with owned pieces under a penalty. 'exclude': never, unless pinned.
   */
  candidates?: 'fallback' | 'include' | 'exclude';
  /** Hard: pieces the person excluded for this request ("청바지 빼고"). Never used, even if it leaves a slot empty. */
  exclude?: string[];
};
export type RecommendedLook<T> = { items: T[]; ids: string[]; score: number; reasons: Reason[] };

function slotsFor(available: Item[], locked: Item[], conditions: Conditions, options: LookOptions) {
  const slots: Category[] = [];
  const has = (category: Category) => available.some((g) => g.category === category);
  const pinned = (category: Category) => locked.some((g) => g.category === category);
  const dress =
    pinned('원피스') ||
    (!pinned('상의') &&
      !pinned('하의') &&
      has('원피스') &&
      (conditions.occasion === '데이트' || !has('상의') || !has('하의')));
  if (dress) slots.push('원피스');
  else slots.push('상의', '하의');
  if (options.useWeather === false || conditions.weather !== '따뜻함' || pinned('아우터')) slots.push('아우터');
  slots.push('신발', '가방');
  if (pinned('기타') || (!slots.some(has) && has('기타'))) slots.push('기타');
  return slots;
}

// One piece on its own: occasion, weather, season, stated and learned taste, rotation, ownership.
function pieceReasons(g: Item, index: number, conditions: Conditions, options: LookOptions, pinned: boolean): Reason[] {
  const out: Reason[] = [];
  const text = g.name + ' ' + (g.material ?? '');
  if(options.rotateFrom&&!pinned&&!options.rotateFrom.has(g.id))
    out.push({kind:'rotation',text:g.name+' · 앞선 코디와 다른 옷',ids:[g.id],points:14});
  if(options.planned?.includes(g.id))out.push({kind:'explicit',text:g.name+' · 오늘의 예정 코디',ids:[g.id],points:20});
  if (pinned) out.push({ kind: 'pin', text: `${josa(g.name,'를을')} 고정했어요`, ids: [g.id], points: 0 });
  if (matchesOccasion(g, conditions.occasion)) out.push({ kind: 'occasion', text: `${josa(g.name,'는은')} ${conditions.occasion}에 맞아요`, ids: [g.id], points: 15 });
  if (options.useWeather !== false) {
    if (weatherTerms[conditions.weather].test(text)) out.push({ kind: 'weather', text: `${josa(g.name,'는은')} ${conditions.weather} 날씨에 맞아요`, ids: [g.id], points: 18 });
    if (seasonMismatch(g, conditions.weather)) out.push({ kind: 'season', text: `${josa(g.name,'는은')} ${g.season}용이라 ${conditions.weather} 날씨와 맞지 않아요`, ids: [g.id], points: -30 });
  }
  if (options.fit && (g.style + ' ' + text).includes(options.fit)) out.push({ kind: 'explicit', text: `원하는 ${options.fit} 핏이에요`, ids: [g.id], points: 9 });
  if (options.style?.includes('캐주얼') && /데님|스니커|티셔츠/.test(text)) out.push({ kind: 'explicit', text: '', ids: [g.id], points: 9 });
  if (options.style?.includes('미니멀') && lab(g.color).chroma < 24) out.push({ kind: 'explicit', text: '', ids: [g.id], points: 6 });
  if (options.style?.includes('클래식') && /코트|셔츠|슬랙스|로퍼/.test(text)) out.push({ kind: 'explicit', text: '', ids: [g.id], points: 9 });
  if (options.color) {
    const points = colorScore(g.color, options.color, options.harmony, index) * (options.harmony ? 1 : 0.17);
    out.push({ kind: 'color', text: options.harmony && points > 70 ? `${josa(g.name,'가이')} 고른 색과 ${josa(options.harmony,'로으로')} 이어져요` : '', ids: [g.id], points });
  }
  const inferred = { ...options.memory?.inferred };
  for (const [id, value] of Object.entries(options.signals ?? {})) inferred[id] = Math.max(inferred[id] ?? 0, value);
  out.push(...pieceMemory(g, { ...options.memory, inferred }));
  if (!pinned && g.ownership && g.ownership !== 'owned')
    out.push({ kind: 'candidate', text: `${josa(g.name,'는은')} 아직 보유하지 않은 구매 후보예요`, ids: [g.id], points: -20 });
  return out;
}
const total = (reasons: Reason[]) => reasons.reduce((sum, r) => sum + r.points, 0);

function lookPool<T extends Item>(items:T[],options:LookOptions){
  const lockedIds = new Set(options.locked ?? []);
  const excluded = new Set((options.exclude ?? []).filter((id) => !lockedIds.has(id)));
  const available = items.filter((g) => canWear(g) && !excluded.has(g.id) &&
    (options.candidates !== 'exclude' || !g.ownership || g.ownership === 'owned' || lockedIds.has(g.id)));
  const locked = [...lockedIds].flatMap((id) => available.filter((g) => g.id === id));
  return {lockedIds,available,locked};
}

const blockingReason=(x:Reason)=>(x.kind==='explicit'&&x.points<=-40)||x.kind==='season';
function slotPool<T extends Item>(available:T[],locked:T[],category:Category,index:number,conditions:Conditions,options:LookOptions){
    const fixed = locked.find((g) => g.category === category);
    const owned = (g: T) => !g.ownership || g.ownership === 'owned';
    let choices = fixed ? [fixed as T] : available.filter((g) => g.category === category);
    if (!fixed && (options.candidates ?? 'fallback') === 'fallback' && choices.some(owned)) choices = choices.filter(owned);
    let scored = choices.map((g) => ({ g, reasons: pieceReasons(g, index, conditions, options, g === fixed) }));
    // Hard constraints when the slot has another option: a piece the user said to avoid, or one
    // tagged only for another season. Pinned pieces are always kept.
    const blocked = (r: Reason[]) => r.some(blockingReason);
    if (!fixed && scored.some((s) => !blocked(s.reasons))) scored = scored.filter((s) => !blocked(s.reasons));
    const pool = scored
      .sort((a, b) => total(b.reasons) - total(a.reasons) || a.g.id.localeCompare(b.g.id))
      .slice(0, 10);
    return {fixed,pool};
}

// Recheck current constraints only. A past outfit may have used different inputs.
export function explainCandidate(g:Item,items:Item[],conditions:Conditions,options:LookOptions){
  const state=unavailable(g);
  if(state)return state+' 상태라 지금은 추천에서 빠져요.';
  const {available,locked}=lookPool(items,options);
  if(!available.includes(g))return '현재 추천 대상에서 제외돼 있어요.';
  const index=slotsFor(available,locked,conditions,options).indexOf(g.category);
  if(index<0)return '현재 조건의 기본 코디에는 '+g.category+' 자리가 없어요.';
  const {fixed,pool}=slotPool(available,locked,g.category,index,conditions,options);
  if(fixed&&fixed.id!==g.id)return '같은 분류의 ‘'+fixed.name+'’ 고정을 풀면 비교할 수 있어요.';
  if(!pool.some(p=>p.g.id===g.id)){
    const conflict=pieceReasons(g,index,conditions,options,false).find(blockingReason);
    if(conflict&&pool.some(p=>!p.reasons.some(blockingReason)))return conflict.text+'. 다른 후보가 있어 이번 비교에서 빠져요.';
    return '같은 분류에서 먼저 비교하는 상위 10개 안에 들지 않았어요.';
  }
  if(!fixed&&['아우터','가방','기타'].includes(g.category)&&total(pool[0]!.reasons)<-15)
    return '현재 조건에 맞는 '+g.category+' 후보가 없어 이 분류를 생략해요.';
  return '지금은 추천 후보에 들어가요. 이전 코디에서 빠진 정확한 이유는 확인할 수 없어요.';
}

/**
 * Whole-outfit recommendation. Each slot keeps its best candidates, then a beam search scores
 * the outfit together (color and style pairs, saturation, feedback on pairs) instead of picking
 * every slot on its own. Returns distinct looks with their garment IDs and reasons. No model calls.
 */
export function recommendLooks<T extends Item>(items: T[], conditions: Conditions, options: LookOptions = {}, count = 3): RecommendedLook<T>[] {
  const {lockedIds,available,locked}=lookPool(items,options);
  const memory = options.memory ?? {};
  type State = { items: T[]; score: number; reasons: Reason[] };
  let beam: State[] = [{ items: [], score: 0, reasons: [] }];
  slotsFor(available, locked, conditions, options).forEach((category, index) => {
    const {fixed,pool}=slotPool(available,locked,category,index,conditions,options);
    if (!pool.length) return;
    // Outerwear, bags and accessories are optional: leave the slot empty rather than add a piece
    // that only fits badly (a winter coat on a mild day).
    if (!fixed && ['아우터', '가방', '기타'].includes(category) && total(pool[0]!.reasons) < -15) return;
    const next: State[] = [];
    for (const state of beam) for (const { g, reasons } of pool) {
      if (state.items.some((o) => o.id === g.id)) continue;
      const pairs = state.items.flatMap((o) => [colorPair(o, g), paletteEcho(o, g), stylePair(o, g), feedbackPair(o, g, memory)].filter((r): r is Reason => !!r));
      const added = [...reasons, ...pairs];
      next.push({ items: [...state.items, g], score: state.score + total(added), reasons: [...state.reasons, ...added] });
    }
    next.sort((a, b) => b.score - a.score || lookKey(a.items.map((g) => g.id)).localeCompare(lookKey(b.items.map((g) => g.id))));
    if (next.length) beam = next.slice(0, 32);
  });
  const rejected = new Set((memory.feedback ?? []).filter((f) => f.kind === 'rejected').map((f) => lookKey(f.ids)));
  const comfortRows=memory.wear?.filter(w=>w.comfort&&(!memory.today||!w.date||w.date<=memory.today))??[];
  const comfort=comfortRows.length?comfortScorer(comfortRows,items,options.useWeather===false?undefined:conditions.weather,options.walking):undefined;
  let looks = beam.filter((s) => s.items.length).map((s) => {
    const loads = [saturationLoad(s.items), patternLoad(s.items), ...(comfort?.(s.items)??[])].filter((r): r is Reason => !!r);
    return loads.length ? { ...s, score: s.score + loads.reduce((n, r) => n + r.points, 0), reasons: [...s.reasons, ...loads] } : s;
  });
  const kept = looks.filter((s) => !rejected.has(lookKey(s.items.map((g) => g.id))));
  if (kept.length) looks = kept;
  looks.sort((a, b) => b.score - a.score);
  // Diversity: each further look is ranked down by how many unpinned pieces it shares with those already chosen.
  const chosen: State[] = [];
  while (chosen.length < count && looks.length) {
    let best = 0, bestValue = -Infinity;
    looks.forEach((s, i) => {
      const overlap = Math.max(0, ...chosen.map((c) => s.items.filter((g) => !lockedIds.has(g.id) && c.items.includes(g)).length));
      const value = s.score - 8 * overlap;
      if (value > bestValue) { bestValue = value; best = i; }
    });
    chosen.push(looks.splice(best, 1)[0]!);
  }
  return chosen.map((s) => ({
    items: s.items,
    ids: s.items.map((g) => g.id),
    score: Math.round(s.score * 10) / 10,
    reasons: summarize(s.reasons),
  }));
}
// Merge per-piece duplicates and keep the reasons that moved the score most, strongest first.
function summarize(reasons: Reason[]) {
  const seen = new Map<string, Reason>();
  for (const r of reasons) {
    if (!r.text && r.kind !== 'pin') continue;
    const key = r.kind + ':' + r.text;
    const prev = seen.get(key);
    seen.set(key, prev ? { ...prev, points: prev.points + r.points } : { ...r, points: Math.round(r.points * 10) / 10 });
  }
  return [...seen.values()].sort((a, b) => Number(b.kind === 'pin') - Number(a.kind === 'pin') || Math.abs(b.points) - Math.abs(a.points)).slice(0, 8);
}

export function arrange<T extends Item>(items: T[], conditions: Conditions, options: LookOptions = {}): T[] {
  const variation = Math.max(0, options.variation ?? 0);
  const looks = recommendLooks(items, conditions, options, Math.max(3, variation + 1));
  return looks.length ? looks[variation % looks.length]!.items : [];
}

export const localDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
export const dateAtNoon = (key: string) => new Date(key + 'T12:00:00');
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** "12월 10일" and "목요일" as separate parts: the weekday is set beside the date, never in brackets. */
export function dayParts(key: string) {
  const d = dateAtNoon(key);
  return { date: `${d.getMonth() + 1}월 ${d.getDate()}일`, weekday: WEEKDAYS[d.getDay()] + '요일', short: WEEKDAYS[d.getDay()] };
}
export const dayText = (key: string) => { const p = dayParts(key); return p.date + ' ' + p.weekday; };
export function shiftDate(key: string, days: number) {
  const date = dateAtNoon(key);
  date.setDate(date.getDate() + days);
  return localDate(date);
}
export function tripLength(start: string, end: string) {
  return (
    (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) /
      86400000 +
    1
  );
}
export function idsToItems<T extends Garment>(ids: string[], garments: T[]) {
  return ids.flatMap((id) => garments.filter((g) => g.id === id));
}

export function affinity(
  outfits: { garmentIds: string[] }[],
  worn: { garmentIds: string[] }[],
) {
  const counts: Record<string, number> = {};
  for (const outfit of outfits)
    for (const id of outfit.garmentIds) counts[id] = (counts[id] ?? 0) + 3;
  for (const entry of worn)
    for (const id of entry.garmentIds) counts[id] = (counts[id] ?? 0) + 5;
  return counts;
}

// Up to three distinct whole-outfit looks, best first.
export function suggestions<T extends Item>(items: T[], conditions: Conditions, options: LookOptions) {
  return recommendLooks(items, conditions, { ...options, variation: 0 }, 3).map((look) => look.items);
}

export function shuffleLook<T extends Item>(
  current: T[],
  available: T[],
  locked: string[],
): T[] {
  current=current.filter(canWear)
  const occupied = new Set(current.map(g => g.id));
  const alternatives = current.map((g) =>
    locked.includes(g.id)
      ? []
      : available.filter(
          (o) =>
            canWear(o) &&
            o.category === g.category &&
            !occupied.has(o.id),
        ),
  );
  const eligible = alternatives.flatMap((options, index) =>
    options.length ? [index] : [],
  );
  if (!eligible.length) return current;
  const required = eligible[Math.floor(Math.random() * eligible.length)];
  return current.map((g, i) => {
    const options = alternatives[i].filter(o => !occupied.has(o.id));
    if (!options.length || (i !== required && Math.random() < 0.48)) return g;
    const replacement = options[Math.floor(Math.random() * options.length)];
    occupied.add(replacement.id);
    return replacement;
  });
}

/**
 * Hard constraints that cannot all be met: which required parts of a look are missing and why.
 * Used to explain instead of inventing a piece. Empty when a complete look exists.
 */
export function lookShortfall(items: readonly Item[], options: Pick<LookOptions, 'locked' | 'exclude' | 'candidates'> = {}) {
  const locked = new Set(options.locked ?? []);
  const excluded = new Set((options.exclude ?? []).filter((id) => !locked.has(id)));
  const usable = items.filter((g) => canWear(g) && !excluded.has(g.id) && (options.candidates !== 'exclude' || !g.ownership || g.ownership === 'owned' || locked.has(g.id)));
  const has = (c: Category) => usable.some((g) => g.category === c);
  const why = (c: Category) => {
    const all = items.filter((g) => g.category === c);
    if (!all.length) return `${c}가 옷장에 없어요`;
    if (all.every((g) => g.condition === '수선 필요')) return `${c}가 모두 수선 필요 상태예요`;
    if (all.every(g=>!canWear(g))) return c+' 전체가 '+[...new Set(all.map(unavailable))].join(' 또는 ')+' 상태예요. 옷 상태를 확인해 주세요'
    if (!all.some((g) => canWear(g) && (!g.ownership || g.ownership === 'owned'))) return `${c}는 위시리스트에만 있어요`;
    return `남은 ${c}를 모두 제외했어요`;
  };
  const out: string[] = [];
  if (!has('원피스') && !(has('상의') && has('하의'))) {
    if (!has('상의')) out.push(why('상의'));
    if (!has('하의')) out.push(why('하의'));
  }
  return out;
}
