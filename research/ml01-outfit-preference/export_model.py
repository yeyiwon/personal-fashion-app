"""Train one synthetic user's MLP and export it in the contract infer.ts reads, plus a parity sample."""
import json, numpy as np
import data as D, nn_numpy as N
garments = D.load_garments(); G = {g["id"]: g for g in garments}; ids = [g["id"] for g in garments]
outfits = D.all_outfits(garments); rule = D.rule_scores(outfits)
X = np.hstack([np.stack([D.outfit_features(o, G, r) for o, r in zip(outfits, rule)]), D.identity(outfits, ids)])
mu, sd = X.mean(0), X.std(0) + 1e-9; Xs = (X - mu) / sd
user = D.make_user(0, ids); true = user.utility(X[:, :23], X[:, 23:], ids)
pairs, _ = D.simulate_sessions(user, true, rule, 100, np.random.default_rng(100))
pairs = np.array(pairs); m = N.train(N.MLP(X.shape[1], (32, 16), seed=0), Xs[pairs[:, 0]], Xs[pairs[:, 1]], lam=1e-2, epochs=200)
model = {"version": "ml01-synthetic-user0", "featureNames": D.FEATURE_NAMES + ids, "mean": mu.tolist(), "std": sd.tolist(),
         "layers": [{"W": W.tolist(), "b": b.tolist()} for W, b in zip(m.W, m.b)]}
sample = np.random.default_rng(1).choice(len(outfits), 50, replace=False)
json.dump(model, open(D.HERE / "model.json", "w"))
json.dump({"raw": X[sample].tolist(), "numpy": m.score(Xs[sample]).tolist()}, open(D.HERE / "parity.json", "w"))
print("exported", D.HERE / "model.json")
