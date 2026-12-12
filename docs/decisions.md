# Decisions log

Add one entry per decision, newest first. Keep it short: what was decided, why, and who agreed.

<!--
## YYYY-MM-DD: <decision title>
- **Decision:**
- **Why:**
- **Alternatives considered:**
- **Agreed by:**
-->

## 2026-12-12: Work split for capture, voice vs watch
- **Decision:**
  - **Sami** owns **voice capture**: microphone, speech-to-text, the spoken check-in dialogue, extracting values from speech, read-back/confirm and text-to-speech (`docs/09-voice-capture.md`).
  - **A teammate (name TBD)** owns the **watch part**: Garmin data via Health Connect, plus any Connect IQ watch app or alert (`docs/08-wearables-health-connect.md`).
- **Why:** these two capture channels can be built in parallel. They only meet at the shared daily check-in record (see the interface in `docs/09` §8).
- **Open point:** if the watch app uses the Garmin microphone (Connect IQ 9.3), the watch side records and sends the audio or text. Sami's pipeline does the recognition and extraction.
- **Agreed by:** Sami (others to confirm).

## 2026-12-12: Relapse question in the check-in; pseudo-relapse risk on Demà
- **Decision:** the check-in adds one yes/no: "new symptoms, or worse and lasting more than 24 h?" (possible relapse). "Yes" → Avui and
  Demà show "Podria ser un brot" (clinical team / 112), no forecast that day, and the day is left out of the model's learning, usual fatigue
  and baselines; Historial and the PDF list those days apart, never as high-fatigue days. Update (same day): the 30 days after the last
  "yes" are left out too (recovery; McDonald 2010: symptoms within 30 days of onset are the same relapse; ⚠️ counting from the last "yes"
  is our choice), and Demà says until when the app is not learning. The recovery ends earlier when fatigue is back near its pre-relapse
  level (≤ pre-relapse mean + 0.5) for 3 logged days in a row ⚠️ team choice. Demà's hero adds "Risc de pseudobrot" (baix /
  moderat / alt from the probability of a high-fatigue day: < 20%, 20–50%, ≥ 50% ⚠️ team choice). The high-fatigue (pseudo-relapse) day
  keeps the combined rule ≥ usual + 1.5 or ≥ 7.
- **Why:** the brief separates relapses (> 24 h, new lesion: not predictable, refer) from pseudo-relapses (< 24 h, triggered: predict).
  Learning from relapse days would teach the model a pattern it cannot predict. The app says "podria ser" because it does not diagnose.
- **Alternatives considered:** only a fixed threshold (flags the same high-baseline people every day) or only the relative rule (someone
  with high usual fatigue would never get an alert); see `docs/07-risk-model.md` §1.
- **Agreed by:** Miquel (asked for it). Rest of the team: pending. ⚠️ Ask the mentors whether the 1.5-point margin and the question wording are right.

## 2026-12-12: One fatigue rule in Demà; consent screen; weather source shown
- **Decision:** (1) Demà's label and colours use the shared high-fatigue rule (≥ usual + 1.5 or ≥ 7): "Dia de fatiga alta",
  "Més fatiga del normal" (≥ usual + 0.5) or "Fatiga normal per a tu"; the week chart paints high-fatigue days red as Historial does.
  The fixed 4 / 7 scale (baixa / moderada / alta) is gone. (2) A consent screen on first launch (data stays on the phone, only the
  coarse location leaves it, not a diagnosis; separate opt-ins for clinical team, anonymous research, aggregated cost statistics),
  reopenable from Avui; no location request before accepting. (3) Demà says which place the temperature is for and credits
  Open-Meteo.com. (4) Personal weights may stay negative and show as "Et sol ajudar" (no change).
- **Why:** before, a person with usual fatigue 3 and a forecast of 5 had a high-fatigue day for the model and Historial but read
  "Fatiga moderada" on Demà. Privacy by design and granular consent are non-negotiables of the brief. Open-Meteo's CC BY 4.0 licence
  requires attribution, and the person should know when Barcelona is used instead of their location.
- **Agreed by:** Miquel. Rest of the team: pending.

## 2026-12-12: Costes: care as an expense category; no legal-term comparison
- **Decision:** the Cost screen no longer imputes unpaid family care (hours × €/h). Paid care is an expense category
  ("Cura i assistència") like therapies or transport. No 180-day legal term or 60-day Pla CURA comparison; the days waited
  are shown under the total. The application card has the benefit amount (€/month, optional; see the update below).
- **Why:** the total is now money actually paid, simpler to explain and to enter. The imputed value depended on a 2008 €/h
  rate ⚠️ (`docs/04-hidden-cost.md`).
- **Alternatives considered:** keeping informal care as a separate imputed figure (the replacement-cost method in docs/04).
- **Update (same day):** expenses now count from their own date up to today (not only during the wait). The top card shows
  all expenses − benefit received (€/month × months since the resolution) = out of pocket. The category breakdown and the
  expense list never subtract the benefit. This replaces the proposal's "cost before the aid arrives" as the headline number;
  the days waited are still shown.
- **Agreed by:** Marc.

## 2026-12-12: Sleep, stress and activity compared with the last 90 days (was 28)
- **Decision:** the check-in inputs are z-scores against the person's last 90 days, the same window as the usual fatigue.
- **Why:** on simulated 2-year patients 90 days gave a lower walk-forward error in every patient with real sleep effects and weights
  closer to the truth, and tied when the person changed how they rate (docs/07-risk-model.md §5e). ⚠️ Simulated, not real patients.
- **Agreed by:** Miquel and Marc (model author), 2026-12-12.

## 2026-12-12: Usual fatigue = last 90 days without the weather's known effect
- **Decision:** the "usual" fatigue (the forecast's starting point and the high-fatigue rule's reference) is the mean of the last
  90 rated days, each minus what heat, cold and temperature change are already known to add for that person. It was a plain
  28-day rolling mean. Sleep, stress and activity are still compared with the last 28 days (changed to 90 days later, see above).
- **Why:** on simulated patients with a known heat effect (+0.25/°C) the rolling mean absorbed hot spells and the model learnt
  +0.08/°C. With the correction it learns +0.20–0.23, predicts better and stays calibrated (`docs/07-risk-model.md` §5d).
- **Agreed by:** Marc.

## 2026-12-12: Forecast only with every input
- **Decision:** the app shows tomorrow's forecast only when today's check-in is done and today's and tomorrow's temperature
  are available (`getForecast` returns null otherwise; Demà asks for the check-in). In "Per què aquesta previsió?" each factor
  is "Sense efecte demà" (as usual today), "Efecte no clar" (present, but its personal weight's 90% interval includes zero)
  or a strength label. Desencadenants keeps its own labels.
- **Why:** with missing inputs the model counted them as "as usual" and still showed a full forecast, with the same interval
  and confidence as with all the data, which overstated how sure it was.
- **Agreed by:** Miquel and Marc (model author), 2026-12-12.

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
