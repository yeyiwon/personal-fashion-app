"""Data for experiment ml01: BELLO's sample wardrobe, every valid outfit, hand-made outfit features,
synthetic users with a hidden taste, and the feedback BELLO would record from them.

Nothing here is a real person's taste. Synthetic users let us check that the learning pipeline works
and how much feedback it needs; they cannot tell us what real users like.
"""
from __future__ import annotations
import itertools, json, math, re, subprocess
from datetime import date, timedelta
from dataclasses import dataclass
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
CONDITIONS = {"occasion": "일상", "weather": "선선함"}
TODAY = "2026-12-08"


def bridge(mode: str, payload=None):
    """Run BELLO's real TypeScript code (lookEngine, tasteModel) through bello_bridge.mjs."""
    out = subprocess.run(["node", str(HERE / "bello_bridge.mjs"), mode], cwd=REPO, check=True, capture_output=True,
                         input=json.dumps(payload).encode() if payload is not None else None)
    return json.loads(out.stdout)


# ── wardrobe and outfits ──────────────────────────────────────────────────────────────────────────
def load_garments():
    return bridge("garments")


def all_outfits(garments):
    """Every outfit BELLO's slot rules allow: (top+bottom | dress) + optional outer + shoes + optional bag/accessory."""
    by = lambda c: [g["id"] for g in garments if g["category"] == c]
    bodies = [list(p) for p in itertools.product(by("상의"), by("하의"))] + [[d] for d in by("원피스")]
    outfits = []
    for body, outer, shoe, bag, acc in itertools.product(bodies, [None] + by("아우터"), by("신발"), [None] + by("가방"), [None] + by("기타")):
        outfits.append(body + [x for x in (outer, shoe, bag, acc) if x])
    return outfits


def rule_scores(outfits, events=None):
    """BELLO's rule engine score per outfit; with events, also the production taste model (STEP 04)."""
    job = {"conditions": CONDITIONS, "today": TODAY, "outfits": outfits}
    if events is not None:
        job["events"] = events
    return np.array(bridge("score", [job])[0], dtype=float)


# ── features (feature engineering, designed for this experiment) ─────────────────────────────────
STYLES = ["formal", "casual", "dressy", "sporty"]
MATERIALS = {"denim": "데님", "leather": "가죽", "wool_knit": "울|니트|메리노|모헤어|골지|리브", "silk_satin": "실크|새틴"}


def outfit_features(outfit, G, rule):
    """Fixed-length vector for one outfit. G: id → garment dict. rule: the engine's score for it."""
    items = [G[i] for i in outfit]
    L = np.array([g["lab"]["light"] for g in items]); C = np.array([g["lab"]["chroma"] for g in items])
    H = np.array([g["lab"]["hue"] for g in items]); B = np.array([g["lab"]["b"] for g in items])
    chromatic = C > 24
    if chromatic.sum() >= 2:  # circular spread of hue among chromatic pieces, 0..1
        h = H[chromatic]; spread = 1 - abs(np.mean(np.exp(1j * h)))
    else:
        spread = 0.0
    cat = {g["category"]: g for g in items}
    top_bottom = abs(cat["상의"]["lab"]["light"] - cat["하의"]["lab"]["light"]) / 100 if "상의" in cat and "하의" in cat else 0.0
    shoe_bag = abs(cat["신발"]["lab"]["light"] - cat["가방"]["lab"]["light"]) / 100 if "가방" in cat else 0.0
    color = [L.mean() / 100, L.std() / 100, (L.max() - L.min()) / 100, C.mean() / 50, C.max() / 50, chromatic.sum() / 3,
             spread, (B > 10).mean(), top_bottom, shoe_bag]
    slots = [float(c in cat) for c in ("원피스", "아우터", "가방", "기타")]
    styles = [sum(s in g["styles"] for g in items) / 3 for s in STYLES]
    text = " ".join(g["name"] + " " + g["material"] for g in items)
    materials = [len(re.findall(rx, text)) / 3 for rx in MATERIALS.values()]
    return np.array(color + slots + styles + materials + [rule / 100], dtype=float)


FEATURE_NAMES = (["mean_L", "std_L", "contrast_L", "mean_C", "max_C", "n_chromatic", "hue_spread", "warm_ratio", "top_bottom_dL", "shoe_bag_dL"]
                 + ["has_dress", "has_outer", "has_bag", "has_acc"] + [f"style_{s}" for s in STYLES]
                 + [f"mat_{m}" for m in MATERIALS] + ["rule_score"])


def identity(outfits, ids):
    """Multi-hot of garments in the outfit (lets a model learn 'likes this piece', like BELLO's taste model)."""
    index = {g: k for k, g in enumerate(ids)}
    X = np.zeros((len(outfits), len(ids)))
    for r, o in enumerate(outfits):
        X[r, [index[g] for g in o]] = 1
    return X


# ── synthetic users ───────────────────────────────────────────────────────────────────────────────
@dataclass
class User:
    seed: int
    w_contrast: float; w_chroma: float; target_chromatic: int
    w_style: np.ndarray; w_material: np.ndarray; w_rule: float
    liked: list; disliked: list; tonal_accessories: bool; temperature: float

    def utility(self, F, X_id, ids):
        """Hidden taste. Mostly linear in the features, plus two non-linear terms a linear model cannot fit:
        a preferred number of colourful pieces (quadratic) and, for some users, shoes and bag in the same tone."""
        u = (self.w_contrast * F[:, 2] + self.w_chroma * F[:, 3]
             - 0.9 * (F[:, 5] * 3 - self.target_chromatic) ** 2
             + F[:, 14:18] @ self.w_style + F[:, 18:22] @ self.w_material * 0.7 + self.w_rule * F[:, 22])
        like = np.zeros(len(ids)); like[[ids.index(g) for g in self.liked]] = 1.2; like[[ids.index(g) for g in self.disliked]] = -1.2
        u = u + X_id @ like
        if self.tonal_accessories:
            u = u + 1.5 * np.exp(-(F[:, 9] / 0.12) ** 2) * F[:, 12]  # only counts when a bag is worn
        return (u - u.mean()) / (u.std() + 1e-9)


def make_user(seed, ids):
    r = np.random.default_rng(seed)
    pieces = list(r.choice(ids, size=5, replace=False))
    return User(seed=seed, w_contrast=r.normal(0, 1.5), w_chroma=r.normal(0, 1.5), target_chromatic=int(r.integers(0, 3)),
                w_style=r.normal(0, 1.2, 4), w_material=r.normal(0, 1, 4), w_rule=r.uniform(0, 3),
                liked=pieces[:3], disliked=pieces[3:], tonal_accessories=bool(r.random() < .5), temperature=r.uniform(.15, .4))


def simulate_sessions(user, utility, rule, n_sessions, rng):
    """Each session BELLO shows 3 looks (mostly from its own top suggestions); the person saves one.
    Returns pairwise comparisons (winner, loser) and the TasteEvents BELLO would store."""
    top = np.argsort(-rule)[:300]
    pairs, events = [], []
    for s in range(n_sessions):
        shown = rng.choice(top, 3, replace=False) if rng.random() < .7 else rng.choice(len(rule), 3, replace=False)
        noisy = utility[shown] + rng.gumbel(size=3) * user.temperature
        win = shown[np.argmax(noisy)]
        day = (date.fromisoformat(TODAY) - timedelta(days=n_sessions - s)).isoformat()  # one session a day, ending today
        events.append({"kind": "saved", "ids": None, "_outfit": int(win), "at": day})
        for lose in shown:
            if lose == win:
                continue
            pairs.append((int(win), int(lose)))
            if rng.random() < .5:  # BELLO only stores a rejection when the person dismisses the look
                events.append({"kind": "rejected", "ids": None, "_outfit": int(lose), "at": day})
    return pairs, events
