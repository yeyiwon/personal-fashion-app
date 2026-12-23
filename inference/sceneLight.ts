// How the photo was lit, read from every pixel of the photo (garment and surroundings).
// A dark room changes the colour a camera records far more than it changes the outline.
export type SceneLight = { kind: 'dark' | 'warm'; gain: [number, number, number] };
const LINEAR = new Float32Array(256).map((_, i) => (i / 255) ** 2.2);

function percentile(hist: Uint32Array, total: number, share: number) {
  let seen = 0;
  for (let v = 0; v < 256; v++) { seen += hist[v]!; if (seen >= total * share) return v; }
  return 255;
}
export function measureLight(data: Uint8ClampedArray) {
  const h = Array.from({ length: 4 }, () => new Uint32Array(256));
  // Blue against red, pixel by pixel. Yellow light tints everything; a wooden table leaves the garment neutral.
  const cool = new Uint32Array(256);
  let n = 0, lit = 0;
  for (let i = 0; i < data.length; i += 20) {
    for (let c = 0; c < 3; c++) h[c]![data[i + c]!]!++;
    h[3]![Math.max(data[i]!, data[i + 1]!, data[i + 2]!)]!++; n++;
    if (data[i]! > 34 && data[i + 1]! > 34) { cool[Math.min(255, Math.round(LINEAR[data[i + 2]!]! / LINEAR[data[i]!]! * 100))]!++; lit++; }
  }
  return { white: [0, 1, 2].map(c => LINEAR[percentile(h[c]!, n, .985)]!), peak: LINEAR[percentile(h[3]!, n, .985)]!, coolest: lit ? percentile(cool, lit, .95) / 100 : 0 };
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/**
 * Only clearly dark or clearly yellow photos are corrected; ordinary photos keep the measured color.
 * shortcut: assumes something pale was in the frame, so black clothes on a black floor read too light;
 * the form always shows the uncorrected color next to it. Thresholds: docs/qa/phase2-verification.md.
 */
export function sceneLight(data: Uint8ClampedArray): SceneLight | null {
  const { white: [r, g, b], peak, coolest } = measureLight(data) as { white: [number, number, number]; peak: number; coolest: number };
  if (peak < .004) return null; // nothing readable at all
  const warm = r > 2.3 * b && r >= g * .95 && g > b && coolest < .7, dark = peak < .25;
  if (!warm && !dark) return null;
  const tone = Math.sqrt(1.3), lift = dark ? .8 / peak : 1;
  return { kind: dark ? 'dark' : 'warm', gain: warm ? [lift * g * tone / r, lift, lift * g / tone / Math.max(b, 1e-3)] : [lift, lift, lift] };
}
/** A garment color as it would look in even daylight. The photo itself is never changed. */
export function relight(hex: string, { gain }: SceneLight) {
  return '#' + [1, 3, 5].map((at, c) => Math.round(255 * clamp(LINEAR[parseInt(hex.slice(at, at + 2), 16)]! * gain[c]!) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('');
}
