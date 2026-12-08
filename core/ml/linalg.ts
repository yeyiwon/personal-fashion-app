// YEIWON CORE · ML · small dense linear algebra (CORE: no product imports).
// Sized for on-device models with tens of features: plain arrays, no allocation tricks.
export type Vec = number[];
export type Mat = number[][];
export const dot = (a: readonly number[], b: readonly number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
export const sigmoid = (z: number) => z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
export const zeros = (n: number): Vec => new Array(n).fill(0);
export const eye = (n: number, d = 1): Mat => Array.from({ length: n }, (_, i) => { const r = zeros(n); r[i] = d; return r; });
export const matVec = (A: Mat, x: readonly number[]) => A.map(r => dot(r, x));
/** Cholesky factor L of a symmetric positive-definite matrix (A = L Lᵀ). Throws if not SPD. */
export function cholesky(A: Mat): Mat {
  const n = A.length, L: Mat = Array.from({ length: n }, () => zeros(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i]![j]!; for (let k = 0; k < j; k++) s -= L[i]![k]! * L[j]![k]!;
    if (i === j) { if (s <= 0) throw Error('matrix is not positive definite'); L[i]![i] = Math.sqrt(s); } else L[i]![j] = s / L[j]![j]!;
  }
  return L;
}
/** Solve A x = b for SPD A. */
export function solveSPD(A: Mat, b: readonly number[], L = cholesky(A)): Vec {
  const n = b.length, y = zeros(n), x = zeros(n);
  for (let i = 0; i < n; i++) { let s = b[i]!; for (let k = 0; k < i; k++) s -= L[i]![k]! * y[k]!; y[i] = s / L[i]![i]!; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]!; for (let k = i + 1; k < n; k++) s -= L[k]![i]! * x[k]!; x[i] = s / L[i]![i]!; }
  return x;
}
export function inverseSPD(A: Mat): Mat {
  const L = cholesky(A), n = A.length;
  const cols = Array.from({ length: n }, (_, j) => solveSPD(A, eye(n)[j]!, L));
  return Array.from({ length: n }, (_, i) => cols.map(c => c[i]!));
}
/** Column means and standard deviations (population), with a floor so constant columns do not divide by 0. */
export function standardizer(X: readonly (readonly number[])[], floor = 1e-6) {
  const d = X[0]?.length ?? 0, n = Math.max(1, X.length);
  const mean = zeros(d), std = zeros(d);
  for (const r of X) for (let j = 0; j < d; j++) mean[j]! += r[j]! / n;
  for (const r of X) for (let j = 0; j < d; j++) std[j]! += (r[j]! - mean[j]!) ** 2 / n;
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]!) + floor;
  return { mean, std, apply: (x: readonly number[]) => x.map((v, j) => (v - mean[j]!) / std[j]!) };
}
