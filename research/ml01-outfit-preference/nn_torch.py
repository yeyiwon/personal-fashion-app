"""The same network and loss in PyTorch (autograd), to check the hand-written NumPy version against it
and to compare speed. parity() loads the NumPy weights into PyTorch and compares loss and every gradient."""
from __future__ import annotations
import numpy as np
import torch
import torch.nn.functional as F
import nn_numpy as N


class TorchMLP(torch.nn.Module):
    def __init__(self, n_in, hidden=(32, 16)):
        super().__init__()
        sizes = [n_in, *hidden, 1]
        self.layers = torch.nn.ModuleList(torch.nn.Linear(a, b, dtype=torch.float64) for a, b in zip(sizes[:-1], sizes[1:]))

    def forward(self, x):
        for k, layer in enumerate(self.layers):
            x = layer(x)
            if k < len(self.layers) - 1:
                x = torch.relu(x)
        return x[:, 0]

    @classmethod
    def from_numpy(cls, m: N.MLP):
        t = cls(m.W[0].shape[0], tuple(W.shape[1] for W in m.W[:-1]))
        with torch.no_grad():
            for layer, W, b in zip(t.layers, m.W, m.b):
                layer.weight.copy_(torch.from_numpy(W.T)); layer.bias.copy_(torch.from_numpy(b))
        return t


def pair_loss(model, Xi, Xj, lam):
    delta = model(Xi) - model(Xj)
    l2 = sum((layer.weight ** 2).sum() for layer in model.layers)
    return F.softplus(-delta).mean() + lam / 2 * l2       # softplus(−Δ) = −log σ(Δ)


def train(model, Xi, Xj, lam=1e-3, lr=3e-3, epochs=300, batch=64, seed=0):
    g = torch.Generator().manual_seed(seed)
    Xi, Xj = torch.from_numpy(Xi), torch.from_numpy(Xj)
    opt = torch.optim.Adam(model.parameters(), lr=lr)       # plain Adam: L2 lives in the loss, as in the NumPy version
    n = len(Xi)
    for _ in range(epochs):
        order = torch.randperm(n, generator=g)
        for s in range(0, n, batch):
            k = order[s:s + batch]
            opt.zero_grad(); pair_loss(model, Xi[k], Xj[k], lam).backward(); opt.step()
    return model


def parity(n_in=23, hidden=(32, 16), n=50, lam=1e-3, seed=3):
    rng = np.random.default_rng(seed)
    m = N.MLP(n_in, hidden, seed=seed)
    Xi, Xj = rng.normal(size=(n, n_in)), rng.normal(size=(n, n_in))
    loss_np, dW, db = m.loss_and_grads(Xi, Xj, lam)
    t = TorchMLP.from_numpy(m)
    loss_t = pair_loss(t, torch.from_numpy(Xi), torch.from_numpy(Xj), lam); loss_t.backward()
    worst = 0.0
    for layer, gW, gb in zip(t.layers, dW, db):
        worst = max(worst, np.abs(layer.weight.grad.numpy().T - gW).max(), np.abs(layer.bias.grad.numpy() - gb).max())
    return abs(loss_t.item() - loss_np), worst


if __name__ == "__main__":
    print("loss difference, worst gradient difference:", parity())
