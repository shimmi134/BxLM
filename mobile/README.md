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
| **Demà** | `src/app/dema.tsx` | R2 + R3 | Tomorrow's **real** max/min temperature for the person's location (Open-Meteo), expected fatigue, likely range, and **why**, step by step: usual level, then each factor present adds its points, then the result. This week's chart. |
| **Desencadenants** | `src/app/desencadenants.tsx` | R3 | Effect of each of the six factors (points + uncertainty interval), how many high-fatigue days it was present on, and every high-fatigue day (≥ 7/10) with its conditions. **Exports an A4 PDF for the doctor** (`src/lib/report-html.ts`). |
| **Cost** | `src/app/cost.tsx` | R4 | Hidden cost while waiting for dependency benefits: application/resolution dates, expenses (one-off, weekly, monthly), informal-care hours × editable €/h. Shows total, cost per day, days vs 180 (law) and 60 (Pla CURA). |

## The six factors

Only these are used anywhere in the app: **heat** (Tmax ≥ 28 °C), **sudden temperature change** (Tmax changes ≥ 5 °C vs the day
before), **cold** (Tmin ≤ 5 °C), **poor sleep** (≤ 4/10), **high stress** (≥ 7/10), **intense physical activity** (≥ 8/10 the day
before). Humidity and pressure are not used. Thresholds live in `THRESHOLDS` in `src/data/mock.ts` and are placeholders ⚠️.

## Weather

`src/lib/weather.ts` asks for location permission, rounds the coordinates to 2 decimals (≈1 km) and calls
`https://api.open-meteo.com/v1/forecast?daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
(today + tomorrow; today's max is needed for the sudden-change factor). No API key. If location is denied it uses Barcelona and
says so. The town name comes from reverse geocoding on iOS/Android; on web it shows "la teva zona". Attribution
"Open-Meteo.com" is shown (CC BY 4.0).

## What is real and what is example data

- **Real logic:** daily check-in storage and the one-per-day rule (`src/lib/store.tsx`), tomorrow's temperature (`src/lib/weather.ts`),
  hidden-cost calculation (`src/lib/cost.ts`),
  PDF generation and sharing (`src/lib/export-pdf.ts`, `.web.ts` opens the browser print dialog).
- **Example data / placeholder (`src/data/mock.ts`):** factor effects, usual fatigue level and high-fatigue episodes. `getForecast()`
  is a placeholder that adds the example effect of each factor present tomorrow (real temperature + today's check-in) to the example
  usual level. Screens show a "Dades d'exemple" badge. **The model team replaces `getForecast()` and `getTriggersReport()`** with real output of the same types
  (`FatigueForecast`, `TriggersReport`); the screens should not need changes.
- "High fatigue" days are **not** called *brots* (relapses) anywhere: a relapse is out of scope and is referred to the clinical team.

## Privacy

Everything is stored on the device with AsyncStorage (unencrypted). The only data that leaves the phone is the rounded location
sent to Open-Meteo. Before real use: encrypted storage,
consent screen with granular toggles (see `docs/05-modelling-and-design.md` §5).

## Notes

- Tested in the browser (Expo web) only. Not yet run on a real iPhone/Android: the tab bar there is the native one
  (`src/components/app-tabs.tsx`, Liquid Glass on iOS 26), the web one is `app-tabs.web.tsx`.
- In development builds the Avui tab shows "Esborra el registre d'avui" to test the form again; it is hidden in production.
- Default informal-care rate 12,71 €/h = top of the 7,67–12,71 €/h range from Spanish studies (2008 prices) ⚠️, editable in the app.
