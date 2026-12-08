"""ML 02 experiments. Every number from here is SIMULATED unless a real export is passed with --real.

  python3 experiment.py                 all studies on simulated people (≈2–4 min on a laptop CPU)
  python3 experiment.py --quick         fewer seeds, for a smoke run
  python3 experiment.py --real export.json   behavioural metrics on a real app export (no oracle metrics)

Studies
  1 models      A rules · B rules+explicit prior · C linear BCE · D linear pairwise · E NumPy MLP pairwise ·
                G Bayesian pairwise (rule prior) · H blend α=n/(n+k) of A and D — learning curve over n sessions,
                3 levels of misspecification (share of taste the features cannot see), 5 seeds
  2 drift       taste changes at day 100: batch / recency-weighted / online SGD / periodic window retrain
  3 bias        position bias: naive pairs vs IPS pairs vs the wrong "every unchosen candidate is negative"
  4 explore     closed loop where the model decides the order: greedy vs Thompson vs limited exploration
  5 export      an exported model in the registry format + TS parity file
"""
from __future__ import annotations
import argparse, json, sys, time
from pathlib import Path
import numpy as np
import dataset as D, metrics as Me, models as M, simulate as S

HERE = Path(__file__).resolve().parent
OUT = HERE / "results"; OUT.mkdir(exist_ok=True)


def setup():
    pool = S.policy_pool(); S.FEATURES = pool["featureNames"]
    ids = sorted({g for s in pool["sessions"] for g in s["garments"]})
    return pool, ids, pool["featureNames"]


def train_all(train, val, names, seed=0, which="ABCDEGH"):
    """Fit every model on `train` sessions; returns {name: score_fn(session)}."""
    fi = {n: k for k, n in enumerate(names)}; R = fi["rule_score"]; P = fi["prior"]
    fns = {"A rules": lambda s: s.features[:, R], "B rules+prior": lambda s: s.features[:, R] + .5 * s.features[:, P]}
    Xi, Xj, W = D.pairs(train); Vi, Vj, VW = D.pairs(val)
    Xp, yp = D.pointwise(train); Vp, vy = D.pointwise(val)
    n_sess = sum(bool(s.chosen()) for s in train)
    allX = np.vstack([s.features for s in train]) if train else np.zeros((1, len(names)))
    st = M.Standardizer(allX)
    if len(Xi) >= 3:
        if "C" in which and len(set(yp)) > 1:
            m = M.linear(len(names)); M.fit(m, M.bce_loss_grads, (st(Xp), yp), (st(Vp), vy) if len(vy) else None, lam=1e-2, seed=seed)
            fns["C linear BCE"] = (lambda m: lambda s: m.score(st(s.features)))(m)
        if "D" in which:
            m = M.linear(len(names)); M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), (st(Vi), st(Vj), VW) if len(Vi) else None, lam=1e-2, seed=seed)
            fns["D linear pairwise"] = (lambda m: lambda s: m.score(st(s.features)))(m); lin = m
        if "E" in which:
            m = M.mlp(len(names), (16, 8), seed=seed); M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), (st(Vi), st(Vj), VW) if len(Vi) else None, lam=3e-2, seed=seed)
            fns["E MLP pairwise"] = (lambda m: lambda s: m.score(st(s.features)))(m)
        if "G" in which:
            g = M.BayesPairwise(len(names), R, trust=1.0, sigma0=.5).fit(st(Xi) - st(Xj), W)
            fns["G Bayes (rule prior)"] = (lambda g: lambda s: g.score(st(s.features)))(g)
        if "H" in which and "D" in which:
            a = n_sess / (n_sess + 30)
            z = lambda v: (v - v.mean()) / (v.std() + 1e-9)
            fns["H blend α=n/(n+30)"] = (lambda a: lambda s: (1 - a) * z(s.features[:, R]) + a * z(lin.score(st(s.features))))(a)
    else:  # no evidence yet: every learner falls back to the rules
        for k in ("C linear BCE", "D linear pairwise", "E MLP pairwise", "G Bayes (rule prior)", "H blend α=n/(n+30)"):
            fns[k] = fns["A rules"]
    return fns


def study_models(pool, ids, names, seeds, sizes, shares, n_total=200):
    rows = []
    for share in shares:
        for seed in seeds:
            user = S.User(1000 + seed, ids, latent_share=share)
            sess, _ = D.load(S.simulate(user, pool, n_total, offset=seed * 37, uid=f"s{seed}"))
            test = sess[150:]
            for n in sizes:
                tr = sess[:n]; k = max(1, int(len(tr) * .15)); fit_, val = (tr[:-k], tr[-k:]) if n >= 20 else (tr, [])
                for name, fn in train_all(fit_, val, names, seed).items():
                    o = Me.oracle(fn, test); b = Me.behavioural(fn, test)
                    rows.append({"share": share, "seed": seed, "n": n, "model": name, **o, **b})
        print(f"  models: latent share {share} done", flush=True)
    return rows


def study_drift(pool, ids, names, seeds, n_total=200, at=100):
    rows = []
    for seed in seeds:
        user = S.User(2000 + seed, ids, latent_share=.3, drift_at=at)
        sess, _ = D.load(S.simulate(user, pool, n_total, offset=seed * 41, uid=f"d{seed}"))
        fi = {n: k for k, n in enumerate(names)}
        allX = np.vstack([s.features for s in sess[:at]]); st = M.Standardizer(allX)
        for start in range(at, n_total, 20):
            block, past = sess[start:start + 20], sess[:start]
            variants = {}
            Xi, Xj, W = D.pairs(past)
            m = M.linear(len(names)); M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), lam=1e-2, epochs=80, seed=seed); variants["batch (all history)"] = m
            ages = []  # recency weight: half-life 20 days
            for s_ in past:
                ages += [start - int(s_.id.split("-")[1])] * sum(1 for w in s_.chosen() for l in s_.exposed - s_.chosen())
                ages += [start - int(s_.id.split("-")[1])] * sum(1 for r in s_.rejected for o in s_.exposed - s_.rejected - s_.chosen())
            Wr = W * 0.5 ** (np.array(ages) / 20)
            m = M.linear(len(names)); M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), Wr), lam=1e-2, epochs=80, seed=seed); variants["recency-weighted (½-life 20d)"] = m
            win = past[-40:]; Xi2, Xj2, W2 = D.pairs(win)
            m = M.linear(len(names)); M.fit(m, M.pair_loss_grads, (st(Xi2), st(Xj2), W2), lam=1e-2, epochs=80, seed=seed); variants["periodic window (last 40)"] = m
            # online SGD: one pass over history in time order, one step per session, constant lr
            m = M.linear(len(names)); opt = __import__("nn_numpy").Adam(m.params(), lr=2e-2)
            for s_ in past:
                a, b, w = D.pairs([s_])
                if len(a):
                    _, dW, db = M.pair_loss_grads(m, st(a), st(b), w, 1e-3); opt.step(dW + db)
            variants["online SGD (1 step / session)"] = m
            for name, mm in variants.items():
                fn = (lambda mm: lambda s: mm.score(st(s.features)))(mm)
                rows.append({"seed": seed, "block": start, "model": name, **Me.oracle(fn, block)})
            rows.append({"seed": seed, "block": start, "model": "A rules", **Me.oracle(lambda s: s.features[:, fi["rule_score"]], block)})
    return rows


def study_bias(pool, ids, names, seeds, n=120):
    """Same data, three ways of building pairs. 'all-negative' treats every unchosen candidate — even ones never
    on screen — as a loss: the classic mistake that teaches 'whatever was at the bottom of the list is bad'."""
    rows = []
    for seed in seeds:
        user = S.User(3000 + seed, ids, latent_share=.3)
        sess, _ = D.load(S.simulate(user, pool, 200, offset=seed * 43, uid=f"b{seed}"))
        tr, te = sess[:n], sess[150:]
        st = M.Standardizer(np.vstack([s.features for s in tr]))
        def fit(Xi, Xj, W):
            m = M.linear(len(names)); M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), lam=1e-2, epochs=120, seed=seed); return m
        out = {"naive (exposed only)": fit(*D.pairs(tr)),
               "IPS (exposed, 1/P(examined))": fit(*D.pairs(tr, ips={k: p for k, p in enumerate(S.EXAMINE)}))}
        Xi, Xj, W = [], [], []
        for s in tr:
            for w in s.chosen():
                for l in s.candidates:
                    if l not in s.chosen():
                        Xi.append(s.features[s.candidates.index(w)]); Xj.append(s.features[s.candidates.index(l)]); W.append(1.0)
        out["WRONG: all unchosen = negative"] = fit(np.array(Xi), np.array(Xj), np.array(W))
        for name, m in out.items():
            rows.append({"seed": seed, "model": name, **Me.oracle((lambda m: lambda s: m.score(st(s.features)))(m), te)})
    return rows


def study_explore(pool, ids, names, seeds, n=150, warm=10):
    """Closed loop: from day `warm` the model orders the candidates and the person only sees the top 3.
    greedy: posterior mean · thompson: one posterior sample per day · limited: positions 1–2 greedy,
    position 3 is the most uncertain remaining candidate. Reports what the person was actually shown."""
    rows = []; fi = {k: i for i, k in enumerate(names)}
    for seed in seeds:
        for policy in ("rules only", "greedy", "thompson", "limited (slot 3)"):
            user = S.User(4000 + seed, ids, latent_share=.3); rng = np.random.default_rng(seed)
            sessions, events = [], []; shown_u, best_u = [], []
            g = None
            for t in range(n):
                base = pool["sessions"][(seed * 47 + t) % len(pool["sessions"])]
                order = None
                if policy != "rules only" and t >= warm and g is not None:
                    Xs = st((F := np.array([c["features"] for c in base["candidates"]])))
                    if policy == "greedy":
                        sc = g.score(Xs)
                    elif policy == "thompson":
                        sc = Xs @ g.sample(rng)
                    else:
                        mean = g.score(Xs); var = np.einsum("ij,jk,ik->i", Xs, g.cov, Xs)
                        top = list(np.argsort(-mean)[:2]); rest = [k for k in np.argsort(-var) if k not in top]
                        sc = np.zeros(len(mean)); sc[top] = [2, 1]; sc[rest[0]] = .5; sc[rest[1:]] = -1
                    order = list(np.argsort(-sc, kind="stable"))
                s = S.one_session(user, base, t, f"x{seed}", order=order, events=events); sessions.append(s)
                u = np.array(s["_truth"]); shown = (order or list(range(len(u))))[:3]
                shown_u.append(u[shown].max()); best_u.append(u.max())
                if t + 1 >= warm and (t + 1) % 5 == 0:   # refit every 5 days, as the app would on idle
                    sess, _ = D.load({"schemaVersion": 1, "sessions": sessions, "events": events})
                    st = M.Standardizer(np.vstack([x.features for x in sess]))
                    Xi, Xj, W = D.pairs(sess)
                    g = M.BayesPairwise(len(names), fi["rule_score"], 1.0, .5).fit(st(Xi) - st(Xj), W) if len(Xi) else None
            regret = np.array(best_u) - np.array(shown_u)
            rows.append({"seed": seed, "policy": policy, "mean_regret_last50": float(regret[-50:].mean()), "mean_regret_all": float(regret.mean())})
    return rows


def export(pool, ids, names, seed=0):
    """Train D-style pairwise MLP on one simulated person, write it in the registry format (data:'synthetic')."""
    user = S.User(9000, ids, latent_share=.3)
    sess, _ = D.load(S.simulate(user, pool, 150, uid="e"))
    allX = np.vstack([s.features for s in sess]); st = M.Standardizer(allX)
    Xi, Xj, W = D.pairs(sess)
    m = M.mlp(len(names), (16, 8), seed=seed); t0 = time.perf_counter()
    M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), lam=3e-2, epochs=150, seed=seed)
    ms = (time.perf_counter() - t0) * 1000
    model = {"version": "ml02-sim-1", "featureNames": names, "mean": st.mu.tolist(), "std": st.sd.tolist(),
             "layers": [{"W": Wk.tolist(), "b": bk.tolist()} for Wk, bk in zip(m.W, m.b)]}
    entry = {"name": "pairwise-mlp", "version": "ml02-sim-1", "datasetVersion": "simulated-150", "featureVersion": "f1",
             "trainingConfig": {"hidden": [16, 8], "loss": "pairwise-logistic", "lambda": 3e-2, "optimizer": "adam", "lr": 3e-3, "schedule": "cosine", "epochs": 150},
             "seed": seed, "trainedAt": "2026-12-08T00:00:00Z", "trainingMs": round(ms), "metrics": Me.oracle(lambda s: m.score(st(s.features)), sess[-30:]),
             "data": "synthetic", "runtime": "ts-scorer", "model": model}
    json.dump(entry, open(OUT / "model_entry_synthetic.json", "w"))
    raw = allX[:40]
    json.dump({"raw": raw.tolist(), "numpy": m.score(st(raw)).tolist()}, open(OUT / "parity.json", "w"))
    return entry


def summarise(rows, keys, metric):
    out = {}
    for r in rows:
        out.setdefault(tuple(r[k] for k in keys), []).append(r[metric])
    return {k: (float(np.mean(v)), float(np.std(v))) for k, v in out.items()}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--quick", action="store_true"); ap.add_argument("--real")
    a = ap.parse_args()
    pool, ids, names = setup()
    if a.real:
        sess, rep = D.load(a.real); print("real export:", rep, D.describe(sess))
        tr, te = D.time_split(sess)
        for name, fn in train_all(tr, [], names).items():
            print(f"{name:26s}", Me.behavioural(fn, te))
        print("(real data: behavioural metrics only — no hidden utility exists)"); return
    seeds = range(2) if a.quick else range(5)
    t0 = time.time(); res = {}
    print("study 1: models × data size × misspecification")
    res["models"] = study_models(pool, ids, names, seeds, [5, 15, 40, 80, 150], [0.0, .5, .8])
    print("study 2: drift"); res["drift"] = study_drift(pool, ids, names, seeds)
    print("study 3: bias"); res["bias"] = study_bias(pool, ids, names, seeds)
    print("study 4: exploration"); res["explore"] = study_explore(pool, ids, names, seeds)
    print("export"); e = export(pool, ids, names)
    json.dump(res, open(OUT / "results.json", "w"))
    print(f"\n── done in {time.time() - t0:.0f}s ── (SIMULATED people; real-data numbers come only from --real)")
    for share in (0.0, .5, .8):
        print(f"\nNDCG@3 on later sessions, latent share {share} (mean over seeds)")
        sm = summarise([r for r in res["models"] if r["share"] == share], ["model", "n"], "ndcg@3")
        models = sorted({k[0] for k in sm}); sizes = sorted({k[1] for k in sm})
        print(" " * 26 + "".join(f"{n:>8d}" for n in sizes))
        for m in models:
            print(f"{m:26s}" + "".join(f"{sm[(m, n)][0]:8.3f}" for n in sizes))
    print("\ndrift (NDCG@3 per 20-day block after the change at day 100)")
    sd = summarise(res["drift"], ["model", "block"], "ndcg@3"); blocks = sorted({k[1] for k in sd})
    for m in sorted({k[0] for k in sd}):
        print(f"{m:32s}" + "".join(f"{sd[(m, b)][0]:7.3f}" for b in blocks))
    print("\nbias (NDCG@3)")
    for k, v in summarise(res["bias"], ["model"], "ndcg@3").items():
        print(f"  {k[0]:34s} {v[0]:.3f} ± {v[1]:.3f}")
    print("\nexploration (regret of what was shown, last 50 days; lower is better)")
    for k, v in summarise(res["explore"], ["policy"], "mean_regret_last50").items():
        print(f"  {k[0]:20s} {v[0]:.3f} ± {v[1]:.3f}")
    print("\nexported", e["name"], e["version"], "data:", e["data"], "trainingMs", e["trainingMs"])


if __name__ == "__main__":
    main()
