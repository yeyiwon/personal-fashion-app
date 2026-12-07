// STEP 05 data contract: what on-device vision may attach to a garment, and how STEP 04 reads it.
// Nothing here runs a model. Fields are optional; the engines fall back to Garment.color and names.
//
// Rules
// - Colors come from the subject mask's pixels only (never the background, never the file name).
// - Every value says which model produced it and when, so a better model can replace it.
// - A person's correction (colorLocked, edited fields) always wins over a model value.
// - Embeddings stay on the device and are never sent to a server or a language model.

export interface PaletteEntry {
  hex: string;
  /** share of masked pixels, 0..1; entries sum to <= 1 */
  ratio: number;
  role: 'primary' | 'secondary' | 'accent';
}
export interface VisionAttribute {
  key: 'category' | 'pattern' | 'sleeve' | 'neckline' | 'length' | 'fit' | 'material';
  value: string;
  /** 0..1 */
  confidence: number;
}
export interface GarmentVision {
  version: 1;
  mask?: { model: string; at: string; needsReview: boolean; agreement?: number };
  /** dominant and secondary colors of the garment itself */
  palette?: PaletteEntry[];
  attributes?: VisionAttribute[];
  /** image embedding for similarity (duplicates, "비슷한 옷"); float16 little-endian, base64 */
  embedding?: { model: string; dim: number; vector: string; at: string };
  source: { imageHash: string };
}

/** The color the engines use: the person's lock first, then the primary palette color, then the stored color. */
export function engineColor(g: { color: string; colorLocked?: boolean }, vision?: GarmentVision) {
  if (g.colorLocked) return g.color;
  const primary = vision?.palette?.find(p => p.role === 'primary' && /^#[0-9a-f]{6}$/i.test(p.hex));
  return primary?.hex ?? g.color;
}
/** A multi-color piece reads as patterned when no single color covers most of it. */
export const isMulticolor = (vision?: GarmentVision) => !!vision?.palette && (vision.palette[0]?.ratio ?? 1) < 0.6 && vision.palette.length >= 2;
/** Attributes the engines may use: confident ones only; low-confidence values are shown for review, not used. */
export const usableAttributes = (vision?: GarmentVision, min = 0.7) => (vision?.attributes ?? []).filter(a => a.confidence >= min);
