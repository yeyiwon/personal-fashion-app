// CIELAB conversion shared by the look engine, harmony scoring and color naming.
function labCurve(value: number) {
  return value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;
}

// Convert sRGB into CIELAB (D65) so hue and lightness can be weighted separately.
const cache = new Map<string, ReturnType<typeof convert>>();
// Memoized: the look engine compares the same few dozen colors many times per search.
export function lab(hex: string) {
  let value = cache.get(hex);
  if (!value) {
    if (cache.size > 2048) cache.clear();
    cache.set(hex, (value = convert(hex)));
  }
  return value;
}
function convert(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const x = labCurve((r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047);
  const y = labCurve(r * 0.2126729 + g * 0.7151522 + b * 0.072175);
  const z = labCurve((r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883);
  const a = 500 * (x - y),
    blue = 200 * (y - z);
  return {
    light: 116 * y - 16,
    a,
    b: blue,
    chroma: Math.hypot(a, blue),
    hue: Math.atan2(blue, a),
  };
}

// ---------------------------------------------------------------- alternatives compared in docs/ai/personal-intelligence.md
const linear = (hex: string) => [1, 3, 5].map((i) => { const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** OKLab / OKLCH (Ottosson 2020): more even hue spacing than CIELAB, especially for blues. */
export function oklch(hex: string) {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { light: L * 100, chroma: Math.hypot(A, B) * 100, hue: Math.atan2(B, A) };
}
/** CIEDE2000 colour difference (Sharma et al. 2005). */
export function deltaE2000(hex1: string, hex2: string) {
  const x = lab(hex1), y = lab(hex2);
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(x.a, x.b), C2 = Math.hypot(y.a, y.b), Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1 = (1 + G) * x.a, a2 = (1 + G) * y.a;
  const c1 = Math.hypot(a1, x.b), c2 = Math.hypot(a2, y.b);
  const h = (b: number, a: number) => { const v = Math.atan2(b, a) * deg; return v < 0 ? v + 360 : v; };
  const h1 = h(x.b, a1), h2 = h(y.b, a2);
  const dL = y.light - x.light, dC = c2 - c1;
  let dh = c1 * c2 === 0 ? 0 : h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh * rad) / 2);
  const Lm = (x.light + y.light) / 2, cm = (c1 + c2) / 2;
  let hm = h1 + h2; if (c1 * c2 !== 0) hm = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * cm, SH = 1 + 0.015 * cm * T;
  const RT = -2 * Math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
