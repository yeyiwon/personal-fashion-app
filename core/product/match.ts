// YEIWON CORE · Product matching without external image search or downloaded models.
// Image features are computed from raw RGBA pixels (canvas in the app, any decoder in tests):
// exact hash, perceptual hashes (dHash/aHash), a foreground colour histogram and a shape mask.
// Text features use normalized brand/SKU and jamo-trigram similarity. A rule-based fusion
// separates: same product · same product in another colour · similar · same category · different.
import { normalizeBrand, normalizeSku, canonicalUrl } from './entity';
import { textSimilarity } from '../agent/retrieval';

export interface ImageFeatures { exact: string; dhash: string; ahash: string; hist: number[]; mask: string; edges: string; fg: number; w: number; h: number; aspect: number }

function fnv(data: ArrayLike<number>) { let h = 0x811c9dc5; for (let i = 0; i < data.length; i++) { h ^= data[i]; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
/** Box-sampled luminance grid gw×gh over the foreground bounding box. */
function grid(rgba: ArrayLike<number>, w: number, h: number, box: [number, number, number, number], gw: number, gh: number, f: (r: number, g: number, b: number) => number) {
  const [x0, y0, x1, y1] = box, out: number[] = [];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const xa = Math.floor(x0 + (gx / gw) * (x1 - x0)), xb = Math.max(xa + 1, Math.floor(x0 + ((gx + 1) / gw) * (x1 - x0)));
    const ya = Math.floor(y0 + (gy / gh) * (y1 - y0)), yb = Math.max(ya + 1, Math.floor(y0 + ((gy + 1) / gh) * (y1 - y0)));
    let s = 0, n = 0;
    for (let y = ya; y < yb; y += Math.max(1, (yb - ya) >> 3)) for (let x = xa; x < xb; x += Math.max(1, (xb - xa) >> 3)) { const i = (y * w + x) * 4; s += f(rgba[i], rgba[i + 1], rgba[i + 2]) * (rgba[i + 3] / 255) + (255 - rgba[i + 3]); n++; }
    out.push(s / Math.max(1, n));
  }
  return out;
}
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const bitsHex = (bits: boolean[]) => { let s = ''; for (let i = 0; i < bits.length; i += 4) s += ((+bits[i] << 3) | (+bits[i + 1] << 2) | (+bits[i + 2] << 1) | +bits[i + 3]).toString(16); return s; };

/** Background = the colour of the four corners (product shots); transparent pixels are background too. */
export function imageFeatures(rgba: ArrayLike<number>, w: number, h: number): ImageFeatures {
  const corner = [0, w - 1, (h - 1) * w, (h - 1) * w + w - 1].map(p => [rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]]);
  const bg = [0, 1, 2].map(c => corner.reduce((s, x) => s + x[c], 0) / 4);
  const isFg = (i: number) => rgba[i + 3] > 40 && Math.abs(rgba[i] - bg[0]) + Math.abs(rgba[i + 1] - bg[1]) + Math.abs(rgba[i + 2] - bg[2]) > 36;
  let x0 = w, y0 = h, x1 = 0, y1 = 0, fg = 0;
  const hist = new Array(3 + 6 * 2 * 2).fill(0);
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const i = (y * w + x) * 4; if (!isFg(i)) continue;
    fg++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let hue = 0; if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const sat = mx ? d / mx : 0;
    // Low-saturation pixels go to a grey band by value so black/white/grey garments separate.
    // 3 grey bins by value (black/grey/white), then 6 hues × 2 saturation × 2 value.
    const bin = sat < 0.18 ? Math.min(2, Math.floor(mx * 3)) : 3 + Math.floor(((hue + 6) % 6)) * 4 + (sat >= 0.55 ? 2 : 0) + (mx >= 0.55 ? 1 : 0);
    hist[bin]++;
  }
  const total = hist.reduce((a, b) => a + b, 0) || 1;
  if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = w; y1 = h; }
  const box: [number, number, number, number] = [x0, y0, x1 + 1, y1 + 1];
  const d = grid(rgba, w, h, box, 9, 8, lum), dbits: boolean[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) dbits.push(d[y * 9 + x] > d[y * 9 + x + 1]);
  const a = grid(rgba, w, h, box, 8, 8, lum), mean = a.reduce((s, v) => s + v, 0) / 64;
  // Shape mask: 8×8 occupancy of the bounding box — colour-independent silhouette.
  const occ: boolean[] = [];
  for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
    const cx = Math.floor(x0 + ((gx + 0.5) / 8) * (x1 - x0)), cy = Math.floor(y0 + ((gy + 0.5) / 8) * (y1 - y0));
    let on = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(w - 1, Math.max(0, cx + dx * step)), yy = Math.min(h - 1, Math.max(0, cy + dy * step)); n++; if (isFg((yy * w + xx) * 4)) on++; }
    occ.push(on / n > 0.4);
  }
  // Edge-energy hash: where the detail is (seams, pleats, laces), independent of colour and of
  // light/dark inversion — separates two shoes or two knits that share a silhouette.
  const L = grid(rgba, w, h, box, 17, 17, lum), E: number[] = [];
  for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
    let e = 0; for (let y = gy * 2; y < gy * 2 + 2; y++) for (let x = gx * 2; x < gx * 2 + 2; x++) e += Math.abs(L[y * 17 + x + 1] - L[y * 17 + x]) + Math.abs(L[(y + 1) * 17 + x] - L[y * 17 + x]);
    E.push(e);
  }
  const med = [...E].sort((p, q) => p - q)[32];
  return { edges: bitsHex(E.map(v => v > med)), exact: fnv(rgba) + w.toString(16) + 'x' + h.toString(16), dhash: bitsHex(dbits), ahash: bitsHex(a.map(v => v > mean)), hist: hist.map(v => v / total), mask: bitsHex(occ), fg: (fg * step * step) / (w * h), w, h, aspect: (x1 - x0 + 1) / (y1 - y0 + 1) };
}
export function hamming(a: string, b: string) { let d = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } } return d; }
export const histIntersection = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.min(v, b[i] ?? 0), 0);

const COLOR_WORDS = /\b(black|white|ivory|cream|beige|navy|grey|gray|charcoal|brown|khaki|olive|green|blue|pale blue|sky blue|red|burgundy|wine|pink|purple|yellow|orange|camel|tan|espresso|midnight)\b|블랙|화이트|아이보리|크림|베이지|네이비|그레이|차콜|브라운|카키|올리브|그린|블루|레드|버건디|와인|핑크|퍼플|옐로|오렌지|카멜/g;
export interface ProductSignal { url?: string; brand?: string; sku?: string; title?: string; category?: string; color?: string; image?: ImageFeatures }
export type MatchKind = 'same' | 'same_other_color' | 'similar' | 'same_category' | 'different';
export interface MatchResult { kind: MatchKind; reasons: string[]; signals: { sku?: boolean; url?: boolean; dhash?: number; mask?: number; edges?: number; hist?: number; text?: number } }

export function matchProducts(a: ProductSignal, b: ProductSignal): MatchResult {
  const reasons: string[] = [], signals: MatchResult['signals'] = {};
  const sameCat = !!a.category && a.category === b.category;
  const colorDiffers = !!a.color && !!b.color && a.color !== b.color;
  const skuA = normalizeSku(a.sku), skuB = normalizeSku(b.sku);
  if (skuA && skuB) {
    // Style codes often share a base and differ by a colour suffix (DX1234001 vs DX1234010).
    const sameBrand = !a.brand || !b.brand || normalizeBrand(a.brand) === normalizeBrand(b.brand);
    signals.sku = skuA === skuB;
    if (sameBrand && skuA === skuB) { reasons.push('품번 일치'); return { kind: colorDiffers ? 'same_other_color' : 'same', reasons, signals }; }
    const base = (s: string) => s.replace(/\d{3}$/, '');
    if (sameBrand && skuA.length >= 7 && base(skuA) === base(skuB)) { reasons.push('품번 앞자리 일치(색상 코드만 다름)'); return { kind: 'same_other_color', reasons, signals }; }
  }
  if (a.url && b.url && canonicalUrl(a.url) && canonicalUrl(a.url) === canonicalUrl(b.url)) { signals.url = true; reasons.push('같은 상품 페이지'); return { kind: colorDiffers ? 'same_other_color' : 'same', reasons, signals }; }
  const text = a.title && b.title ? textSimilarity(a.title, b.title) : 0; signals.text = +text.toFixed(2);
  // Same brand and the same name once colour words and bracketed colour labels are removed → a colourway.
  const bare = (t?: string) => (t ?? '').normalize('NFKC').toLowerCase().replace(/[(\[（【][^)\]）】]*[)\]）】]/g, ' ').replace(COLOR_WORDS, ' ').replace(/[_\-–·,/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sameBrandText = !!a.brand && !!b.brand && normalizeBrand(a.brand) === normalizeBrand(b.brand);
  if (sameBrandText && bare(a.title).length >= 6 && bare(a.title) === bare(b.title) && a.title !== b.title) { reasons.push('같은 브랜드·같은 상품명(색상 표기만 다름)'); return { kind: 'same_other_color', reasons, signals }; }
  if (a.image && b.image) {
    if (a.image.exact === b.image.exact) { reasons.push('같은 사진'); return { kind: 'same', reasons, signals }; }
    const dh = hamming(a.image.dhash, b.image.dhash), mk = hamming(a.image.mask, b.image.mask), hi = histIntersection(a.image.hist, b.image.hist);
    Object.assign(signals, { dhash: dh, mask: mk, hist: +hi.toFixed(2) });
    // Silhouette (occupancy mask + bounding-box aspect) does not change with colour; dHash does.
    const ar = Math.abs(Math.log((a.image.aspect || 1) / (b.image.aspect || 1)));
    const ed = hamming(a.image.edges, b.image.edges); signals.edges = ed;
    const silhouette = mk <= 3 && ar < 0.04 && ed <= 14;
    const catOk = sameCat || !a.category || !b.category;
    if (catOk && dh <= 10 && mk <= 6 && hi >= 0.6) { reasons.push('형태와 색 분포가 거의 같음'); return { kind: 'same', reasons, signals }; }
    if (catOk && silhouette && hi < 0.45) { reasons.push('실루엣이 같고 색이 다름'); return { kind: 'same_other_color', reasons, signals }; }
    if (sameCat && (dh <= 18 || mk <= 10 || hi >= 0.55 || text >= 0.45)) { reasons.push(['형태가 비슷함', hi >= 0.55 ? '색 분포가 비슷함' : '', text >= 0.45 ? '이름이 비슷함' : ''].filter(Boolean).join(' · ')); return { kind: 'similar', reasons, signals }; }
  } else if (sameCat && text >= 0.45) { reasons.push('이름이 비슷함'); return { kind: 'similar', reasons, signals }; }
  if (sameCat) { reasons.push('같은 분류'); return { kind: 'same_category', reasons, signals }; }
  return { kind: 'different', reasons, signals };
}
