import {photoTraits} from './photoTraits';
// STEP 09: the pixel steps around the cutout model, as pure functions so they run in a worker
// (inference/pixelWorker.ts) and, if a worker cannot start, inline with exactly the same logic.
import { refineMatte, cleanTransparentMatte } from '../alphaMatte';
import { garmentPalette } from '../colorAnalysis';
import { representativeColor } from '../images';
import { relight, sceneLight, type SceneLight } from './sceneLight';

type Px = { width: number; height: number; data: Uint8ClampedArray };

// separatePhoto's acceptance rule: some clear backdrop and some solid garment.
export function usable(data: Uint8ClampedArray) {
  const area = data.length / 4; let outside = 0, solid = 0;
  for (let i = 3; i < data.length; i += 4) { if (data[i]! < 12) outside++; if (data[i]! > 232) solid++; }
  return outside >= area * .035 && solid >= area * .012;
}
// Overlap of two alpha layers (RGBA) as intersection over union.
export function agreement(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let inter = 0, union = 0;
  for (let i = 3; i < a.length; i += 4) { const A = a[i]! > 127, B = b[i]! > 127; if (A && B) inter++; if (A || B) union++; }
  return union ? inter / union : 0;
}

export type PrepareIn = Px & { openings: boolean };
export type PrepareOut = { transparent: true; data: Uint8ClampedArray } | { transparent: false; plain: Uint8ClampedArray; plainOk: boolean };
/** A photo that already has a clear backdrop is cleaned; otherwise the backdrop heuristic's own estimate. */
export function prepareMatte({ width, height, data, openings }: PrepareIn): PrepareOut {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 8) clear++;
  if (clear > width * height * .04) { cleanTransparentMatte({ width, height, data }, openings); return { transparent: true, data }; }
  const plain = { width, height, data: new Uint8ClampedArray(data) };
  const plainOk = refineMatte(plain, undefined, openings) && usable(plain.data);
  return { transparent: false, plain: plain.data, plainOk };
}

export type FinishIn = Px & { openings: boolean; transparent: boolean; plain?: Uint8ClampedArray; plainOk?: boolean; guide?: Uint8ClampedArray; agreed?: boolean };
export type FinishOut =
  | { ok: false; reason: 'no-boundary' | 'unclear' }
  | { ok: true; data: Uint8ClampedArray; needsReview: boolean; usedFallback: boolean; box: { left: number; top: number; right: number; bottom: number };
      traits:ReturnType<typeof photoTraits>; palette: ReturnType<typeof garmentPalette>['colors']; color: string;
      /** set when the colors were corrected for the light; `measured` is the primary color as photographed */
      light?: { kind: SceneLight['kind']; measured: string } };
/** Model guide (if any) → refined matte, review flag, bounds and palette. */
export function finishMatte(input: FinishIn): FinishOut {
  const { width, height, data, openings, transparent, plain, plainOk, guide, agreed } = input;
  const light = transparent ? null : sceneLight(data);
  let needsReview = false, usedFallback = false;
  if (!transparent) {
    if (guide && refineMatte({ width, height, data }, guide, openings) && usable(data)) {
      needsReview = !agreed;
    } else if (plainOk && plain) {
      data.set(plain); needsReview = true; usedFallback = true;
    } else return { ok: false, reason: 'no-boundary' };
  }
  let left = width, top = height, right = -1, bottom = -1, outside = 0, solid = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const alpha = data[(y * width + x) * 4 + 3]!;
    if (alpha < 12) outside++;
    if (alpha > 232) solid++;
    if (alpha > 12) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  const area = width * height;
  if (outside < area * .035 || solid < area * .012 || right <= left || bottom <= top) return { ok: false, reason: 'unclear' };
  // Two readings can agree on a printed patch of a shirt; a garment photo is never that empty.
  if (!transparent && solid < area * .06) needsReview = true;
  // STEP 05: palette from garment pixels only; its primary becomes the stored color.
  const palette = garmentPalette(data, width, height).colors;
  const measured = palette[0]?.hex ?? representativeColor(data, width, height, true);
  const color = light ? relight(measured, light) : measured;
  if (light) for (const c of palette) c.hex = relight(c.hex, light);
  const box={left,top,right,bottom};
  return { ok:true, data, needsReview, usedFallback, box, palette, color, traits:photoTraits(data,width,box), ...(light ? { light: { kind: light.kind, measured } } : {}) };
}
