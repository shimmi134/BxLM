"""Transparent, personalisable next-day fatigue model ("Demà, millor").

The model is a weighted sum, as the team proposed, written as a Bayesian linear regression:

    predicted fatigue tomorrow  =  your usual fatigue  +  sum_j  weight_j * feature_j

* Every term of the sum is shown to the user, in fatigue points (1-10 VAS scale): that *is* the explanation.
* Personal features are measured against the person's own baseline (z-scores), so "sleep -1.5" means
  "1.5 standard deviations less sleep than usual for you". Weather features are in degrees Celsius.
* The weights start at the population values learnt from the ETH Zurich MS dataset (the prior) and move
  towards the person's own pattern with every new day of data (conjugate Normal update, closed form).
  With few days the prior dominates; with many days the person's data dominates.
* Risk of a high-fatigue day = P(tomorrow's fatigue >= usual + BAD_DAY_DELTA), from the predictive
  Normal distribution (mean = the weighted sum, variance = noise + weight uncertainty).

This is a self-management aid. It does not diagnose relapses: new symptoms, symptoms lasting > 24 h or fever
must trigger a referral to the clinical team instead of a risk score (see `red_flag_check`).
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field

import numpy as np

# Definition of a "high-fatigue day" (possible pseudo-relapse day): see docs/07-risk-model.md for the rationale.
BAD_DAY_DELTA = 1.5      # fatigue points above the person's usual level (VAS 1-10)
BAD_DAY_ABSOLUTE = 7.0   # ... or this absolute level, whichever is lower

# Comfort thresholds for the heat/cold hinge features (population defaults, editable per person).
HEAT_THRESHOLD_C = 25.0  # Tmax >= 25 C is the meteorological "summer day" convention
COLD_THRESHOLD_C = 5.0   # Tmin below 5 C

FEATURES = [
    # name,              source,   unit shown to the user
    ("fatigue_today",    "app",     "points above your usual fatigue today"),
    ("sleep",            "watch",   "SD of sleep vs your usual (last night)"),
    ("activity",         "watch",   "SD of steps vs your usual (today)"),
    ("stress",           "watch",   "SD of daytime stress (low HRV) vs your usual"),
    ("temp_change",      "weather", "C change in max temperature, today -> tomorrow"),
    ("heat",             "weather", "C of tomorrow's max above the heat threshold"),
    ("cold",             "weather", "C of tomorrow's min below the cold threshold"),
]
FEATURE_NAMES = [f[0] for f in FEATURES]

# Direction each weight is *expected* to have from the clinical literature (docs/03-domain-background.md).
# Starting (population) weights are only accepted in this direction: if the ETH data points the other way or
# shows nothing, the weight starts at 0 and is learnt from the person's own data instead.
EXPECTED_SIGN = {
    "fatigue_today": +1,  # fatigue persists from day to day (EMA studies: day-to-day variability + persistence)
    "sleep":         -1,  # less sleep -> more fatigue (elevateMS: late bedtime is a top self-reported trigger)
    "activity":      +1,  # exertion -> more fatigue (Powell et al. 2017)
    "stress":        +1,  # stress -> more fatigue (elevateMS: second most reported trigger)
    "temp_change":   +1,  # temperature variability (Chacko et al. 2021); measured on Tmax like the app
    "heat":          +1,  # Uhthoff phenomenon, 60-80% of people with MS (StatPearls)
    "cold":          +1,  # cold intolerance is also reported (Christogianni et al.)
}
# Prior sd for weights that start at 0 ("not known yet, learn it from this person"). A design choice, not a
# statistic: at 1 sd, 5 C of heat above the threshold would shift fatigue by 1 point.
LEARNABLE_PRIOR_SD = {"temp_change": 0.15, "heat": 0.20, "cold": 0.10, "activity": 0.20,
                      "sleep": 0.20, "stress": 0.20, "fatigue_today": 0.20}

# Human-readable reasons (Spanish UI strings: the app's audience). {v} = formatted feature value.
REASONS_ES = {
    "fatigue_today": ("hoy ya estás más cansado/a de lo habitual", "hoy estás menos cansado/a de lo habitual"),
    "sleep":         ("has dormido más de lo habitual", "has dormido menos de lo habitual"),
    "activity":      ("hoy te has movido más de lo habitual", "hoy te has movido menos de lo habitual"),
    "stress":        ("tu reloj marca más estrés de lo habitual", "tu reloj marca menos estrés de lo habitual"),
    "temp_change":   ("cambio brusco de temperatura ({v:.0f} °C)", "temperatura estable"),
    "heat":          ("calor: máxima {v:.0f} °C por encima de tu umbral", ""),
    "cold":          ("frío: mínima {v:.0f} °C por debajo de tu umbral", ""),
}


LABELS_ES = {"fatigue_today": "fatiga de hoy", "sleep": "sueño", "activity": "actividad", "stress": "estrés",
             "temp_change": "cambio de temperatura", "heat": "calor", "cold": "frío"}


def make_features(*, fatigue_today_dev=None, sleep_z=None, steps_z=None, day_rmssd_z=None,
                  tmax_today=None, tmax_tomorrow=None, tmin_tomorrow=None,
                  heat_threshold=HEAT_THRESHOLD_C, cold_threshold=COLD_THRESHOLD_C) -> np.ndarray:
    """Turn raw daily inputs into the model's feature vector. Missing values -> 0 = "as usual for you"."""
    def z(v):
        return 0.0 if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)
    temp_change = 0.0 if tmax_today is None or tmax_tomorrow is None else abs(tmax_tomorrow - tmax_today)
    heat = 0.0 if tmax_tomorrow is None else max(0.0, tmax_tomorrow - heat_threshold)
    cold = 0.0 if tmin_tomorrow is None else max(0.0, cold_threshold - tmin_tomorrow)
    return np.array([z(fatigue_today_dev), z(sleep_z), z(steps_z), -z(day_rmssd_z),
                     temp_change, heat, cold])


@dataclass
class PersonalModel:
    """Bayesian linear regression with a Normal prior on the weights (no intercept: target is centred on the
    person's usual fatigue). mean/cov describe the current belief about this person's weights."""
    mean: np.ndarray
    cov: np.ndarray
    noise_sd: float
    prior_mean: np.ndarray
    n_days: int = 0
    names: list = field(default_factory=lambda: list(FEATURE_NAMES))

    # ---- construction -------------------------------------------------------------------------------------
    @classmethod
    def from_population(cls, path: str, personal_sd_scale: float | None = None) -> "PersonalModel":
        """Start a new patient from the population weights. The prior sd says how far one person's weights may
        plausibly differ from the population's (between-person spread), chosen by cross-validation."""
        p = json.load(open(path))
        mean = np.array([p["weights"][n] for n in FEATURE_NAMES])
        sd = np.array([p["prior_sd"][n] for n in FEATURE_NAMES])
        if personal_sd_scale is not None:
            sd = sd * personal_sd_scale
        return cls(mean=mean.copy(), cov=np.diag(sd ** 2), noise_sd=p["noise_sd"], prior_mean=mean.copy())

    # ---- learning -----------------------------------------------------------------------------------------
    def update(self, x: np.ndarray, fatigue_delta_tomorrow: float) -> None:
        """Add one observed day (features x on day D, observed fatigue on D+1 minus usual). Closed-form."""
        x = np.asarray(x, float).reshape(-1, 1)
        s2 = self.noise_sd ** 2
        prec = np.linalg.inv(self.cov)
        new_prec = prec + (x @ x.T) / s2
        new_cov = np.linalg.inv(new_prec)
        self.mean = new_cov @ (prec @ self.mean + x[:, 0] * fatigue_delta_tomorrow / s2)
        self.cov = new_cov
        self.n_days += 1

    def update_many(self, X: np.ndarray, y: np.ndarray) -> None:
        for xi, yi in zip(X, y):
            if not np.isnan(yi):
                self.update(xi, yi)

    # ---- prediction + explanation -------------------------------------------------------------------------
    def predict(self, x: np.ndarray, usual_fatigue: float) -> dict:
        x = np.asarray(x, float)
        contrib = self.mean * x
        mu = float(contrib.sum())
        var = self.noise_sd ** 2 + float(x @ self.cov @ x)
        threshold = min(BAD_DAY_DELTA, BAD_DAY_ABSOLUTE - usual_fatigue)
        z = (threshold - mu) / math.sqrt(var)
        risk = 0.5 * math.erfc(z / math.sqrt(2))  # P(delta >= threshold)
        return {
            "usual_fatigue": usual_fatigue,
            "predicted_fatigue": float(np.clip(usual_fatigue + mu, 1, 10)),
            "predicted_sd": math.sqrt(var),
            "risk": risk,
            "level": "alto" if risk >= 0.40 else ("medio" if risk >= 0.20 else "bajo"),
            "contributions": {n: float(c) for n, c in zip(self.names, contrib)},
            "values": {n: float(v) for n, v in zip(self.names, x)},
            "days_learnt": self.n_days,
        }

    def explain(self, pred: dict, top: int = 3) -> str:
        """Plain-language explanation, in the style of the brief: 'MAÑANA · Riesgo alto · Motivos: ...'."""
        items = sorted(pred["contributions"].items(), key=lambda kv: -kv[1])
        reasons = []
        for name, c in items[:top]:
            if c < 0.10:  # ignore contributions under 0.1 fatigue points
                continue
            v = pred["values"][name]
            up, down = REASONS_ES[name]
            text = (up if v > 0 else down) or up
            reasons.append(f"{text.format(v=abs(v))} (+{c:.1f})")
        lines = [f"MAÑANA · Riesgo {pred['level']} ({pred['risk']:.0%}) de día de fatiga alta",
                 f"Fatiga prevista {pred['predicted_fatigue']:.1f}/10 (tu nivel habitual: {pred['usual_fatigue']:.1f})"]
        lines.append("Motivos: " + ("; ".join(reasons) if reasons else "ningún factor destaca hoy"))
        protective = [f"{LABELS_ES[n]} ({c:+.1f})" for n, c in items[::-1] if c <= -0.10][:2]
        if protective:
            lines.append("A tu favor: " + ", ".join(protective))
        # Where does the uncertainty come from? (unknown personal weights x today's unusual values)
        x = np.array([pred["values"][n] for n in self.names])
        per_feature_var = x ** 2 * np.diag(self.cov)
        if per_feature_var.max() > self.noise_sd ** 2:
            n = self.names[int(per_feature_var.argmax())]
            lines.append(f"Incertidumbre alta: todavía no sabemos bien cómo te afecta el factor «{LABELS_ES[n]}»; "
                         "cada día que registres afina la previsión")
        lines.append(f"Modelo personalizado con {pred['days_learnt']} días tuyos"
                     + (" (todavía aprendiendo: usa sobre todo el patrón poblacional)" if pred["days_learnt"] < 14 else ""))
        return "\n".join(lines)

    def weight_table(self) -> list[dict]:
        """'Your triggers': each weight now vs the population prior, with a 90% interval."""
        sd = np.sqrt(np.diag(self.cov))
        return [{"feature": n, "weight": float(m), "low90": float(m - 1.645 * s), "high90": float(m + 1.645 * s),
                 "population": float(p)} for n, m, s, p in zip(self.names, self.mean, sd, self.prior_mean)]


def red_flag_check(new_symptom: bool = False, symptoms_over_24h: bool = False, fever: bool = False) -> str | None:
    """Scope rule of the challenge: these are NOT predicted; they are referred to the clinical team."""
    if new_symptom or symptoms_over_24h or fever:
        return ("⚠️ Síntomas nuevos, de más de 24 h o fiebre: esto no es un pseudobrote previsible. "
                "Contacta con tu equipo clínico (unidad de EM).")
    return None
