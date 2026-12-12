# El meu dia amb EM: mobile prototype (Expo)

First front-end prototype of the patient app for the challenge (see [`../docs/01-challenge-brief.md`](../docs/01-challenge-brief.md)).
Expo SDK 58, Expo Router, TypeScript. iOS look (Apple Human Interface Guidelines: large titles, grouped lists, SF Symbols) with a pastel palette
(`src/constants/palette.ts`: pastel fills, a deeper tone of each colour for text). UI text is in Catalan.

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
| **Avui** | `src/app/index.tsx` | R1 | Daily check-in: fatigue, stress, sleep quality, physical activity (0–10 sliders), plus a yes/no on **relapse symptoms** (new, or worse and lasting > 24 h). A "yes" shows "Podria ser un brot" (clinical team / 112), and that day gets no forecast and is not learnt from; neither is the recovery after it: up to 30 days after the last "yes", less once fatigue is back near its pre-relapse level for 3 days in a row (Demà says until when). **One submission per day**: after sending it shows "Registre d'avui fet" until local midnight. Below it, a "Privacitat" row that reopens the consent screen (the separate safety card was removed: the relapse question covers it). |
| **Demà** | `src/app/dema.tsx` | R2 + R3 | Expected fatigue for tomorrow from the **personal model** (tomorrow's **real** temperature from Open-Meteo, fetched when the app opens), labelled with the same rule as the high-fatigue days everywhere (`fatigueLevel` in `factors.ts`): "Dia de fatiga alta" (≥ usual + 1.5 or ≥ 7), "Més fatiga del normal" (≥ usual + 0.5) or "Fatiga normal per a tu", and under it the **risk of a pseudo-relapse** tomorrow (baix < 20%, moderat < 50%, alt ≥ 50% probability of a high-fatigue day; `pseudoRelapseRisk`, ⚠️ cut-offs are a team choice). With relapse symptoms today it shows the relapse alert instead of a forecast. 80% range and confidence. **Why**: one bullet for every model input (all seven, always), most influential first: the input's check-in icon, its name, how it is today in small grey text, a label and its points in small. Labels: lleu / moderat / fort or "Redueix la fatiga" (present today, clear weight); "Efecte no clar" (present today, but the person's weight still has a 90% interval that includes zero); "Sense efecte demà" (as usual today, so it adds nothing). Under it, the place the temperature is for and the Open-Meteo credit. **No forecast** until today's check-in is done and the temperature has loaded (`getForecast` returns null): the screen asks for the check-in instead. This week's chart (grey bars, red on high-fatigue days as in Historial, tomorrow striped) with a dotted line at the week's mean, then the usual fatigue in its own card. |
| **Historial** | `src/app/desencadenants.tsx` | R3 | Period picker (90 dies / 1 any / Màx), a fatigue chart with the period's KPIs, the person's learnt effect of each of the seven factors (the six agreed ones plus fatigue of the day before), laid out like Demà's reasons: label (lleu / moderat / fort, "Et sol ajudar", or "Efecte no clar" while the 90% interval still crosses zero), points, and a short self-care tip only when the factor clearly raises fatigue ⚠️ (tips to review with the clinical team). Then every high-fatigue day with its conditions (temperature of that day; fatigue, sleep, stress and activity from the day before). A **high-fatigue day** uses the same rule as the forecast everywhere: fatigue ≥ usual + 1.5 or ≥ 7 (`isHighFatigueDay` in `risk-model.ts`). Tapping a factor opens a minimal line chart of how its effect (points) changed over the chosen period, on a scale that fits the line with labelled ticks (`trend` in `getTriggersReport`, geometry in `src/lib/trend.ts`). **Exports an A4 PDF for the doctor** (`src/lib/report-html.ts`, which also keeps the day counts per factor), with the same chart for every factor. Days with possible relapse symptoms are listed apart ("Possibles brots", also in the PDF), never as high-fatigue days. With fewer than 14 learning days it offers a simulated demo patient. |
| **Cost** | `src/app/cost.tsx` | R4 | Hidden cost while waiting for dependency benefits: application/resolution dates, amount of the benefit (€/month), expenses (one-off, weekly, monthly) in five categories, care ("Cura i assistència") included as a category. Top card: all expenses up to today − benefit received since the resolution (€/month × months) = out of pocket, plus days waited. "On van els diners" and the expense list ignore the benefit: they show what the illness costs. |

## Voice check-in (Avui tab)

"Respon amb la veu" asks the same four 0–10 questions out loud, then the form's relapse-symptoms yes/no, and finally reads back
what it noted ("He apuntat: fatiga 7, estrès 5, son 3 i activitat 4, sense símptomes nous. És correcte?"). The answers **fill the
form** (sliders and Sí/No) and are said back ("Has dit 7."). A spoken "sí" submits through the same `submitCheckIn()` (one per day; saved with
`source: 'voice'`). A "sí" to the relapse question says "Podria ser un brot" with the same advice as the relapse alert. After three
failed tries a question falls back to the form. A "no" to the read-back goes through the answers one by one ("Fatiga, 7. És
correcte?"; "no" asks again, "no, un 5" changes it). Owner: Sami. Design and
privacy notes: [`../docs/09-voice-capture.md`](../docs/09-voice-capture.md) §9.

| File | What it does |
|---|---|
| `src/lib/voice/parse.ts` | Reads a 0–10 number or sí/no from what was said (Catalan, Spanish, English). Pure, tested by `npm run test:voice` |
| `src/lib/voice/dialogue.ts` | What the app says (Catalan) |
| `src/lib/voice/speech.ts` | Wraps `expo-speech` (text-to-speech) and `expo-speech-recognition` (speech-to-text) |
| `src/lib/voice/use-voice-check-in.ts` | Runs the conversation |
| `src/components/voice-check-in.tsx` | The card above the sliders |

Where it works:
- **Web:** Chrome, Edge and Safari via the browser's speech API. Chrome sends the audio to Google, as the card says. Not in Firefox.
- **Phones:** needs a **development build** (`npx expo run:android` / `npx expo run:ios`, or an EAS development build), because
  `expo-speech-recognition` has native code. **In Expo Go the card hides itself**, and the rest of the app works as before.
- **On-device recognition** is used when the phone has the Catalan model installed. The questions are spoken only if a Catalan voice
  is installed; otherwise they're shown on screen.
- **Nothing is recorded or stored except the four numbers.**

**Mode veu (whole app by voice).** "Inicia el mode veu" on Avui (or saying "Mode veu", below) starts a conversation: on each
tab it says what the screen is for, its main data and numbered options (Avui: do/hear the check-in, safety; Demà: why, range and
confidence, the week, tomorrow's weather; Historial: factors, high-fatigue days, possible relapses, demo patient; Cost: where the money
goes, the aid, last expenses). Say a tab name, an option name or number, "què hi ha", "ajuda", "repeteix" or "surt". A floating bar
shows what it says and hears, with big "Respon ja" (cut the speech, listen now) and "Surt" buttons. The full option list is said on arriving at a screen, then a short "Digues un número del 1 al N". After a check-in started from Mode veu it offers tomorrow's forecast ("Registre enviat. Vols saber la previsió de demà?"). Listening waits up to 20 s and asks for longer end-of-speech silences on Android (slow or slurred speech). Texts come from the same functions the screens use (`src/lib/voice/screens.ts`), the
commands are parsed in `commands.ts` (tested by `npm run test:voice`), the loop is `session.ts`.

**"Mode veu" by voice (opt-in).** The "Veu" section on Avui has a switch, **off by default**: while the app is open and in front,
the phone listens only for the phrase **"Mode veu"** with [Vosk](https://alphacephei.com/vosk/) (offline Catalan model, grammar
`["mode veu", "[unk]"]`, no audio leaves the phone). Hearing it starts Mode veu. It pauses while the check-in talks, in the background and before consent. Files: `src/lib/voice/wake.ts` (`wake.web.ts`
is a stub), `src/lib/voice/voice-mode.tsx` (provider in `_layout.tsx`), `src/components/voice-mode-setting.tsx`.
- The model (`vosk-model-small-ca-0.4`, 43 MB zip, 91 MB unpacked) is **not in git**: `npm run vosk-model` downloads it to
  `assets/model-ca`, and EAS runs the same script before installing (`eas-build-pre-install`). The `react-native-vosk` plugin
  in `app.json` bundles it.
- **First launch:** before the consent screen, a first "Mode veu" screen (`src/components/voice-mode-intro.tsx` with `voice-mode-choice.tsx`); the consent screen follows. When reopened from Avui, the consent screen shows the same card to change it. The app asks aloud
  "Vols activar el mode veu?" and listens for "sí"/"no" **with Vosk, offline** (consent isn't given yet, so no audio may leave
  the phone); the "Sí, activa-ho" / "No, ara no" buttons work too and stop the listening. Not answering leaves it off.
- Needs a new development build after this change (`npx eas-cli build -p android --profile development`).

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
model also has the temperature of days the app was not opened (up to 14 days back). No API key. If location is denied it uses Barcelona. Demà says which place the temperature is for (or that location is not
allowed) and credits Open-Meteo.com (CC BY 4.0). Nothing is fetched before the person accepts the consent screen.

## What is real and what is example data

- **Real:** check-in storage and the one-per-day rule (`src/lib/store.tsx`), tomorrow's temperature (`src/lib/weather.ts`), the
  fatigue forecast and the triggers report (the model), hidden-cost calculation (`src/lib/cost.ts`), PDF generation and sharing.
- **Example data:** only in **demo mode** (simulated patient, `src/data/demo-patient.ts`), switched on from Historial. Screens
  show a "Dades d'exemple" badge while it is on; the person's own check-ins are kept and win over the simulated ones.
- "High fatigue" days are **not** called *brots* (relapses) anywhere: a relapse is out of scope and is referred to the clinical team.

## Privacy

On first launch a consent screen (`src/components/consent-sheet.tsx`) explains what happens to the data and asks, as separate
opt-ins, whether to share with the clinical team, for anonymous research and for aggregated cost statistics (personal use is
required). It can be reopened from Avui. In this prototype the choices are only saved (`bxlm.consent.v1`): nothing is shared, and
no location is asked for before accepting. Everything is stored on the device with AsyncStorage (unencrypted). The only data that
leaves the phone is the rounded location sent to Open-Meteo. Before real use: encrypted storage and real sharing behind these toggles
(see `docs/05-modelling-and-design.md` §5).

## Notes

- Tested in the browser (Expo web) and in Expo Go on a phone. The same custom tab bar is used on every platform
  (`src/components/app-tabs.tsx`).
- In development builds the Avui tab shows "Esborra el registre d'avui" to test the form again; it is hidden in production.
