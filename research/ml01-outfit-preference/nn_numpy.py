"""A small neural network written from scratch in NumPy: forward pass, pairwise loss, backpropagation,
Adam, and a finite-difference gradient check. No autograd anywhere.

Model     s(x) = W3·relu(W2·relu(W1·x + b1) + b2) + b3        (hidden=() gives the linear model s = w·x + b)
Loss      for a pair where the person preferred i over j:  ℓ = −log σ(s_i − s_j)   (Bradley–Terry / RankNet)
          plus  λ/2 · Σ‖W‖²  (L2 on weights, not biases)
Gradient  ∂ℓ/∂s_i = −(1 − σ(Δ)),  ∂ℓ/∂s_j = +(1 − σ(Δ)),  Δ = s_i − s_j
          then the chain rule backwards through each layer (see backward()).
"""
from __future__ import annotations
import numpy as np


def relu(z):
    return np.maximum(z, 0)


def sigmoid(z):
    return np.where(z >= 0, 1 / (1 + np.exp(-np.abs(z))), np.exp(-np.abs(z)) / (1 + np.exp(-np.abs(z))))


class MLP:
    def __init__(self, n_in: int, hidden=(32, 16), seed=0, dtype=np.float64):
        rng = np.random.default_rng(seed)
        sizes = [n_in, *hidden, 1]
        # He initialisation for ReLU layers: variance 2 / fan_in keeps activations from shrinking or exploding.
        self.W = [rng.normal(0, np.sqrt(2 / a), (a, b)).astype(dtype) for a, b in zip(sizes[:-1], sizes[1:])]
        self.b = [np.zeros(b, dtype=dtype) for b in sizes[1:]]

    # ── forward ──
    def forward(self, X):
        """Returns scores and the cache backward() needs: every layer's input and pre-activation."""
        cache, a = [], X
        for k, (W, b) in enumerate(zip(self.W, self.b)):
            z = a @ W + b
            cache.append((a, z))
            a = z if k == len(self.W) - 1 else relu(z)
        return a[:, 0], cache

    def score(self, X):
        return self.forward(X)[0]

    # ── backward ──
    def backward(self, cache, d_score):
        """d_score: ∂loss/∂score per row. Returns ∂loss/∂W and ∂loss/∂b for every layer."""
        dW, db = [None] * len(self.W), [None] * len(self.b)
        g = d_score[:, None]                                    # ∂ℓ/∂z of the output layer
        for k in reversed(range(len(self.W))):
            a, z = cache[k]
            dW[k] = a.T @ g                                     # ∂ℓ/∂W = aᵀ · ∂ℓ/∂z
            db[k] = g.sum(0)
            if k:
                g = (g @ self.W[k].T) * (cache[k - 1][1] > 0)    # through W, then ReLU' of the layer below
        return dW, db

    # ── pairwise loss and its gradient ──
    def loss_and_grads(self, Xi, Xj, lam):
        si, ci = self.forward(Xi)
        sj, cj = self.forward(Xj)
        delta = si - sj
        n = len(delta)
        loss = np.mean(np.logaddexp(0, -delta)) + lam / 2 * sum((W ** 2).sum() for W in self.W)   # −log σ(Δ) = log(1+e^−Δ)
        g = -(1 - sigmoid(delta)) / n                           # ∂ mean(ℓ) / ∂Δ
        dWi, dbi = self.backward(ci, g)
        dWj, dbj = self.backward(cj, -g)
        dW = [a + b + lam * W for a, b, W in zip(dWi, dWj, self.W)]
        db = [a + b for a, b in zip(dbi, dbj)]
        return loss, dW, db

    def params(self):
        return self.W + self.b


class Adam:
    """m ← β1·m + (1−β1)·g,  v ← β2·v + (1−β2)·g²,  θ ← θ − lr · m̂ / (√v̂ + ε)  with bias-corrected m̂, v̂."""
    def __init__(self, params, lr=3e-3, b1=.9, b2=.999, eps=1e-8):
        self.p, self.lr, self.b1, self.b2, self.eps, self.t = params, lr, b1, b2, eps, 0
        self.m = [np.zeros_like(x) for x in params]
        self.v = [np.zeros_like(x) for x in params]

    def step(self, grads):
        self.t += 1
        for x, g, m, v in zip(self.p, grads, self.m, self.v):
            m *= self.b1; m += (1 - self.b1) * g
            v *= self.b2; v += (1 - self.b2) * g * g
            mh = m / (1 - self.b1 ** self.t); vh = v / (1 - self.b2 ** self.t)
            x -= self.lr * mh / (np.sqrt(vh) + self.eps)      # in place, so the model sees it


def train(model: MLP, Xi, Xj, lam=1e-3, lr=3e-3, epochs=300, batch=64, seed=0, log=None):
    rng = np.random.default_rng(seed)
    opt = Adam(model.params(), lr=lr)
    n = len(Xi)
    for e in range(epochs):
        order = rng.permutation(n)
        for s in range(0, n, batch):
            k = order[s:s + batch]
            loss, dW, db = model.loss_and_grads(Xi[k], Xj[k], lam)
            opt.step(dW + db)
        if log is not None and (e % 50 == 0 or e == epochs - 1):
            log.append((e, float(model.loss_and_grads(Xi, Xj, lam)[0])))
    return model


def gradient_check(n_in=6, hidden=(5, 4), n=7, eps=1e-6, seed=1):
    """Compare backprop gradients with central finite differences (float64). Returns the worst relative error."""
    rng = np.random.default_rng(seed)
    m = MLP(n_in, hidden, seed=seed)
    Xi, Xj = rng.normal(size=(n, n_in)), rng.normal(size=(n, n_in))
    _, dW, db = m.loss_and_grads(Xi, Xj, lam=.01)
    worst = 0.0
    for p, g in zip(m.params(), dW + db):
        for idx in np.ndindex(p.shape):
            old = p[idx]
            p[idx] = old + eps; up = m.loss_and_grads(Xi, Xj, .01)[0]
            p[idx] = old - eps; down = m.loss_and_grads(Xi, Xj, .01)[0]
            p[idx] = old
            num = (up - down) / (2 * eps)
            worst = max(worst, abs(num - g[idx]) / max(1e-8, abs(num) + abs(g[idx])))
    return worst


if __name__ == "__main__":
    print("worst relative gradient error:", gradient_check())
