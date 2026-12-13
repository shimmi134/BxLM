# Decisions log

Add one entry per decision, newest first. Keep it short: what was decided, why, and who agreed.

<!--
## YYYY-MM-DD: <decision title>
- **Decision:**
- **Why:**
- **Alternatives considered:**
- **Agreed by:**
-->

## 2026-12-13: Privacy rights in Configuració; privacy notice before consent
- **Decision:** Configuració › Privacitat holds every GDPR right:
  - the privacy notice (Art. 13), also linked from the first-launch consent screen;
  - "Exporta les meves dades", all data in one JSON file (Art. 15/20);
  - "Esborra totes les meves dades" (Art. 17), which is also how the whole consent is withdrawn (Art. 7.3); each sharing
    option is withdrawn in "Les teves dades i què comparteixes". A separate "Retira el consentiment" button was dropped as
    redundant.

  The consent stores the notice version and the exact text accepted (Art. 7.1). A new notice version asks for consent again.
- **Why:** privacy is a non-negotiable of the brief, and the app must meet what the law asks.
- **Alternatives considered:** a PDF export (not machine-readable, so it does not meet Art. 20); keeping consent if the notice
  changes (the person would not have accepted the new text).
- **Agreed by:** Marc. Rest of the team: pending.

## 2026-12-13: Saved data is encrypted on the device; delete-my-data button
- **Decision:** every value the app saves is sealed with **AES-256-GCM**. The 256-bit key is random and kept in the iOS Keychain
  or Android Keystore (`expo-secure-store`, this device only). All storage goes through `mobile/src/lib/encrypted-storage.ts`,
  and an eslint rule blocks direct AsyncStorage use. Configuració has **"Esborra totes les meves dades"**, which deletes every
  value and the key. Data saved before this change is encrypted the first time it is read.
- **Why:** privacy by design is a non-negotiable of the brief, and health data is a special category (GDPR Art. 9). Art. 32 asks
  for encryption of personal data and Art. 17 for erasure.
- **Alternatives considered:** a fully encrypted database (SQLCipher: needs a native build, more change); the key only in app
  code (no real protection); native AES from the platform (not testable in Node).
- **Agreed by:** Marc. Rest of the team: pending.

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

## 2026-12-12: Usual fatigue also leaves out weather carried over through persistence
- **Decision:** when "usual" fatigue removes the weather's known effect from each past day, it also removes the part earlier days' weather
  left through fatigue persistence (effect(d) = direct(d) + persistence × effect(d − 1), 14 days back).
- **Why:** otherwise part of the weather was counted in "usual" and again as a factor: on simulated patients the app over-forecast by 0.13
  points and learnt the temperature-change effect at under half its value. With the fix the bias is +0.02 (`docs/07-risk-model.md` §5g).
- **Alternatives considered:** comparing today's fatigue with "usual + today's weather" (same gain alone, but changes the input definition).
- **Agreed by:** Miquel.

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
