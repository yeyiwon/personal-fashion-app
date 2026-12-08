"""Ranking and calibration metrics. Two families, never mixed in a report:
  behavioural  computed from what the person did (works on real data): pairwise accuracy on held-out
               choice pairs, hit@1 among exposed, log loss + ECE on exposed candidates
  oracle       need the hidden utility, only exist in simulation: NDCG@k, recall@k against the true top
Diversity / coverage describe the ranked list itself (no labels)."""
from __future__ import annotations
import numpy as np


def ndcg(scores, truth, k):
    order = np.argsort(-scores)[:k]; ideal = np.argsort(-truth)[:k]
    gain = lambda idx: np.sum((2 ** _rel(truth)[idx] - 1) / np.log2(np.arange(2, len(idx) + 2)))
    best = gain(ideal)
    return gain(order) / best if best > 0 else 0.0


def _rel(truth):  # utility → graded relevance 0..3 within the session
    r = np.argsort(np.argsort(truth)) / max(1, len(truth) - 1)
    return np.floor(r * 3.999)


def recall_at(scores, truth, k, top=2):
    return len(set(np.argsort(-scores)[:k]) & set(np.argsort(-truth)[:top])) / top


def behavioural(score_fn, sessions):
    """score_fn(session) → score per candidate."""
    pa_n = pa_d = hit = hit_d = 0
    for s in sessions:
        sc = score_fn(s); idx = {c: k for k, c in enumerate(s.candidates)}
        ch = s.chosen()
        for w in ch:
            for l in s.exposed - ch:
                pa_d += 1; pa_n += sc[idx[w]] > sc[idx[l]]
        if ch and len(s.exposed) > 1:
            hit_d += 1; ex = list(s.exposed); hit += ex[int(np.argmax([sc[idx[c]] for c in ex]))] in ch
    return {"pairwise_acc": pa_n / pa_d if pa_d else float("nan"), "hit@1_exposed": hit / hit_d if hit_d else float("nan"), "pairs": pa_d}


def calibration(p, y, bins=10):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    ll = float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))
    edges = np.linspace(0, 1, bins + 1); ece = 0.0
    for a, b in zip(edges[:-1], edges[1:]):
        m = (p >= a) & (p < b)
        if m.any():
            ece += m.mean() * abs(p[m].mean() - y[m].mean())
    return {"log_loss": ll, "ece": float(ece)}


def oracle(score_fn, sessions):
    out = {"ndcg@3": [], "ndcg@5": [], "recall@3": [], "regret@1": []}
    for s in sessions:
        sc = score_fn(s)
        out["ndcg@3"].append(ndcg(sc, s.truth, 3)); out["ndcg@5"].append(ndcg(sc, s.truth, 5))
        out["recall@3"].append(recall_at(sc, s.truth, 3))
        out["regret@1"].append(float(s.truth.max() - s.truth[int(np.argmax(sc))]))
    return {k: float(np.mean(v)) for k, v in out.items()}


def list_stats(score_fn, sessions, feature_index, k=3):
    """diversity: mean pairwise feature distance in the top-k; coverage: share of distinct garments shown."""
    div, shown, every = [], set(), set()
    for s in sessions:
        sc = score_fn(s); top = np.argsort(-sc)[:k]
        F = s.features[top][:, feature_index]
        div.append(np.mean([np.linalg.norm(F[i] - F[j]) for i in range(len(top)) for j in range(i)]) if len(top) > 1 else 0)
        for i in top:
            shown.update(s.candidates[i].split("|"))
        for c in s.candidates:
            every.update(c.split("|"))
    return {"diversity": float(np.mean(div)), "coverage": len(shown) / max(1, len(every))}
