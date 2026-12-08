// Inference interface (research draft, not wired into the app): the scoring half of the learned model in
// plain TypeScript, no dependencies, so it can run in the browser, a worker or the iOS shell.
// Contract: model.json from export_model.py → { version, featureNames, mean, std, layers:[{W,b}] }.
// W is [in][out] (row-major, as NumPy stores it). Hidden layers use ReLU, the last layer is linear.
export interface PreferenceModel {
  version: string; featureNames: string[]; mean: number[]; std: number[];
  layers: { W: number[][]; b: number[] }[];
}
/** Score one feature vector (raw, unstandardised, in featureNames order). Higher = more likely preferred. */
export function score(model: PreferenceModel, raw: readonly number[]): number {
  if (raw.length !== model.featureNames.length) throw Error(`expected ${model.featureNames.length} features, got ${raw.length}`);
  let a = raw.map((x, i) => (x - model.mean[i]!) / model.std[i]!);
  model.layers.forEach(({ W, b }, k) => {
    const out = b.slice();
    for (let i = 0; i < a.length; i++) { const ai = a[i]!; if (ai === 0) continue; const row = W[i]!; for (let j = 0; j < out.length; j++) out[j]! += ai * row[j]!; }
    a = k < model.layers.length - 1 ? out.map(z => (z > 0 ? z : 0)) : out;
  });
  return a[0]!;
}
/** Rank candidate outfits by the learned score; ties keep the incoming (rule engine) order. */
export function rank<T>(model: PreferenceModel, candidates: readonly { item: T; features: number[] }[]): T[] {
  return candidates.map((c, i) => ({ c, i, s: score(model, c.features) })).sort((x, y) => y.s - x.s || x.i - y.i).map(x => x.c.item);
}
