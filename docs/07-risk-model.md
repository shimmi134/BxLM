# Next-day fatigue risk model (R2 + R3): design, starting weights and results

Status 2026-12-12: Python trains it in [`model/`](../model). **It runs inside the Expo app** through [`mobile/src/lib/risk-model.ts`](../mobile/src/lib/risk-model.ts) (maths) and [`mobile/src/lib/forecast.ts`](../mobile/src/lib/forecast.ts) (screens).
Proposed by Marc (with Claude). See [`decisions.md`](decisions.md).

## 1. What we predict, and what counts as a "bad day"

The team first spoke of predicting *brotes* (relapses). **The challenge rules them out:** real relapses (> 24 h, new lesion)
are referred to the clinical team, never predicted (brief, slide 4). What we predict is a **high-fatigue day (possible pseudo-relapse day)**:

> **High-fatigue day** = the day's mean fatigue (VAS 1–10) is **≥ the person's usual level + 1.5 points**, or **≥ 7/10**, whichever comes first.

Why this definition:
- **Personal.** Some people live at 2/10 and others at 6/10, so a fixed cut-off like "≥ 6" would flag the same people every day. In the ETH data, "≥ 6" covers 18.8%
  of MS days but only 33 of 60 people. The relative rule produces events in 43 people.
- **Not too rare, not too common:** 12.1% of MS days in the ETH data (about one day in eight).
- The **absolute ≥ 7** stops someone with high usual fatigue from never getting an alert.
- **"Usual level"** is the person's mean fatigue. In training it is the leave-one-out mean of their days; in the app it is the mean of the last 90 rated days
  **minus what the weather is already known to have added on each of them** (the person's current heat, cold and temperature-change weights),
  including what earlier days' weather left through fatigue persistence, starting from the population mean. Without that correction a hot
  fortnight raised "usual" and hid the heat effect (§5d, §5g).
- ⚠️ The 1.5-point margin is a team design choice, not a validated clinical threshold (we found no MCID for a daily fatigue VAS). It is a single constant
  (`BAD_DAY_DELTA` in `risk_model.py`) and worth asking the mentors about.
- **Red flags** (new symptoms, symptoms lasting > 24 h, or fever) skip the model and show a "contact your MS team" message (`red_flag_check`).
  **In the app** the daily check-in asks it as one yes/no ("new symptoms, or worse and lasting more than 24 h?"). A "yes" day gets no forecast
  and is **left out of learning** (both pairs that touch it), of the usual fatigue and of the sleep/stress/activity baselines (`relapse` in
  `risk-model.ts`): a relapse is not predictable, so it must not teach the model what a pseudo-relapse looks like. It is never counted as a
  high-fatigue day. The **30 days after the last "yes"** are left out the same way (`RELAPSE_RECOVERY_DAYS`, `markRelapseRecovery`): in the
  McDonald criteria (2010 revision, Polman et al., *Ann Neurol* 2011) and in trial relapse definitions, symptoms starting within 30 days of a
  relapse's onset belong to the same relapse. ⚠️ Counting from the last "yes" instead of the onset, to cover recovery, is our choice.
  Recovery **ends earlier** when fatigue is back near its pre-relapse level: from the first of 3 logged days in a row at or below the plain
  mean fatigue of the (up to 90) logged days before the relapse began + 0.5 points, the days count again (`RECOVERY_NORMAL_RUN`,
  `RECOVERY_NORMAL_MARGIN`; ⚠️ team choice: one good day is not enough, 0.5 is Demà's "com sempre" band). With fewer than 5 days before the
  relapse, recovery lasts the whole 30 days. Demà shows until when the app is not learning. The smoke test checks that the learnt weights equal those of a history without those days. The Python reference has no such flag; the parity fixtures have none, so they still match.
- **Pseudo-relapse risk shown on Demà:** the probability of a high-fatigue day, in words: baix (< 20%), moderat (20–50%), alt (≥ 50%, i.e. the
  expected fatigue reaches the high-fatigue rule). ⚠️ The 20% / 50% cut-offs are a team design choice.

## 2. The model: the team's weighted sum, made Bayesian

The team's idea ("one weight per variable, then add them up") is kept exactly. It becomes a **Bayesian linear regression**:

```
predicted fatigue tomorrow = usual fatigue + Σ weight_j × feature_j
risk = P(tomorrow ≥ usual + 1.5 or ≥ 7)      ← Normal predictive distribution
```

What this adds to a plain weighted sum:
1. **Units people understand.** Each term is in *fatigue points*, so the explanation is the sum itself: "heat +2.1, temperature swing +0.9, short sleep +0.4".
2. **Personal baselines.** Watch features are z-scores against the person's own history ("1.6 SD less sleep than usual for you"), as Moebus et al. 2024
   did with per-participant normalisation. Weather features are in °C.
3. **Weights that learn.** The population weights are the prior. Each new day updates the person's weights in closed form (conjugate Normal):
   with few days the population dominates, and with many days the person's own data does. The app can show **"your triggers"**: each weight with a
   90% interval next to the population value.
4. **Honest uncertainty.** The predictive variance includes uncertainty about the weights, so a new user on an unusually hot day gets a wider forecast and
   an explicit note: "we don't yet know how heat affects you".
5. **Missing data is transparent.** If the watch wasn't worn, the feature is 0, meaning "as usual for you", and contributes nothing.

We **also tested logistic regression** on the yes/no label. Discrimination was the same (AUROC 0.596 vs 0.595), but the linear version explains itself in fatigue points
and its updates are exact and cheap, which matters on a phone.

## 3. Variables (all known on the evening before)

| Feature | Source | Definition |
|---|---|---|
| `fatigue_today` | App (one tap, ~2 s) | Today's fatigue minus usual. The model can run without it |
| `sleep` | Watch or form | Last night's sleep hours, z vs personal history |
| `activity` | Watch or form | Today's steps (log), or a 1–5 activity answer, as a z-score vs personal history |
| `stress` | Watch or form | Daytime HRV (RMSSD, log, sign flipped: low HRV = stress), or a 1–5 stress answer, as a z-score vs personal history |
| `temp_change` | Weather API | \|Tmax tomorrow − Tmax today\| in °C, the app's definition of a sudden change (variability: Chacko et al. 2021) |
| `heat` | Weather API | max(0, Tmax tomorrow − 25 °C) (Uhthoff). The threshold is editable per person |
| `cold` | Weather API | max(0, 5 °C − Tmin tomorrow) (cold intolerance: Christogianni et al.). The threshold is editable |

**Watch or form.** Every input can come from a smartwatch (HealthKit / Health Connect) **or** from a quick form, because each is turned into a
z-score against the person's own past answers. **Night heart rate (`resting_hr`) was removed on 2026-12-12**: a form can't capture it, and it started at 0
anyway. ⚠️ The stress weight was learnt from HRV. Applying it to a 1–5 form answer assumes one personal SD has the same effect, which is untested.
The one-tap fatigue rating is optional for predicting but needed for learning: no watch measures perceived fatigue (Moebus et al. 2024 found MS state fatigue hard to model).

**Other ETH variables tested and not added** (one at a time, held-out people): night HRV, humidity, 24 h pressure change, daylight hours,
temperature vs the 7-day mean. None improved RMSE by ≥ 0.002. Daylight gave AUROC +0.024 but no RMSE gain, so it was left out as likely noise.
**Sleep of the coming night** (a *morning* refresh of the forecast) was the best extra: RMSE −0.006, AUROC +0.012. Good candidate for a v2 "morning update".
Skin temperature (`rawBoard.objectTemp`) was not tested: it sits in the 0.9 GB part of the zip.

## 4. Starting weights from the ETH Zurich dataset

Data: Zenodo 10497826 (CC BY 4.0). 58 people with MS who had at least 5 rated days, giving 733 consecutive day pairs. Weather: Open-Meteo daily history for **Zurich**
(the participants' homes are unknown ⚠️). Ridge strength was chosen by cross-validation grouped by person (λ = 300).

| Feature | Unconstrained weight [90% CI over people] | **Starting weight** | Reading |
|---|---|---|---|
| fatigue_today | +0.132 [+0.091, +0.173] | **+0.133** | Clear persistence |
| sleep | −0.026 [−0.073, +0.025] | **−0.024** | Right direction, weak |
| activity | −0.004 [−0.050, +0.044] | **0** | Nothing |
| stress | +0.032 [−0.020, +0.083] | **+0.033** | Right direction, weak |
| temp_change | −0.032 [−0.049, −0.014] | **0** | Opposite to the literature → learnt per person |
| heat | −0.051 [−0.110, +0.012] | **0** | Nothing / opposite → learnt per person |
| cold | +0.004 [−0.006, +0.015] | **0** | Nothing |

**Rule for starting weights:** a weight is accepted only in the direction the clinical literature predicts (`EXPECTED_SIGN`, with its sources in
`risk_model.py`). This is a sign-constrained ridge (NNLS). If the ETH data shows nothing or the opposite, the weight **starts at 0** and has a wider prior
(`LEARNABLE_PRIOR_SD`, a stated design choice), so it is learnt from the person's own days. Why: the ETH weather signal is unreliable for this purpose. Each person
contributes only about 2 weeks, the location is assumed, and season is confounded with participant. We don't want to tell a patient "heat protects you"
on that evidence. Out of sample, the constrained model scores the same as the free one (RMSE 1.024 vs 1.024, AUROC 0.601 vs 0.578).

## 5. How well does it work? (be honest in the pitch)

Held-out people, 10-fold, MS patients only ([`model/report_population.txt`](../model/report_population.txt)):

| Model | RMSE (fatigue points) | AUROC (high-fatigue day) |
|---|---|---|
| "As usual" (no model) | 1.038 | 0.50 |
| Fatigue today only | 1.022 | 0.61 |
| Weather only | 1.036 | 0.46 |
| Watch only (sleep, steps, HRV) | 1.040 | 0.51 |
| Watch + weather | 1.038 | 0.48 |
| **Full, shipped (sign-constrained)** | **1.024** | **0.60** |

- **Next-day fatigue is hard to predict from population data.** Today's and tomorrow's deviations correlate at only r = 0.19 in the ETH data, which matches Moebus et al.
  ("state fatigue harder to model in MS"). A population model gives modest discrimination (AUROC ~0.6).
- **Personalising** didn't improve error *within the ETH data* (RMSE 0.988 without updating, 0.997 with). Two weeks of noisy ratings per person are too few.
  The mechanism pays off over months. The demo ([`model/demo_personalisation.py`](../model/demo_personalisation.py)) shows it on a **simulated** heat-sensitive patient
  with real Barcelona 2025 weather: the heat weight stays near 0 through the spring (few hot days), reaches +0.28 by day 90 and +0.24 by day 150 (true value +0.25).
- **Pitch framing:** "population knowledge gives the starting point; *your* pattern is learnt from your own days, and the app tells you how sure it is". This matches
  the brief's "learn each patient's individual pattern".

## 5b. Two days ahead: tested and dropped (2026-12-12)
Trained on fatigue at D+2 with the same features, every variant scored around chance (AUROC 0.45–0.51, RMSE equal to "as usual"), and persistence fell to
+0.001 per point. **There is no 2-day forecast in the app.** The code and outputs were removed; re-adding a `horizon` to `make_pairs` reproduces the test.

## 5c. In the Expo app
- **[`mobile/src/lib/risk-model.ts`](../mobile/src/lib/risk-model.ts)**: the model in plain TypeScript (no React Native imports). It holds `createPersonalState`,
  `update` (exact Bayesian update), `predict`, `buildFeatures`, `learnFromHistory` and `weightTable`.
- **[`mobile/src/lib/forecast.ts`](../mobile/src/lib/forecast.ts)**: `getForecast()` for the Demà screen and `getTriggersReport()` for Historial (`desencadenants.tsx`) and the PDF. They return
  the same types the prototype's placeholders returned (`mobile/src/data/factors.ts`). All explanation text is in Catalan.
- **Learning without extra state:** the personal model is rebuilt from the stored check-ins and the daily temperatures each time
  (`learnFromHistory`: every pair of consecutive check-ins is one learning day). The Demà screen saves today's and tomorrow's max/min temperature
  (`weatherLog` in `store.tsx`) so the model can learn from them the next day.
- **Inputs from the check-in sliders (0–10):** sleep *quality*, stress and activity, each as a z-score against the person's own last 90 days (the same window as the usual fatigue, §5e). ⚠️ The ETH weights
  for sleep and stress were learnt from sleep *hours* and HRV. Applying them to slider answers assumes one personal SD has the same effect. Both start near 0 anyway.
- **Inputs from the watch (Android, Health Connect, 2026-12-12):** the watch **suggests the sleep and activity answers** of the check-in
  (our sleep score ÷ 10; exertion in moderate-equivalent minutes on a log scale), and the model learns from the saved 0–10 answers, so it
  still sees one scale. **Stress is always the check-in answer**: the app stopped reading HRV from Health Connect on 2026-12-12
  (`docs/decisions.md`), so no watch value reaches the model directly. `risk-model.ts` is unchanged; the watch code is in
  `src/lib/health/`. ⚠️ Activity was "steps" in
  the ETH training data; the app's activity answer is now hard exertion only (vigorous + 3 × very hard minutes; walking counts 0),
  which assumes the same "one personal SD" effect. The population activity weight starts at 0 anyway. Check: `mobile/scripts/health-smoke.ts`.
- **Population weights in the app:** `mobile/src/data/weights-population.json`, written by `model/train_population.py` together with `model/weights_population.json`.
- **Demo mode:** with fewer than 14 learning days, Historial offers a **simulated patient** (`mobile/src/data/demo-patient.ts`). It has 120 invented days, is heat-
  and sleep-sensitive by construction, and has invented temperatures. Screens show "Dades d'exemple" while it is on, and the person's own entries are kept and win.
- **Check it matches Python:** `python model/ts/make_parity_fixture.py`, then `npx tsx model/ts/parityCheck.ts` from the repo root.

## 5d. Checks of the app model on simulated patients (2026-12-12)
Simulated patients with a **known** pattern (persistence 0.3, sleep, stress, and for one of them heat +0.25/°C and temperature change +0.1/°C), seasonal
temperatures, 8% of days unlogged, noise SD 0.8. The model was learnt with `learnFromHistory`, and for the walk-forward test each day was predicted
using only the days before it. ⚠️ These are simulations: they show that the code learns and is calibrated, not that real patients behave like this.

| Check | Rolling 28-day usual (first version) | Weather-adjusted 90-day usual (current) |
|---|---|---|
| Heat weight learnt after 1 / 2 years (true +0.25) | +0.09 / +0.08 | **+0.23 / +0.20** |
| Temp-change weight after 1 year (true +0.10) | +0.03 | +0.08 |
| Non-heat-sensitive patient: heat weight after 2 years (true 0) | −0.01 | 0.00 |
| Walk-forward, heat-sensitive, 1 year: AUROC / RMSE (as usual: 1.27–1.31) | 0.83 / 1.01 | 0.84 / 0.94 |
| Mean predicted risk vs real high-fatigue rate (hot days) | n/a | 0.44 vs 0.45 |

Sleep, stress and persistence are recovered in both versions. Rebuilding the model from one year of check-ins takes about 40 ms in Node. The covariance stays
symmetric and positive after 4 years of data, and extreme inputs (fatigue 10, 45 °C) give finite results.

## 5e. Window for sleep, stress and activity: 28 vs 90 days (2026-12-12)
The check-in inputs are z-scores against the person's own recent days. 28 and 90 days were compared on simulated 2-year patients (12 per
scenario; persistence 0.3, heat +0.25/°C, sleep −0.5 and stress +0.3 per personal SD, noise SD 0.8, 8% of days unlogged, seasonal
temperatures), walk-forward from day 60, everything else as in the app. ⚠️ Simulations, not real patients.

| Scenario | RMSE 28 d | RMSE 90 d | Sleep weight 28 d / 90 d (true −0.5) |
|---|---|---|---|
| Stable sleep | 0.887 | **0.881** (lower in 12/12) | −0.42 / **−0.44** |
| Worse sleep every summer (real effect) | 0.931 | **0.917** (12/12) | −0.43 / **−0.46** |
| From year 2 the person rates sleep 2 points higher (no real change) | 0.919 | 0.919 (5/12) | −0.40 / **−0.41** |

A longer window gives a steadier mean and SD and does not "normalise" a bad stretch. The case where a short window should help (the person
changes how they use the slider) ended in a tie. So the app now uses **90 days for both** the usual fatigue and the check-in z-scores.

## 5f. Can any data give non-zero starting weights for the weather? (checked 2026-12-12)

**ETH Zurich data, re-checked independently** (fatigue files only, read from the Zenodo zip by range request; Open-Meteo Zurich weather; same
pair construction as `train_population.py`; 90% CI = bootstrap over people; RMSE on held-out people):
- 61 people with MS, 14 days each, Nov 2019 – Sep 2021. Only **19 people ever had a day ≥ 25 °C** (10.8% of person-days); the median person's Tmax
  varied by 3.2 °C (SD) during their two weeks. So within-person heat contrast is tiny, and between-person contrast is confounded with season.
- App features: fatigue_today **+0.186** [+0.128, +0.241]; temp_change **−0.033** [−0.053, −0.012] (opposite to the literature); heat −0.100
  [−0.253, +0.033]; cold +0.006 [−0.004, +0.016]. RMSE 1.021 vs 1.023 for fatigue-only, 1.041 for "as usual".
- **Continuous Tmax** instead of the 25 °C threshold: −0.017 per 5 °C [−0.038, +0.005]. **Humidity** (per 10 points): +0.005 [−0.048, +0.056],
  no RMSE gain. **Apparent temperature max** (heat + humidity): −0.014 per 5 °C [−0.030, +0.001]. Pressure change and daylight came out non-zero
  in-sample but gave no held-out gain in Marc's run (§3), consistent with season confounding.
- **Conclusion:** the ETH data cannot give a positive heat, cold, change or humidity weight with any confidence; this confirms §4. The only robust
  signal is persistence (yesterday's fatigue).

**Other data looked for:**
- **elevateMS** (Sage, 495 people with MS, weather logged at each test): its daily check-in rates health, mobility and pain on a 5-point scale;
  fatigue is only a symptom checklist item, not a daily rating. The paper reports weather effects on *functional tests* (e.g. temperature on
  finger tapping, β = −0.14, p < .001) and only a "moderate" link with check-ins. Data are under controlled access (qualified researchers). Not
  usable for fatigue weights, nor obtainable within the hackathon.
- **Floodlight Open**: no fatigue rating and no location (GPS excluded). **BarKA-MS**: dates shifted, fatigue 3 times only (§1 of `02-datasets.md`).
- **Literature**: a 1-year smartphone study (n = 22) found no association between MFIS and temperature (p = .18; PubMed 26516627); a clinic cohort
  (258 people, Greifswald) found higher FSMC in summer and a correlation with monthly mean temperature (PMC9247309). Both are monthly or
  questionnaire-level, so they give a **direction, not a daily per-°C magnitude** we could use as a prior without inventing it.
- **Best remaining option:** the **organisers' synthetic dataset** ("calibrated with the literature and one patient's experience"). Trained with
  `train_population.py`, it would give non-zero weights by construction; say in the pitch that they then reflect the generator's assumptions.

## 5g. Are the factors counted twice? (checked 2026-12-12)

Expected = usual + Σ weight × input. **Sleep, stress and activity** enter as z-scores against the person's own 90 days, so they average 0 and
"usual" already holds the person's normal sleep: no overlap. **Weather** inputs don't average 0 (a summer is always hot), so "usual" removes each
day's known weather effect (§1).

One indirect double count remained: today's fatigue is also an input (× persistence), and on a hot day it already holds part of the heat effect.
The model then carries that into tomorrow, so in the past days the weather left more than its same-day effect. "Usual" removed only the same-day
part, so the rest stayed in "usual" and was added again through the weather inputs. The fix removes the carried part too:
effect(d) = direct(d) + persistence × effect(d − 1), followed back 14 days, with persistence clipped to [0, 0.95] (`weatherEffect` in
`risk-model.ts`).

Walk-forward on 10 simulated two-year patients (true: heat +0.25/°C above 25 °C, change +0.1/°C, persistence 0.3, sleep −0.5 per SD; 120-day
burn-in; mean actual − forecast, negative = over-forecast):

| Usual fatigue | Bias, all days | Bias, not hot | Heat weight learnt | Change weight learnt |
|---|---|---|---|---|
| Plain 90-day mean | −0.25 | −0.28 | 0.13 | −0.01 |
| Minus same-day weather (before) | −0.13 | −0.16 | 0.20 | 0.04 |
| **Minus same-day and carried-over weather (now)** | **+0.02** | **−0.01** | **0.24** | **0.09** |

The alternative of comparing today's fatigue with "usual + today's weather" fixed it on its own too (+0.02) but over-corrects once combined with
the new usual, so it was not added. ⚠️ Simulated patients follow the model's own assumptions; real data can't check this.

## 6. How to run it

```bash
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt     # Windows; use .venv/bin on macOS/Linux
# 1. ETH data: download Dataset.zip from https://zenodo.org/records/10497826 (2.95 GB), or extract only the small files
#    (fatigueVAS, hrv_segments, everion_walks, Patient_health_info.xlsx, ~50 MB) into data/raw/eth/Dataset/<user>/...
# 2. Weather (Zurich, for training):
curl -o data/external/openmeteo_zurich_2019_2021.json "https://archive-api.open-meteo.com/v1/archive?latitude=47.37&longitude=8.55&start_date=2019-09-01&end_date=2021-09-15&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,apparent_temperature_max,relative_humidity_2m_mean,pressure_msl_mean,daylight_duration&timezone=Europe%2FZurich"
#    Weather (Barcelona, for the demo):
curl -o data/external/openmeteo_barcelona_2025.json "https://archive-api.open-meteo.com/v1/archive?latitude=41.39&longitude=2.17&start_date=2025-04-01&end_date=2025-08-31&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean&timezone=Europe%2FMadrid"
python model/build_eth_daily.py        # -> data/processed/eth_daily.csv (git-ignored)
python model/train_population.py       # -> model/weights_population.json + mobile/src/data/weights-population.json + report
python model/demo_personalisation.py   # set PYTHONIOENCODING=utf-8 on Windows
```

## 7. ETH dataset notes (useful for whoever touches it next)
- `hrv_segments.csv` already contains **sleep**: `wake_up` / `sleep` timestamps and `hours_slept` (the length of the night ending at `wake_up`), a
  `status` of sleep/wake/unknown, and `steps`. You don't need the 1 Hz `algo1` files to get sleep.
- Daily steps come from `everion_walks.csv` (sum of `steps`). A day with fewer than 12 good HRV segments is treated as "watch not worn".
- Fatigue: 4,857 ratings, 95 people (60 MS, 34 controls, 1 unknown), about 13 days each and about 4 ratings a day, from 2019-09 to 2021-09.
- `stress.csv` / `tiredness.csv` (self-reports) exist for only 14 / 11 people, so they're not used.
- `Patient_health_info.xlsx` sheets: Demographics (group, MS type, EDSS, age), EDSS (functional systems), PROMED scores (FSMC fatigue, NHPT, grip), medication (with an `influences_hrv` flag).

## Sources
- ETH data: Zenodo 10497826 · Moebus et al., *iScience* 2024;27(2):108965 · Gashi et al., *npj Digit Med* 2024. See [`02-datasets.md`](02-datasets.md) §1.3.
- Signs: see `EXPECTED_SIGN` in [`model/risk_model.py`](../model/risk_model.py) and [`03-domain-background.md`](03-domain-background.md).
- Weather: Open-Meteo (CC BY 4.0), "Weather data by Open-Meteo.com".
