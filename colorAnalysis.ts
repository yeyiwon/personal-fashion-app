// Color Intelligence (STEP 05, docs/ai/on-device-vision.md).
// 1. garmentPalette: primary / secondary / accent colors with area ratios, from garment pixels only
//    (alpha mask), clustered in OKLab. Folds and shadows change lightness far more than hue, so
//    clustering weighs lightness less, and each cluster's color is read from its lit pixels.
// 2. classifyColor: names a color with a BELLO swatch. Achromatic colors are gated by chroma first;
//    chromatic colors use an OKLab distance that weighs hue most and lightness least, so a vivid
//    green can never be named a pale yellow or lilac just because they are close in lightness.
// Pure functions: run on the main thread for small images or in a worker.

export interface Oklab { L: number; a: number; b: number }
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export function oklabOf(r: number, g: number, b: number): Oklab {
  const R = LIN[r]!, G = LIN[g]!, B = LIN[b]!;
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}
export function hexToOklab(hex: string) {
  return oklabOf(Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16));
}
export function oklabToHex({ L, a, b }: Oklab) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + lin.map(v => { const c = Math.max(0, Math.min(1, v)); const g = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(g * 255).toString(16).padStart(2, '0'); }).join('');
}
export const chroma = (c: Oklab) => Math.hypot(c.a, c.b);
export const hueDeg = (c: Oklab) => { const h = Math.atan2(c.b, c.a) * 180 / Math.PI; return h < 0 ? h + 360 : h; };

/** Distance for naming fabric colors: hue counts most, lightness least (lighting moves lightness). */
export function fabricDistance(x: Oklab, y: Oklab) {
  const dL = x.L - y.L, c1 = chroma(x), c2 = chroma(y), dC = c1 - c2;
  const dH2 = Math.max(0, (x.a - y.a) ** 2 + (x.b - y.b) ** 2 - dC ** 2);
  return Math.sqrt((0.55 * dL) ** 2 + dC ** 2 + 2.6 * dH2);
}

export interface Swatch { name: string; hex: string; group: string }
/** Below this OKLab chroma a color reads as white/grey/black (or a near-neutral beige). */
export const ACHROMATIC = 0.028;
export function classifyColor<S extends Swatch>(hex: string, palette: readonly S[]) {
  const c = hexToOklab(hex), C = chroma(c);
  const labs = palette.map(s => ({ s, o: hexToOklab(s.hex) }));
  const neutral = (o: Oklab) => chroma(o) < ACHROMATIC;
  // Near-greys only compete with near-greys (and the reverse), so a shadowed navy never becomes charcoal
  // because of lightness alone, and a grey never takes a hue it does not have.
  const pool = labs.filter(x => (C < ACHROMATIC) === neutral(x.o));
  const candidates = pool.length ? pool : labs;
  let best = candidates[0]!, bestD = Infinity, second = Infinity;
  for (const x of candidates) {
    const d = fabricDistance(c, x.o);
    if (d < bestD) { second = bestD; bestD = d; best = x; } else if (d < second) second = d;
  }
  // Confidence: close to the swatch and clearly closer than the runner-up.
  const confidence = Math.max(0, Math.min(1, (1 - bestD / 0.12) * 0.6 + Math.min(1, (second - bestD) / 0.04) * 0.4));
  return { swatch: best.s, distance: bestD, confidence: Math.round(confidence * 100) / 100 };
}

/**
 * Two colors that are the lit and shaded sides of one fabric: shading scales lightness and chroma
 * together and keeps the hue. Genuinely different tones (navy and sky blue, white and grey) differ
 * in lightness far more than a fold does.
 */
export function sameFabric(x: Oklab, y: Oklab) {
  const [hi, lo] = x.L >= y.L ? [x, y] : [y, x];
  const lightRatio = lo.L / Math.max(hi.L, 1e-6);
  const cx = chroma(x), cy = chroma(y);
  if (cx < ACHROMATIC && cy < ACHROMATIC) return lightRatio > 0.72;
  if ((cx < ACHROMATIC) !== (cy < ACHROMATIC)) return fabricDistance(x, y) < 0.035;
  let dh = Math.abs(hueDeg(x) - hueDeg(y)); if (dh > 180) dh = 360 - dh;
  const chromaRatio = Math.min(cx, cy) / Math.max(cx, cy);
  return dh < 16 && lightRatio > 0.6 && chromaRatio > 0.45 || fabricDistance(x, y) < 0.05;
}

// ---------------------------------------------------------------- palette
export interface PaletteColor { hex: string; ratio: number; role: 'primary' | 'secondary' | 'accent' }
export interface PaletteResult { colors: PaletteColor[]; pixels: number; multicolor: boolean }

/** Pixels whose alpha is at least `alphaMin` are garment; everything else is ignored. */
export function garmentPalette(data: Uint8ClampedArray, width: number, height: number, options: { alphaMin?: number; maxSamples?: number; seed?: number } = {}): PaletteResult {
  const alphaMin = options.alphaMin ?? 224, maxSamples = options.maxSamples ?? 12000;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! >= alphaMin) count++;
  if (!count) return { colors: [], pixels: 0, multicolor: false };
  const step = Math.max(1, Math.floor(count / maxSamples));
  const pts: Oklab[] = [];
  for (let i = 0, k = 0; i < width * height; i++) {
    const o = i * 4;
    if (data[o + 3]! < alphaMin) continue;
    if (k++ % step) continue;
    pts.push(oklabOf(data[o]!, data[o + 1]!, data[o + 2]!));
  }
  // Feature space: lightness compressed so shading of one fabric stays one cluster.
  const W_L = 0.35;
  const feat = (p: Oklab) => [p.L * W_L, p.a, p.b] as const;
  const dist2 = (p: readonly number[], q: readonly number[]) => (p[0]! - q[0]!) ** 2 + (p[1]! - q[1]!) ** 2 + (p[2]! - q[2]!) ** 2;
  let rnd = options.seed ?? 1;
  const rand = () => ((rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648);
  const F = pts.map(feat);
  const K = Math.min(5, F.length);
  // k-means++ seeding
  const centers: number[][] = [[...F[Math.floor(rand() * F.length)]!]];
  while (centers.length < K) {
    const d = F.map(f => Math.min(...centers.map(c => dist2(f, c))));
    const total = d.reduce((a, b) => a + b, 0);
    if (!total) break;
    let r = rand() * total, idx = 0;
    while (r > d[idx]! && idx < d.length - 1) { r -= d[idx]!; idx++; }
    centers.push([...F[idx]!]);
  }
  const assign = new Int32Array(F.length);
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < F.length; i++) { let bi = 0, bd = Infinity; for (let c = 0; c < centers.length; c++) { const d = dist2(F[i]!, centers[c]!); if (d < bd) { bd = d; bi = c; } } assign[i] = bi; }
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < F.length; i++) { const s = sum[assign[i]!]!; s[0]! += F[i]![0]; s[1]! += F[i]![1]; s[2]! += F[i]![2]; s[3]!++; }
    for (let c = 0; c < centers.length; c++) if (sum[c]![3]) centers[c] = [sum[c]![0]! / sum[c]![3]!, sum[c]![1]! / sum[c]![3]!, sum[c]![2]! / sum[c]![3]!];
  }
  // Each cluster's color: its lit pixels (55th–90th lightness percentile), hue from the chroma mean.
  type Group = { members: Oklab[] };
  let groups: Group[] = centers.map(() => ({ members: [] }));
  for (let i = 0; i < pts.length; i++) groups[assign[i]!]!.members.push(pts[i]!);
  groups = groups.filter(g => g.members.length);
  const colorOf = (g: Group): Oklab => {
    const sorted = [...g.members].sort((x, y) => x.L - y.L);
    const lo = Math.floor(sorted.length * 0.55), hi = Math.max(lo + 1, Math.ceil(sorted.length * 0.9));
    const lit = sorted.slice(lo, hi);
    const L = lit.reduce((n, p) => n + p.L, 0) / lit.length;
    const a = g.members.reduce((n, p) => n + p.a, 0) / g.members.length, b = g.members.reduce((n, p) => n + p.b, 0) / g.members.length;
    return { L, a, b };
  };
  // Merge clusters that name the same fabric color (shading split, near duplicates).
  const merged: { color: Oklab; n: number; members: Oklab[] }[] = groups.map(g => ({ color: colorOf(g), n: g.members.length, members: g.members }));
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let i = 0; i < merged.length; i++) for (let j = i + 1; j < merged.length; j++) {
      const x = merged[i]!.color, y = merged[j]!.color;
      if (sameFabric(x, y)) {
        const members = [...merged[i]!.members, ...merged[j]!.members];
        merged[i] = { members, n: members.length, color: colorOf({ members }) };
        merged.splice(j, 1); changed = true; break outer;
      }
    }
  }
  merged.sort((x, y) => y.n - x.n);
  const total = merged.reduce((n, m) => n + m.n, 0);
  const colors: PaletteColor[] = [];
  for (const m of merged) {
    const ratio = m.n / total;
    const role = colors.length === 0 ? 'primary' : ratio >= 0.12 ? 'secondary' : 'accent';
    if (role === 'accent' && (ratio < 0.04 || chroma(m.color) < 0.05)) continue;  // tiny or dull specks are not accents
    colors.push({ hex: oklabToHex(m.color), ratio: Math.round(ratio * 1000) / 1000, role });
    if (colors.length >= 4) break;
  }
  return { colors, pixels: count, multicolor: colors.length >= 2 && colors[0]!.ratio < 0.8 };
}
