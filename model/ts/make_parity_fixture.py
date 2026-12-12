"""Write model/ts/parity_fixture.json: random feature vectors run through the Python reference model, so the
TypeScript port can be checked against it (npx tsx model/ts/parityCheck.ts). Contains no health data."""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from risk_model import FEATURE_NAMES, PersonalModel  # noqa: E402

rng = np.random.default_rng(42)
W = os.path.join(os.path.dirname(HERE), "weights_population.json")
m = PersonalModel.from_population(W)
steps = []
for i in range(40):
    x = np.concatenate([rng.normal(0, 1, 4), [abs(rng.normal(0, 2)), max(0, rng.normal(0, 4)), max(0, rng.normal(0, 3))]])
    usual = float(rng.uniform(2, 6.5))
    p = m.predict(x, usual)
    y = float(rng.normal(0, 1))
    steps.append({"x": x.tolist(), "usual": usual, "y": y, "mu": p["predicted_fatigue"], "sd": p["predicted_sd"],
                  "risk": p["risk"], "level": p["level"]})
    m.update(x, y)
json.dump({"features": FEATURE_NAMES, "steps": steps, "final_mean": m.mean.tolist(),
           "final_cov_diag": np.diag(m.cov).tolist()}, open(os.path.join(HERE, "parity_fixture.json"), "w"), indent=1)
print("wrote parity_fixture.json with", len(steps), "steps")
