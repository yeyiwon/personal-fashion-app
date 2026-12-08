"""Writes simulated app-format exports (with _truth) for the TS personal ranker check, plus the Python
BayesPairwise weights on the same time split so TS and NumPy can be compared."""
import json, sys
from pathlib import Path
import numpy as np
import simulate as S
from dataset import load, time_split, pairs
from models import BayesPairwise, Standardizer
HERE = Path(__file__).parent; out = HERE / "results" / "sim_exports"; out.mkdir(parents=True, exist_ok=True)
pool = S.policy_pool()
ids = sorted({g for s in pool["sessions"] for g in s["garments"]})
rows = []
for latent in (0.0, 0.5, 0.8):
    for seed in range(5):
        u = S.User(seed=100 + seed, garment_ids=ids, latent_share=latent)
        exp = S.simulate(u, pool, 150, offset=seed * 37, uid=f"L{latent}-s{seed}")
        name = f"sim_l{int(latent*10)}_s{seed}.json"; json.dump(exp, open(out / name, "w"))
        sess, _ = load(exp); tr, te = time_split(sess, .3)
        z = Standardizer(np.vstack([s.features for s in tr])); ri = pool["featureNames"].index("rule_score")
        Xi, Xj, W = pairs(tr); bp = BayesPairwise(Xi.shape[1], ri).fit(z(Xi) - z(Xj), W)
        rows.append({"file": name, "latent": latent, "seed": seed, "w": bp.w.tolist()})
json.dump(rows, open(out / "python_weights.json", "w"))
print(len(rows), "exports")
