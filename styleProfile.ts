// Personal Style Profile (docs/ai/personal-intelligence.md).
// What BELLO can say about the person's style, by situation and season, each line with its basis.
// Never a single fixed "type": stated preferences, inferred taste and wear facts stay separate, and
// a line is shown as a fact only when there is enough evidence; otherwise it says so.
import { fashionColor } from './fashionColors';
import { josa, styleTags } from './outfitHarmony';
import { inferredTastes, type TasteModel } from './tasteModel';
import type { Garment } from './domain';

export const ENOUGH = 3;
export type Occasion = '출근' | '데이트' | '여행' | '일상';
export interface ProfileLine { text: string; basis: 'stated' | 'inferred' | 'record'; enough: boolean; count?: number }
export interface StyleProfile {
  stated: ProfileLine[];
  inferred: ProfileLine[];
  oftenWorn: ProfileLine[];
  byOccasion: Partial<Record<Occasion, ProfileLine>>;
  bySeason: Partial<Record<'봄' | '여름' | '가을' | '겨울', ProfileLine>>;
  avoid: ProfileLine[];
  shopping: ProfileLine | null;
  utilization: ProfileLine | null;
  recent: ProfileLine | null;
  /** fewer than ENOUGH wear records: the profile says it is still early */
  early: boolean;
}

type Wear = { date: string; name?: string; note?: string; garmentIds: string[] };
type Trip = { start: string; end: string };
const STYLE_LABEL: Record<string, string> = { formal: '단정한', casual: '캐주얼한', sporty: '스포티한', dressy: '드레시한' };

export function occasionOf(w: Wear, trips: readonly Trip[] = []): Occasion {
  const t = (w.name ?? '') + ' ' + (w.note ?? '');
  if (/출근|회사|오피스|미팅|회의|업무/.test(t)) return '출근';
  if (/데이트|소개팅|기념일/.test(t)) return '데이트';
  if (/여행/.test(t) || trips.some(r => r.start <= w.date && w.date <= r.end)) return '여행';
  return '일상';
}
const seasonOf = (date: string) => (['겨울', '겨울', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '겨울'] as const)[Number(date.slice(5, 7)) - 1]!;

function summarize(looks: Garment[][]) {
  const styles = new Map<string, number>(), colors = new Map<string, number>();
  for (const look of looks) {
    for (const s of new Set(look.flatMap(g => styleTags(g)))) styles.set(s, (styles.get(s) ?? 0) + 1);
    for (const c of new Set(look.map(g => fashionColor(g.color, g).name))) colors.set(c, (colors.get(c) ?? 0) + 1);
  }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])[0];
  return { style: top(styles), color: top(colors) };
}

export function styleProfile(i: {
  garments: readonly Garment[];
  wear: readonly Wear[];
  notes: readonly string[];
  muted: readonly string[];
  preferences?: { style?: string; color?: string; fit?: string };
  taste?: TasteModel;
  trips?: readonly Trip[];
  feedback?: readonly { kind: string; ids: string[]; removed?: string }[];
  today: string;
}): StyleProfile {
  const byId = new Map(i.garments.map(g => [g.id, g]));
  const looks = (rows: readonly Wear[]) => rows.map(w => w.garmentIds.flatMap(id => byId.get(id) ?? [])).filter(l => l.length);
  const stated: ProfileLine[] = [
    ...(i.preferences?.style ? [{ text: `선호 스타일: ${i.preferences.style}`, basis: 'stated' as const, enough: true }] : []),
    ...(i.preferences?.fit ? [{ text: `선호 핏: ${i.preferences.fit}`, basis: 'stated' as const, enough: true }] : []),
    ...i.notes.filter(n => !i.muted.includes(n)).slice(-6).map(n => ({ text: n, basis: 'stated' as const, enough: true })),
  ];
  const inferred = i.taste ? inferredTastes(i.taste, { kinds: ['color', 'style', 'material'] }).slice(0, 4).map(t => ({
    text: t.score > 0 ? `${josa(t.label, '를을')} 자주 골라요` : `${josa(t.label, '는은')} 자주 바꿔요`, basis: 'inferred' as const, enough: true, count: t.events })) : [];
  const counts = new Map<string, number>();
  for (const w of i.wear) for (const id of w.garmentIds) if (byId.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const oftenWorn = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).filter(([, n]) => n >= 2)
    .map(([id, n]) => ({ text: `${byId.get(id)!.name} · ${n}번 입었어요`, basis: 'record' as const, enough: true, count: n }));

  const line = (rows: readonly Wear[], label: string): ProfileLine => {
    const n = rows.length;
    if (n < ENOUGH) return { text: `${label} 기록 ${n}건 · 아직 판단하기 일러요`, basis: 'record', enough: false, count: n };
    const s = summarize(looks(rows));
    const parts = [s.style && s.style[1] >= 2 ? (STYLE_LABEL[s.style[0]] ?? s.style[0]) + ' 옷' : '', s.color && s.color[1] >= 2 ? s.color[0] + ' 계열' : ''].filter(Boolean);
    return { text: parts.length ? `${label}에는 ${josa(parts.join(', '), '를을')} 자주 입었어요` : `${label} 기록 ${n}건 · 뚜렷한 경향은 없어요`, basis: 'record', enough: !!parts.length, count: n };
  };
  const byOccasion: StyleProfile['byOccasion'] = {};
  for (const o of ['출근', '데이트', '여행', '일상'] as const) {
    const rows = i.wear.filter(w => occasionOf(w, i.trips) === o);
    if (rows.length) byOccasion[o] = line(rows, o);
  }
  const bySeason: StyleProfile['bySeason'] = {};
  for (const s of ['봄', '여름', '가을', '겨울'] as const) {
    const rows = i.wear.filter(w => seasonOf(w.date) === s);
    if (rows.length) bySeason[s] = line(rows, s);
  }
  // Pairings the person kept undoing: the removed piece with what stayed.
  const avoidPairs = new Map<string, number>();
  for (const f of i.feedback ?? []) if (f.kind === 'swapped' && f.removed) avoidPairs.set(f.removed, (avoidPairs.get(f.removed) ?? 0) + 1);
  const avoid = [...avoidPairs].filter(([, n]) => n >= 2).map(([id, n]) => ({ text: `${josa(byId.get(id)?.name ?? '옷', '를을')} 추천에서 ${n}번 바꿨어요`, basis: 'record' as const, enough: true, count: n }));
  const wish = i.garments.filter(g => g.ownership === 'candidate');
  const wishCats = new Map<string, number>(); for (const g of wish) wishCats.set(g.category, (wishCats.get(g.category) ?? 0) + 1);
  const topWish = [...wishCats].sort((a, b) => b[1] - a[1])[0];
  const shopping = wish.length >= 2 && topWish && topWish[1] >= 2 ? { text: `위시리스트 ${wish.length}개 중 ${josa(topWish[0], '가이')} ${topWish[1]}개예요`, basis: 'record' as const, enough: true, count: wish.length } : null;
  const owned = i.garments.filter(g => (g.ownership ?? 'owned') === 'owned');
  const since = new Date(Date.parse(i.today) - 30 * 86400000).toISOString().slice(0, 10);
  const recentIds = new Set(i.wear.filter(w => w.date >= since).flatMap(w => w.garmentIds));
  const utilization = owned.length && i.wear.length >= ENOUGH ? { text: `최근 30일 동안 보유한 옷 ${owned.length}벌 중 ${owned.filter(g => recentIds.has(g.id)).length}벌을 입었어요`, basis: 'record' as const, enough: true } : null;
  const recentRows = i.wear.filter(w => w.date >= since), olderRows = i.wear.filter(w => w.date < since);
  let recent: ProfileLine | null = null;
  if (recentRows.length >= ENOUGH && olderRows.length >= ENOUGH) {
    const a = summarize(looks(recentRows)).style, b = summarize(looks(olderRows)).style;
    if (a && b && a[0] !== b[0]) recent = { text: `요즘은 ${STYLE_LABEL[a[0]] ?? a[0]} 옷을 예전보다 자주 입어요`, basis: 'record', enough: true };
  }
  return { stated, inferred, oftenWorn, byOccasion, bySeason, avoid, shopping, utilization, recent, early: i.wear.length < ENOUGH };
}
