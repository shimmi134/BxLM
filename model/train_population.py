"""Learn the population (starting) weights from the ETH Zurich MS dataset and evaluate them honestly.

Usage:  python model/train_population.py   (after build_eth_daily.py)
Writes: model/weights_population.json and mobile/src/data/weights-population.json (aggregate weights only)
        model/report_population.txt
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from scipy.optimize import nnls
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from risk_model import (BAD_DAY_ABSOLUTE, BAD_DAY_DELTA, COLD_THRESHOLD_C, EXPECTED_SIGN,  # noqa: E402
                        FEATURE_NAMES, HEAT_THRESHOLD_C, LEARNABLE_PRIOR_SD, PersonalModel)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAILY = os.path.join(ROOT, "data", "processed", "eth_daily.csv")
OUT_W = os.path.join(ROOT, "model", "weights_population.json")
OUT_W_APP = os.path.join(ROOT, "mobile", "src", "data", "weights-population.json")
OUT_R = os.path.join(ROOT, "model", "report_population.txt")
EXTRA = ["night_hrv", "humidity", "pressure_change", "daylight", "temp_vs_week", "sleep_tonight"]
RNG = np.random.default_rng(0)


def zscore(s: pd.Series) -> pd.Series:
    sd = s.std()
    return (s - s.mean()) / sd if sd and sd > 0 else s * 0


def make_pairs(daily: pd.DataFrame) -> pd.DataFrame:
    """One row per (person, day D) with features known on the evening of D and the fatigue of D+1 as target."""
    rows = []
    for user, g in daily.groupby("user"):
        g = g.sort_values("date").reset_index(drop=True)
        f = g["fatigue_mean"]
        n, total = f.notna().sum(), f.sum()
        if n < 5:
            continue
        sleep_z = zscore(g["sleep_h"])
        steps_z = zscore(np.log1p(g["steps"]))
        rmssd_z = zscore(np.log(g["day_rmssd"]))
        nrmssd_z = zscore(np.log(g["night_rmssd"]))
        for i in range(len(g) - 1):
            ft = f.iloc[i + 1]
            if np.isnan(ft):
                continue
            usual = (total - ft) / (n - 1)  # leave-one-out baseline: the target day is not in its own baseline
            d, t = g.iloc[i], g.iloc[i + 1]  # today, tomorrow (target day)
            rows.append({
                "user": user, "date": d["date"], "group": d["group"], "usual": usual,
                "y": ft - usual,
                "fatigue_today": (f.iloc[i] - usual) if not np.isnan(f.iloc[i]) else 0.0,
                "sleep": np.nan_to_num(sleep_z.iloc[i]),
                "activity": np.nan_to_num(steps_z.iloc[i]),
                "stress": -np.nan_to_num(rmssd_z.iloc[i]),
                "temp_change": abs(t["tmax"] - d["tmax"]),  # change of max temperature, as the app defines it
                "heat": max(0.0, t["tmax"] - HEAT_THRESHOLD_C),
                "cold": max(0.0, COLD_THRESHOLD_C - t["tmin"]),
                # candidate extras (tested, kept only if they help out-of-sample)
                "night_hrv": np.nan_to_num(nrmssd_z.iloc[i]),
                "humidity": (t["humidity"] - 75) / 10,
                "pressure_change": (t["pressure"] - d["pressure"]) / 10,
                "daylight": t["daylight_h"] - 12,
                "temp_vs_week": t["tmean"] - d["tmean_7d"] if not np.isnan(d["tmean_7d"]) else 0.0,
                "sleep_tonight": np.nan_to_num(sleep_z.iloc[i + 1]),  # only for a *morning* update; not in evening model
            })
    p = pd.DataFrame(rows)
    p["bad"] = (p["y"] >= np.minimum(BAD_DAY_DELTA, BAD_DAY_ABSOLUTE - p["usual"])).astype(int)
    return p


def ridge(X, y, lam):
    """MAP weights under a N(0, (noise/lam)) prior; no intercept (target is centred per person)."""
    return np.linalg.solve(X.T @ X + lam * np.eye(X.shape[1]), X.T @ y)


def ridge_signed(X, y, lam, feats):
    """Ridge with each weight forced to its literature-expected sign (or 0): NNLS on sign-flipped features."""
    sign = np.array([EXPECTED_SIGN[f] for f in feats], float)
    k = X.shape[1]
    A = np.vstack([X * sign, np.sqrt(lam) * np.eye(k)])
    b = np.concatenate([y, np.zeros(k)])
    return nnls(A, b)[0] * sign


def cv_eval(p: pd.DataFrame, feats: list[str], lam: float, k: int = 10, signed: bool = False) -> dict:
    X, y, g = p[feats].to_numpy(float), p["y"].to_numpy(float), p["user"].to_numpy()
    pred = np.zeros_like(y)
    fit = (lambda A, b: ridge_signed(A, b, lam, feats)) if signed else (lambda A, b: ridge(A, b, lam))
    if feats:
        for tr, te in GroupKFold(n_splits=k).split(X, y, g):  # whole people held out: no leakage across days
            pred[te] = X[te] @ fit(X[tr], y[tr])
    out = {"rmse": float(np.sqrt(np.mean((y - pred) ** 2))), "mae": float(np.mean(np.abs(y - pred)))}
    out["auroc"] = float(roc_auc_score(p["bad"], pred)) if feats else 0.5
    return out


def bootstrap_weights(p: pd.DataFrame, feats: list[str], lam: float, B: int = 500) -> np.ndarray:
    users = p["user"].unique()
    idx = {u: np.where(p["user"].to_numpy() == u)[0] for u in users}
    X, y = p[feats].to_numpy(float), p["y"].to_numpy(float)
    W = []
    for _ in range(B):
        rows = np.concatenate([idx[u] for u in RNG.choice(users, len(users), replace=True)])
        W.append(ridge(X[rows], y[rows], lam))
    return np.array(W)


def personalisation_eval(p: pd.DataFrame, feats: list[str], lam: float, scales=(0.0, 0.5, 1.0, 2.0)) -> dict:
    """Hold out each person (10-fold by person); train population weights on the others; then, for the held-out
    person, update the weights day by day and predict only *future* days. scale=0 means 'never personalise'."""
    X, y, g = p[feats].to_numpy(float), p["y"].to_numpy(float), p["user"].to_numpy()
    res = {s: [] for s in scales}
    for tr, te in GroupKFold(n_splits=10).split(X, y, g):
        w = ridge(X[tr], y[tr], lam)
        noise = float(np.std(y[tr] - X[tr] @ w))
        Wb = []  # between-person spread of the weights ~ sd of per-fold bootstrap
        users_tr = np.unique(g[tr])
        for _ in range(100):
            pick = RNG.choice(users_tr, len(users_tr), replace=True)
            rows = np.concatenate([np.where(g == u)[0] for u in pick])
            Wb.append(ridge(X[rows], y[rows], lam))
        sd = np.std(np.array(Wb), axis=0) * np.sqrt(len(users_tr))  # population-mean sd -> per-person spread
        for u in np.unique(g[te]):
            rows = np.where(g == u)[0]
            for s in scales:
                m = PersonalModel(mean=w.copy(), cov=np.diag((sd * s + 1e-9) ** 2), noise_sd=noise,
                                  prior_mean=w.copy(), names=feats)
                for j, r in enumerate(rows):
                    if j >= 3:  # score after 3 days of learning, always on a day not yet seen
                        res[s].append((y[r] - X[r] @ m.mean) ** 2)
                    m.update(X[r], y[r])
    return {s: float(np.sqrt(np.mean(v))) for s, v in res.items()}


def main():
    daily = pd.read_csv(DAILY, parse_dates=["date"])
    pairs = make_pairs(daily)
    pt = pairs[pairs["group"] == "patient"].reset_index(drop=True)
    lines = [f"Pairs (day D -> D+1): {len(pairs)} total, {len(pt)} from {pt.user.nunique()} people with MS",
             f"High-fatigue days (>= usual + {BAD_DAY_DELTA} or >= {BAD_DAY_ABSOLUTE}): {pt.bad.mean():.1%} of MS days",
             ""]

    lams = [1, 10, 30, 100, 300, 1000, 3000]
    best = min(lams, key=lambda L: cv_eval(pt, FEATURE_NAMES, L)["rmse"])
    lines.append(f"Ridge strength chosen by person-grouped CV: lambda = {best}")

    groups = {
        "0. usual level only (predict 'as usual')": [],
        "1. fatigue today only (persistence)": ["fatigue_today"],
        "2. weather only": ["temp_change", "heat", "cold"],
        "3. watch only": ["sleep", "activity", "stress"],
        "4. watch + weather (no self-report)": ["sleep", "activity", "stress", "temp_change", "heat", "cold"],
        "5. FULL model (all 7 features)": FEATURE_NAMES,
    }
    signed_r = cv_eval(pt, FEATURE_NAMES, best, signed=True)
    lines.append("\nOut-of-sample (people held out, 10-fold), MS patients:")
    lines.append(f"{'model':45s} {'RMSE':>6s} {'MAE':>6s} {'AUROC':>6s}")
    for name, feats in groups.items():
        r = cv_eval(pt, feats, best)
        lines.append(f"{name:45s} {r['rmse']:6.3f} {r['mae']:6.3f} {r['auroc']:6.3f}")
    lines.append(f"{'6. FULL, signs fixed by literature (SHIPPED)':45s} {signed_r['rmse']:6.3f} "
                 f"{signed_r['mae']:6.3f} {signed_r['auroc']:6.3f}")

    lines.append("\nCandidate extra variables (added one at a time to the full model):")
    base_r = cv_eval(pt, FEATURE_NAMES, best)
    for e in EXTRA:
        r = cv_eval(pt, FEATURE_NAMES + [e], best)
        lines.append(f"  + {e:16s} RMSE {r['rmse']:.3f} ({r['rmse'] - base_r['rmse']:+.3f})  "
                     f"AUROC {r['auroc']:.3f} ({r['auroc'] - base_r['auroc']:+.3f})")

    # logistic regression on the binary label, for comparison with the linear 'fatigue points' formulation
    X, yb, g = pt[FEATURE_NAMES].to_numpy(float), pt["bad"].to_numpy(), pt["user"].to_numpy()
    pl = np.zeros(len(yb))
    for tr, te in GroupKFold(n_splits=10).split(X, yb, g):
        pl[te] = LogisticRegression().fit(X[tr], yb[tr]).decision_function(X[te])
    lines.append(f"\nLogistic regression on the yes/no label instead: AUROC {roc_auc_score(yb, pl):.3f}")

    # final population weights + uncertainty
    X, y = pt[FEATURE_NAMES].to_numpy(float), pt["y"].to_numpy(float)
    w_free = ridge(X, y, best)
    w = ridge_signed(X, y, best, FEATURE_NAMES)  # shipped starting weights
    noise = float(np.std(y - X @ w))
    W = bootstrap_weights(pt, FEATURE_NAMES, best)
    lo, hi = np.percentile(W, 5, 0), np.percentile(W, 95, 0)
    lines.append(f"\nWeights in fatigue points per unit (noise sd = {noise:.2f}). 'free' = unconstrained ridge with 90% "
                 "bootstrap CI over people; 'start' = shipped starting weight (literature sign enforced):")
    for n, wf, a, b, ws in zip(FEATURE_NAMES, w_free, lo, hi, w):
        sign_ok = np.sign(wf) == EXPECTED_SIGN[n]
        note = ("supported" if (a > 0 or b < 0) and sign_ok else
                "opposite to literature -> start at 0" if (a > 0 or b < 0) else
                "CI crosses 0 -> weak evidence" + ("" if sign_ok else ", start at 0"))
        lines.append(f"  {n:14s} free {wf:+.3f} [{a:+.3f}, {b:+.3f}]   start {ws:+.3f}   {note}")

    pers = personalisation_eval(pt, FEATURE_NAMES, best)
    lines.append("\nPersonalisation (update day by day, predict future days only; RMSE from day 4 on):")
    for s_, r in pers.items():
        lines.append(f"  prior spread x{s_:<4} RMSE {r:.3f}" + ("   <- population weights, never updated" if s_ == 0 else ""))

    # Prior sd for a new patient. Weights with ETH support: the between-person spread estimated from the bootstrap
    # (sd of the mean x sqrt(n people)) x 0.5. Weights that start at 0: LEARNABLE_PRIOR_SD (a stated design choice).
    spread = W.std(axis=0) * np.sqrt(pt.user.nunique()) * 0.5
    prior_sd = np.where(np.abs(w) > 1e-9, np.maximum(spread, 0.05), [LEARNABLE_PRIOR_SD[n] for n in FEATURE_NAMES])
    weights_json = {
        "source": "ETH Zurich MS dataset, Zenodo 10497826 (CC BY 4.0); Gashi et al. 2024; Moebus et al. 2024",
        "population": f"{pt.user.nunique()} people with MS, {len(pt)} day pairs",
        "target": "tomorrow's mean fatigue VAS (1-10) minus the person's usual (mean) fatigue",
        "bad_day": f"fatigue >= usual + {BAD_DAY_DELTA} or >= {BAD_DAY_ABSOLUTE}",
        "heat_threshold_c": HEAT_THRESHOLD_C, "cold_threshold_c": COLD_THRESHOLD_C,
        "population_usual_fatigue": float(pt.groupby("user")["usual"].mean().mean()),  # start value for new users
        "ridge_lambda": best, "noise_sd": noise,
        "weights": dict(zip(FEATURE_NAMES, map(float, w))),
        "weights_unconstrained": dict(zip(FEATURE_NAMES, map(float, w_free))),
        "weights_unconstrained_ci90": {n: [float(a), float(b)] for n, a, b in zip(FEATURE_NAMES, lo, hi)},
        "prior_sd": dict(zip(FEATURE_NAMES, map(float, prior_sd))),
        "weather_note": "Weather joined for Zurich (47.37N, 8.55E, Open-Meteo); participants' homes are unknown.",
    }
    for path in (OUT_W, OUT_W_APP):  # Python reference + the copy the Expo app bundles
        with open(path, "w") as fh:
            json.dump(weights_json, fh, indent=2)

    txt = "\n".join(lines)
    open(OUT_R, "w", encoding="utf-8").write(txt + "\n")
    print(txt)


if __name__ == "__main__":
    main()
