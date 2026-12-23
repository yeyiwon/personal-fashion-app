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

/** The model kept only a part of what stands out from the backdrop (dark sleeves on an olive body). */
export function partOnly(plain: Uint8ClampedArray, guide: Uint8ClampedArray) {
  let both = 0, whole = 0, part = 0;
  for (let i = 3; i < plain.length; i += 4) { const P = plain[i]! > 127, G = guide[i]! > 127; if (P) whole++; if (G) part++; if (P && G) both++; }
  return part > 0 && both >= part * .93 && both < whole * .72;
}

/** Drops floor specks and board seams the backdrop estimate leaves: keeps the main piece(s), read on a coarse grid. */
export function keepMain({ width, height, data }: Px) {
  const B = Math.max(2, Math.round(Math.max(width, height) / 160)), w = Math.ceil(width / B), h = Math.ceil(height / B);
  const full = new Uint8Array(w * h), label = new Int32Array(w * h), sizes = [0], stack: number[] = [];
  for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) {
    let on = 0, n = 0;
    for (let y = by * B; y < Math.min(height, by * B + B); y++) for (let x = bx * B; x < Math.min(width, bx * B + B); x++) { n++; if (data[(y * width + x) * 4 + 3]! > 127) on++; }
    full[by * w + bx] = on >= n * .8 ? 1 : 0;
  }
  for (let i = 0; i < full.length; i++) if (full[i] && !label[i]) {
    const id = sizes.length; let size = 0; label[i] = id; stack.push(i);
    while (stack.length) {
      const q = stack.pop()!, x = q % w; size++;
      for (const j of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (j >= 0 && j < full.length && full[j] && !label[j]) { label[j] = id; stack.push(j); }
    }
    sizes.push(size);
  }
  const floor = Math.max(...sizes) * .2; // the second shoe stays
  if (!floor) return;
  const near = (bx: number, by: number) => {
    for (let y = Math.max(0, by - 1); y <= Math.min(h - 1, by + 1); y++) for (let x = Math.max(0, bx - 1); x <= Math.min(w - 1, bx + 1); x++) if (sizes[label[y * w + x]!]! >= floor) return true;
    return false;
  };
  for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) if (!near(bx, by))
    for (let y = by * B; y < Math.min(height, by * B + B); y++) for (let x = bx * B; x < Math.min(width, bx * B + B); x++) data[(y * width + x) * 4 + 3] = 0;
}

export type PrepareIn = Px & { openings: boolean };
export type PrepareOut = { transparent: true; data: Uint8ClampedArray } | { transparent: false; plain: Uint8ClampedArray; plainOk: boolean };
/** A photo that already has a clear backdrop is cleaned; otherwise the backdrop heuristic's own estimate. */
export function prepareMatte({ width, height, data, openings }: PrepareIn): PrepareOut {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 8) clear++;
  if (clear > width * height * .04) { cleanTransparentMatte({ width, height, data }, openings); return { transparent: true, data }; }
  const plain = { width, height, data: new Uint8ClampedArray(data) };
  const found = refineMatte(plain, undefined, openings);
  if (found) keepMain(plain);
  const plainOk = found && usable(plain.data);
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
