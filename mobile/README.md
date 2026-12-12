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
| **Avui** | `src/app/index.tsx` | R1 | Daily check-in: fatigue, stress, sleep quality, physical activity (0–10 sliders). **One submission per day**: after sending it shows "Registre d'avui fet" until local midnight. Includes the safety card (new symptoms, fever or > 24 h → clinical team / 112). |
| **Demà** | `src/app/dema.tsx` | R2 + R3 | Expected fatigue for tomorrow from the **personal model** (tomorrow's **real** temperature from Open-Meteo, fetched when the app opens), 80% range and confidence. **Why**: one bullet for every model input (all seven, always), most influential first: the input's check-in icon, its name, how it is today in small grey text, a label and its points in small. Labels: lleu / moderat / fort or "Redueix la fatiga" (present today, clear weight); "Efecte no clar" (present today, but the person's weight still has a 90% interval that includes zero); "Sense efecte avui" (as usual today, so it adds nothing). **No forecast** until today's check-in is done and the temperature has loaded (`getForecast` returns null): the screen asks for the check-in instead. This week's chart (no grid) with a dashed line at the week's mean, then the usual fatigue in its own card. |
| **Desencadenants** | `src/app/desencadenants.tsx` | R3 | The person's learnt effect of each of the seven factors (the six agreed ones plus fatigue of the day before; points; "Efecte no clar" while the 90% interval still crosses zero), how many high-fatigue days it was present on, and every high-fatigue day with its conditions (temperature of that day; fatigue, sleep, stress and activity from the day before). A **high-fatigue day** uses the same rule as the forecast everywhere: fatigue ≥ usual + 1.5 or ≥ 7 (`isHighFatigueDay` in `risk-model.ts`). **Exports an A4 PDF for the doctor** (`src/lib/report-html.ts`). With fewer than 14 learning days it offers a simulated demo patient. |
| **Cost** | `src/app/cost.tsx` | R4 | Hidden cost while waiting for dependency benefits: application/resolution dates, amount of the benefit (€/month), expenses (one-off, weekly, monthly) in five categories, care ("Cura i assistència") included as a category. Top card: all expenses up to today − benefit received since the resolution (€/month × months) = out of pocket, plus days waited. "On van els diners" and the expense list ignore the benefit: they show what the illness costs. |

## The model

Tomorrow's fatigue = usual fatigue + Σ weight × input (Bayesian linear regression; full design and evidence in
[`../docs/07-risk-model.md`](../docs/07-risk-model.md)).

- **Inputs:** today's fatigue (it persists), sleep quality, stress and activity, each compared with the person's own last 90 days (usual fatigue: the same 90 days, without the weather's known effect),
  plus **sudden temperature change** (|ΔTmax| vs today), **heat** (°C of Tmax above 25 °C) and **cold** (°C of Tmin below 5 °C).
  Humidity and pressure are not used.
- **Starting weights:** `src/data/weights-population.json`, learnt from the ETH Zurich MS dataset (58 people with MS) by
  `../model/train_population.py`. Don't edit it by hand; retrain instead.
- **Learning:** `learnFromHistory()` rebuilds the person's weights from the stored check-ins + daily temperatures (every pair of
  consecutive check-ins is one learning day). Nothing else is stored.
- **Files:** `src/lib/risk-model.ts` (maths, no RN imports, checked against Python by `../model/ts/parityCheck.ts`),
  `src/lib/forecast.ts` (screens' data + Catalan explanations), `src/data/factors.ts` (the factors, thresholds, types),
  `src/data/demo-patient.ts` (simulated patient for demos).
- **When a factor is "present"** (`PRESENT` in `src/data/factors.ts`, used for the day counts and red flags): heat/cold use the
  model's thresholds (25 °C / 5 °C); sudden change |ΔTmax| ≥ 5 °C; sleep, stress and activity use the model's own comparison
  (`inputZ` in `risk-model.ts`): the previous day's answer is at least 1 standard deviation from the person's previous 90 days
  (worse sleep, more stress, more activity), so the counts match the effects shown.

## Weather

`src/lib/weather.ts` asks for location permission, rounds the coordinates to 2 decimals (≈1 km) and calls
`https://api.open-meteo.com/v1/forecast?daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
with `past_days=14` (the last 14 days, today and tomorrow; today's max is needed for the sudden-change factor). The fetch runs when
the app opens (`useTomorrowWeather` in the store, whatever screen is shown) and every day's max/min is merged into `weatherLog`, so the
model also has the temperature of days the app was not opened (up to 14 days back). No API key. If location is denied it uses Barcelona and
says so. The town name comes from reverse geocoding on iOS/Android; on web it shows "la teva zona". Attribution
"Open-Meteo.com" is shown (CC BY 4.0).

## What is real and what is example data

- **Real:** check-in storage and the one-per-day rule (`src/lib/store.tsx`), tomorrow's temperature (`src/lib/weather.ts`), the
  fatigue forecast and the triggers report (the model), hidden-cost calculation (`src/lib/cost.ts`), PDF generation and sharing.
- **Example data:** only in **demo mode** (simulated patient, `src/data/demo-patient.ts`), switched on from Desencadenants. Screens
  show a "Dades d'exemple" badge while it is on; the person's own check-ins are kept and win over the simulated ones.
- "High fatigue" days are **not** called *brots* (relapses) anywhere: a relapse is out of scope and is referred to the clinical team.

## Privacy

Everything is stored on the device with AsyncStorage (unencrypted). The only data that leaves the phone is the rounded location
sent to Open-Meteo. Before real use: encrypted storage,
consent screen with granular toggles (see `docs/05-modelling-and-design.md` §5).

## Notes

- Tested in the browser (Expo web) only. Not yet run on a real iPhone/Android: the tab bar there is the native one
  (`src/components/app-tabs.tsx`, Liquid Glass on iOS 26), the web one is `app-tabs.web.tsx`.
- In development builds the Avui tab shows "Esborra el registre d'avui" to test the form again; it is hidden in production.
