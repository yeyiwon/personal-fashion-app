// YEIWON CORE · Shape · signed distance fields (CORE: no product imports).
// Negative inside, positive outside, in the same units as the coordinates.
export interface RoundRect { cx: number; cy: number; hx: number; hy: number; r: number; weight?: number }
/** Rounded box (Inigo Quilez): exact distance for a box with corner radius r (r ≤ min(hx, hy)). */
export function sdRoundRect(x: number, y: number, s: RoundRect) {
  const r = Math.min(s.r, s.hx, s.hy);
  const qx = Math.abs(x - s.cx) - (s.hx - r), qy = Math.abs(y - s.cy) - (s.hy - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
export const sdCircle = (x: number, y: number, cx: number, cy: number, r: number) => Math.hypot(x - cx, y - cy) - r;
/** Polynomial smooth minimum: union that bridges shapes closer than k (k = 0 → hard union). */
export function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25;
}
/** Field of several rounded rects joined with smooth-min. A shape with weight < 1 shrinks towards its centre
 *  (so it can emerge from / dissolve into its neighbours); weight 0 removes it. */
export function unionField(shapes: readonly RoundRect[], k: number) {
  const live = shapes.filter(s => (s.weight ?? 1) > 0.001).map(s => { const w = s.weight ?? 1; return { ...s, hx: s.hx * w, hy: s.hy * Math.min(1, .35 + .65 * w), r: s.r * Math.min(1, .35 + .65 * w) }; });
  return (x: number, y: number) => { let d = Infinity; for (const s of live) d = smin(d === Infinity ? 1e9 : d, sdRoundRect(x, y, s), k); return d; };
}
