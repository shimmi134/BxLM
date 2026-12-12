# El meu dia amb EM: mobile prototype (Expo)

First front-end prototype of the patient app for the challenge (see [`../docs/01-challenge-brief.md`](../docs/01-challenge-brief.md)).
Expo SDK 58, Expo Router, TypeScript. iOS look (Apple Human Interface Guidelines: system colours, large titles, grouped lists,
SF Symbols). UI text is in Catalan.

## Run it

Needs Node.js (LTS). From this folder:

```bash
npm install
npx expo start          # scan the QR with Expo Go (iOS/Android)
npx expo start --web    # or open it in the browser
```

Checks before pushing: `npx tsc --noEmit` and `npx expo lint`.

## The four tabs

| Tab | File | Requirement | What it does |
|---|---|---|---|
| **Avui** | `src/app/index.tsx` | R1 | Daily check-in: fatigue, stress, sleep quality, physical activity (0–10 sliders). **One submission per day**: after sending it shows "Registre d'avui fet" until local midnight. On Android, the **"Dades del rellotge"** card connects Health Connect and the watch **fills in sleep and activity** (see below). **Daily reminder**, 20:00 by default. Includes the safety card (new symptoms, fever or > 24 h → clinical team / 112). |
| **Demà** | `src/app/dema.tsx` | R2 + R3 | Expected fatigue for tomorrow from the **personal model** (tomorrow's **real** temperature from Open-Meteo, fetched when the app opens), 80% range and confidence. **Why**: one bullet for every model input (all seven, always), most influential first: the input's check-in icon, its name, how it is today in small grey text, a label and its points in small. Labels: lleu / moderat / fort or "Redueix la fatiga" (present today, clear weight); "Efecte no clar" (present today, but the person's weight still has a 90% interval that includes zero); "Sense efecte avui" (as usual today, so it adds nothing). **No forecast** until today's check-in is done and the temperature has loaded (`getForecast` returns null): the screen asks for the check-in instead. This week's chart (no grid) with a dashed line at the week's mean, then the usual fatigue in its own card. |
| **Desencadenants** | `src/app/desencadenants.tsx` | R3 | The person's learnt effect of each of the seven factors (the six agreed ones plus fatigue of the day before; points; "Efecte no clar" while the 90% interval still crosses zero), how many high-fatigue days it was present on, and every high-fatigue day with its conditions (temperature of that day; fatigue, sleep, stress and activity from the day before). A **high-fatigue day** uses the same rule as the forecast everywhere: fatigue ≥ usual + 1.5 or ≥ 7 (`isHighFatigueDay` in `risk-model.ts`). **Exports an A4 PDF for the doctor** (`src/lib/report-html.ts`). With fewer than 14 learning days it offers a simulated demo patient. |
| **Cost** | `src/app/cost.tsx` | R4 | Hidden cost while waiting for dependency benefits: application/resolution dates, expenses (one-off, weekly, monthly), informal-care hours × editable €/h. Shows total, cost per day, days vs 180 (law) and 60 (Pla CURA). |

## The model

Tomorrow's fatigue = usual fatigue + Σ weight × input (Bayesian linear regression; full design and evidence in
[`../docs/07-risk-model.md`](../docs/07-risk-model.md)).

- **Inputs:** today's fatigue (it persists), sleep, stress and activity, each compared with the person's own last 28 days (usual fatigue: last 90 days without the weather's known effect),
  plus **sudden temperature change** (|ΔTmax| vs today), **heat** (°C of Tmax above 25 °C) and **cold** (°C of Tmin below 5 °C).
  Humidity and pressure are not used. Sleep, stress and activity come from the check-in sliders, or from the watch through
  Health Connect when it has enough days (next section).
- **Starting weights:** `src/data/weights-population.json`, learnt from the ETH Zurich MS dataset (58 people with MS) by
  `../model/train_population.py`. Don't edit it by hand; retrain instead.
- **Learning:** `learnFromHistory()` rebuilds the person's weights from the stored check-ins + daily temperatures (every pair of
  consecutive check-ins is one learning day). Nothing else is stored.
- **Files:** `src/lib/risk-model.ts` (maths, no RN imports, checked against Python by `../model/ts/parityCheck.ts`),
  `src/lib/forecast.ts` (screens' data + Catalan explanations), `src/data/factors.ts` (the factors, thresholds, types),
  `src/data/demo-patient.ts` (simulated patient for demos).
- **When a factor is "present"** (`PRESENT` in `src/data/factors.ts`, used for the day counts and red flags): heat/cold use the
  model's thresholds (25 °C / 5 °C); sudden change |ΔTmax| ≥ 5 °C; sleep, stress and activity use the model's own comparison
  (`inputZ` in `risk-model.ts`): the previous day's answer is at least 1 standard deviation from the person's previous 28 days
  (worse sleep, more stress, more activity), so the counts match the effects shown.

## Weather

`src/lib/weather.ts` asks for location permission, rounds the coordinates to 2 decimals (≈1 km) and calls
`https://api.open-meteo.com/v1/forecast?daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
with `past_days=14` (the last 14 days, today and tomorrow; today's max is needed for the sudden-change factor). The fetch runs when
the app opens (`useTomorrowWeather` in the store, whatever screen is shown) and every day's max/min is merged into `weatherLog`, so the
model also has the temperature of days the app was not opened (up to 14 days back). No API key. If location is denied it uses Barcelona and
says so. The town name comes from reverse geocoding on iOS/Android; on web it shows "la teva zona". Attribution
"Open-Meteo.com" is shown (CC BY 4.0).

## Health Connect (Android): the watch fills in the check-in

`src/lib/health/` reads, read-only, from [Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect)
with the [`react-native-health-connect`](https://github.com/matinzd/react-native-health-connect) library (v5, with its own Expo
config plugin): `SleepSession`, `HeartRate`, `ExerciseSession`, `Steps` and `HeartRateVariabilityRmssd`.

**1. The watch fills in sleep and activity** (`watch-form.ts`). Those two check-in questions come pre-filled with the watch's suggestion
and a line saying where it comes from ("Del rellotge: 7 h 30 min, son 81/100. Ho pots canviar."). The person can move the slider;
**what is saved, and what the model learns from, is the person's answer** (0–10, like before), so the history stays on one scale and
the person has the last word. Each check-in also stores the suggestion and which answers were kept (`CheckIn.watch`), so Demà can say
"· 7 h 30 min, son 81/100 (rellotge)". Fatigue and stress are still asked.

**2. Our sleep score, 0–100** (`sleep-score.ts`). From the main sleep of the night (naps left out; a sleep that ends after 18:00
counts for the next day; the same night from two apps counts once, and a copy with stages wins over one without). **Duration is 70 % of
the score**; the other 30 % goes to continuity, because sleep in MS is above all fragmented (awakenings from nocturia, spasticity,
pain, restless legs):

| Part | Points | Full points when | 0 points at | Source of the range |
|---|---|---|---|---|
| Duration (hours asleep) | **70** | 7–9 h (7–8 h from 65) | ≤ 4 h (and −18 per hour above the range, min 30) | NSF duration recommendations (Hirshkowitz et al., *Sleep Health* 2015) |
| Awake after first falling asleep (WASO) | 14 | ≤ 20 min | ≥ 60 min | NSF sleep quality report (Ohayon et al., *Sleep Health* 2017) |
| Awakenings > 5 min | 9 | ≤ 1 | ≥ 4 | Ohayon et al. 2017 |
| Efficiency (asleep ÷ time from start to end) | 7 | **≥ 90 %** (stricter than the NSF's 85 %) | ≤ 80 % | Ohayon et al. 2017, tightened |

Example: 7 h 10 min asleep, 30 min awake in one awakening, 90 % efficiency → 70 + 10.5 + 9 + 7 = 97; the same night with only 6 h asleep
→ 73. Efficiency weighs least because it largely repeats WASO (the same awake minutes) and depends on how each watch marks the start of
the night. ⚠️ The weights and slopes are our design choice (`SCORE` in the file), not a validated scale. Stage types (deep/REM) are not
scored: the NSF panel found no consensus on them and watches estimate them roughly. Without stages the score is duration only, on 0–100.
**Form answer = score ÷ 10.** The score is computed when shown, never stored, so changing `SCORE` changes it everywhere.

**3. Hard exertion instead of steps** (`exertion.ts`). The activity question is now **"Quanta activitat física intensa has fet
avui?"** and measures **only hard effort: walking and other moderate activity count 0**. MS exercise guidelines recommend moderate
exercise and vigorous work only up to about RPE 15 (≈ 70 % VO2peak / 80 % HRpeak; Canadian MS guidelines, Kim et al. 2019), so this
looks at effort at and beyond the top of that range:

  **hard exertion = vigorous minutes + 3 × very hard minutes** (vigorous-equivalent minutes)

- **From heart rate** (preferred): minutes per 5-bpm band through the day; intensity by heart-rate reserve with ACSM's bands:
  **vigorous 60–84 % HRR, very hard ≥ 85 % HRR**, anything below 60 % = 0. HRmax = 208 − 0.7 × age (Tanaka et al., *JACC* 2001); resting
  heart rate = the person's median heart rate while asleep over the last 28 nights (needs 3 nights). Needs the **age**, entered once in
  "Dades del rellotge" and stored on the phone, and ≥ 4 h of heart rate that day.
- **From workouts** (no usable heart rate or no age): only **vigorous types** count, 1 per minute (running, HIIT, swimming, rowing, jump
  rope, team sports…); walking, cycling, yoga and the rest count 0. A workout can't tell "very hard" apart, so it never gets ×3.
- **Form answer** (0–10), centred on the good amount, because what we want to catch is **excess**: **5 = 30 min of hard
  exertion, "just right"** (one full 30-minute session as in the MS exercise guidelines, done at the top of the recommended
  intensity). Each doubling +2: ≈ 1 h → 7, ≈ 2 h → 9, **≥ 3 h → 10 ("Massa")**; ≈ 15 min → 3, ≈ 7.5 min → 1, under ≈ 5 min → 0. The
  slider's right end now reads "Massa" (too much).
- ⚠️ Our choices: the ×3 weight of very hard minutes, the 30-minute anchor and the log scale, the workout-type table, the 4 h minimum of heart rate. Heart-rate
  zones assume a normal heart-rate response: beta-blockers and MS-related autonomic dysfunction can blunt it. "Excessive" is still
  judged by the model against the person's own usual. ⚠️ The question used to be "any physical activity": earlier answers meant
  something broader.

**4. HRV for stress** (unchanged). Stress has no suggestion on the form; HRV replaces the stress slider in the model when Health Connect
has it on ≥ 5 of the last 28 days (−ln RMSSD as a z-score; today's answer if there is no HRV today). Desencadenants and the PDF show
"VFC 32 ms" for the day before.

- **Sync.** Reads the last 30 days when connecting (Health Connect's limit before the first permission), then from 3 days before the last
  read, when the app opens, when the day changes and when it comes back to the foreground (at most every 10 min). Inside the window read,
  data deleted in Health Connect is deleted here too; a revoked permission removes that data from every stored day. "Desconnecta" deletes
  the stored summaries (Health Connect itself is not touched).
- **Only daily summaries are stored** (AsyncStorage `bxlm.health.v2`: the night's sleep parts, minutes per heart-rate band, workout
  minutes, steps, HRV); raw records stay in Health Connect. Nothing is sent anywhere. Demo mode ignores watch data in the model.
- **iOS / web:** `health-connect.ts` (no-op): the card is hidden and every question is answered by hand.

## Daily reminder

`src/lib/reminders.ts` + `src/components/reminder-card.tsx` (Avui, iOS and Android): **"Recorda'm fer el registre"**, on by default at
**20:00**; the person can turn it off or pick another time. Local notifications (`expo-notifications`), nothing goes through a server.
A day already done gets no reminder: instead of one repeating notification, the next 14 days are scheduled one by one
(`reminder-times.ts`) and rescheduled when the app opens, the day changes, the time changes or the check-in is sent (if the app isn't
opened for 14 days the reminders stop). The system permission is asked once by itself on first launch, and again when the person turns
the reminder on; if notifications are blocked the card links to the phone's settings. **Exact time on Android:** the app declares
`SCHEDULE_EXACT_ALARM` and schedules with `delivery: 'alarmClock'`. Android 14+ denies that permission by default, so the card shows
"Fes que soni a l'hora exacta", which opens the system screen to allow it; until then Android delivers the reminder a few minutes late.
Alarm-clock delivery can show Android's alarm icon / "next alarm" in the status bar. Web: no reminder.

**Running it.** Health Connect needs native code, so **Expo Go can't run it** (the card says so instead of crashing). After `npm install`:

```bash
npx expo prebuild --clean     # only if you already had an android/ folder
npx expo run:android          # development build on a phone or emulator (or: npx eas-cli@latest build --profile development -p android)
```

`app.json` adds the plugin (permission rationale intent filter and the Android 14 `ViewPermissionUsageActivity` alias), the
`android.permission.health.READ_*` permissions (sleep, heart rate, exercise, steps, HRV), `expo-notifications` and `minSdkVersion` 26
(via `expo-build-properties`). On Android 13 or older the phone also
needs the Health Connect app (the card links to the Play Store). The phone needs a screen lock. To publish on Google Play, health
permissions must be declared in the Play Console (not needed for development builds).

**Check a real watch (development builds and the `preview` APK).** Under "Dades del rellotge", Avui shows **"Diagnòstic de Health Connect"**
(`src/components/health-diagnostics.tsx`): it asks for the read permissions, reads the last 7 days and shows, per data type, how many
records arrive, on how many days, from which app (package name) and how recent, plus our sleep score and heart rate while asleep per
night. Its ✓/✗ lines answer: does sleep arrive with stages, is there enough heart rate during the day for exertion, is there heart rate
while asleep (the resting heart rate), and does HRV arrive. Nothing is stored; "Comparteix el resultat" shares the full JSON as text (it is also printed to the Metro console). Before trying it, turn on writing to Health
Connect in the watch's own app (Samsung Health: Settings → Health Connect; Garmin Connect: needs Android 14+).

**Test build without a cable (EAS, in the cloud).** `eas.json` has a `preview` profile that builds an installable APK with the
diagnostic switched on (`EXPO_PUBLIC_HEALTH_DIAGNOSTICS=1`). Needs a free Expo account; no Android Studio, no USB:

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # first time: let it create the EAS project and an Android keystore
```

Open the link it prints on the phone, install the APK (allow installing from the browser), open the app. It runs on its own (no Metro);
use "Comparteix el resultat" in the diagnostic to send the result.

**Check it without a phone:** `TZ=Europe/Madrid npx tsx scripts/health-smoke.ts` (sleep score, exertion, form answers, sync window,
reminder times, and the forecast on a simulated patient whose fatigue follows HRV).

**Which watches give HRV** (checked 2026-12-12, from public sources; brands change this, so ⚠️ re-check on a real phone):
- **No HRV in Health Connect:** **Garmin** (its official list of shared data has no HRV, and "HRV status" is explicitly not shared:
  [Tom's Guide](https://www.tomsguide.com/wellness/fitness-trackers/garmin-clarifies-what-data-its-sharing-with-google-health-connect-heres-the-full-list))
  and **Samsung Galaxy Watch** (Samsung Health keeps HRV to itself, per third-party guides:
  [Home Assistant community](https://community.home-assistant.io/t/fitbit-garmin-samsung-and-gadgetbridge-data-into-ha-through-health-connect/1026801),
  [owen282000](https://owen282000.com/life-dashboard/health-connect-home-assistant/)). Sleep, heart rate and workouts do come through
  from both (⚠️ Samsung's all-day heart rate has been reported missing: check with the diagnostic), so their form still fills in.
- **HRV in Health Connect:** **Fitbit and Pixel Watch** (Google Health app; one night-time reading,
  [Home Assistant community](https://community.home-assistant.io/t/fitbit-garmin-samsung-and-gadgetbridge-data-into-ha-through-health-connect/1026801))
  and **Oura** ([Oura support](https://support.ouraring.com/hc/en-us/articles/10786105824531)). Withings, Polar, Whoop, Zepp, Gadgetbridge: not checked.

⚠️ Limits: not every watch writes HRV to Health Connect (then stress keeps coming from the slider). The population stress weight was learnt
from *daytime* HRV in the ETH data; many watches only measure HRV at night. Under 4 h of heart rate a day, exertion falls back to workouts.
Tested in Node and in the web build only, not yet on a real Android phone.

## What is real and what is example data

- **Real:** check-in storage and the one-per-day rule (`src/lib/store.tsx`), tomorrow's temperature (`src/lib/weather.ts`), the
  fatigue forecast and the triggers report (the model), hidden-cost calculation (`src/lib/cost.ts`), PDF generation and sharing.
- **Example data:** only in **demo mode** (simulated patient, `src/data/demo-patient.ts`), switched on from Desencadenants. Screens
  show a "Dades d'exemple" badge while it is on; the person's own check-ins are kept and win over the simulated ones.
- "High fatigue" days are **not** called *brots* (relapses) anywhere: a relapse is out of scope and is referred to the clinical team.

## Privacy

Everything is stored on the device with AsyncStorage (unencrypted), including the daily Health Connect summaries. The only data that
leaves the phone is the rounded location sent to Open-Meteo. Health Connect is opt-in, read-only, and asks for three permissions only. Before real use: encrypted storage,
consent screen with granular toggles (see `docs/05-modelling-and-design.md` §5).

## Notes

- Tested in the browser (Expo web) only. Not yet run on a real iPhone/Android: the tab bar there is the native one
  (`src/components/app-tabs.tsx`, Liquid Glass on iOS 26), the web one is `app-tabs.web.tsx`.
- In development builds the Avui tab shows "Esborra el registre d'avui" to test the form again; it is hidden in production.
- Default informal-care rate 12,71 €/h = top of the 7,67–12,71 €/h range from Spanish studies (2008 prices) ⚠️, editable in the app.
