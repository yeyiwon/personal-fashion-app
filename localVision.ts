import type { Category } from './domain';
let availability: Promise<boolean> | undefined;
export function visionAvailable() {
  return (availability ??=
    location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      ? fetch('/api/room-vision')
          .then((r) => r.json())
          .then((r) => r.available === true)
          .catch(() => false)
      : Promise.resolve(false));
}
const categories: [Category, RegExp][] = [
  ['원피스', /\b(dress(?:es)?|gowns?|frocks?|one[- ]piece|sundress)\b/i],
  ['아우터', /\b(jackets?|coats?|parkas?|blazers?|outerwear|windbreakers?)\b/i],
  ['상의', /\b(shirts?|blouses?|sweaters?|jerseys?|cardigans?|hoodies?|sweatshirts?|knits?|tops?|tees?|t-shirts?)\b/i],
  ['하의', /\b(skirts?|pants?|bottoms|jeans|trousers|shorts)\b/i],
  ['신발', /\b(footwear|shoes?|sandals?|sneakers?|boots?)\b/i],
  ['가방', /\b(bags?|purses?|handbags?|backpacks?)\b/i],
  ['기타', /\b(hats?|caps?|scarves|scarf|jewel(?:le)?ry|belts?|watches|watch|necklaces?|earrings?|rings?|eyeglasses|sunglasses|glasses|bracelets?)\b/i],
];
export function categoryFromText(text:string):Category|undefined {
  const labels:[Category,RegExp][]=[
    ['기타',/모자|벨트|시계|목걸이|귀걸이|반지|안경|선글라스|스카프/],['원피스',/원피스|드레스/],['아우터',/코트|블레이저|재킷|점퍼|패딩/],['상의',/셔츠|니트|블라우스|카디건/],
    ['하의',/바지|스커트|슬랙스|팬츠/],['가방',/가방|숄더백|핸드백|백팩/],['신발',/스니커|운동화|로퍼|구두|부츠/]
  ];
  return [...labels,...categories].find(([,rx])=>rx.test(text.replace(/[_-]/g,' ')))?.[0];
}
export async function analyseGarment(image: string, signal?: AbortSignal) {
  if (!(await visionAvailable())) return null;
  const res = await fetch('/api/room-vision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image }),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(40000)])
      : AbortSignal.timeout(40000),
  });
  if (!res.ok) throw Error('기기 분석이 끝나지 않았어요.');
  const r = await res.json();
  const labels = (r.labels ?? []) as { name: string; score: number }[];
  const category = labels
    .filter((l) => l.score >= 0.25)
    .map(
      (l) =>
        categories.find(([, rx]) => rx.test(l.name.replace(/_/g, ' ')))?.[0],
    )
    .find(Boolean);
  return {
    category,
    labels:labels.filter(l=>l.score>=0.25).map(l=>l.name),
    cutout:
      typeof r.cutout === 'string' &&
      r.cutout.startsWith('data:image/png;base64,')
        ? (r.cutout as string)
        : null,
  };
}
