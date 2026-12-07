// Memory Intelligence (docs/ai/personal-intelligence.md).
// One record shape over everything BELLO remembers, with where it came from, when, how sure, and
// whether the person confirmed it. Retrieval is structured + keyword + character-bigram similarity
// over a few hundred local records; no vector database (not needed at this size).
// Muted, deleted and suppressed memories are never returned. Sensitive text is not stored from chat.
import { swatches } from './fashionColors';
import type { TasteModel } from './tasteModel';
import { inferredTastes, explainTaste } from './tasteModel';

export type MemoryType = 'profile' | 'explicit-taste' | 'inferred-taste' | 'fit' | 'wear' | 'purchase' | 'trip' | 'look-choice' | 'conversation' | 'session';
export type MemorySource = 'user-said' | 'settings' | 'behavior' | 'record' | 'screen';
export interface MemoryRecord {
  id: string;
  type: MemoryType;
  text: string;
  source: MemorySource;
  createdAt?: string;
  confirmedAt?: string;
  /** 0..1 */
  confidence: number;
  /** where it applies; undefined = everywhere */
  scope?: { occasion?: string; season?: string };
  /** the person said or approved it (explicit), versus inferred */
  confirmed: boolean;
  /** garments it refers to */
  garmentIds?: string[];
}

/** agent.memoryMeta: metadata for the text notes in agent.notes, keyed by the note text. */
export interface NoteMeta { createdAt: string; confirmedAt?: string; source: 'user-said' | 'conversation'; scope?: { occasion?: string } }

// ---------------------------------------------------------------- sensitive text
const SENSITIVE: [RegExp, string][] = [
  [/임신|질환|질병|병원|수술|약\s*먹|복용|진단|장애|우울|공황|불안장애|생리|피부병|아토피|알레르기/, '건강'],
  [/\d{2,3}\s*(kg|킬로|키로)|몸무게|체중|키\s*\d{3}|가슴\s*둘레|허리\s*둘레|\d{2,3}\s*cm/, '신체 치수'],
  [/종교|교회|성당|절에|정당|지지하는\s*당|투표/, '종교·정치'],
  [/연봉|월급|빚|대출|카드\s*번호|계좌/, '금융'],
  [/주민|여권|전화번호|주소|사는\s*곳|집\s*주소/, '개인 식별 정보'],
];
/** The kind of sensitive information in a sentence, or null. Such text is never saved from chat. */
export function sensitiveKind(text: string): string | null {
  for (const [re, kind] of SENSITIVE) if (re.test(text)) return kind;
  return null;
}
export function sensitiveReply(kind: string) {
  return kind === '신체 치수'
    ? '신체 치수는 대화로는 기억하지 않아요. MY > 체형과 핏에서 직접 입력하면 코디와 핏 비교에 반영돼요.'
    : `${kind} 관련 내용은 대화로 기억하지 않아요. 필요하면 그때그때 말씀해 주세요.`;
}

// ---------------------------------------------------------------- building records
export interface MemoryInputs {
  notes: readonly string[];
  meta?: Record<string, NoteMeta>;
  /** agent.omittedMemories: excluded from recommendations and from retrieval */
  muted: readonly string[];
  preferences?: { style?: string; color?: string; fit?: string };
  favorites?: readonly string[][];
  wear?: readonly { id?: string; date: string; name?: string; note?: string; garmentIds: string[] }[];
  trips?: readonly { id: string; destination: string; start: string; end: string }[];
  purchases?: readonly { id: string; name: string; purchase?: { shop: string; purchasedAt: string } }[];
  taste?: TasteModel;
  garmentName?: (id: string) => string | undefined;
}

const isFit = (t: string) => /핏|사이즈|기장|품|허리|어깨|소매|크롭|오버|슬림|와이드/.test(t);

export function memoryRecords(i: MemoryInputs): MemoryRecord[] {
  const muted = new Set(i.muted);
  const out: MemoryRecord[] = [];
  const name = (id: string) => i.garmentName?.(id) ?? '';
  for (const text of i.notes) {
    if (muted.has(text)) continue;
    const m = i.meta?.[text];
    out.push({ id: 'note:' + text, type: isFit(text) ? 'fit' : 'explicit-taste', text, source: 'user-said', createdAt: m?.createdAt, confirmedAt: m?.confirmedAt ?? m?.createdAt,
      confidence: 1, confirmed: true, scope: m?.scope });
  }
  const p = i.preferences ?? {};
  if (p.style) out.push({ id: 'pref:style', type: 'profile', text: `선호 스타일 ${p.style}`, source: 'settings', confidence: 1, confirmed: true });
  if (p.color) { const c = swatches.find(s => s.hex.toLowerCase() === p.color!.toLowerCase())?.name ?? p.color; out.push({ id: 'pref:color', type: 'profile', text: `선호 색 ${c}`, source: 'settings', confidence: 1, confirmed: true }); }
  if (p.fit) out.push({ id: 'pref:fit', type: 'fit', text: `선호 핏 ${p.fit}`, source: 'settings', confidence: 1, confirmed: true });
  for (const ids of i.favorites ?? []) {
    const key = 'look:' + ids.join('/');
    if (muted.has(key)) continue;
    out.push({ id: key, type: 'look-choice', text: '기억한 코디 · ' + ids.map(name).filter(Boolean).join(' · '), source: 'user-said', confidence: 1, confirmed: true, garmentIds: ids });
  }
  for (const w of i.wear ?? []) out.push({ id: 'wear:' + (w.id ?? w.date), type: 'wear', text: `${w.date} 착용 · ${[w.name, w.note].filter(Boolean).join(' ')} ${w.garmentIds.map(name).filter(Boolean).join(' · ')}`.trim(),
    source: 'record', createdAt: w.date, confidence: 1, confirmed: true, garmentIds: w.garmentIds });
  for (const t of i.trips ?? []) out.push({ id: 'trip:' + t.id, type: 'trip', text: `${t.destination} 여행 ${t.start}~${t.end}`, source: 'record', createdAt: t.start, confidence: 1, confirmed: true });
  for (const g of i.purchases ?? []) if (g.purchase) out.push({ id: 'buy:' + g.id, type: 'purchase', text: `${g.purchase.purchasedAt.slice(0, 10)} ${g.purchase.shop}에서 ${g.name} 구매`, source: 'record',
    createdAt: g.purchase.purchasedAt.slice(0, 10), confidence: 1, confirmed: true, garmentIds: [g.id] });
  if (i.taste) for (const t of inferredTastes(i.taste).slice(0, 12)) out.push({ id: 'taste:' + t.key, type: 'inferred-taste', text: explainTaste(t), source: 'behavior',
    createdAt: t.lastAt, confidence: Math.round(t.confidence * 100) / 100, confirmed: false, garmentIds: t.key.startsWith('g:') ? [t.key.slice(2)] : undefined });
  return out;
}

// ---------------------------------------------------------------- retrieval
const PARTICLE = /(은|는|이|가|을|를|에|에서|로|으로|랑|하고|도|만|의|요|야|줘|해)$/;
export function tokens(text: string) {
  return text.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).map(w => w.replace(PARTICLE, '')).filter(w => w.length >= 2);
}
function bigrams(text: string) {
  const s = text.replace(/\s+/g, '');
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}
// Everyday words for the same thing, so "바지 취향" finds "와이드 팬츠 좋아해요".
const SYNONYMS = [
  ['바지', '팬츠', '슬랙스', '트라우저', '청바지', '데님'],
  ['치마', '스커트'],
  ['상의', '니트', '셔츠', '블라우스', '티셔츠', '맨투맨', '후드'],
  ['겉옷', '아우터', '코트', '재킷', '자켓', '트렌치', '블레이저', '패딩'],
  ['신발', '스니커즈', '스니커', '로퍼', '부츠', '구두', '슬링백'],
  ['가방', '토트', '숄더백', '백팩'],
  ['핏', '실루엣', '와이드', '오버핏', '슬림', '크롭', '레귤러'],
];
function expand(words: string[]) {
  const out = new Set(words);
  for (const w of words) for (const group of SYNONYMS) if (group.some(x => w.includes(x) || (w.length >= 2 && x.includes(w)))) group.forEach(x => out.add(x));
  return [...out];
}
const INTENT: [RegExp, MemoryType[]][] = [
  [/여행|출장|휴가/, ['trip']],
  [/입었|착용|기록|지난주|어제|저번/, ['wear']],
  [/샀|구매|산\s*거|주문/, ['purchase']],
  [/핏|사이즈|기장|체형|길이/, ['fit']],
  [/좋아|싫어|취향|선호|스타일|색/, ['explicit-taste', 'profile', 'inferred-taste', 'fit']],
  [/기억한\s*코디|저장한|즐겨/, ['look-choice']],
];

export interface Recalled { record: MemoryRecord; score: number }
/** The few memories relevant to this request; nothing else is sent to a model. */
export function recall(records: readonly MemoryRecord[], query: string, options: { k?: number; today?: string; garmentIds?: string[]; occasion?: string } = {}): Recalled[] {
  const q = expand(tokens(query)), qb = bigrams(query);
  const wanted = new Set(INTENT.flatMap(([re, types]) => re.test(query) ? types : []));
  const focus = new Set(options.garmentIds ?? []);
  const rows = records.map(record => {
    const t = tokens(record.text);
    const hits = q.filter(w => t.some(x => x.includes(w) || w.includes(x))).length;
    const rb = bigrams(record.text);
    let inter = 0; for (const b of qb) if (rb.has(b)) inter++;
    const jaccard = qb.size && rb.size ? inter / (qb.size + rb.size - inter) : 0;
    let score = hits * 2 + jaccard * 3;
    if (wanted.has(record.type)) score += 2;
    if (record.garmentIds?.some(id => focus.has(id))) score += 2;
    if (options.occasion && record.scope?.occasion && record.scope.occasion !== options.occasion) score -= 2;
    if (options.today && record.createdAt) { const age = (Date.parse(options.today) - Date.parse(record.createdAt)) / 86400000; if (age <= 30) score += 0.5; }
    score *= 0.6 + 0.4 * record.confidence;
    if (!record.confirmed) score *= 0.8;
    return { record, score };
  });
  return rows.filter(r => r.score >= 2).sort((a, b) => b.score - a.score).slice(0, options.k ?? 5);
}

/** Short lines for the model brief: confirmed and inferred are labelled differently. */
export function memoryLines(rows: readonly Recalled[]) {
  return rows.map(r => `- ${r.record.confirmed ? '' : '(추정) '}${r.record.text}`);
}
