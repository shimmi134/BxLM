# Decisions log

Add one entry per decision, newest first. Keep it short: what was decided, why, and who agreed.

<!--
## YYYY-MM-DD: <decision title>
- **Decision:**
- **Why:**
- **Alternatives considered:**
- **Agreed by:**
-->

## 2026-12-12: No HRV from the watch; no Health Connect diagnostic
- **Decision:** the app no longer reads heart rate variability (HRV, "VFC") from Health Connect: the permission, the "Variabilitat
  cardíaca" row and every "VFC … ms" text are gone, and stress is always the check-in answer. The "Diagnòstic de Health Connect" test
  screen (and its `EXPO_PUBLIC_HEALTH_DIAGNOSTICS` build flag) is removed. Replaces the HRV part of the entries below.
- **Why:** Guillem asked for it. Fewer health permissions to ask for (data minimisation), and the main watches (Garmin, Samsung) don't
  share HRV with Health Connect anyway (`mobile/README.md`, git history).
- **Agreed by:** Guillem. Rest of the team: pending.

## 2026-12-12: Sleep duration = 70 % of the sleep score; activity answer centred on the good amount
- **Decision:** (1) Sleep score: duration 70 points, time awake after falling asleep 14, awakenings 9, efficiency 7 (still strict:
  full from 90 %, none at ≤ 80 %). (2) Activity answer: 5 = 30 min of hard exertion ("just right": one 30-minute session as in the MS
  exercise guidelines), +2 per doubling, so 10 ("Massa") needs ≥ 3 h and 1 needs ≈ 7.5 min; under ≈ 5 min → 0. The slider's right
  label becomes "Massa". Replaces the weights and the 11-minute anchor of the entry below.
- **Why:** Guillem: the app tries to prevent excessive exercise, so a 5 must mean a good amount, not a poor one; duration must be at
  least 70 % of the sleep score.
- **⚠️ To review:** the 30-minute anchor, the split of the remaining 30 sleep points.
- **Agreed by:** Guillem. Rest of the team: pending.

## 2026-12-12: Sleep score weighted for MS; activity = hard exertion only
- **Decision:** (1) Sleep score weights for MS: duration 35, time awake after falling asleep 30, awakenings > 5 min 20, efficiency 15;
  efficiency is stricter (full points from 90 %, none at ≤ 80 %; NSF's reference is ≥ 85 %). (2) Activity measures **only hard effort**:
  vigorous minutes (60–84 % heart-rate reserve) + 3 × very hard minutes (≥ 85 %); walking and moderate activity count 0. Workout
  fallback: only vigorous types count. Form answer 5 = 11 min (WHO 75 vigorous min/week ÷ 7), +2 per doubling. The question becomes
  "Quanta activitat física intensa has fet avui?". Replaces the weights and the moderate + 2 × vigorous measure of the entry below.
- **Why:** Guillem asked for it: sleep in MS is mostly fragmented, so continuity should weigh most, and efficiency mostly repeats the
  time awake; the goal is to catch overexertion, and MS exercise guidelines recommend moderate exercise (vigorous only up to about
  RPE 15; Kim et al. 2019), so moderate effort is not a risk signal.
- **⚠️ To review:** the weights, the ×3 for very hard minutes, the log scale. Earlier activity answers meant "any physical activity".
- **Agreed by:** Guillem. Rest of the team: pending.

## 2026-12-12: The watch fills in the check-in; own sleep score; exertion instead of steps; daily reminder
- **Decision:** (1) On Android the watch **suggests the sleep and activity answers** of the daily check-in; the person can change them and
  the model learns from the saved answers (0–10), not from raw watch values. This replaces "the watch replaces the slider" for sleep and
  activity in the entry below; HRV still replaces the stress slider. (2) **Our own sleep score** (0–100): duration 40 points (7–9 h,
  7–8 h from 65; NSF, Hirshkowitz 2015), efficiency 25 (≥ 85 %), awake after sleep onset 25 (≤ 20 min), awakenings > 5 min 10 (≤ 1)
  (NSF, Ohayon 2017); answer = score ÷ 10. (3) **Activity = exertion, not steps**: moderate + 2 × vigorous minutes (WHO 2020), intensity by
  heart-rate reserve (ACSM: 40–59 % / ≥ 60 %; HRmax = 208 − 0.7 × age, Tanaka 2001; resting = median heart rate asleep, 28 nights), or
  workout minutes by type when there is no usable heart rate; answer 5 = 21 min (WHO weekly 150 ÷ 7), +2 per doubling. Needs the
  person's age (asked once, stored on the phone). (4) **Daily reminder** at 20:00 by default, time chosen by the person, skipped on days
  already done. Details: `mobile/README.md`.
- **Why:** Guillem asked for it: steps don't capture excessive exercise; the form stays the single place where the person says how the
  day went (R1 effortless, and the person has the last word); a reminder for adherence (the known failure mode, `05-modelling-and-design.md` §4).
- **⚠️ Design choices to review:** the score's weights and slopes outside the recommended ranges, the activity answer's log scale, the
  workout-type intensity table, the 4 h minimum of heart rate. Heart-rate zones can be blunted by beta-blockers or MS-related autonomic
  dysfunction. Not yet tested on a real phone.
- **Agreed by:** Guillem (asked for it). Rest of the team: pending.

## 2026-12-12: Sleep, steps and HRV from Health Connect (Android)
- **Decision:** on Android the app can read sleep sessions, steps and HRV (RMSSD) from Health Connect (opt-in, read-only, three
  permissions; `react-native-health-connect` v5). Per input, the watch replaces the check-in slider when it has data on ≥ 5 of the
  last 28 days; one source per input for the whole history. Model inputs: sleep hours, ln(1 + steps), −ln(RMSSD). If today has no
  watch value, today's slider answer is used. Today's steps are compared with past days up to the same time. Only daily summaries
  are stored; demo mode ignores them. The check-in form is unchanged. Details: `mobile/README.md` ("Health Connect").
- **Why:** R1 asks for effortless capture, and the model was designed for watch inputs (`07-risk-model.md` §3): every input is a
  z-score against the person's own history, so the population weights apply unchanged.
- **Alternatives considered:** mixing watch and slider values in one series (no: hours vs 0–10 answers); HealthKit on iOS (not yet);
  skipping the sleep/stress/activity questions when the watch covers them (possible next step for R1, needs a team decision).
- **Agreed by:** Guillem (proposal). Rest of the team: pending. ⚠️ Not yet tested on a real Android phone.

## 2026-12-12: Usual fatigue = last 90 days without the weather's known effect
- **Decision:** the "usual" fatigue (the forecast's starting point and the high-fatigue rule's reference) is the mean of the last
  90 rated days, each minus what heat, cold and temperature change are already known to add for that person. It was a plain
  28-day rolling mean. Sleep, stress and activity are still compared with the last 28 days.
- **Why:** on simulated patients with a known heat effect (+0.25/°C) the rolling mean absorbed hot spells and the model learnt
  +0.08/°C. With the correction it learns +0.20–0.23, predicts better and stays calibrated (`docs/07-risk-model.md` §5d).
- **Agreed by:** Marc.

## 2026-12-12: Forecast only with every input
- **Decision:** the app shows tomorrow's forecast only when today's check-in is done and today's and tomorrow's temperature
  are available (`getForecast` returns null otherwise; Demà asks for the check-in). In "Per què aquesta previsió?" each factor
  is "Sense efecte avui" (as usual today), "Efecte no clar" (present, but its personal weight's 90% interval includes zero)
  or a strength label. Desencadenants keeps its own labels.
- **Why:** with missing inputs the model counted them as "as usual" and still showed a full forecast, with the same interval
  and confidence as with all the data, which overstated how sure it was.
- **Agreed by:** Miquel. Marc (model author): ⚠️ to confirm.

## 2026-12-12: One high-fatigue rule everywhere; previous-day fatigue shown as a factor
- **Decision:** a high-fatigue day is **fatigue ≥ usual + 1.5 or ≥ 7** in the forecast, the Desencadenants screen, the chart and the PDF
  (before, the screen and PDF counted only ≥ 7). Fatigue of the day before, already a model input, is shown as a seventh factor in
  Desencadenants and the PDF. The weather (last 14 days, today, tomorrow) is fetched and saved when the app opens, not only on Demà.
  Sleep, stress and activity count as present on a day with the model's own comparison (≥ 1 SD from the person's previous 28
  days), not with fixed cut-offs (≤ 4, ≥ 7, ≥ 8), so the day counts and red flags match the effects.
- **Why:** the risk % and the list of high-fatigue days must mean the same thing; the doctor should see every input the model uses;
  days without the app opened were learnt as "no heat, no change".
- **Agreed by:** Miquel.

## 2026-12-12: Model inside the Expo app; no 2-day forecast; drop night heart rate
- **Decision:** the model runs in the app (`mobile/src/lib/risk-model.ts` + `forecast.ts`) and replaces the placeholders `getForecast()` /
  `getTriggersReport()`. Example data now only appears in an opt-in simulated-patient demo mode. **No 2-day forecast** (no signal in the ETH data).
  Night heart rate removed (a form can't capture it). Sudden temperature change = |ΔTmax| (the app's definition). The heat threshold is **25 °C**
  (meteorological "summer day", the model's threshold), replacing the 28 °C placeholder.
- **Why:** 2-day AUROC ≈ 0.5 for every variant (`docs/07-risk-model.md` §5b). One threshold for both the model and the screens.
- **Alternatives considered:** a weather-only 2-day trend (dropped as not useful); keeping the 28 °C placeholder.
- **Agreed by:** Marc. Miquel (app author): pending.

## 2026-12-12: Prediction target and model family for the risk forecast
- **Decision:** predict a **high-fatigue day** (possible pseudo-relapse day), defined as the day's mean fatigue VAS ≥ usual + 1.5 or ≥ 7, one day ahead.
  Not relapses (out of scope: refer instead). Model: the team's weighted sum written as a **Bayesian linear regression** in fatigue points. Watch features
  (sleep, steps, HRV stress; night heart rate dropped later the same day) plus weather (temperature change, heat, cold) plus optional one-tap fatigue. Starting weights come from the ETH
  Zurich MS dataset with literature-based signs; personal weights update every day. Details: `docs/07-risk-model.md`.
- **Why:** transparent (each term is in fatigue points), personalisable in closed form, honest about uncertainty. Logistic regression discriminated no better.
- **Alternatives considered:** logistic regression on the yes/no label; a fixed absolute cut-off (≥ 6) as the label; unconstrained ETH weights (some point the opposite way to the literature).
- **Agreed by:** Marc (proposal; pending the rest of the team).

## 2026-12-12: Six model factors; weather from Open-Meteo by location
- **Decision:** the model and the app use only six factors: heat, sudden temperature change, cold, sleep, stress and physical
  activity. Humidity and pressure are dropped. Tomorrow's temperature (max/min) comes from the Open-Meteo forecast API for the
  person's coarse location (rounded to ≈1 km; Barcelona if location is denied).
- **Why:** population evidence for humidity and pressure is weak and mixed (docs/03-domain-background.md §4); temperature is the
  factor the brief and the evidence support. Open-Meteo needs no key and has the same variable names as its history API.
- **Alternatives considered:** keeping humidity/pressure as candidate features; Meteocat/AEMET station data.
- **Agreed by:** Miquel. Rest of the team: pending.

## 2026-12-12: First prototype is an Expo mobile app with four tabs
- **Decision:** build the patient app in Expo (React Native, Expo Router, TypeScript) under `mobile/`, iOS look, Catalan UI.
  Tabs: Avui (daily check-in, 4 sliders 0–10, one per day), Demà (expected fatigue + reasons), Desencadenants (factor effects,
  high-fatigue days, PDF for the doctor), Cost (hidden cost while waiting for dependency benefits).
- **Why:** one code base for iOS, Android and web demo; covers R1–R4 in one product. Forecast and triggers use example data
  (`mobile/src/data/mock.ts`) until the model exists.
- **Alternatives considered:** web dashboard only; separate apps for patient and clinician.
- **Agreed by:** Miquel (asked for it). Rest of the team: pending.
