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
  - **Sami** owns **voice capture**: microphone, speech-to-text, the spoken check-in dialogue, extracting values from speech, read-back/confirm and text-to-speech (`docs/08-voice-capture.md`).
  - **A teammate (name TBD)** owns the **watch part**: Garmin data via Health Connect, plus any Connect IQ watch app or alert (`docs/07-wearables-health-connect.md`).
- **Why:** these two capture channels can be built in parallel. They only meet at the shared daily check-in record (see the interface in `docs/08` §8).
- **Open point:** if the watch app uses the Garmin microphone (Connect IQ 9.3), the watch side records and sends the audio or text. Sami's pipeline does the recognition and extraction.
- **Agreed by:** Sami (others to confirm).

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
