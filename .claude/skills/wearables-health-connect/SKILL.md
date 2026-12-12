---
name: wearables-health-connect
description: How the MS hackathon app gets smartwatch data, especially Garmin data through Android Health Connect (what Garmin shares and what it doesn't, Jetpack record types, permissions, the 30-day history limit, libraries), plus the Garmin Connect API (Personal tier), Connect IQ watch apps and Apple HealthKit for iPhone. Use when designing data capture from wearables, choosing a mobile stack, mapping watch data to model features, or planning the demo.
---

# Wearable data via Health Connect

Full notes with sources: `docs/08-wearables-health-connect.md`.

**Owner:** a teammate (name TBD; see `docs/decisions.md`, 2026-12-12). Voice capture, including speech recorded on the watch mic, is Sami's.
Watch data and any watch check-in must produce the **shared daily check-in record** defined in `docs/09-voice-capture.md` §8.

Key points:

- **Yes, it works:** Garmin watch → Garmin Connect app → **Health Connect** (Android) → our app via the Jetpack API
  (`androidx.health.connect:connect-client`) or the RN `react-native-health-connect` / Flutter `health` wrappers. The user grants read permission per data type.
- **One-way, after each watch→phone sync**, not real-time. That suits an evening "predict tomorrow" flow.
- **Garmin shares** steps, heart rate, **sleep**, calories, distance, floors, exercise/activity data and weight.
  **Not shared:** stress score, Body Battery, HRV status, training load, intensity minutes. Resting HR, sleep stages, SpO2 and skin temperature are unclear;
  check in Health Connect's app permissions on the phone.
- **Fatigue and stress must come from a 1-tap self-report.** Weather comes from Open-Meteo using a coarse location.
- **Record types:** `SleepSessionRecord`, `StepsRecord`, `HeartRateRecord`, `RestingHeartRateRecord`, `HeartRateVariabilityRmssdRecord`,
  `SkinTemperatureRecord` (feature check), `ActiveCaloriesBurnedRecord`, `ExerciseSessionRecord`, `OxygenSaturationRecord`, `RespiratoryRateRecord`.
- **Gotchas:**
  - a permission-rationale / privacy-policy activity is required in the manifest;
  - reads go back only **30 days before the first grant** unless you have `READ_HEALTH_DATA_HISTORY`;
  - background reads need `READ_HEALTH_DATA_IN_BACKGROUND`;
  - use the aggregate API for daily totals;
  - publishing on Play needs the health apps declaration, though a debug build is fine for the demo.
- **Built into Android 14+**; on Android 9–13 Health Connect is a Play Store app. Android only. On iPhone, use Apple Health / HealthKit.
- **Demo trick:** write the synthetic dataset into Health Connect, so the app reads it exactly as it would read real Garmin data.
- **Richer Garmin metrics** (stress, Body Battery): the Garmin Connect API **Personal tier** (free self-serve key since 21 Oct 2026, pull-only ⚠️).
  It's cloud-based, which makes the privacy story heavier. A **Connect IQ** watch widget could carry the 1-tap input and the alert (the screenless/ALS idea).
- **Stress:** we **can't reproduce Garmin's stress score** (it's HRV-based and the formula isn't public), and Garmin writes no HRV or R-R data to Health Connect.
  Use a **1-tap self-reported stress** item. Optionally add a **night-HR-vs-personal-baseline** feature from heart rate and sleep records, named honestly
  ("night heart rate higher than usual"). Watch the confounders: heat raises HR, plus fever, caffeine/alcohol, S1P-modulator drugs and MS autonomic dysfunction.
  Validation studies (2025) show wearable stress scores track perceived stress weakly. Garmin's own stress, Body Battery and HRV come via the Personal API key
  or Connect IQ `SensorHistory.getStressHistory()`. Details are in `docs/08-wearables-health-connect.md`, section "Can we compute stress ourselves?".
- **Privacy:** keep the data and the model on-device (GDPR Art. 9).

No code yet in this repo phase; ask the teammate before writing any.
