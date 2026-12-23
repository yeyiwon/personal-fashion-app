import {canWear} from "./availability.ts";
import {fabricDistance,hexToOklab} from './colorAnalysis.ts';
// OKLab distances use linear sRGB. Reduce chroma at the sRGB boundary without changing a requested hue.
export type Tone = { l: number; a: number; b: number };
export const methods = [
  '톤온톤',
  '톤인톤',
  '뉴트럴',
  '모노크롬',
  '유사색',
  '보색',
  '삼색 배색',
  '포인트 컬러',
] as const;
export type Method = (typeof methods)[number];
export function perceptual(hex: string): Tone {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
    a: 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z,
    b: 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z,
  };
}
export const distance = (u: Tone, v: Tone) =>
  Math.hypot(u.l - v.l, u.a - v.a, u.b - v.b);
const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
function display(l: number, c: number, h: number) {
  const angle = (h * Math.PI) / 180;
  function channels(chroma: number) {
    const a = Math.cos(angle) * chroma,
      b = Math.sin(angle) * chroma;
    const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ];
  }
  let low = 0,
    high = c;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (channels(mid).every((v) => v >= 0 && v <= 1)) low = mid;
    else high = mid;
  }
  return (
    '#' +
    channels(low)
      .map((v) =>
        Math.round(
          255 *
            clamp(
              v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055,
              0,
              1,
            ),
        )
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export function harmony(hex: string, method: Method, strength = 1) {
  const { l, a, b } = perceptual(hex),
    c = Math.hypot(a, b),
    h = c < 0.015 ? 65 : (Math.atan2(b, a) * 180) / Math.PI;
  const ink = clamp(l - 0.22, 0.18, 0.55),
    light = clamp(l + 0.22, 0.58, 0.92);
  const vivid = clamp(c, 0.065, 0.19);
  const pairs: Record<Method, [number, number, number][]> = {
    톤온톤: [
      [light, c * 0.62, h + 6],
      [ink, c * 0.83, h - 5],
    ],
    톤인톤: [
      [l, vivid, h + 95],
      [l, vivid, h + 215],
    ],
    뉴트럴: [
      [0.88, 0.023, 84],
      [0.34, 0.012, 55],
    ],
    모노크롬: [
      [light, c * 0.29, h],
      [ink, c * 0.34, h],
    ],
    유사색: [
      [clamp(l + 0.1, 0.38, 0.87), vivid, h - 32],
      [clamp(l - 0.08, 0.29, 0.78), vivid, h + 32],
    ],
    보색: [
      [light, vivid * 0.42, h],
      [clamp(1 - l * 0.55, 0.38, 0.76), vivid, h + 180],
    ],
    '삼색 배색': [
      [light, vivid, h + 120],
      [ink + 0.12, vivid, h + 240],
    ],
    '포인트 컬러': [
      [0.75, 0.014, 65],
      [0.53, 0.18, h + 155],
    ],
  };
  return [
    hex,
    ...pairs[method].map(([L, C, H]) => display(L, C * strength, H)),
  ];
}
type Piece = {
  id: string;
  color: string;
  category: string;
  condition?: string;
};
export function matchLook<T extends Piece>(
  wardrobe: T[],
  current: string[],
  tones: string[],
  locked: string[],
  mainShare: number,
) {
  const source = current.flatMap(
    (id) => wardrobe.find((g) => g.id === id) ?? [],
  );
  const targets = tones.map(perceptual),
    fixed = new Set(locked);
  const priority = ['원피스', '상의', '아우터', '하의', '가방', '신발', '기타'];
  const slots = [...source].sort(
    (a, b) => priority.indexOf(a.category) - priority.indexOf(b.category),
  );
  // Match colour roles by garment area. A coat and a shoe should not each fill a third of a look.
  const area: Record<string, number> = {
    원피스: 5,
    아우터: 3.5,
    상의: 3,
    하의: 3,
    가방: 1.3,
    신발: 1,
    기타: 0.6,
  };
  const total = slots.reduce((sum, g) => sum + (area[g.category] ?? 1), 0);
  const budget = [
    mainShare,
    (1 - mainShare) * 0.66,
    (1 - mainShare) * 0.34,
  ].map((v) => v * total);
  const used = new Set(source.filter((g) => fixed.has(g.id)).map((g) => g.id));
  for (const g of source.filter((g) => fixed.has(g.id))) {
    const tone = perceptual(g.color);
    const closest = targets.reduce(
      (best, t, i) =>
        distance(tone, t) < distance(tone, targets[best]) ? i : best,
      0,
    );
    budget[closest] -= area[g.category] ?? 1;
  }
  return slots.map((item) => {
    if (fixed.has(item.id)) return item;
    const role = budget.indexOf(Math.max(...budget));
    const target = targets[role];
    budget[role] -= area[item.category] ?? 1;
    const ranked = wardrobe
      .filter(
        (g) =>
          g.category === item.category &&
          canWear(g) &&
          !used.has(g.id),
      )
      .map((g) => ({ g, score: distance(perceptual(g.color), target) }))
      .sort(
        (a, b) =>
          a.score - b.score ||
          Number(b.g.id === item.id) - Number(a.g.id === item.id) ||
          a.g.id.localeCompare(b.g.id),
      );
    const best = ranked[0]?.g ?? item;
    used.add(best.id);
    return best;
  });
}

/** The harmony's colors, each with the closest piece from another category (every category once). */
export function paletteMatches<T extends {id:string;category:string;color:string}>(base:T,method:Method,items:readonly T[]):{hex:string;item?:T;gap?:number}[]{
  const taken=new Set([base.category]);
  if(base.category==='원피스'){taken.add('상의');taken.add('하의');}else if(base.category==='상의'||base.category==='하의')taken.add('원피스');
  // The base garment already wears its own color; the rest of the harmony looks for company.
  return harmony(base.color,method).filter(hex=>distance(perceptual(hex),perceptual(base.color))>.02).slice(0,4).map(hex=>{
    // Hue counts most: a close lightness never makes an olive jacket a match for dusty rose.
    const target=hexToOklab(hex);
    const best=items.filter(g=>g.id!==base.id&&!taken.has(g.category)).map(item=>({item,gap:fabricDistance(hexToOklab(item.color),target)})).sort((a,b)=>a.gap-b.gap)[0];
    if(!best||best.gap>.08)return {hex};
    taken.add(best.item.category);
    return {hex,...best};
  });
}
