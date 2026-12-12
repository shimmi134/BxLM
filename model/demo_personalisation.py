"""Demo: how the weights adapt to one person and how a forecast is explained.

!!! SIMULATED PATIENT !!!  The person below is invented to show the mechanism; their "true" weights are made up
(a strongly heat-sensitive profile). The weather is real: Barcelona, April-August 2025 (Open-Meteo).
The starting weights are the real population weights learnt from the ETH Zurich dataset.

Usage:  python model/demo_personalisation.py
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from risk_model import FEATURE_NAMES, PersonalModel, make_features, red_flag_check  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W_POP = os.path.join(ROOT, "model", "weights_population.json")
WX = os.path.join(ROOT, "data", "external", "openmeteo_barcelona_2025.json")

# Invented "true" pattern of the simulated person (fatigue points per unit), NOT a clinical estimate.
TRUE_W = {"fatigue_today": 0.30, "sleep": -0.40, "activity": 0.10, "stress": 0.25,
          "temp_change": 0.10, "heat": 0.25, "cold": 0.0}
USUAL = 4.0
rng = np.random.default_rng(7)


def main():
    wx = json.load(open(WX))["daily"]
    tmean, tmax, tmin = (np.array(wx[k]) for k in ("temperature_2m_mean", "temperature_2m_max", "temperature_2m_min"))
    days = wx["time"]
    true_w = np.array([TRUE_W[n] for n in FEATURE_NAMES])

    m = PersonalModel.from_population(W_POP)
    fatigue_dev_today = 0.0
    checkpoints = {0, 14, 30, 60, 90, 150}
    print("SIMULATED heat-sensitive patient, real Barcelona weather 2025\n")
    print(f"{'day':>4s} " + " ".join(f"{n[:11]:>11s}" for n in FEATURE_NAMES))
    print(f"{'true':>4s} " + " ".join(f"{v:>+11.2f}" for v in true_w))
    for d in range(len(days) - 1):
        if d in checkpoints:
            print(f"{d:>4d} " + " ".join(f"{v:>+11.2f}" for v in m.mean))
        x = make_features(fatigue_today_dev=fatigue_dev_today, sleep_z=rng.normal(), steps_z=rng.normal(),
                          day_rmssd_z=rng.normal(),
                          tmax_today=tmax[d], tmax_tomorrow=tmax[d + 1], tmin_tomorrow=tmin[d + 1])
        y = float(true_w @ x + rng.normal(0, 0.8))  # tomorrow's fatigue minus usual
        m.update(x, y)
        fatigue_dev_today = y

    # A forecast for a hot evening after a short night, with the personalised model
    x = make_features(fatigue_today_dev=0.8, sleep_z=-1.6, steps_z=0.3, day_rmssd_z=-0.5,
                      tmax_today=29.0, tmax_tomorrow=34.0, tmin_tomorrow=24.0)
    pred = m.predict(x, usual_fatigue=USUAL)
    print("\n--- Forecast after the summer (personalised) ---")
    print(m.explain(pred))
    print("\nContribution of each variable (fatigue points):")
    for n, c in sorted(pred["contributions"].items(), key=lambda kv: -abs(kv[1])):
        print(f"  {n:14s} value {pred['values'][n]:+6.2f}  x weight {m.mean[FEATURE_NAMES.index(n)]:+.2f}  = {c:+.2f}")

    pop = PersonalModel.from_population(W_POP)
    p0 = pop.predict(x, usual_fatigue=USUAL)
    print("\n--- Same day with the population weights only (a new user) ---")
    print(pop.explain(p0))

    print("\n--- 'Your triggers' after learning (90% interval) ---")
    for r in m.weight_table():
        print(f"  {r['feature']:14s} {r['weight']:+.2f}  [{r['low90']:+.2f}, {r['high90']:+.2f}]  (population {r['population']:+.2f})")

    print("\n--- Red flag example ---")
    print(red_flag_check(symptoms_over_24h=True))


if __name__ == "__main__":
    main()
