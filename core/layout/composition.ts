// YEIWON CORE · Layout · composition scoring (CORE). Boxes are visible content (centre x/y, w/h) in frame px.
// Lower is better. Every term is normalised to roughly 0–1 so weights read as priorities.
export interface Box { id: string; x: number; y: number; w: number; h: number; weight?: number; overlapAllowance?: number }
export interface Frame { w: number; h: number; pad?: number; reserved?: { x: number; y: number; w: number; h: number }[] }
export interface Weights { overlap: number; balance: number; margin: number; fill: number; reserved: number; change: number; align: number }
export const DEFAULT_WEIGHTS: Weights = { overlap: 3, balance: 1, margin: 2, fill: .6, reserved: 2, change: 1.6, align: .25 };
const inter = (a: Box | { x: number; y: number; w: number; h: number }, b: typeof a, centred = true) => {
  const ax = centred ? a.x - a.w / 2 : a.x, ay = centred ? a.y - a.h / 2 : a.y, bx = 'id' in b ? b.x - b.w / 2 : b.x, by = 'id' in b ? b.y - b.h / 2 : b.y;
  return Math.max(0, Math.min(ax + a.w, bx + b.w) - Math.max(ax, bx)) * Math.max(0, Math.min(ay + a.h, by + b.h) - Math.max(ay, by));
};
export function scoreComposition(boxes: readonly Box[], frame: Frame, previous?: readonly Box[], weights: Partial<Weights> = {}) {
  const W = { ...DEFAULT_WEIGHTS, ...weights }, pad = frame.pad ?? Math.min(frame.w, frame.h) * .03, diag = Math.hypot(frame.w, frame.h);
  let overlap = 0, margin = 0, reserved = 0, change = 0, align = 0, mass = 0, mx = 0, my = 0;
  boxes.forEach((a, i) => {
    const m = (a.weight ?? 1) * a.w * a.h; mass += m; mx += a.x * m; my += a.y * m;
    for (let j = 0; j < i; j++) { const b = boxes[j]!; const r = inter(a, b) / Math.min(a.w * a.h, b.w * b.h); overlap += Math.max(0, r - Math.max(a.overlapAllowance ?? .05, b.overlapAllowance ?? .05)); }
    const out = Math.max(0, pad - (a.x - a.w / 2)) + Math.max(0, a.x + a.w / 2 - (frame.w - pad)) + Math.max(0, pad - (a.y - a.h / 2)) + Math.max(0, a.y + a.h / 2 - (frame.h - pad));
    margin += out / Math.max(1, Math.min(a.w, a.h));
    for (const z of frame.reserved ?? []) reserved += inter({ x: a.x - a.w / 2, y: a.y - a.h / 2, w: a.w, h: a.h }, z, false) / (a.w * a.h);
    const p = previous?.find(q => q.id === a.id); if (p) change += Math.hypot(a.x - p.x, a.y - p.y) / diag + Math.abs(a.w * a.h - p.w * p.h) / (p.w * p.h) * .3;
  });
  // near-misses in shared axes look accidental: penalise centres that almost (but not quite) line up
  const xs = boxes.map(b => b.x); for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) { const d = Math.abs(xs[i]! - xs[j]!) / frame.w; if (d > .005 && d < .04) align += 1 - d / .04; }
  const balance = mass ? Math.hypot(mx / mass - frame.w / 2, my / mass - frame.h / 2) / (diag / 2) : 0;
  const left = Math.min(...boxes.map(b => b.x - b.w / 2)), right = Math.max(...boxes.map(b => b.x + b.w / 2)), top = Math.min(...boxes.map(b => b.y - b.h / 2)), bottom = Math.max(...boxes.map(b => b.y + b.h / 2));
  const fill = boxes.length ? Math.abs((right - left) * (bottom - top) / (frame.w * frame.h) - .62) : 1;
  const shared = previous ? boxes.filter(b => previous.some(p => p.id === b.id)).length || 1 : 1;
  const terms = { overlap, balance, margin, fill, reserved, change: change / shared, align };
  const total = (Object.keys(terms) as (keyof Weights)[]).reduce((s, k) => s + W[k] * terms[k], 0);
  return { total, terms };
}
/** Pick the best of several candidate layouts. Ties keep the first (the most conservative candidate). */
export function chooseComposition<T>(candidates: readonly { layout: T; boxes: Box[] }[], frame: Frame, previous?: readonly Box[], weights?: Partial<Weights>) {
  let best = 0, bestScore = Infinity; const scores = candidates.map(c => scoreComposition(c.boxes, frame, previous, weights));
  scores.forEach((s, i) => { if (s.total < bestScore - 1e-9) { bestScore = s.total; best = i; } });
  return { index: best, layout: candidates[best]!.layout, scores };
}
