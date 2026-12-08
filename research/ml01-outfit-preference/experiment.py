"""Experiment ml01 — can a small learned model rank outfits for one person better than BELLO's rules?

Compares, on the same synthetic users and the same feedback:
  R0  rules         lookEngine score (no personalisation)                    ← BELLO today, first run
  R1  rules+taste   lookEngine with the STEP 04 taste model built from events ← BELLO today, after use
  L   linear        pairwise logistic regression, NumPy, written here
  M   mlp           32-16 ReLU network, NumPy, written here (own backprop)
  T   mlp (torch)   the same network in PyTorch, for parity and speed
Run:  python3 experiment.py            (about a minute)   options: --users 30 --sessions 5 15 40 100
"""
from __future__ import annotations
import argparse, json, time
import numpy as np
import data as D
import nn_numpy as N

ap = argparse.ArgumentParser()
ap.add_argument("--users", type=int, default=30)
ap.add_argument("--sessions", type=int, nargs="+", default=[5, 15, 40, 100])
ap.add_argument("--test", type=int, default=300)
ap.add_argument("--lam", type=float, default=1e-2)
ap.add_argument("--epochs", type=int, default=200)
ap.add_argument("--hidden", type=int, nargs="*", default=[32, 16])
ap.add_argument("--no-torch", action="store_true")
ap.add_argument("--drop", nargs="*", default=[], help="feature names the learned models do not see (misspecification test)")
ap.add_argument("--tag", default="")
args = ap.parse_args()

t0 = time.time()
garments = D.load_garments(); G = {g["id"]: g for g in garments}; ids = [g["id"] for g in garments]
outfits = D.all_outfits(garments)
rule = D.rule_scores(outfits)
F = np.stack([D.outfit_features(o, G, r) for o, r in zip(outfits, rule)])
X_id = D.identity(outfits, ids)
X = np.hstack([F, X_id])
mu, sd = X.mean(0), X.std(0) + 1e-9
Xs = (X - mu) / sd                       # standardised once over all outfits (no labels used)
names = D.FEATURE_NAMES + ids
if args.drop:  # the hidden taste still uses these; the learners are blind to them
    keep = [k for k, nm in enumerate(names) if nm not in args.drop]
    Xs, X = Xs[:, keep], X[:, keep]
print(f"{len(garments)} garments, {len(outfits)} outfits, {X.shape[1]} features ({time.time()-t0:.1f}s)")


def metrics(pred, true):
    """pairwise accuracy over all test pairs, NDCG@3 with graded relevance from the true utility, hit@3 in true top 10%."""
    d_true = np.sign(true[:, None] - true[None, :]); d_pred = np.sign(pred[:, None] - pred[None, :])
    mask = np.triu(d_true != 0, 1)
    acc = float(((d_true == d_pred) & mask).sum() / mask.sum())
    q = np.argsort(np.argsort(-true)) / len(true)                       # 0 = best
    rel = np.select([q < .05, q < .10, q < .20, q < .40], [4, 3, 2, 1], 0)
    top = np.argsort(-pred)[:3]; ideal = np.sort(rel)[::-1][:3]
    disc = 1 / np.log2(np.arange(2, 5))
    ndcg = float(((2.0 ** rel[top] - 1) * disc).sum() / ((2.0 ** ideal - 1) * disc).sum())
    return {"pair_acc": acc, "ndcg3": ndcg, "hit3": float((q[top] < .10).mean())}


plan, jobs = [], []
for u in range(args.users):
    user = D.make_user(u, ids)
    true = user.utility(F, X_id, ids)
    test = np.random.default_rng(10_000 + u).choice(len(outfits), args.test, replace=False)
    for n in args.sessions:
        pairs, events = D.simulate_sessions(user, true, rule, n, np.random.default_rng(u * 1000 + n))
        ev = [{"kind": e["kind"], "ids": outfits[e["_outfit"]], "at": e["at"]} for e in events]
        plan.append((u, n, true, test, np.array(pairs)))
        jobs.append({"conditions": D.CONDITIONS, "today": D.TODAY, "events": ev, "outfits": [outfits[i] for i in test]})
taste = D.bridge("score", jobs)          # BELLO's production personalisation, one call for every user and size
print(f"BELLO taste-model scores for {len(jobs)} user×size jobs ({time.time()-t0:.1f}s)")

rows, timing = [], {"numpy_mlp": 0.0, "torch_mlp": 0.0}
if not args.no_torch:
    import torch, nn_torch as T
    torch.set_num_threads(1)
for (u, n, true, test, pairs), r1 in zip(plan, taste):
    t = true[test]
    out = {"R0 rules": rule[test], "R1 rules+taste": np.array(r1, float)}
    Xi, Xj = Xs[pairs[:, 0]], Xs[pairs[:, 1]]
    lin = N.train(N.MLP(X.shape[1], (), seed=u), Xi, Xj, lam=args.lam, epochs=args.epochs, seed=u)
    out["L linear (numpy)"] = lin.score(Xs[test])
    s = time.time(); mlp = N.train(N.MLP(X.shape[1], tuple(args.hidden), seed=u), Xi, Xj, lam=args.lam, epochs=args.epochs, seed=u)
    timing["numpy_mlp"] += time.time() - s
    out["M mlp (numpy)"] = mlp.score(Xs[test])
    if not args.no_torch:
        s = time.time(); tm = T.train(T.TorchMLP(X.shape[1], tuple(args.hidden)), Xi, Xj, lam=args.lam, epochs=args.epochs, seed=u)
        timing["torch_mlp"] += time.time() - s
        with torch.no_grad():
            out["T mlp (torch)"] = tm(torch.from_numpy(Xs[test])).numpy()
    for name, pred in out.items():
        rows.append({"user": u, "sessions": n, "pairs": len(pairs), "model": name, **metrics(pred, t)})

# ── aggregate ──
models = list(dict.fromkeys(r["model"] for r in rows))
summary = {}
for name in models:
    for n in args.sessions:
        sel = [r for r in rows if r["model"] == name and r["sessions"] == n]
        summary[f"{name}|{n}"] = {k: (float(np.mean([r[k] for r in sel])), float(np.std([r[k] for r in sel]))) for k in ("pair_acc", "ndcg3", "hit3")}
lines = ["| 모델 | " + " | ".join(f"{n}회" for n in args.sessions) + " |", "|---|" + "---|" * len(args.sessions)]
for metric, label in (("pair_acc", "쌍 정확도"), ("ndcg3", "NDCG@3")):
    lines.append(f"| **{label}** |" + " |" * len(args.sessions))
    for name in models:
        lines.append(f"| {name} | " + " | ".join(f"{summary[f'{name}|{n}'][metric][0]:.3f} ± {summary[f'{name}|{n}'][metric][1]:.3f}" for n in args.sessions) + " |")
table = "\n".join(lines)
print(table)
print("training time, all users and sizes:", {k: round(v, 2) for k, v in timing.items()}, "s")
json.dump({"args": vars(args), "summary": summary, "timing_s": timing, "rows": rows, "features": D.FEATURE_NAMES + ids},
          open(D.HERE / f"results{args.tag}.json", "w"), ensure_ascii=False, indent=1)
(D.HERE / f"results{args.tag}.md").write_text(table + "\n", encoding="utf-8")

try:
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    for ax, metric, label in ((axes[0], "pair_acc", "pairwise accuracy"), (axes[1], "ndcg3", "NDCG@3")):
        for name in models:
            m = [summary[f"{name}|{n}"][metric][0] for n in args.sessions]
            ax.plot(args.sessions, m, marker="o", label=name)
        ax.set_xscale("log"); ax.set_xlabel("feedback sessions per user"); ax.set_title(label); ax.grid(alpha=.3)
    axes[1].legend(fontsize=8); fig.tight_layout(); fig.savefig(D.HERE / f"learning_curve{args.tag}.png", dpi=130)
except Exception as e:  # plotting is optional
    print("plot skipped:", e)
print(f"done in {time.time()-t0:.1f}s")
