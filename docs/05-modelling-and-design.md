# Modelling, explainability, privacy and regulation: design notes

These are **options to discuss**, not decisions. The team decides; record decisions in `docs/decisions.md` once made.

## 1. Framing the prediction (R3)
- **Unit:** one person-day. **Question:** "What is the risk that *tomorrow* is a bad day (high fatigue or pseudo-relapse) for *this* person?"
- **Target options** (depend on the synthetic dataset; see `06-open-questions.md`):
  - fatigue score 0–10 (regression), or
  - a binary "bad day" (e.g. fatigue ≥ the person's own 75th percentile, or a self-reported pseudo-relapse), shown as low / medium / high.
- **Features (all known the evening before):**
  - Environment for tomorrow: forecast Tmax/Tmin, apparent temperature, **Δ vs today**, Δ vs the 7-day mean, heatwave flag,
    first-cold flag, humidity, Δ pressure, daylight hours. ⚠️ In training use *observed* weather as a stand-in for the forecast, and say so.
  - Evidence-backed extras: the **within-day SD of hourly temperature** (variability was the strongest correlate of MS visits; Chacko 2021),
    **temperature × humidity** (heat-index proxy; Chacko 2021), a **tropical night** flag (Tmin > 20 °C, a standard AEMET/Meteocat indicator,
    associated with MS activity on the Spanish Mediterranean coast; Romero del Rincón 2024). Chacko tested lags up to 30 days; we can
    afford 1–3-day lags.
  - Real-data precedent for the method: Moebus et al. 2024 normalised each participant's fatigue and signals, then used **interpretable GAMs**,
    which fits our "no black boxes" rule. The open Zenodo dataset (`02-datasets.md` §1.3) lets us test it on real data.
  - Personal (today): sleep last night, activity/exertion, stress, today's fatigue (persistence), day of week.
  - Safety inputs (not features): fever or infection; symptoms that are new or last more than 24 h → **red flag, refer to the clinical team**.
- **Personal pattern** ("learn each patient"):
  - **Cold start:** use a population model (trained on the synthetic cohort).
  - **Personalisation:** a mixed-effects / hierarchical model with **per-person slopes** (e.g. each person's heat sensitivity), or a
    Bayesian update of a population prior as days accumulate. A simple, explainable option is a per-person logistic regression shrunk toward the population.
  - Show "**your** triggers": the person's own coefficients ranked, with uncertainty, and "learning…" until there is enough data.

## 2. Interpretable by design (non-negotiable)
| Option | Pros | Cons |
|---|---|---|
| (Mixed-effects) logistic/linear regression | Coefficients *are* the explanation; personal slopes are natural | Needs hand-made features for non-linearity |
| GAM / **Explainable Boosting Machine** (InterpretML, MIT licence) | Glass-box, non-linear shape per feature, accuracy near boosted trees | Personalisation is less direct; watch for one feature dominating or spurious interactions |
| Small rule list / decision tree | Reads like clinical rules ("if Δ T > 6 °C and sleep < 6 h → high") | Unstable, coarse |
| Black box + SHAP | Accurate | **Post-hoc**, so it conflicts with "no black boxes". Avoid as the main model |

- **The explanation UI** turns the top 2–3 positive contributions into words, as in the proposal: *"Reasons: +8 °C rise, little sleep"*.
- **Honesty:** show uncertainty, never claim causality (ambient temperature is a *proxy* for core temperature), and say when there is too little data.

## 3. Evaluating it fairly
- **Time-based split** within each person (train on the past, test on the future). Never shuffle days, because that leaks.
- **Baselines to beat:** persistence (tomorrow = today), the person's average, and weather-only vs personal-only models (an ablation that shows the value of *crossing* them, R2).
- **Metrics:** per-person AUROC/AUPRC or MAE; **calibration** (does 70% risk mean 70%?); the alert false-alarm rate (alert fatigue matters).
- **Cold-start curve:** how performance improves after 7, 14 and 30 days of data. This tells the "learns your pattern" story.
- Synthetic data warning: a model can just *rediscover the generator's rules*. Say so, and use Floodlight (the extra challenge) as a real-data check where possible.

## 4. Capture UX (R1: "a few seconds")
- One daily tap or voice answer: fatigue 0–10 (sliders or emoji). Optional stress and sleep quality. Everything else **passive**
  (steps, sleep from the watch or phone; weather from location).
- Accessibility: voice and smartwatch for ALS or reduced hand mobility; large targets; Catalan / Spanish / English.
- Adherence is the known failure mode (Floodlight). Use streak-free, guilt-free reminders and value back to the user every day (the forecast).

## 5. Privacy by design (non-negotiable)
- **GDPR Art. 9:** health data is a special category. The legal basis is explicit consent; in Spain also the **LOPDGDD (Ley Orgánica 3/2018)**.
- **Data minimisation:** weather needs only a **coarse location** (municipality or postcode centroid), never continuous GPS.
  Floodlight itself dropped GPS for privacy.
- **Granular consent toggles:** (a) personal use only, (b) share with my clinical team, (c) anonymised research use, (d) aggregated cost statistics. Revocable.
- **Encryption** in transit and at rest; **pseudonymous IDs**; on-device processing where feasible; a clear retention policy; export and delete-my-data.
  *Prototype status (2026-12-13):* encryption at rest and delete-my-data are done in the app (AES-256-GCM, key in Keychain/Keystore;
  "Esborra totes les meves dades"; see `mobile/README.md` § Privacy). Also done: export of all data as JSON (Art. 15/20), a privacy
  notice shown before consent (Art. 13), withdrawal of consent (Art. 7.3) and the accepted text saved with its version (Art. 7.1).
  Still a placeholder: the controller and DPO contact.
- Aggregates for policy: k-anonymity thresholds or noise before publishing.

## 6. Regulatory note (for the pitch Q&A)
- Software that predicts or informs health decisions can be a **medical device** under the EU MDR (**Rule 11** → usually Class IIa or higher).
  An AI system with a medical purpose falls under both the **MDR and the AI Act** (joint guidance MDCG 2025-6 / AIB 2025-1) ⚠️.
- **Hackathon framing:** a self-management and wellbeing tool that **does not diagnose**, keeps the clinician in the loop, and refers red flags.
  Mention that a real deployment would need a regulatory pathway. ⚠️ Not legal advice; sources were law-firm commentary.

## Sources
- InterpretML / EBM: <https://arxiv.org/pdf/1909.09223> · <https://www.github.com/interpretml/interpret/blob/6a52cb49203bd994e88785423e51cb24f0820de0/README.md> · EBM caveats: <https://arxiv.org/pdf/2307.08485>
- MDR / AI Act commentary: <https://dorda.at/en/news/regulatory-boundaries-age-health-ai> · <https://www.ibanet.org/digital-therapeutics-ai-health-apps-regulatory-intellectual-property>
- Floodlight GPS exclusion and adherence: see `02-datasets.md`.
