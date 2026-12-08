"""ML 02 learners, all hand-written on top of the ml01 NumPy network (which is kept unchanged).

Losses (numerically stable forms)
  pairwise logistic   ℓ = w · log(1 + e^{−Δ}) = w · softplus(−Δ),  Δ = s_i − s_j        (np.logaddexp(0, −Δ))
  binary cross-entropy ℓ = softplus(z) − y·z  = −[y log σ(z) + (1−y) log(1−σ(z))]      (never takes log of 0)
  + λ/2 ‖W‖²  (weights only)
Optimisation: mini-batch Adam, learning-rate schedule (cosine or step), early stopping on a time-later
validation slice, best-epoch weights restored.
Bayesian pairwise logistic: Gaussian prior N(μ0, σ0² I) centred on "trust the rules" (weight on rule_score),
MAP by Newton steps, Laplace posterior N(ŵ, H⁻¹). Gives uncertainty for Thompson sampling.
"""
from __future__ import annotations
import sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml01-outfit-preference"))
import nn_numpy as N   # ml01: MLP, forward/backward, Adam, gradient_check

sigmoid = N.sigmoid


def pair_loss_grads(m: N.MLP, Xi, Xj, w, lam):
    si, ci = m.forward(Xi); sj, cj = m.forward(Xj)
    d = si - sj
    loss = float(np.sum(w * np.logaddexp(0, -d)) / w.sum()) + lam / 2 * sum((W ** 2).sum() for W in m.W)
    g = -w * (1 - sigmoid(d)) / w.sum()
    a, b = m.backward(ci, g), m.backward(cj, -g)
    return loss, [x + y + lam * W for x, y, W in zip(a[0], b[0], m.W)], [x + y for x, y in zip(a[1], b[1])]


def bce_loss_grads(m: N.MLP, X, y, lam):
    z, c = m.forward(X)
    loss = float(np.mean(np.logaddexp(0, z) - y * z)) + lam / 2 * sum((W ** 2).sum() for W in m.W)
    g = (sigmoid(z) - y) / len(y)                       # ∂ℓ/∂z = σ(z) − y
    dW, db = m.backward(c, g)
    return loss, [x + lam * W for x, W in zip(dW, m.W)], db


def lr_at(epoch, epochs, base, schedule):
    if schedule == "cosine":
        return base * 0.5 * (1 + np.cos(np.pi * epoch / epochs))
    if schedule == "step":
        return base * (0.3 ** (epoch // max(1, epochs // 3)))
    return base


def fit(m: N.MLP, loss_grads, train_args, val_args=None, lam=1e-2, lr=3e-3, epochs=200, batch=64, schedule="cosine", patience=25, seed=0):
    """Generic trainer. train_args/val_args: tuples of arrays sliced together by row. Returns history."""
    rng = np.random.default_rng(seed)
    opt = N.Adam(m.params(), lr=lr)
    n = len(train_args[0]); best, best_state, waited, hist = np.inf, None, 0, []
    for e in range(epochs):
        opt.lr = lr_at(e, epochs, lr, schedule)
        order = rng.permutation(n)
        for s in range(0, n, batch):
            k = order[s:s + batch]
            _, dW, db = loss_grads(m, *[a[k] for a in train_args], lam)
            opt.step(dW + db)
        tr = loss_grads(m, *train_args, lam)[0]
        va = loss_grads(m, *val_args, 0.0)[0] if val_args is not None and len(val_args[0]) else None
        hist.append((e, tr, va))
        if va is not None:
            if va < best - 1e-5:
                best, waited, best_state = va, 0, ([W.copy() for W in m.W], [b.copy() for b in m.b])
            else:
                waited += 1
                if waited >= patience:
                    break
    if best_state:
        for W, Wb in zip(m.W, best_state[0]): W[...] = Wb
        for b, bb in zip(m.b, best_state[1]): b[...] = bb
    return hist


class Standardizer:
    def __init__(self, X):
        self.mu = X.mean(0); self.sd = X.std(0) + 1e-6
    def __call__(self, X):
        return (X - self.mu) / self.sd


class BayesPairwise:
    """Pairwise logistic regression with a Gaussian prior and a Laplace posterior.
    Prior mean puts weight `trust` on the rule-score feature: with no data the model ranks like the rules;
    every comparison pulls it towards the person. σ0 sets how far data may move it."""
    def __init__(self, n_features, rule_index, trust=1.0, sigma0=1.0):
        self.mu0 = np.zeros(n_features); self.mu0[rule_index] = trust
        self.P0 = np.eye(n_features) / sigma0 ** 2
        self.w = self.mu0.copy(); self.cov = np.linalg.inv(self.P0)

    def fit(self, D, W, iters=25):
        """D: winner − loser feature differences (standardised); W: pair weights."""
        w = self.mu0.copy()
        for _ in range(iters):            # Newton–Raphson on the log posterior
            p = sigmoid(D @ w)
            grad = D.T @ (W * (1 - p)) - self.P0 @ (w - self.mu0)
            H = (D * (W * p * (1 - p))[:, None]).T @ D + self.P0
            step = np.linalg.solve(H, grad); w = w + step
            if np.abs(step).max() < 1e-8:
                break
        p = sigmoid(D @ w)
        H = (D * (W * p * (1 - p))[:, None]).T @ D + self.P0
        self.w, self.cov = w, np.linalg.inv(H)
        return self

    def score(self, X):
        return X @ self.w

    def sample(self, rng):
        return rng.multivariate_normal(self.w, self.cov)


def linear(n):
    return N.MLP(n, (), seed=0)


def mlp(n, hidden=(16, 8), seed=0):
    return N.MLP(n, hidden, seed=seed)


def timed(fn):
    t = time.perf_counter(); out = fn(); return out, time.perf_counter() - t
