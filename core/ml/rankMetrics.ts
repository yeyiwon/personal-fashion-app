// YEIWON CORE · ML · ranking and calibration metrics (CORE). Each takes plain arrays.
/** Indices of `scores` from best to worst; ties keep the original order (stable). */
export const order = (scores: readonly number[]) => scores.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1]);
/** NDCG@k with graded relevance (0…). */
export function ndcgAt(scores: readonly number[], relevance: readonly number[], k: number) {
  const gain = (idx: number[]) => idx.slice(0, k).reduce((s, i, r) => s + (2 ** relevance[i]! - 1) / Math.log2(r + 2), 0);
  const best = gain(order(relevance)); return best > 0 ? gain(order(scores)) / best : 0;
}
/** Reciprocal rank of the first relevant item (relevant = relevance > 0). */
export function reciprocalRank(scores: readonly number[], relevant: ReadonlySet<number>) {
  const o = order(scores); const r = o.findIndex(i => relevant.has(i)); return r < 0 ? 0 : 1 / (r + 1);
}
export function precisionAt(scores: readonly number[], relevant: ReadonlySet<number>, k: number) { const top = order(scores).slice(0, k); return top.filter(i => relevant.has(i)).length / Math.max(1, Math.min(k, top.length)); }
export function recallAt(scores: readonly number[], relevant: ReadonlySet<number>, k: number) { if (!relevant.size) return 0; return order(scores).slice(0, k).filter(i => relevant.has(i)).length / relevant.size; }
/** Share of (winner, loser) pairs the scores order correctly; ties count half. */
export function pairwiseAccuracy(pairs: readonly (readonly [number, number])[], scores: readonly number[]) {
  if (!pairs.length) return NaN; let s = 0; for (const [w, l] of pairs) s += scores[w]! > scores[l]! ? 1 : scores[w] === scores[l] ? .5 : 0; return s / pairs.length;
}
/** Log loss and expected calibration error of probabilities against 0/1 labels. */
export function calibration(p: readonly number[], y: readonly number[], bins = 10) {
  if (!p.length) return { logLoss: NaN, ece: NaN };
  let ll = 0; for (let i = 0; i < p.length; i++) { const q = Math.min(1 - 1e-6, Math.max(1e-6, p[i]!)); ll -= y[i]! * Math.log(q) + (1 - y[i]!) * Math.log(1 - q); }
  let ece = 0; for (let b = 0; b < bins; b++) { const ix = p.map((q, i) => [q, i] as const).filter(([q]) => q >= b / bins && (q < (b + 1) / bins || (b === bins - 1 && q <= 1))).map(x => x[1]);
    if (ix.length) ece += ix.length / p.length * Math.abs(ix.reduce((s, i) => s + p[i]!, 0) / ix.length - ix.reduce((s, i) => s + y[i]!, 0) / ix.length); }
  return { logLoss: ll / p.length, ece };
}
/** Split time-ordered groups: the first part trains, the later part tests; a group never lands in both. */
export function timeSplit<T>(groups: readonly T[], at: (g: T) => string, testFraction = .3) {
  const sorted = [...groups].sort((a, b) => at(a).localeCompare(at(b)));
  const k = Math.round(sorted.length * (1 - testFraction)); return { train: sorted.slice(0, k), test: sorted.slice(k) };
}
/** One-sided bootstrap lower bound of the mean (resampling whole groups, deterministic seed). */
export function bootstrapLower(values: readonly number[], q = .05, B = 2000, seed = 1) {
  if (!values.length) return NaN; let s = seed >>> 0 || 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const means: number[] = []; for (let b = 0; b < B; b++) { let t = 0; for (let i = 0; i < values.length; i++) t += values[Math.floor(rnd() * values.length)]!; means.push(t / values.length); }
  means.sort((a, b) => a - b); return means[Math.floor(q * B)]!;
}
