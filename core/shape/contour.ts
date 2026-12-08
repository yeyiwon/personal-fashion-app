// YEIWON CORE · Shape · marching squares: iso-line (field = 0) of a 2D distance field → closed SVG path.
// Linear interpolation on the cell edges; segments are stitched into loops. Resolution `step` in px.
type P = [number, number];
export function marchingSquares(f: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, step = 2) {
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step);
  const v = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v[j * (nx + 1) + i] = f(x0 + i * step, y0 + j * step);
  const at = (i: number, j: number) => v[j * (nx + 1) + i]!;
  const lerp = (a: number, b: number) => (a === b ? .5 : a / (a - b));
  const segs: [P, P][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    const idx = (a < 0 ? 8 : 0) | (b < 0 ? 4 : 0) | (c < 0 ? 2 : 0) | (d < 0 ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const X = x0 + i * step, Y = y0 + j * step;
    const top: P = [X + lerp(a, b) * step, Y], right: P = [X + step, Y + lerp(b, c) * step];
    const bottom: P = [X + lerp(d, c) * step, Y + step], left: P = [X, Y + lerp(a, d) * step];
    const centre = (a + b + c + d) / 4 < 0;
    switch (idx) {
      case 1: case 14: segs.push([left, bottom]); break;
      case 2: case 13: segs.push([bottom, right]); break;
      case 3: case 12: segs.push([left, right]); break;
      case 4: case 11: segs.push([top, right]); break;
      case 6: case 9: segs.push([top, bottom]); break;
      case 7: case 8: segs.push([left, top]); break;
      case 5: if (centre) { segs.push([left, top], [bottom, right]); } else { segs.push([left, bottom], [top, right]); } break; // saddle
      case 10: if (centre) { segs.push([top, right], [left, bottom]); } else { segs.push([left, top], [bottom, right]); } break;
    }
  }
  return stitch(segs);
}
const key = (p: P) => Math.round(p[0] * 64) + ',' + Math.round(p[1] * 64);
function stitch(segs: [P, P][]) {
  const ends = new Map<string, number[]>();
  segs.forEach(([a, b], i) => { for (const p of [a, b]) { const k = key(p); (ends.get(k) ?? ends.set(k, []).get(k)!).push(i); } });
  const used = new Uint8Array(segs.length), loops: P[][] = [];
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue; used[s] = 1; const loop: P[] = [segs[s]![0], segs[s]![1]];
    for (;;) { const tail = loop.at(-1)!, next = (ends.get(key(tail)) ?? []).find(i => !used[i]); if (next === undefined) break;
      used[next] = 1; const [a, b] = segs[next]!; loop.push(key(a) === key(tail) ? b : a); }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}
/** Closed loops → SVG path with quadratic smoothing through segment midpoints (removes the grid staircase). */
export function toPath(loops: readonly (readonly P[])[], digits = 1) {
  const n = (x: number) => x.toFixed(digits);
  return loops.map(l => {
    const pts = l.slice(0, -1); if (pts.length < 3) return '';
    const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = `M${n(mid(pts.at(-1)!, pts[0]!)[0])} ${n(mid(pts.at(-1)!, pts[0]!)[1])}`;
    for (let i = 0; i < pts.length; i++) { const p = pts[i]!, m = mid(p, pts[(i + 1) % pts.length]!); d += `Q${n(p[0])} ${n(p[1])} ${n(m[0])} ${n(m[1])}`; }
    return d + 'Z';
  }).join('');
}
/** Area of a loop (shoelace), for tests and for dropping specks. */
export const area = (l: readonly P[]) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
