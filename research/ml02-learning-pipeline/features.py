"""Feature contract f1 in Python — a line-by-line mirror of learning/features.ts.
test_parity.py checks that both give the same vector for the same session snapshot (|Δ| ≤ 1e-6, the
rounding the app stores). Change one, change both, bump FEATURE_VERSION."""
from __future__ import annotations
import math, re

FEATURE_VERSION = "f1"
MATERIALS = [re.compile(r"데님"), re.compile(r"가죽"), re.compile(r"울|니트|메리노|모헤어|골지|리브|캐시미어"), re.compile(r"실크|새틴")]
STYLES = ["formal", "casual", "dressy", "sporty"]


def candidate_features(ids, garments, rule_score, base_score, harmony):
    items = [garments[i] for i in ids if i in garments]
    n = max(1, len(items))
    L = [g["lab"]["l"] for g in items]; C = [g["lab"]["c"] for g in items]
    mean = lambda a: sum(a) / len(a) if a else 0.0
    mL = mean(L); sL = math.sqrt(mean([(x - mL) ** 2 for x in L]))
    chroma = [g for g in items if g["lab"]["c"] > 24]
    spread = 0.0
    if len(chroma) >= 2:
        re_ = mean([math.cos(g["lab"]["h"]) for g in chroma]); im = mean([math.sin(g["lab"]["h"]) for g in chroma])
        spread = 1 - math.hypot(re_, im)
    by = lambda c: next((g for g in items if g["category"] == c), None)
    top, bottom, shoe, bag = by("상의"), by("하의"), by("신발"), by("가방")
    styles = [sum(s in g["styles"] for g in items) for s in STYLES]
    mats = [sum(bool(rx.search(g["material"])) for g in items) for rx in MATERIALS]
    clip = lambda x, hi: min(hi, max(-hi, x))
    v = [
        mL / 100, sL / 100, (max(L) - min(L)) / 100 if items else 0.0,
        min(2, mean(C) / 50), min(2, (max(C) if items else 0) / 50), len(chroma) / 3, spread,
        sum(g["lab"]["b"] > 10 for g in items) / n,
        abs(top["lab"]["l"] - bottom["lab"]["l"]) / 100 if top and bottom else 0.0,
        abs(shoe["lab"]["l"] - bag["lab"]["l"]) / 100 if shoe and bag else 0.0,
        float(by("원피스") is not None), float(by("아우터") is not None), float(bag is not None), float(by("기타") is not None), len(items) / 6,
        *[x / 3 for x in styles],
        (max(styles) / n) if items and max(styles) else 0.0,
        float(styles[0] > 0 and styles[3] > 0),
        *[x / 3 for x in mats], sum(x > 0 for x in mats) / 4,
        sum(g["occasionMatch"] for g in items) / n, sum(g["weatherMatch"] for g in items) / n,
        sum(g["seasonMismatch"] for g in items) / 3,
        min(1, mean([g["wear60"] for g in items]) / 10),
        sum(g["daysSinceWorn"] is not None and g["daysSinceWorn"] <= 7 for g in items) / n,
        sum(g["daysSinceWorn"] is None for g in items) / n,
        clip(mean([g["prior"] for g in items]) / 24, 1),
        sum(g["swappedOut"] > 0 for g in items) / n,
        rule_score / 100, base_score / 100, harmony / 50,
    ]
    return [round(x * 1e6) / 1e6 for x in v]


def recompute(session):
    """Feature vectors for every candidate, from the frozen snapshot only."""
    return {c["candidateId"]: candidate_features(c["ids"], session["garments"], c["ruleScore"], c["baseScore"], c["harmony"]) for c in session["candidates"]}
