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
| **Avui** | `src/app/index.tsx` | R1 | Daily check-in: fatigue, stress, sleep quality, physical activity (0–10 sliders), plus a yes/no on **relapse symptoms** (new, or worse and lasting > 24 h). A "yes" shows "Podria ser un brot" (clinical team / 112), and that day gets no forecast and is not learnt from; neither is the recovery after it: up to 30 days after the last "yes", less once fatigue is back near its pre-relapse level for 3 days in a row (Demà says until when). **One submission per day**: after sending it shows "Registre d'avui fet" until local midnight. On Android, the **"Dades del rellotge"** card connects Health Connect and the watch **fills in sleep and activity** (see below). The **daily reminder** (20:00 by default), the **"Veu"** section and the **"Privacitat"** row that reopens the consent screen are in **Configuració** (gear at the top right). The separate safety card was removed: the relapse question covers it. |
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

**Mode veu (whole app by voice).** "Inicia el mode veu" in Configuració (or saying "Mode veu", below) starts a conversation: on each
tab it says what the screen is for, its main data and numbered options (Avui: do/hear the check-in, safety; Demà: why, range and
confidence, the week, tomorrow's weather; Historial: factors, high-fatigue days, possible relapses, demo patient; Cost: where the money
goes, the aid, last expenses). Say a tab name, an option name or number, "què hi ha", "ajuda", "repeteix" or "surt". A floating bar
shows what it says and hears, with big "Respon ja" (cut the speech, listen now) and "Surt" buttons. The full option list is said on arriving at a screen, then a short "Digues un número del 1 al N". After a check-in started from Mode veu it offers tomorrow's forecast ("Registre enviat. Vols saber la previsió de demà?"). Listening waits up to 20 s and asks for longer end-of-speech silences on Android (slow or slurred speech). Texts come from the same functions the screens use (`src/lib/voice/screens.ts`), the
commands are parsed in `commands.ts` (tested by `npm run test:voice`), the loop is `session.ts`.

**"Mode veu" by voice (opt-in).** The "Veu" section in Configuració has a switch, **off by default**: while the app is open and in front,
the phone listens only for the phrase **"Mode veu"** with [Vosk](https://alphacephei.com/vosk/) (offline Catalan model, grammar
`["mode veu", "[unk]"]`, no audio leaves the phone). Hearing it starts Mode veu. It pauses while the check-in talks, in the background and before consent. Files: `src/lib/voice/wake.ts` (`wake.web.ts`
is a stub), `src/lib/voice/voice-mode.tsx` (provider in `_layout.tsx`), `src/components/voice-mode-setting.tsx`.
- The model (`vosk-model-small-ca-0.4`, 43 MB zip, 91 MB unpacked) is **not in git**: `npm run vosk-model` downloads it to
  `assets/model-ca`, and EAS runs the same script before installing (`eas-build-pre-install`). The `react-native-vosk` plugin
  in `app.json` bundles it.
- **First launch:** before the consent screen, a first "Mode veu" screen (`src/components/voice-mode-intro.tsx` with `voice-mode-choice.tsx`); the consent screen follows. When reopened from Configuració, the consent screen shows the same card to change it. The app asks aloud
  "Vols activar el mode veu?" and listens for "sí"/"no" **with Vosk, offline** (consent isn't given yet, so no audio may leave
  the phone); the "Sí, activa-ho" / "No, ara no" buttons work too and stop the listening. Not answering leaves it off.
- Needs a new development build after this change (`npx eas-cli build -p android --profile development`).

## The model

Tomorrow's fatigue = usual fatigue + Σ weight × input (Bayesian linear regression; full design and evidence in
[`../docs/07-risk-model.md`](../docs/07-risk-model.md)).

- **Inputs:** today's fatigue (it persists), sleep quality, stress and activity, each compared with the person's own last 90 days (usual fatigue: the same 90 days, without the weather's known effect),
  plus **sudden temperature change** (|ΔTmax| vs today), **heat** (°C of Tmax above 25 °C) and **cold** (°C of Tmin below 5 °C).
  Humidity and pressure are not used. Sleep, stress and activity are always the check-in answers; on Android the watch
  suggests the sleep and activity answers (next section).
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

## Health Connect (Android): the watch fills in the check-in

`src/lib/health/` reads, read-only, from [Health Connect](https://developer.android.com/health-and-fitness/guides/health-connect)
with the [`react-native-health-connect`](https://github.com/matinzd/react-native-health-connect) library (v5, with its own Expo
config plugin): `SleepSession`, `HeartRate`, `ExerciseSession` and `Steps`. It no longer reads heart rate variability (HRV): stress
always comes from the check-in answer.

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

- **Sync.** Reads the last 30 days when connecting (Health Connect's limit before the first permission), then from 3 days before the last
  read, when the app opens, when the day changes and when it comes back to the foreground (at most every 10 min). Inside the window read,
  data deleted in Health Connect is deleted here too; a revoked permission removes that data from every stored day. "Desconnecta" deletes
  the stored summaries (Health Connect itself is not touched).
- **Only daily summaries are stored** (encrypted, `bxlm.health.v2`: the night's sleep parts, minutes per heart-rate band, workout
  minutes, steps); raw records stay in Health Connect. Nothing is sent anywhere. The model only sees the check-in answers.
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
`android.permission.health.READ_*` permissions (sleep, heart rate, exercise, steps), `expo-notifications` and `minSdkVersion` 26
(via `expo-build-properties`). On Android 13 or older the phone also
needs the Health Connect app (the card links to the Play Store). The phone needs a screen lock. To publish on Google Play, health
permissions must be declared in the Play Console (not needed for development builds).

**Test build without a cable (EAS, in the cloud).** `eas.json` has a `preview` profile that builds an installable APK. Needs a free Expo account; no Android Studio, no USB:

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # first time: let it create the EAS project and an Android keystore
```

Open the link it prints on the phone, install the APK (allow installing from the browser), open the app. It runs on its own (no Metro).
Release builds are minified with R8: `app.json` (`expo-build-properties` → `extraProguardRules`) keeps JNA and Vosk (Mode veu's
wake phrase) and ignores JNA's reference to `java.awt`, which doesn't exist on Android; without it the build stops at
`minifyReleaseWithR8` ("Missing class java.awt.Component").
Before trying it, turn on writing to Health Connect in the watch's own app (Samsung Health: Settings → Health Connect; Garmin Connect:
needs Android 14+).

**Check it without a phone:** `TZ=Europe/Madrid npx tsx scripts/health-smoke.ts` (sleep score, exertion, form answers, sync window,
reminder times, and the forecast's "(rellotge)" notes). Needs Node 20 or newer.

⚠️ Limits: Samsung's all-day heart rate has been reported missing from Health Connect
([Home Assistant community](https://community.home-assistant.io/t/fitbit-garmin-samsung-and-gadgetbridge-data-into-ha-through-health-connect/1026801)).
Under 4 h of heart rate a day, exertion falls back to workouts.
Tested in Node and in the web build only, not yet on a real Android phone.

## What is real and what is example data

- **Real:** check-in storage and the one-per-day rule (`src/lib/store.tsx`), tomorrow's temperature (`src/lib/weather.ts`), the
  fatigue forecast and the triggers report (the model), hidden-cost calculation (`src/lib/cost.ts`), PDF generation and sharing.
- **Example data:** only in **demo mode** (simulated patient, `src/data/demo-patient.ts`), switched on from Historial. Screens
  show a "Dades d'exemple" badge while it is on; the person's own check-ins are kept and win over the simulated ones.
- "High fatigue" days are **not** called *brots* (relapses) anywhere: a relapse is out of scope and is referred to the clinical team.

## Privacy

On first launch a consent screen (`src/components/consent-sheet.tsx`) explains what happens to the data and asks, as separate
opt-ins, whether to share with the clinical team, for anonymous research and for aggregated cost statistics (personal use is
required). It can be reopened from Configuració (Privacitat). In this prototype the choices are only saved (`bxlm.consent.v1`): nothing is shared, and
no location is asked for before accepting. The only data that leaves the phone is the rounded location sent to Open-Meteo.

**Encryption at rest (GDPR Art. 32).** Everything the app saves (check-ins, expenses, temperatures, consent, the daily Health
Connect summaries, settings) goes through `src/lib/encrypted-storage.ts`, never straight to AsyncStorage; eslint refuses the
AsyncStorage import anywhere else.
- **Cipher:** each value is sealed with AES-256-GCM (`src/lib/encryption.ts`, `@noble/ciphers`). It gets a fresh random 12-byte
  nonce, and its key name is the associated data. It is stored as `enc1:` + base64.
- **Key:** made once from the system's secure random source (`expo-crypto`) and kept in the iOS Keychain or the Android Keystore
  (`expo-secure-store`, "this device only": not in backups, not on other devices).
- **Older installs:** plain values saved before encryption existed are sealed the first time they are read.
- **Values that cannot be opened** (another key, or altered) are treated as empty, with a console warning.
- **Web** is only a development preview: there the key sits in localStorage beside the data.
- **Tests:** `npm run test:encryption` checks UTF-8, base64 and AES-GCM against Node's own implementations (OpenSSL), plus
  tampering, wrong key and wrong name.

**Configuració › Privacitat** has every right in one place:

| Row | GDPR | What it does |
|---|---|---|
| Les teves dades i què comparteixes | Art. 7, 9 | Reopens the consent screen; each sharing option can be switched off on its own (withdrawal, Art. 7.3) |
| Política de privacitat | Art. 13 | The privacy notice (`src/lib/privacy-policy.ts`, shown by `src/components/privacy-policy.tsx`) |
| Exporta les meves dades | Art. 15, 20 | Every saved value, decrypted, in one JSON file (`src/lib/my-data.ts`). Phones: system share sheet. Web: download. The key is never included |
| Esborra totes les meves dades | Art. 17, 7.3 | After a confirmation: deletes every saved value, the key and the last exported file, disconnects the watch and goes back to the consent screen. It is also how the whole consent is withdrawn |

The confirmations use `src/components/dialog.tsx`: the system alert on phones, a dialog drawn by the app on web (`Alert` has no
buttons there, and some browsers block `confirm()`, which then answers "no" without showing anything).

**Privacy notice and consent record.**
- The notice opens from the consent screen too ("Llegeix la política de privacitat"), on first launch, before accepting. The
  screen also says how to withdraw consent.
- Accepting saves the notice's version (`PRIVACY_POLICY_VERSION`) and the exact text accepted with the choices made
  (`Consent.acceptedText`, Art. 7.1).
- When the notice changes, bump `PRIVACY_POLICY_VERSION`: the consent screen comes back ("Hem actualitzat la privacitat") with the
  earlier choices, until the person accepts the new text. Consents saved before the notice existed are asked again once.

Still to do before real use: the controller's name and DPO contact in the notice (placeholders now), and real sharing behind the
toggles (see `docs/05-modelling-and-design.md` §5).

## Notes

- Tested in the browser (Expo web) and in Expo Go on a phone. The same custom tab bar is used on every platform
  (`src/components/app-tabs.tsx`).
- Once today's check-in is sent, Avui shows "Modifica el registre": the form opens again with today's answers and "Desa els canvis"
  overwrites them (still one check-in per day; the model and Historial use the new values).
