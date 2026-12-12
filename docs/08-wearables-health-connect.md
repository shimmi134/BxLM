# Reading Garmin watch data in our app: Health Connect and alternatives

Researched 2026-12-12. ✅ = from official docs · ⚠️ = third-party or press source, so check it on a real phone or watch.

**Owner:** a teammate (TBD) owns the watch part. Voice capture, including speech recorded on the watch, is Sami's (`09-voice-capture.md`).
Both feed the shared daily check-in record defined in `09-voice-capture.md` §8 (see `decisions.md`, 2026-12-12).

## Short answer
**Yes.** The Garmin Connect app writes watch data into Android's **Health Connect**, and our Android app can read it with the
**Health Connect Jetpack API** (or a React Native or Flutter wrapper), once the user grants read permissions. The flow:

```
Garmin watch ──Bluetooth sync──▶ Garmin Connect app ──writes after each sync──▶ Health Connect (on the phone)
                                                                                     │  user grants read permissions per data type
                                                                                     ▼
                                                     our app ──▶ daily features ──▶ on-device model ──▶ "tomorrow" alert
```

Limits to know:
- **One-way and not real-time:** Garmin writes after each watch→phone sync, not live ⚠️. That's fine for our "predict tomorrow, every evening" design.
- **Only basic metrics:** steps, heart rate, sleep, calories, activity. **Garmin's stress score, Body Battery, HRV status and training metrics are
  NOT shared** to Health Connect ⚠️. For those, see route 2 below.
- **Android only.** iPhone users get Garmin data through Apple Health (HealthKit) instead.

## Route 1 (recommended): Health Connect

### What Garmin writes to Health Connect ⚠️
Garmin's list, as reproduced by Garmin Rumors (1 Jul 2025). The official Garmin FAQ returned 403 to our fetch.
- **Activity data:** active and total calories burned, cycling pedal cadence, distance, elevation gained, heart rate, speed, steps, swimming strokes.
- **Wellness data:** body fat, calories burned, floors climbed, heart rate, **sleep data**, steps and step distance, weight.
- **Explicitly not shared:** training load, aerobic/anaerobic training effect, intensity minutes, running tolerance, endurance score, **HRV status**.
  Third-party sources add **Body Battery**, **stress** and Training Readiness.
- **Unclear, so check on the phone:** resting heart rate, **sleep stages**, SpO2, respiration, skin temperature.
  On the phone go to Settings → Health Connect → App permissions → Garmin Connect to see what it actually writes.
- **Phone setup ⚠️:** Android 14+ and a recent Garmin Connect version. In Garmin Connect, go to Settings → Connected Apps → Health Connect and allow it.

### Mapping to our model's inputs
| Our input (see `05-modelling-and-design.md`) | Health Connect record (Jetpack) ✅ | From Garmin? |
|---|---|---|
| Sleep last night (duration, maybe stages) | `SleepSessionRecord` (stages field) | ✅ sleep; stages ⚠️ |
| Activity / exertion yesterday | `StepsRecord`, `ActiveCaloriesBurnedRecord`, `TotalCaloriesBurnedRecord`, `DistanceRecord`, `FloorsClimbedRecord`, `ExerciseSessionRecord` | ✅ |
| Heart rate (night HR as a stress or illness proxy) | `HeartRateRecord` (series), `RestingHeartRateRecord` | ✅ HR; resting ⚠️ |
| HRV (autonomic / stress) | `HeartRateVariabilityRmssdRecord` | ❌ not from Garmin |
| Skin temperature | `SkinTemperatureRecord` (needs a `FEATURE_SKIN_TEMPERATURE` availability check) | ❌ / unknown |
| SpO2, respiration | `OxygenSaturationRecord`, `RespiratoryRateRecord` | ⚠️ unknown |
| Stress | none (Garmin's stress score has no Health Connect type) | ❌ → ask in the 1-tap daily check-in |
| **Fatigue (the target)** | none | ❌ → always self-reported (1 tap, R1) |
| Weather | n/a | Open-Meteo from a coarse location (`02-datasets.md`) |

### Developer notes (for when we build; no code yet)
- **Library:** `androidx.health.connect:connect-client` (Kotlin/Jetpack). The official example uses `1.2.0-alpha06`; check the releases page.
  Version 1.1.0+ needs `compileSdk 36` and AGP 8.9.1+. The SDK supports Android 8+ (API 26). Health Connect is **built into Android 14+**; on Android 9–13 it's a Play Store app. ✅
- **Cross-platform wrappers:** React Native [`react-native-health-connect`](https://github.com/matinzd/react-native-health-connect) (RN ≥ 0.71);
  Flutter [`health`](https://pub.dev/packages/health), which also wraps Apple HealthKit, so it covers iPhone users too. Check that they're maintained before choosing.
- **Manifest** ✅:
  - one `<uses-permission android:name="android.permission.health.READ_…"/>` per data type;
  - a `<queries>` entry for `com.google.android.apps.healthdata`;
  - a **privacy-policy / permission-rationale screen**: an activity handling `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` (Android ≤ 13),
    plus an `activity-alias` for `android.intent.action.VIEW_PERMISSION_USAGE` with category `android.intent.category.HEALTH_PERMISSIONS` (Android 14+).
    A missing rationale screen is a common reason the permission dialog doesn't work.
- **Permissions are granted per data type** by the user at runtime. That fits our granular-consent principle; ask only for what the model uses.
- **History:** by default an app can read only back to **30 days before permissions were first granted**. Older data needs
  `READ_HEALTH_DATA_HISTORY`. **Background reads** need `READ_HEALTH_DATA_IN_BACKGROUND` plus a feature-availability check ✅.
  For the hackathon it's simpler to read when the app opens or at the evening check-in.
- Use the **aggregate API** for daily totals (steps, calories) rather than summing raw records, because several apps may write the same type.
  We could also filter by data origin to keep only Garmin's records (Garmin Connect's package name is believed to be `com.garmin.android.apps.connectmobile` ⚠️).
- **Publishing on Google Play** needs the *health apps declaration* in Play Console ✅. A sideloaded debug build is enough for the hackathon demo.
- **Demo without a Garmin:** give our app *write* permissions and load the synthetic dataset into Health Connect as records. The prediction code then reads
  real Health Connect data in exactly the same way. Google also offers a Health Connect Toolbox app for test data ⚠️.
- **Privacy:** the data stays on the phone. Compute features and run the model **on-device**, and send nothing to a server unless the user opts in. This strengthens the GDPR Art. 9 story.

## Can we compute "stress" ourselves from Garmin data? (researched 2026-12-12)

**Not Garmin's stress score, but we can compute a heart-rate-based proxy.**

- **How Garmin does it ✅:** the watch analyses **heart rate variability (HRV) while you are inactive** and outputs 0–100
  (0–25 rest, 26–50 low, 51–75 medium, 76–100 high). The engine comes from Firstbeat (bought by Garmin in 2020), and **the formula is not public** ⚠️.
- **Why we can't copy it from Health Connect:** we'd need beat-to-beat (R-R) intervals or HRV, and Garmin writes neither to Health Connect
  (only heart rate samples). With no HRV input there's no faithful Garmin-style score.
- **Wearable stress scores are weak anyway** ⚠️:
  - *Stress and Health* 2025 (Haifa / Ben-Gurion, 60 people, Vivosmart 4 vs Polar H10 chest strap): **plain heart rate** tracked self-reported stress best;
    the Garmin stress score had only marginal predictive value.
  - *J Psychopathol Clin Sci* 2025 (~800 students): self-reported and physiological stress showed **very weak to no association** for most people.
  - ⇒ For *perceived* stress, which is what the brief means, a **self-report is the more valid measure**.

### What we can build (options, best first)
1. **A 1-tap self-reported stress item (0–10)** in the evening check-in. The brief lists stress as a daily input (R1). It costs about 2 seconds and is what elevateMS-style studies used.
2. **An HR-based "physiological load" feature** from `HeartRateRecord` + `StepsRecord` + `SleepSessionRecord`:
   - **Night heart rate vs your own baseline:** mean HR during the sleep session, as a z-score against the person's last 2–4 weeks. Raised night HR goes with
     poor recovery, stress, illness or alcohol.
   - **Inactive-awake HR vs baseline:** HR in minutes with ~0 steps while awake, i.e. arousal when not moving.
   - **Label it honestly** in explanations: "your night heart rate was higher than usual", **not** "you were stressed". That's more interpretable and avoids over-claiming.
   - **Confounders to handle:**
     - **Heat raises heart rate**, so this feature will correlate with our temperature features. Keep both but check for collinearity, or adjust HR for temperature.
     - Fever or infection (already a red-flag input).
     - Caffeine and alcohol.
     - **MS drugs:** S1P modulators (e.g. fingolimod) can lower heart rate ⚠️.
     - **Autonomic dysfunction in MS**, which made ANS signals less informative in Moebus 2024.
   - Check what resolution Garmin's all-day heart rate has in Health Connect ⚠️ (samples per minute vs every few minutes) before designing windows.
3. **Real HRV / Garmin's own stress, if we want it:**
   - **Garmin Connect API, Personal tier** (free self-serve key, pull-only ⚠️): stress details (0–100 at ~3-min intervals; 101 means invalid, negative values mean recovery),
     **Body Battery**, overnight **HRV summary** on supported devices ⚠️ (third-party data dictionaries). Cloud route, so it's a heavier privacy story.
   - **Connect IQ watch app:** `Toybox.SensorHistory.getStressHistory()` / `getBodyBatteryHistory()` read Garmin's own values on the watch (API 3.3.0+,
     device-dependent, with forum bug reports of null or wrong values) ⚠️. Beat-to-beat intervals for computing RMSSD ourselves are unconfirmed.
4. **Test before betting on it:** the open ETH Zurich MS dataset (`02-datasets.md` §1.3) has heart rate, `hrv_segments`, `eda` and a `stress.csv`
   self-report for 14 participants. That lets us check whether an HR-only proxy tracks self-reported stress in people with MS.

**Recommendation:** self-reported stress as the stress input, plus the night-HR-vs-baseline feature as a separate, honestly named physiological feature.
Pull Garmin's stress and Body Battery only as an optional demo extra on our own watches.

Sources: Garmin manual, HRV and stress level <https://www8.garmin.com/manuals/webhelp/venu/EN-US/GUID-9282196F-D969-404D-B678-F48A13D8D0CB.html> ·
the5krunner on the algorithm <https://the5krunner.com/garmin-features/health/stress-level/> · validation (Stress and Health 2025)
<https://cris.haifa.ac.il/en/publications/assessing-stress-level-scores-against-wearables-driven-physiologi/> · ~800-student study coverage
<https://gizmodo.com/new-study-finds-smartwatches-arent-that-good-at-measuring-stress-2000640868> · Garmin research blog <https://www.garmin.com/en-GB/blog/?p=10633> ·
Connect IQ SensorHistory <https://developer.garmin.com/connect-iq/api-docs/Toybox/SensorHistory.html> · getStressHistory bug thread
<https://forums.garmin.com/developer/connect-iq/i/bug-reports/is-there-a-bug-in-getstresshistory-and-getbodybatteryhistory> · Health API stress/Body Battery fields
<https://ilumivu.freshdesk.com/support/solutions/articles/9000259229-garmin-health-api-data-stress-body-battery-respiration-rate> · <https://fitabase.com/media/2193/fitabase-garmin-data-dictionary.pdf>

## Route 2: Garmin Connect API (cloud) ⚠️
- The Garmin Connect Developer Program was closed to new applicants for most of 2026 and **reopened on 21 Oct 2026** with three tiers (press reports):
  - **Personal:** free, self-serve personal API key generated in Garmin Connect, no approval. **Pull-only**, tokens valid 24 h.
    Good for **demoing with our own watches**.
  - **Starter:** reportedly free up to ~1,000 users.
  - **Enterprise:** reported $1,000 entry fee credited against per-active-user fees, with billing from April 2027. Terms are tailored by Garmin.
- The **Health API** offers the richer all-day metrics: steps, heart rate, sleep, **stress, Body Battery** ✅ (Garmin page).
- **Trade-offs:** data goes Garmin cloud → our server, so a heavier privacy story (special-category data leaves the phone) and latency of hours.
  It only works for Garmin users.
- **Hackathon use:** optional. Pull a teammate's own stress and Body Battery history to show "extra features improve the personal model".

## Route 3: Connect IQ watch app + Mobile SDK
- The **Connect IQ SDK** (free, Monkey C language) runs our own app on the watch and messages a companion Android app. It's real-time,
  but the sensor API gives the current bpm only (R-R intervals for HRV are hard to get) ⚠️.
- **The idea worth considering:** a tiny **watch widget for the 1-tap daily fatigue input and the "tomorrow" alert**. That matches the brief's
  "smartwatch alert, for people with little hand mobility (ALS)". More work, so only as a stretch goal.
- The Garmin Companion / Health SDK (live streams) is commercial and goes through the developer program ⚠️.

## iPhone users
Health Connect is Android-only. Garmin Connect syncs to **Apple Health**, which an iOS app reads through HealthKit. Flutter's `health` package covers both platforms.

## Recommendation for the hackathon
1. **Route 1** for the app: Android, Health Connect, on-device features and model.
2. Demo with the **synthetic dataset written into Health Connect**, plus a teammate's real Garmin if available.
3. Fatigue (and stress) through a **1-tap daily check-in**; weather from Open-Meteo using the municipality only.
4. Optional extra: a Garmin **Personal API key** to show stress and Body Battery, or a Connect IQ widget for the screenless/ALS story.

## Sources
- Garmin → Health Connect data list (Jul 2025): <https://garminrumors.com/garmin-clarifies-what-data-its-sharing-with-google-health-connect-heres-the-full-list/> · what doesn't sync: <https://sahha.ai/blog/garmin-developer-program-paused/> · Body Battery: <https://www.fitmesh.fit/en/blog/garmin-body-battery-health-connect>
- Health Connect data types: <https://developer.android.com/health-and-fitness/guides/health-connect/plan/data-types> · get started: <https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started> · read data / 30-day history: <https://developer.android.com/guide/health-and-fitness/health-connect/develop/read-data> · Jetpack SDK beta (skin temperature): <https://android-developers.googleblog.com/2025/03/health-connect-jetpack-sdk-now-in-beta.html>
- Garmin Health API: <https://developer.garmin.com/gc-developer-program/health-api> · program reopening: <https://garminrumors.com/garmin-connect-developer-program-personal-starter-enterprise/> · <https://openwearables.io/blog/garmin-connect-developer-program-reopened> · <https://byteiota.com/garmin-connect-api-revamp-personal-access-free/>
- Connect IQ sensors: <https://developer.garmin.com/connect-iq/core-topics/sensors> · watch-to-phone HR thread: <https://forums.garmin.com/developer/connect-iq/f/app-ideas/6528/android-app-using-sdk-to-share-realtime-hr-from-watch> · Health SDK: <https://developer.garmin.com/health-sdk/overview/>
- Libraries: <https://github.com/matinzd/react-native-health-connect> · <https://pub.dev/packages/health>
