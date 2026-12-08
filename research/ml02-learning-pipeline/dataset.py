"""Turns a BELLO learning export (Settings › 데이터 관리 › 학습 기록 내보내기) into training examples.

Labelling rules (docs/ai/learning-pipeline.md §4) — what counts as evidence and what does not:
  positive   a candidate the person selected, saved or wore (selected+saved counts more than selected)
  negative   only an explicit 'rejected' on that candidate
  pairs      chosen > each OTHER candidate that was actually EXPOSED in the same session
  ignored    candidates that were listed but never on screen; sessions closed without any choice
             ('skipped' or no event) — moving on is not a dislike
Splits are by time and by whole session: a session is never in both train and test.
"""
from __future__ import annotations
import json
from dataclasses import dataclass, field
from pathlib import Path
import numpy as np

SCHEMA_VERSION = 1


@dataclass
class Session:
    id: str; at: str; context: dict; candidates: list; features: np.ndarray; rule: np.ndarray; base: np.ndarray
    exposed: set = field(default_factory=set); selected: set = field(default_factory=set); saved: set = field(default_factory=set)
    worn: set = field(default_factory=set); rejected: set = field(default_factory=set); edits: int = 0
    truth: np.ndarray | None = None          # only in simulated data: the hidden utility of each candidate
    position: dict = field(default_factory=dict)  # candidateId → screen position when exposed (simulated / strip)

    def chosen(self):
        return self.selected | self.saved | self.worn

    def weight(self, cid):
        """How sure we are that cid was preferred: selected 0.6, +saved/worn 0.4."""
        return (0.6 if cid in self.selected else 0) + (0.4 if cid in self.saved or cid in self.worn else 0) or 0.4


def load(path_or_obj) -> tuple[list[Session], dict]:
    data = path_or_obj if isinstance(path_or_obj, dict) else json.load(open(path_or_obj))
    if data.get("schemaVersion", 0) > SCHEMA_VERSION:
        raise ValueError("export is from a newer schema")
    events = {}
    for e in data["events"]:
        events.setdefault(e["sessionId"], []).append(e)
    sessions, report = [], {"sessions": len(data["sessions"]), "events": len(data["events"]), "orphan_events": 0, "dropped_sessions": 0}
    ids = {s["sessionId"] for s in data["sessions"]}
    report["orphan_events"] = sum(1 for e in data["events"] if e["sessionId"] not in ids)
    for s in data["sessions"]:
        if not s["candidates"]:
            report["dropped_sessions"] += 1; continue
        cand = s["candidates"]
        S = Session(id=s["sessionId"], at=s["createdAt"], context=s["context"], candidates=[c["candidateId"] for c in cand],
                    features=np.array([c["features"] for c in cand], float), rule=np.array([c["ruleScore"] for c in cand], float),
                    base=np.array([c["baseScore"] for c in cand], float),
                    truth=np.array(s["_truth"], float) if "_truth" in s else None, position=s.get("_position", {}))
        for e in sorted(events.get(S.id, []), key=lambda e: e["at"]):
            cid, t = e.get("candidateId"), e["type"]
            if t == "exposed" and cid: S.exposed.add(cid)
            elif t == "selected" and cid: S.selected.add(cid)
            elif t == "saved" and cid: S.saved.add(cid)
            elif t == "worn" and cid: S.worn.add(cid)
            elif t == "rejected" and cid: S.rejected.add(cid)
            elif t in ("swapped", "removed", "edited", "undo"): S.edits += 1
        S.exposed |= S.chosen() | S.rejected   # anything acted on was seen
        sessions.append(S)
    sessions.sort(key=lambda s: s.at)
    return sessions, report


def describe(sessions):
    n_exp = [len(s.exposed) for s in sessions]
    return {"sessions": len(sessions), "with_choice": sum(bool(s.chosen()) for s in sessions),
            "with_reject": sum(bool(s.rejected) for s in sessions), "abandoned": sum(not s.chosen() and not s.rejected for s in sessions),
            "exposed_per_session": float(np.mean(n_exp)) if n_exp else 0, "edits": sum(s.edits for s in sessions),
            "occasions": {o: sum(s.context["occasion"] == o for s in sessions) for o in sorted({s.context["occasion"] for s in sessions})}}


def time_split(sessions, test_fraction=.3):
    k = int(round(len(sessions) * (1 - test_fraction)))
    return sessions[:k], sessions[k:]


def pairs(sessions, ips: dict | None = None):
    """(winner features, loser features, weight). ips: position → examination probability, to re-weight
    pairs by 1 / P(loser was examined) (inverse propensity) when positions are known."""
    Xi, Xj, W = [], [], []
    for s in sessions:
        idx = {c: k for k, c in enumerate(s.candidates)}
        for w in s.chosen():
            for l in s.exposed:
                if l in s.chosen():
                    continue
                weight = s.weight(w)
                if ips and l in s.position:
                    weight /= ips[s.position[l]]
                Xi.append(s.features[idx[w]]); Xj.append(s.features[idx[l]]); W.append(weight)
        for r in s.rejected:  # an explicit rejection is beaten by every other exposed candidate not rejected
            for o in s.exposed - s.rejected:
                if o in s.chosen():
                    continue
                Xi.append(s.features[idx[o]]); Xj.append(s.features[idx[r]]); W.append(0.3)
    if not Xi:
        return np.zeros((0, 0)), np.zeros((0, 0)), np.zeros(0)
    return np.array(Xi), np.array(Xj), np.array(W)


def pointwise(sessions):
    """Exposed candidates with label 1 (chosen) / 0 (exposed, not chosen) — for BCE and calibration."""
    X, y = [], []
    for s in sessions:
        idx = {c: k for k, c in enumerate(s.candidates)}
        for c in s.exposed:
            X.append(s.features[idx[c]]); y.append(1.0 if c in s.chosen() else 0.0)
    return np.array(X), np.array(y)
