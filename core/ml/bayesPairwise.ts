// YEIWON CORE · ML · Bayesian pairwise logistic ranking (CORE).
// P(i beats j) = σ(wᵀ(xᵢ − xⱼ)). Gaussian prior N(μ0, Σ0) — e.g. "trust the existing ranker" by putting weight
// on its score feature — so with no data the model ranks like the baseline and every comparison pulls it
// towards the person. MAP by Newton–Raphson, Laplace posterior N(ŵ, H⁻¹) gives uncertainty.
// `update` is the incremental form: yesterday's posterior is today's prior (assumed-density filtering), so new
// comparisons never require re-reading the whole history.
import { dot, inverseSPD, sigmoid, solveSPD, type Mat, type Vec } from './linalg';

export interface Pair { d: Vec; weight: number } // d = x_winner − x_loser (standardised)
export interface Posterior { mean: Vec; precision: Mat }

export function prior(n: number, opts: { anchor?: number; trust?: number; sigma0?: number } = {}): Posterior {
  const mean = new Array(n).fill(0), s2 = (opts.sigma0 ?? 1) ** 2;
  if (opts.anchor !== undefined) mean[opts.anchor] = opts.trust ?? 1;
  return { mean, precision: Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 / s2 : 0))) };
}

/** MAP fit given a prior. Returns the posterior (mean = ŵ, precision = Hessian at ŵ). */
export function fit(pairs: readonly Pair[], p0: Posterior, iters = 30): Posterior & { iterations: number; logPosterior: number } {
  const n = p0.mean.length; let w = p0.mean.slice(); let it = 0;
  const logPosterior = (v: Vec) => {
    const dw = v.map((x,i)=>x-p0.mean[i]!);
    let value = -.5 * dot(dw,p0.precision.map(row=>dot(row,dw)));
    for(const {d,weight} of pairs){
      const margin=dot(d,v);
      value+=weight*(Math.min(0,margin)-Math.log1p(Math.exp(-Math.abs(margin))));
    }
    return value;
  };
  const hessian = (w: Vec) => {
    const H = p0.precision.map(r => r.slice());
    for (const { d, weight } of pairs) { const p = sigmoid(dot(d, w)), c = weight * p * (1 - p); if (!c) continue;
      for (let i = 0; i < n; i++) { const di = d[i]!; if (!di) continue; const row = H[i]!; for (let j = 0; j < n; j++) row[j]! += c * di * d[j]!; } }
    return H;
  };
  for (; it < iters; it++) {
    const g = p0.precision.map((r, i) => -dot(r, w.map((x, k) => x - p0.mean[k]!)) + 0 * i);
    for (const { d, weight } of pairs) { const q = weight * (1 - sigmoid(dot(d, w))); for (let i = 0; i < n; i++) g[i]! += q * d[i]!; }
    const step = solveSPD(hessian(w), g);
    // Repeated, near-identical choices can push a full Newton step past the optimum.
    // Backtrack until the regularized log likelihood improves.
    const before=logPosterior(w),slope=dot(g,step);
    let scale=1;
    while(scale>=1e-8){
      const next=w.map((x,i)=>x+scale*step[i]!);
      if(logPosterior(next)>=before+1e-4*scale*slope){w=next;break;}
      scale/=2;
    }
    if(scale<1e-8||scale*Math.max(...step.map(Math.abs))<1e-8){it++;break;}
  }
  const lp=logPosterior(w);
  return { mean: w, precision: hessian(w), iterations: it, logPosterior: lp };
}
/** Incremental learning: fold new comparisons into an existing posterior. */
export const update = (post: Posterior, pairs: readonly Pair[], iters = 10) => fit(pairs, post, iters);
export const covariance = (post: Posterior) => inverseSPD(post.precision);
/** Standard deviation of the score difference along d (how unsure the model is about this comparison). */
export function uncertainty(post: Posterior, d: readonly number[]) { const c = solveSPD(post.precision, d); return Math.sqrt(Math.max(0, dot(d, c))); }
