// Feature contract f1 (ML 02). One fixed-length vector per candidate outfit, computed from the frozen
// session snapshot only (GarmentSnapshot + context + the engine's scores), so Python can recompute it
// exactly from an export (research/ml02-learning-pipeline/features.py, parity-tested).
// Every feature has a definition, range, normalisation and missing-value rule; docs/ai/learning-pipeline.md
// is generated from FEATURES.
import type { Candidate, GarmentSnapshot } from './contract';

export interface FeatureSpec { name: string; group: string; definition: string; range: string; norm: string; missing: string }
const f = (name: string, group: string, definition: string, range: string, norm: string, missing = '해당 없음') => ({ name, group, definition, range, norm, missing });

export const FEATURES: FeatureSpec[] = [
  f('mean_L', '색 대비', '조각 명도 평균', '0–1', 'L/100'),
  f('std_L', '색 대비', '명도 표준편차', '0–0.5', 'L/100'),
  f('contrast_L', '색 대비', '최대−최소 명도', '0–1', 'ΔL/100'),
  f('mean_C', '색 조화', '채도 평균', '0–2', 'C/50, 2에서 자름'),
  f('max_C', '색 조화', '최대 채도', '0–2', 'C/50, 2에서 자름'),
  f('n_chromatic', '색 조화', '유채색(C>24) 조각 수', '0–2', '/3'),
  f('hue_spread', '색 조화', '유채색 조각 색상의 원형 분산 1−|mean e^{ih}|', '0–1', '그대로', '유채색 2개 미만이면 0'),
  f('warm_ratio', '색 조화', 'b*>10인 조각 비율', '0–1', '그대로'),
  f('top_bottom_dL', '색 대비', '상의·하의 명도 차', '0–1', '/100', '둘 중 없으면 0'),
  f('shoe_bag_dL', '색 대비', '신발·가방 명도 차', '0–1', '/100', '가방 없으면 0 (has_bag로 구분)'),
  f('has_dress', '코디 구성', '원피스 포함', '0/1', '그대로'),
  f('has_outer', '코디 구성', '아우터 포함', '0/1', '그대로'),
  f('has_bag', '코디 구성', '가방 포함', '0/1', '그대로'),
  f('has_acc', '코디 구성', '액세서리(기타) 포함', '0/1', '그대로'),
  f('n_pieces', '코디 구성', '조각 수', '0–1.2', '/6'),
  f('style_formal', '스타일', 'formal 태그 조각 수', '0–2', '/3'),
  f('style_casual', '스타일', 'casual 태그 조각 수', '0–2', '/3'),
  f('style_dressy', '스타일', 'dressy 태그 조각 수', '0–2', '/3'),
  f('style_sporty', '스타일', 'sporty 태그 조각 수', '0–2', '/3'),
  f('style_consistency', '스타일 일관성', '가장 많은 스타일 태그 수 / 조각 수', '0–1', '그대로', '태그 없으면 0'),
  f('style_clash', '스타일 일관성', 'formal과 sporty가 함께 있음', '0/1', '그대로'),
  f('mat_denim', '소재 조합', '데님 조각 수', '0–2', '/3'),
  f('mat_leather', '소재 조합', '가죽 조각 수', '0–2', '/3'),
  f('mat_wool_knit', '소재 조합', '울·니트 계열 조각 수', '0–2', '/3'),
  f('mat_silk_satin', '소재 조합', '실크·새틴 조각 수', '0–2', '/3'),
  f('mat_variety', '소재 조합', '위 4개 중 등장한 종류 수', '0–1', '/4'),
  f('occasion_fit', '상황 적합성', '상황 단어가 맞는 조각 비율', '0–1', '그대로'),
  f('weather_fit', '날씨 적합성', '날씨 단어가 맞는 조각 비율', '0–1', '그대로', "날씨 미연결이면 기본값 '선선함' 기준"),
  f('season_mismatch', '계절 적합성', '계절 태그가 날씨와 맞지 않는 조각 수', '0–1', '/3'),
  f('wear60', '착용 빈도', '60일 착용 횟수 평균', '0–1', '/10, 1에서 자름'),
  f('recent_worn', '최근 착용', '7일 안에 입은 조각 비율', '0–1', '그대로', '착용 기록 없음 = 0'),
  f('never_worn', '착용 빈도', '한 번도 기록되지 않은 조각 비율', '0–1', '그대로'),
  f('prior', '기존 선호', '취향 모델 점수 평균', '−0.5–1', '/24'),
  f('swapped_out', '사용자 수정 패턴', '이전에 빼낸 적 있는 조각 비율', '0–1', '그대로'),
  f('rule_score', '규칙 엔진', '운영 정책 점수(개인화 포함)', '약 −1–2', '/100'),
  f('base_score', '규칙 엔진', '규칙만 점수(개인 기억 제외)', '약 −1–2', '/100'),
  f('harmony', '의류 간 관계', '색·팔레트·스타일 쌍 점수 합', '약 −1–1', '/50'),
];
export const FEATURE_NAMES = FEATURES.map(x => x.name);
// Not in f1, on purpose: silhouette harmony (BELLO has no silhouette data for garments yet) and garment
// identity one-hots (they tie a model to one wardrobe and leak across sessions; see the ML 02 doc).

const MATERIALS: [string, RegExp][] = [['denim', /데님/], ['leather', /가죽/], ['wool_knit', /울|니트|메리노|모헤어|골지|리브|캐시미어/], ['silk_satin', /실크|새틴/]];
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

export function candidateFeatures(ids: readonly string[], garments: Record<string, GarmentSnapshot>, scores: Pick<Candidate, 'ruleScore' | 'baseScore' | 'harmony'>): number[] {
  const items = ids.map(id => garments[id]).filter((g): g is GarmentSnapshot => !!g);
  const n = Math.max(1, items.length);
  const L = items.map(g => g.lab.l), C = items.map(g => g.lab.c);
  const mean = (a: number[]) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
  const mL = mean(L), sL = Math.sqrt(mean(L.map(x => (x - mL) ** 2)));
  const chroma = items.filter(g => g.lab.c > 24);
  let spread = 0;
  if (chroma.length >= 2) {
    const re = mean(chroma.map(g => Math.cos(g.lab.h))), im = mean(chroma.map(g => Math.sin(g.lab.h)));
    spread = 1 - Math.hypot(re, im);
  }
  const by = (c: string) => items.find(g => g.category === c);
  const top = by('상의'), bottom = by('하의'), shoe = by('신발'), bag = by('가방');
  const styleCount = (s: string) => items.filter(g => g.styles.includes(s)).length;
  const styles = ['formal', 'casual', 'dressy', 'sporty'].map(styleCount);
  const mats = MATERIALS.map(([, rx]) => items.filter(g => rx.test(g.material)).length);
  const clip = (x: number, hi: number) => Math.min(hi, Math.max(-hi, x));
  const v = [
    mL / 100, sL / 100, items.length ? (Math.max(...L) - Math.min(...L)) / 100 : 0,
    Math.min(2, mean(C) / 50), Math.min(2, (items.length ? Math.max(...C) : 0) / 50), chroma.length / 3, spread,
    items.filter(g => g.lab.b > 10).length / n,
    top && bottom ? Math.abs(top.lab.l - bottom.lab.l) / 100 : 0,
    shoe && bag ? Math.abs(shoe.lab.l - bag.lab.l) / 100 : 0,
    +!!by('원피스'), +!!by('아우터'), +!!bag, +!!by('기타'), items.length / 6,
    ...styles.map(x => x / 3),
    items.length && Math.max(...styles) ? Math.max(...styles) / n : 0,
    +(styles[0]! > 0 && styles[3]! > 0),
    ...mats.map(x => x / 3), mats.filter(x => x > 0).length / 4,
    items.filter(g => g.occasionMatch).length / n, items.filter(g => g.weatherMatch).length / n,
    items.filter(g => g.seasonMismatch).length / 3,
    Math.min(1, mean(items.map(g => g.wear60)) / 10),
    items.filter(g => g.daysSinceWorn !== null && g.daysSinceWorn <= 7).length / n,
    items.filter(g => g.daysSinceWorn === null).length / n,
    clip(mean(items.map(g => g.prior)) / 24, 1),
    items.filter(g => g.swappedOut > 0).length / n,
    scores.ruleScore / 100, scores.baseScore / 100, scores.harmony / 50,
  ];
  return v.map(r6);
}
