"""Synthetic users that produce data in the app's export format (learning/contract.ts), for testing the
pipeline before real data exists. Recommendation sessions come from BELLO's real code (sim_bridge.mjs).

Different from ml01, on purpose:
  - most of the hidden taste can live OUTSIDE the features (latent garment-pair compatibility and
    per-garment liking; f1 has no garment identity), controlled by `latent_share`
  - position bias: the person looks at position 0, 1, 2 with probability 1, .7, .45
  - abandonment: if nothing examined is good enough, nothing is chosen (no pairs from that session)
  - drift: from `drift_at` on, the taste moves 60% towards a new one
Every session carries `_truth` (utility of each candidate) and `_position` — simulation-only fields the
app never writes. They allow oracle metrics; real data has only what the person did.
"""
from __future__ import annotations
import json, subprocess
from datetime import date, timedelta
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
EXAMINE = [1.0, .7, .45]
OCCASIONS = ["일상", "출근", "데이트", "여행"]; WEATHERS = ["선선함", "따뜻함", "추움", "비·눈"]


def policy_pool(n_days=400, seed=0, k=8, cache=HERE / ".pool.json"):
    """One shared pool of rule-engine sessions (random occasion/weather per day). Cached: the bridge is slow to start."""
    if cache.exists():
        d = json.load(open(cache))
        if len(d["sessions"]) >= n_days:
            return d
    rng = np.random.default_rng(seed); start = date(2026, 1, 1)
    days = [{"conditions": {"occasion": str(rng.choice(OCCASIONS)), "weather": str(rng.choice(WEATHERS))},
             "now": f"{(start + timedelta(days=i)).isoformat()}T09:00:00", "k": k} for i in range(n_days)]
    out = subprocess.run(["node", str(HERE / "sim_bridge.mjs")], cwd=REPO, input=json.dumps({"days": days}).encode(), capture_output=True, check=True)
    d = json.loads(out.stdout); json.dump(d, open(cache, "w")); return d


class User:
    def __init__(self, seed, garment_ids, latent_share=.5, drift_at=None, picky=0.0):
        r = np.random.default_rng(seed); self.r = r; self.latent_share = latent_share; self.drift_at = drift_at; self.picky = picky
        self.w = self._draw(r); self.w_new = self._draw(r)
        self.z = {g: r.normal(size=3) for g in garment_ids}                 # latent garment vectors
        A = r.normal(size=(3, 3)); self.M = (A + A.T) / 2                     # pair compatibility
        self.like = {g: r.normal(0, 1) * (r.random() < .3) for g in garment_ids}  # 30% of garments matter individually
        self.temperature = r.uniform(.2, .45)

    @staticmethod
    def _draw(r):
        # weights on: contrast_L, mean_C, |n_chromatic − target|², style×4, materials×4, occasion_fit, weather_fit, season_mismatch
        return {"contrast": r.normal(0, 1), "chroma": r.normal(0, 1), "target": int(r.integers(0, 3)),
                "styles": r.normal(0, 1, 4), "mats": r.normal(0, .8, 4), "occasion": r.uniform(0, 1.5), "weather": r.uniform(0, 1.5), "season": -r.uniform(.5, 2)}

    def utility(self, session, t):
        F = np.array([c["features"] for c in session["candidates"]]); ix = {n: k for k, n in enumerate(FEATURES)}
        w = self.w if self.drift_at is None or t < self.drift_at else {k: (.4 * np.asarray(self.w[k]) + .6 * np.asarray(self.w_new[k])) if k != "target" else self.w_new[k] for k in self.w}
        obs = (w["contrast"] * F[:, ix["contrast_L"]] * 3 + w["chroma"] * F[:, ix["mean_C"]] - .8 * (F[:, ix["n_chromatic"]] * 3 - w["target"]) ** 2
               + F[:, [ix[f"style_{s}"] for s in ("formal", "casual", "dressy", "sporty")]] @ w["styles"]
               + F[:, [ix[f"mat_{m}"] for m in ("denim", "leather", "wool_knit", "silk_satin")]] @ w["mats"]
               + w["occasion"] * F[:, ix["occasion_fit"]] + w["weather"] * F[:, ix["weather_fit"]] + w["season"] * F[:, ix["season_mismatch"]] * 3)
        lat = []
        for c in session["candidates"]:
            ids = c["ids"]
            pair = sum(self.z[a] @ self.M @ self.z[b] for i, a in enumerate(ids) for b in ids[:i]) / max(1, len(ids))
            lat.append(pair + sum(self.like[g] for g in ids))
        z = lambda v: (np.asarray(v) - np.mean(v)) / (np.std(v) + 1e-9)
        return (1 - self.latent_share) * z(obs) + self.latent_share * z(lat)


FEATURES: list[str] = []


def one_session(user: User, base, t, uid="u", order=None, events=None):
    """One day: BELLO shows 3 candidates in `order` (default: the rule engine's order), the person reacts.
    Appends app-format events to `events` and returns the session dict (with simulation-only fields)."""
    r = user.r
    s = json.loads(json.dumps(base)); s["sessionId"] = f"{uid}-{t}"
    s["createdAt"] = (date(2026, 1, 1) + timedelta(days=t)).isoformat() + "T09:00:00Z"
    u = user.utility(s, t); s["_truth"] = u.tolist()
    cands = [c["candidateId"] for c in s["candidates"]]
    order = list(range(len(cands))) if order is None else list(order)
    shown_ix = order[:3]; shown = [cands[k] for k in shown_ix]; s["_position"] = {c: k for k, c in enumerate(shown)}
    events = [] if events is None else events
    ev = lambda typ, cid=None: events.append({"schemaVersion": 1, "eventId": f"{s['sessionId']}:{typ}:{cid}:{len(events)}", "sessionId": s["sessionId"], "at": s["createdAt"], "type": typ, **({"candidateId": cid} if cid else {})})
    examined = [k for k in range(len(shown)) if r.random() < EXAMINE[k]]
    for k in examined:
        ev("exposed", shown[k])
    if examined:
        noisy = {k: u[shown_ix[k]] + r.gumbel() * user.temperature for k in examined}
        best = max(noisy, key=noisy.get)
        if noisy[best] > user.picky:
            ev("selected", shown[best])
            if r.random() < 1 / (1 + np.exp(-2 * u[shown_ix[best]])):
                ev("saved", shown[best])
                if r.random() < .3:
                    ev("worn", shown[best])
        for k in examined:
            if u[shown_ix[k]] < -1.0 and r.random() < .15:
                ev("rejected", shown[k])
    return s


def simulate(user: User, pool, n_sessions, offset=0, uid="u"):
    """App-format export for one person over n_sessions days, BELLO showing its rule-engine order."""
    global FEATURES
    FEATURES = pool["featureNames"]
    sessions, events = [], []
    for t in range(n_sessions):
        sessions.append(one_session(user, pool["sessions"][(offset + t) % len(pool["sessions"])], t, uid, events=events))
    return {"schemaVersion": 1, "exportedAt": "simulated", "wardrobe": "synthetic", "sessions": sessions, "events": events}
