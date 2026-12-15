// Whole-outfit scoring terms for lookEngine's beam search. Pure functions, no model calls:
// every number here has a reason string and the garment IDs it is about.
import { deltaE2000, lab } from './colorScience.ts';
import type { Garment } from './domain.ts';

type Piece = Pick<Garment, 'id' | 'name' | 'category' | 'color'> & Partial<Pick<Garment, 'material' | 'style' | 'season' | 'ownership' | 'palette' | 'colorLocked'>>;
export type ReasonKind =
  | 'pin' | 'occasion' | 'weather' | 'season' | 'color' | 'style'
  | 'explicit' | 'inferred' | 'rotation' | 'feedback' | 'candidate';
export type Reason = { kind: ReasonKind; text: string; ids: string[]; points: number };

// Korean particle after a name: 와/과, 가/이, 는/은, 를/을 depend on the last syllable's final consonant.
export function josa(word: string, pair: '와과' | '가이' | '는은' | '를을' | '로으로') {
  const last = word.trim().slice(-1), code = last.charCodeAt(0) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : /[a-z0-9]/i.test(last) ? 0 : 0;
  if (pair === '로으로') return word + (final && final !== 8 ? '으로' : '로');
  return word + (final ? pair[1] : pair[0]);
}
const text = (g: Piece) => [g.name, g.material ?? '', g.style ?? ''].join(' ');

// Achromatic and near-black/white pieces pair with anything.
export function neutral(hex: string) {
  const c = lab(hex);
  return c.chroma < 12 || c.light < 20 || (c.light > 88 && c.chroma < 18);
}
function hueGap(a: string, b: string) {
  const x = lab(a), y = lab(b);
  return Math.abs(Math.atan2(Math.sin(x.hue - y.hue), Math.cos(x.hue - y.hue))) * 180 / Math.PI;
}

/** Color fit of two pieces worn together. */
export function colorPair(a: Piece, b: Piece): Reason | null {
  const x = lab(a.color), y = lab(b.color);
  if (neutral(a.color) || neutral(b.color)) {
    // Two neutrals with no lightness contrast read as one block; otherwise a safe pairing.
    if (neutral(a.color) && neutral(b.color) && Math.abs(x.light - y.light) < 8 && a.category !== b.category && [a.category, b.category].every(c => c === '상의' || c === '하의'))
      return { kind: 'color', text: `${josa(a.name,'와과')} ${b.name}의 밝기가 거의 같아 경계가 흐려요`, ids: [a.id, b.id], points: -3 };
    return { kind: 'color', text: `${josa(neutral(a.color) ? a.name : b.name,'가이')} 무채색이라 어떤 색과도 어울려요`, ids: [a.id, b.id], points: 3 };
  }
  const gap = hueGap(a.color, b.color);
  if (gap < 35) return { kind: 'color', text: `${josa(a.name,'와과')} ${josa(b.name,'가이')} 비슷한 색 계열이에요`, ids: [a.id, b.id], points: 5 };
  if (gap > 150 && Math.min(x.chroma, y.chroma) < 30) return { kind: 'color', text: `${josa(a.name,'와과')} ${josa(b.name,'가이')} 반대 색으로 포인트를 만들어요`, ids: [a.id, b.id], points: 2 };
  // Two vivid hues apart on the wheel: the stronger both are, the more it costs. At full strength
  // this outweighs one occasion + weather word match, so the clash is not chosen just for keywords.
  if (gap >= 60 && x.chroma > 32 && y.chroma > 32)
    return { kind: 'color', text: `${josa(a.name,'와과')} ${josa(b.name,'는은')} 선명한 색끼리 부딪혀요`, ids: [a.id, b.id], points: -Math.min(36, 10 + (Math.min(x.chroma, y.chroma) - 32) * 0.8) };
  return null;
}

/** Secondary colors that cover a real part of the garment (STEP 05 palette, colorAnalysis.ts). */
export const visibleSecondaries = (g: Piece) => (g.palette ?? []).slice(1).filter(c => c.role === 'secondary' && c.ratio >= 0.2);
/**
 * A two-color or patterned piece next to another piece (STEP 05). Repeating one of its secondary colors
 * ties the look together; a vivid secondary that clashes with the other piece costs in proportion
 * to how much of the garment it covers. Neutral secondaries (white stripes, black check) say nothing.
 */
export function paletteEcho(a: Piece, b: Piece): Reason | null {
  for (const [x, y] of [[a, b], [b, a]] as const) {
    for (const c of visibleSecondaries(x)) {
      // The same color repeated (navy stripe + navy trousers), not merely two dark tones.
      if (deltaE2000(c.hex, y.color) < 10) return { kind: 'color', text: `${y.name}의 색이 ${x.name}의 배색과 이어져요`, ids: [x.id, y.id], points: 4 };
      if (neutral(c.hex) || neutral(y.color)) continue;
      const gap = hueGap(c.hex, y.color), p = lab(c.hex).chroma, q = lab(y.color).chroma;
      if (gap < 25 && Math.abs(lab(c.hex).light - lab(y.color).light) < 25) return { kind: 'color', text: `${y.name}의 색이 ${x.name}의 배색과 이어져요`, ids: [x.id, y.id], points: 4 };
      if (gap >= 60 && p > 32 && q > 32) return { kind: 'color', text: `${x.name}의 배색이 ${josa(y.name,'와과')} 부딪혀요`, ids: [x.id, y.id], points: -Math.round(18 * Math.min(1, c.ratio / 0.5)) };
    }
  }
  return null;
}
/** Two multicolor pieces (pattern, color block) compete for attention. */
export function patternLoad(look: Piece[]): Reason | null {
  const busy = look.filter(g => visibleSecondaries(g).length > 0);
  return busy.length > 1 ? { kind: 'color', text: `배색이나 무늬가 있는 옷이 ${busy.length}벌이라 복잡해 보여요`, ids: busy.map(g => g.id), points: -5 * (busy.length - 1) } : null;
}

const styleTerms: [string, RegExp][] = [
  ['formal', /블레이저|슬랙스|트라우저|로퍼|구두|펌프스|드레스 셔츠|정장|수트|오피스|클래식/],
  ['sporty', /운동화|러닝|트레이닝|조거|후드|스웨트|레깅스|저지|윈드브레이커|스포티|스포츠/],
  ['casual', /데님|청바지|티셔츠|스니커|맨투맨|카고|캐주얼/],
  ['dressy', /원피스|드레스|슬링백|실크|새틴|레이스|블라우스|힐/],
];
const tagCache = new WeakMap<object, string[]>();
export function styleTags(g: Piece) {
  let tags = tagCache.get(g);
  if (!tags) {
    const t = text(g);
    tagCache.set(g, (tags = styleTerms.filter(([, rx]) => rx.test(t)).map(([tag]) => tag)));
  }
  return tags;
}
/** Style fit of two pieces: formal with sporty pieces is the clash this checks. */
export function stylePair(a: Piece, b: Piece): Reason | null {
  const x = styleTags(a), y = styleTags(b);
  const clash = (p: string, q: string) => (x.includes(p) && y.includes(q)) || (x.includes(q) && y.includes(p));
  if (clash('formal', 'sporty')) return { kind: 'style', text: `${a.name}의 단정한 분위기와 ${b.name}의 운동복 느낌이 엇갈려요`, ids: [a.id, b.id], points: -14 };
  if (clash('dressy', 'sporty')) return { kind: 'style', text: `${josa(a.name,'와과')} ${b.name}의 분위기 차이가 커요`, ids: [a.id, b.id], points: -5 };
  const shared = x.find(tag => y.includes(tag));
  if (shared) return { kind: 'style', text: `${josa(a.name,'와과')} ${b.name}의 분위기가 같아요`, ids: [a.id, b.id], points: 3 };
  return null;
}
/** Too many saturated pieces fight for attention. */
export function saturationLoad(look: Piece[]): Reason | null {
  const loud = look.filter(g => !neutral(g.color) && lab(g.color).chroma > 42);
  return loud.length > 2 ? { kind: 'color', text: `선명한 색이 ${loud.length}벌이라 시선이 흩어져요`, ids: loud.map(g => g.id), points: -6 * (loud.length - 2) } : null;
}

const seasonWords = ['봄', '여름', '가을', '겨울'] as const;
export type ClimateName = '선선함' | '따뜻함' | '추움' | '비·눈';
const climateSeasons: Record<ClimateName, string[]> = { 따뜻함: ['여름', '봄'], 선선함: ['봄', '가을'], 추움: ['겨울', '가을'], '비·눈': ['봄', '가을', '겨울', '여름'] };
/** A piece tagged only for seasons that do not fit the weather. Untagged or all-season pieces always fit. */
export function seasonMismatch(g: Piece, climate: ClimateName) {
  const tags = seasonWords.filter(s => g.season?.includes(s));
  if (!g.season || /사계절/.test(g.season) || !tags.length) return false;
  return !tags.some(s => climateSeasons[climate].includes(s));
}

export type WearRow = { comfort?:import("./wearComfort").Comfort; date?: string; garmentIds: string[] };
export type Feedback =
  | { kind: 'rejected'; ids: string[]; at?: string }            // the whole look was dismissed
  | { kind: 'accepted'; ids: string[]; at?: string }            // saved or worn as suggested
  | { kind: 'swapped'; ids: string[]; removed: string; added: string; at?: string }; // the user replaced one piece
export type StyleMemory = {
  /** What the user said ("오버핏은 싫어요"). Terms match name, material, style or color name. */
  explicit?: { terms: string[]; avoid: boolean }[];
  /** Learned from saved and worn looks (affinity). Kept apart from what the user said. */
  inferred?: Record<string, number>;
  wear?: WearRow[];
  feedback?: Feedback[];
  today?: string;
  /** Display color name, so stated colors ("버건디는 싫어요") match a garment's color. */
  colorName?: (g: Piece) => string;
};
const day = (key: string) => Date.parse(key + 'T12:00:00Z') / 86400000;

/** Per-piece memory terms: explicit taste, inferred affinity, rotation. */
export function pieceMemory(g: Piece, memory: StyleMemory): Reason[] {
  const out: Reason[] = [];
  const haystack = text(g) + ' ' + (memory.colorName?.(g) ?? '');
  for (const rule of memory.explicit ?? []) {
    const hit = rule.terms.find(term => haystack.includes(term));
    if (hit) out.push(rule.avoid
      ? { kind: 'explicit', text: `${josa(hit,'를을')} 피하고 싶다고 하셨어요`, ids: [g.id], points: -40 }
      : { kind: 'explicit', text: `${josa(hit,'를을')} 좋아한다고 하셨어요`, ids: [g.id], points: 12 });
  }
  // What the person said outranks what was inferred: a stated rule on this piece silences inference.
  const stated = out.length > 0;
  const learned = stated ? 0 : Math.max(-12, Math.min(24, memory.inferred?.[g.id] ?? 0));
  if (learned >= 6) out.push({ kind: 'inferred', text: `${josa(g.name,'를을')} 자주 고르셨어요`, ids: [g.id], points: learned });
  else if (learned <= -4) out.push({ kind: 'inferred', text: `${josa(g.name,'를을')} 자주 바꾸거나 빼셨어요`, ids: [g.id], points: learned });
  else if (learned) out.push({ kind: 'inferred', text: '', ids: [g.id], points: learned });
  if (memory.today && memory.wear?.length) {
    const dated = memory.wear.filter(w => w.date && w.garmentIds.includes(g.id)).map(w => day(memory.today!) - day(w.date!)).filter(d => d >= 0);
    const recent = dated.length ? Math.min(...dated) : Infinity;
    if (recent <= 2) out.push({ kind: 'rotation', text: `${josa(g.name,'는은')} ${recent === 0 ? '오늘' : recent + '일 전에'} 입었어요`, ids: [g.id], points: recent === 0 ? -14 : -9 });
    else if (recent <= 6) out.push({ kind: 'rotation', text: '', ids: [g.id], points: -4 });
    else if (!dated.length && (g.ownership ?? 'owned') === 'owned') out.push({ kind: 'rotation', text: `${josa(g.name,'는은')} 아직 기록된 착용이 없어요`, ids: [g.id], points: 3 });
  }
  return out;
}

/** Pair-level feedback: a piece the user swapped out of a look counts against that pairing. */
export function feedbackPair(a: Piece, b: Piece, memory: StyleMemory): Reason | null {
  let points = 0;
  for (const f of memory.feedback ?? []) {
    if (f.kind !== 'swapped') continue;
    const others = f.ids.filter(id => id !== f.removed && id !== f.added);
    if ((a.id === f.removed && others.includes(b.id)) || (b.id === f.removed && others.includes(a.id))) points -= 8;
    if ((a.id === f.added && others.includes(b.id)) || (b.id === f.added && others.includes(a.id))) points += 5;
  }
  // Repeated corrections of the same pairing outweigh keyword matches (one occasion + weather match is 33).
  points = Math.max(-30, Math.min(15, points));
  if (!points) return null;
  return { kind: 'feedback', text: points < 0 ? `${josa(a.name,'와과')} ${b.name} 조합을 바꾸신 적이 있어요` : `${josa(a.name,'와과')} ${josa(b.name+' 조합','로으로')} 직접 고르셨어요`, ids: [a.id, b.id], points };
}
export const lookKey = (ids: string[]) => [...ids].sort().join('|');
