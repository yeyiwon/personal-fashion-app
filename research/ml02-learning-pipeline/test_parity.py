"""TypeScript (learning/features.ts, stored in the session) vs Python (features.py) on the same snapshot.
The fixture is written by scripts/learning-check.mjs; any app export works too: python3 test_parity.py my-export.json"""
import json, sys
from pathlib import Path
import features as F
path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "fixtures/session_fixture.json"
data = json.load(open(path))
names = data.get("featureNames")
worst, n = 0.0, 0
for s in data["sessions"]:
    py = F.recompute(s)
    for c in s["candidates"]:
        ts = c["features"]; assert len(ts) == len(py[c["candidateId"]]), "length differs"
        for k, (a, b) in enumerate(zip(ts, py[c["candidateId"]])):
            if abs(a - b) > worst: worst, where = abs(a - b), (names[k] if names else k)
        n += 1
print(f"{n} candidates, worst |TS − Python| = {worst:.2e}" + (f" ({where})" if worst else ""))
assert worst <= 1e-6, "feature contract broken"
