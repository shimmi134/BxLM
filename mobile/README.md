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
| **Avui** | `src/app/index.tsx` | R1 | Daily check-in: fatigue, stress, sleep quality, physical activity (0–10 sliders). **One submission per day**: after sending it shows "Registre d'avui fet" until local midnight. On Android, the **"Dades del rellotge"** card connects Health Connect (sleep, steps, HRV; see below). Includes the safety card (new symptoms, fever or > 24 h → clinical team / 112). |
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

## Health Connect (Android): sleep, steps and HRV from the watch

`src/lib/health/` reads three things from [Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect),
read-only, with the [`react-native-health-connect`](https://github.com/matinzd/react-native-health-connect) library (v5, which
ships its own Expo config plugin):

| Model input | Health Connect record | Daily value (`aggregate.ts`) | Model input (`model-inputs.ts`) |
|---|---|---|---|
| sleep | `SleepSession` | Hours asleep in sessions ending between 18:00 the day before and 18:00 (awake / out-of-bed stages left out; overlapping sessions from two apps merged) | hours |
| activity | `Steps` | Hourly totals (Health Connect removes phone + watch duplicates), summed per day | ln(1 + steps) |
| stress | `HeartRateVariabilityRmssd` | Geometric mean of the day's RMSSD readings | −ln(RMSSD): low HRV = more stress |

- **When the watch replaces the slider.** Per input: when Health Connect has that input on **≥ 5 of the last 28 days** (the model's
  own minimum to compare with "usual"), the whole history of that input uses the watch value; otherwise the slider. One source per input,
  so hours are never compared with 0–10 answers. A day without watch data counts as "as usual" (docs/07 §2.5). If today has no watch
  value, today's slider answer is used, compared with past slider answers (both are z-scores). The check-in form is unchanged.
- **Steps during the day.** Today's steps only cover the day so far, so they are compared with past days **up to the same time**
  (`stepsByHour`); the reason says "fins ara".
- **Baselines from day one.** Connecting reads the last 30 days (Health Connect's limit before the first permission). Watch days before the
  first check-in are only used as the "usual" to compare with; learning days stay pairs of consecutive check-ins.
- **Where it shows.** Demà: "Has dormit menys del normal · 5 h 40 min", "VFC més baixa del normal (més estrès) · 28 ms", "… · 3.120 passos
  fins ara". Desencadenants and the PDF show the measured values of the day before instead of "x/10". Demo mode ignores watch data.
- **Sync.** When the app opens, when the day changes and when it comes back to the foreground (at most every 10 min): from 3 days before
  the last read (watches upload late). Inside the window read, data deleted in Health Connect is deleted here too; a revoked permission
  removes that input from every stored day. "Desconnecta" deletes the stored summaries (Health Connect itself is not touched).
- **Only daily summaries are stored** (AsyncStorage key `bxlm.health.v1`); raw records stay in Health Connect. Nothing is sent anywhere.
- **iOS / web:** `health-connect.ts` (no-op), the card is hidden and the sliders are used. Apple Health would be a `health-connect.ios.ts` with the same functions.

**Running it.** Health Connect needs native code, so **Expo Go can't run it** (the card says so instead of crashing). After `npm install`:

```bash
npx expo prebuild --clean     # only if you already had an android/ folder
npx expo run:android          # development build on a phone or emulator (or: npx eas-cli@latest build --profile development -p android)
```

`app.json` adds the plugin (permission rationale intent filter and the Android 14 `ViewPermissionUsageActivity` alias), the
`android.permission.health.READ_*` permissions (sleep, steps, HRV, and heart rate for the diagnostic below) and `minSdkVersion` 26
(via `expo-build-properties`). On Android 13 or older the phone also
needs the Health Connect app (the card links to the Play Store). The phone needs a screen lock. To publish on Google Play, health
permissions must be declared in the Play Console (not needed for development builds).

**Check a real watch (development builds and the `preview` APK).** Under "Dades del rellotge", Avui shows **"Diagnòstic de Health Connect"**
(`src/components/health-diagnostics.tsx`): it asks for the read permissions plus heart rate, reads the last 7 days and shows, per data
type, how many records arrive, on how many days, from which app (package name) and how recent, plus the mean heart rate while asleep per
night. It answers "does HRV arrive?" and "would the night heart rate proposal work?" (`sleepingHeartRateByWakeDay` in `aggregate.ts`,
not used by the model). Nothing is stored; "Comparteix el resultat" shares the full JSON as text (it is also printed to the Metro console). Before trying it, turn on writing to Health
Connect in the watch's own app (Samsung Health: Settings → Health Connect; Garmin Connect: needs Android 14+).

**Test build without a cable (EAS, in the cloud).** `eas.json` has a `preview` profile that builds an installable APK with the
diagnostic switched on (`EXPO_PUBLIC_HEALTH_DIAGNOSTICS=1`). Needs a free Expo account; no Android Studio, no USB:

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # first time: let it create the EAS project and an Android keystore
```

Open the link it prints on the phone, install the APK (allow installing from the browser), open the app. It runs on its own (no Metro);
use "Comparteix el resultat" in the diagnostic to send the result.

**Check it without a phone:** `TZ=Europe/Madrid npx tsx scripts/health-smoke.ts` (aggregation, sync window, and the forecast on a simulated
patient whose fatigue follows sleep hours).

**Which watches give HRV** (checked 2026-12-12, from public sources; brands change this, so ⚠️ re-check on a real phone):
- **No HRV in Health Connect:** **Garmin** (its official list of shared data has no HRV, and "HRV status" is explicitly not shared:
  [Tom's Guide](https://www.tomsguide.com/wellness/fitness-trackers/garmin-clarifies-what-data-its-sharing-with-google-health-connect-heres-the-full-list))
  and **Samsung Galaxy Watch** (Samsung Health keeps HRV to itself, per third-party guides:
  [Home Assistant community](https://community.home-assistant.io/t/fitbit-garmin-samsung-and-gadgetbridge-data-into-ha-through-health-connect/1026801),
  [owen282000](https://owen282000.com/life-dashboard/health-connect-home-assistant/)). Sleep and steps do come through from both.
- **HRV in Health Connect:** **Fitbit and Pixel Watch** (Google Health app; one night-time reading,
  [Home Assistant community](https://community.home-assistant.io/t/fitbit-garmin-samsung-and-gadgetbridge-data-into-ha-through-health-connect/1026801))
  and **Oura** ([Oura support](https://support.ouraring.com/hc/en-us/articles/10786105824531)). Withings, Polar, Whoop, Zepp, Gadgetbridge: not checked.

⚠️ Limits: not every watch writes HRV to Health Connect (then stress keeps coming from the slider). The population stress weight was learnt
from *daytime* HRV in the ETH data; many watches only measure HRV at night. Partial wear (watch off most of the day) looks like a low-activity day.
Tested in Node only, not yet on a real Android phone.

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
