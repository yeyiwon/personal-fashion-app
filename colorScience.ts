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
