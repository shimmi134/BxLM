# Voice capture of the daily values (R1 by speech)

Researched 2026-12-12. ✅ = official docs or model card · ⚠️ = third-party, press or unverified, so test it on a device.

**Goal:** the person *says* their day ("I'm quite tired today, about a 7, slept badly, stressful day at work") and the app stores
`fatigue = 7, sleep_quality = bad, stress = high`, plus any red flags or expenses. It must take seconds (R1) and work for people with low hand mobility
(the brief's screenless / ALS idea). It must also work in **Catalan, Spanish and English**.

## 1. The pipeline

```
mic ──▶ speech-to-text (ASR) ──▶ text ──▶ extract values (rules or LLM) ──▶ read back + confirm ──▶ store numbers only
          (on-device preferred)                  │                                   (TTS or screen)        (delete the audio)
                                                 └─▶ red flags (new symptoms / >24 h / fever) → "contact your clinical team"
```

## 2. Speech-to-text options
| Option | Catalan? | Offline? | Notes |
|---|---|---|---|
| **Android `SpeechRecognizer`** (platform) ✅ | ⚠️ not confirmed on-device. Call `checkRecognitionSupport()` on a test phone; languages may need `triggerModelDownload()` | `createOnDeviceSpeechRecognizer()` on Android 12+ (throws if there's no on-device recognizer) | **Easiest for the hackathon.** If on-device Catalan is missing, the default recognizer may send audio to Google's servers, which is a privacy trade-off to state |
| **ML Kit GenAI Speech Recognition** ✅ | ⚠️ the listed locales include es-ES, en-US, fr-FR…, Catalan not seen | Yes | Newer API, limited device support |
| **Vosk** `vosk-model-small-ca-0.4` ✅ | **Yes** | **Yes**, about 42 MB, Apache 2.0 | Built for Android and Raspberry Pi. A community benchmark reports ~11.7% WER on Catalan ⚠️. Small Spanish and English models also exist. Wrappers: `react-native-vosk`, Capacitor plugin |
| **Whisper** (OpenAI, open) via `whisper.cpp` | Yes (multilingual) | Yes. "small" is ~465 MB at f16 and smaller when quantised ⚠️ | Good accuracy but heavier. Softcatalà found Catalan fine-tunes of small models were *worse* than the originals in human evaluation ⚠️ |
| **Projecte AINA** (BSC/Generalitat) `whisper-large-v3-ca-3catparla` ✅ | **Yes**, fine-tuned on 710 h of Catalan, including dialect varieties | Server only (large-v3 is too big for a phone) | There's a `faster-whisper` variant and a small Catalan/Spanish `whisper-large-v3-tiny-caesar` ⚠️. **BSC co-organises bitsxlaMarató**, which is a nice pitch angle. Also `BSC-LT/ConMamba-small-ca` ⚠️ |
| Cloud ASR (Google Cloud, Azure, OpenAI API) | Yes (ca-ES) ⚠️ | No | Highest accuracy, but **health audio leaves the phone**. Needs a DPA, an EU region and no retention. Avoid as the default |

## 3. Turning the transcript into values
**A. Guided mini-dialogue (robust, offline, rule-based).** The app asks 3–4 short questions using text-to-speech:
"From 0 to 10, how tired are you today?" → expects a number · "How did you sleep: well, OK or badly?" · "Stress from 0 to 10?" ·
"Any new symptoms, fever, or symptoms lasting more than a day?" (red flag).
- Parsing means number words in three languages (*set / siete / seven*) plus a few keywords. It works with Vosk or the platform recognizer.
- It takes about 15–20 seconds. It matches the validated **0–10 numeric rating** wording, so voice and tap answers are comparable.
- Phone-based voice (IVR) versions of numeric rating scales and PRO-CTCAE were tested for equivalence with paper and tablet versions in cancer studies ⚠️. There's no validation for conversational assistants yet.

**B. Free speech + LLM extraction (natural, more powerful).** "How was your day?" leads to a free answer, and an LLM fills a fixed JSON schema
`{fatigue_0_10, sleep_quality, stress_0_10, activity, red_flags[], expenses[]}`, using null when something wasn't mentioned. The app then asks only about the missing items.
- **It can also capture hidden-cost items (R4):** "today I paid €45 for physio and a taxi to the hospital" becomes expense entries.
- **On-device LLM:** ML Kit **GenAI Prompt API** (Gemini Nano) supports **typed structured output** ✅ (`com.google.mlkit:genai-prompt`, beta). But it runs only on
  recent flagships (best on Pixel 10, nano-v3; some Xiaomi, Honor, vivo), needs the app in the foreground, has a per-app quota and a <4,000-token input ✅.
- **Server LLM** (e.g. Claude) is the most capable option, but sends health text off the phone. Only send the transcript (never audio), with consent, from an EU-hosted backend.
- **Always confirm by reading back:** "I logged fatigue 7, slept badly, stress 6. Is that right?" with yes / correct. This keeps the human in the loop and fits "no black boxes".

**Recommendation:** build **A as the baseline** (it always works offline). Add **B** on top when an LLM is available, and fall back to A's questions for anything B missed.

## 4. Where the person can talk to it (entry points)
- **In-app mic button** and a **home-screen widget**: one tap, then speak. The simplest option.
- **Evening notification**: "How was today?" with a voice reply.
- **Garmin watch:** **Connect IQ SDK 9.3 (Oct 2026) opened the watch microphone and speaker to third-party apps** (`AudioInput` permission,
  API level 6.0.3). Recording works only while the app is on screen ⚠️. Supported watches reportedly include Fenix 8/9, Forerunner 570/970, Venu 4, Venu X1 ⚠️.
  A watch app could record the check-in and send it to the phone. That's a strong fit with the brief's "smartwatch alert / low hand mobility". A stretch goal.
- **Phone assistants:** Google retired Assistant on Android phones on 4 Sep 2026 and Gemini replaced it ⚠️. **App Actions support under Gemini is unclear**,
  so don't build on it. On iOS, Siri via App Intents is possible ⚠️ (not researched).
- **Smart speakers** (Alexa skill, Nest): screenless and good for ALS, but cloud-based and outside our privacy-by-design story. Pitch it as future work.
- **Text-to-speech** for the questions and the alert: the Android `TextToSpeech` engine (check that a Catalan voice is installed) ⚠️. AINA also publishes Catalan TTS models ⚠️.

## 5. Accessibility: dysarthria (important for MS and **especially ALS**)
- Commercial ASR is **less accurate on MS speech** than on controls, and accuracy **falls with disease duration**. Amazon and Google beat IBM Watson
  (*Int J Speech Technol* 2021).
- In ALS, **most people eventually develop dysarthria, and about a third report it as their first symptom** (*JSLHR* 2024). Google Cloud ASR showed
  limited value on ALS speech (52 people with ALS vs 20 controls, PMC9567308). ASR accuracy depends on dysarthria severity.
- **Design consequences:**
  - keep answers short and constrained (numbers, yes/no);
  - always read back and confirm;
  - give one-tap fallbacks (big buttons, watch buttons);
  - let the person repeat or answer "skip";
  - never block on a failed recognition.
  - For ALS the voice route may degrade over time, so pair it with watch buttons or eye-gaze/switch access as future work.

## 6. Privacy (non-negotiable)
- Treat audio as **health data** (and potentially **biometric** data if used to identify someone): GDPR Art. 9.
- **Process on-device, store only the extracted numbers, delete the audio straight away**, and make that visible in the consent screen.
- Use cloud ASR or an LLM only with explicit, separate, revocable consent, and send text only.
- *Speech as a biomarker* (e.g. a declining speaking rate in ALS) is an interesting research extension, but it needs separate consent and isn't in scope for the hackathon.

## 7. Suggested hackathon plan
1. An Android in-app mic button running the guided mini-dialogue (option A), with the platform `SpeechRecognizer`. Test Catalan on the team's phones first,
   and **switch to Vosk** (offline Catalan) if Catalan isn't available on-device.
2. Read back and confirm, then store the values. They become the R1 inputs for the model.
3. Stretch: free-speech extraction (option B) with Gemini Nano if a team phone supports it, otherwise a server LLM. This also logs expenses for R4.
4. Stretch: a Garmin Connect IQ voice check-in on a supported watch.

## 8. Owner, interface with the watch part, and next steps
**Owner: Sami** (voice). The watch part (Garmin data, Connect IQ app, alerts) belongs to a teammate (TBD). See `decisions.md`, 2026-12-12.

**Shared daily check-in record.** Every capture channel produces the same fields, so the model doesn't care where they came from:
**voice** (spoken check-in), **tap** (the same questions answered by touching the phone screen: a 0–10 slider or big buttons, which is also the fallback when
voice fails), and **watch** (buttons or mic on the Garmin). Note: "tap" here is *not* the finger-tapping dexterity test (`tappingTask.csv`) in the ETH dataset.
**Updated 2026-12-12 to match Miquel's app** (`mobile/src/lib/store.tsx`, type `CheckIn`). The record is the app's existing check-in, and
voice only adds optional fields:
- Existing: `date` (YYYY-MM-DD, one per day), `fatigue`, `stress`, `sleep`, `activity` (all **0–10**; `sleep` is *quality*, so **10 = slept very well**,
  the opposite direction to the others), `submittedAt`.
- Proposed optional additions: `source` (`'tap' | 'voice' | 'watch'`) and `confirmed` (the person confirmed the read-back). Optional fields
  keep the stored `bxlm.checkins.v1` data compatible.
- Red flags stay in the existing **SafetyCard** (not stored). The voice flow asks the same question and opens that card.
- Expenses use the app's existing `Expense` type (`mobile/src/lib/cost.ts`: category `fisio | transport | material | altres`, label, amount, date, recurrence).
- **No audio and no raw transcript stored.**
- The model uses six factors only (heat, sudden temperature change, cold, sleep, stress, activity; `decisions.md`), so voice asks only for these four check-in values.

If the watch records speech (Garmin mic), it sends audio or text to the phone, and the voice pipeline here does recognition and extraction.

**Next steps for the voice part (research and design, no code yet):**
1. On each team phone, check which of **ca-ES / es-ES / en** are available for **on-device** recognition, and note the results here.
2. Write the **spoken dialogue script** in ca/es/en: questions, accepted answers, read-back sentence, and the red-flag message (wording must
   respect the scope rule: refer, never diagnose).
3. List the **vocabulary for rule-based parsing**: numbers 0–10 in three languages, and sleep and stress words.
4. **Choose the ASR engine** from the test: platform `SpeechRecognizer` or Vosk (offline Catalan).
5. Decide on **free-speech extraction (option B)**: is Gemini Nano available on a team phone, or a server LLM with consent?
6. Draft the **microphone consent text** (on-device processing, audio deleted, optional cloud).
7. Mentor questions: patients' language preference, and whether anyone with dysarthria could try the dialogue (see `06-open-questions.md`).

## 9. Plan: adding voice to the Expo app (`mobile/`), proposal 2026-12-12, owner Sami
**Status (2026-12-12): phase 1 (the voice check-in on Avui) is built on branch `feat/voice-checkin`** and not merged yet. It touches Miquel's
`index.tsx`, `safety-card.tsx`, `store.tsx` and `app.json`, so he should review it.
- **Checked:** parser tests (`npm run test:voice`), lint, typecheck (only 2 existing errors in `app-tabs.web.tsx` / `theme.ts`), web and Android
  bundles build, and the card renders in Chrome with no console errors.
- **Not yet checked:** a real spoken run (needs a person and a microphone) and a phone development build. Phase 0 (the device language check) is still to do.
  How it works and where it runs: `mobile/README.md` → "Voice check-in".

### What the app already has (from reading `mobile/`)
- Expo **SDK 58**, Expo Router, TypeScript, React Compiler, Catalan UI. So far **tested on web only**.
- **Avui** tab (`src/app/index.tsx`): `CheckInForm` keeps `values` for `fatigue / stress / sleep / activity` (0–10, null until answered) and calls
  `submitCheckIn()` from `src/lib/store.tsx`, with one check-in per day. Since main's 2026-12-12 update the form also has a required yes/no on relapse
  symptoms (`relapseSymptoms`); `SafetyCard` stays below as general advice.
- **Demà** tab: `getForecast()` returns a `summary` and `reasons[]` (example data for now). That's what we'd read aloud.
- **Cost** tab: `ExpenseSheet` builds an `Expense`. A spoken expense could pre-fill it.

### Libraries (checked for SDK 58)
| Need | Library | Facts |
|---|---|---|
| Text-to-speech | **`expo-speech`** `~58.0.4` | Official. Android, iOS, web, **included in Expo Go**. `speak(text, { language, voice, rate, onDone })`, `getAvailableVoicesAsync()`. Catalan depends on the device's installed voices (check at runtime). No sound on iPhone silent mode |
| Speech-to-text | **`expo-speech-recognition`** (jamsch) **58.2.0** (published 2026-12-06) | iOS `SFSpeechRecognizer`, Android `SpeechRecognizer`, **web Web Speech API** (Chrome desktop/Android, Safari ≥ 16; not Firefox). **Needs a development build** (not in Expo Go). Options include `lang: 'ca-ES'`, `interimResults`, `requiresOnDeviceRecognition`, `contextualStrings`, `continuous`. Also `getSupportedLocales()` → `installedLocales` and `androidTriggerOfflineModelDownload()`. The config plugin sets the mic and speech permission texts. Android 13+ needs Google's "Speech Recognition & Synthesis" app |
| Offline Catalan fallback (later) | `react-native-vosk` + `vosk-model-small-ca-0.4` | RN ≥ 0.80. Config plugin; the model (~42 MB) is bundled. Native build only |
| ~~Self-hosted Catalan assistant~~ | `assistent-cat/ona` (suggested by Sami) | A 2021 **Mycroft-based web voice assistant**: Vosk/Kaldi Catalan STT plus Catotron and Festival Catalan TTS, run as **4 Docker services**. **AGPL-3.0**, inactive since Mar 2021, no documented API for apps. **Not for the app.** At most, a reference or a server-side Catalan TTS for a demo if a phone lacks a Catalan voice. Prefer device voices or newer Projecte AINA models ⚠️ |

### Design (fits the existing screens, minimal changes)
1. **New, pure logic (no UI, testable):** `src/lib/voice/parse.ts`
   - number 0–10 from a transcript in ca/es/en ("set", "siete", "seven", "un 7", "7 de 10");
   - yes/no ("sí / no / yes");
   - later, an expense ("45 euros de fisio" → `{ amount: 45, category: 'fisio' }`).
2. **Speech wrapper:** `src/lib/voice/speech.ts`. Exposes `isVoiceAvailable()`, `listenOnce({ lang, contextualStrings })` and `say(text)`.
   - It checks permissions, availability and whether on-device recognition is possible.
   - It must **not crash in Expo Go** (where the recognition module is missing). The mic button just hides. Verify how optional native modules load in SDK 58 when implementing.
3. **Guided dialogue:** `src/lib/voice/dialogue.ts`. A small state machine:
   - **ask** fatigue → stress → sleep (0 = very badly, 10 = very well, same as the slider) → activity;
   - then the form's **relapse-symptoms question** ("Tens algun símptoma nou, o que ha empitjorat i et dura més de 24 hores?");
   - after each answer it **says back what it understood** ("Has dit 7.", "Has dit que no.") and fills the form;
   - then **read-back** ("He apuntat: fatiga 7, estrès 5, son 3 i activitat 4, sense símptomes nous. És correcte?");
     **sí** = submit; **no** = it goes through the answers **one by one** ("Fatiga, 7. És correcte?"): "sí" keeps it, "no"
     asks for the new value, "no, un 5" changes it at once. Then it reads everything back again (at most 2 review rounds, then the form).
   - Up to 2 retries per question (3 tries), then "fes-ho amb la barra" (fall back to the slider). Never blocks.
4. **UI:** `src/components/voice-check-in.tsx`. A big **"Respon amb la veu"** button at the top of `CheckInForm`, with the current question, a live transcript
   (interim results) and the recognised value.
   - **Recognised values fill the existing sliders** (same `values` state), so the person sees and can adjust them.
   - Submit uses the **same `submitCheckIn()`**, so the one-per-day rule is unchanged. The voice UI and messages are in Catalan, like the app.
5. **Relapse question by voice:** the answer sets the form's Sí/No and is saved as `relapseSymptoms`. A "sí" shows and speaks "Podria ser un brot…
   unitat d'EM o centre de salut… 112", the same advice as `RelapseAlert`. Never diagnose. (Replaces the earlier plan of opening `SafetyCard`.)
6. **Optional store change** (Miquel's file): add `source?: 'tap' | 'voice' | 'watch'` and `confirmed?: boolean` to `CheckIn`.
7. **`app.json`:** add the `expo-speech-recognition` plugin with Catalan permission texts (microphone + speech recognition).
   **`package.json`:** add `expo-speech` and `expo-speech-recognition` with `npx expo install`.

### Privacy settings
- Set `requiresOnDeviceRecognition: true` when `ca-ES` is installed on the device.
- Otherwise show a one-time notice/consent: "el reconeixement pot enviar l'àudio a Google/Apple".
- **Never persist audio** (`recordingOptions.persist` off). Don't store transcripts, only the four numbers.
- On the **web demo**, Chrome's speech recognition sends audio to Google. Say so in the pitch.

### Phases
0. **Device check (before code, ~30 min):** on each team phone and in Chrome, check whether `ca-ES` recognition is installed or downloadable on-device,
   and whether a Catalan TTS voice exists. Record the results in §8 step 1.
1. **MVP:** guided voice check-in on **Avui**, demoed in **Chrome (web)** and an **Android development build** (`npx expo run:android` or an EAS dev build).
   Checks: `npx tsc --noEmit`, `npx expo lint`.
2. **Screenless extras:**
   - an "Escolta la previsió" button on **Demà** reads `summary` + top reasons with `expo-speech`;
   - spoken expense on **Cost**: the parsed amount and category pre-fill `ExpenseSheet`, and the person confirms.
3. **Stretch:**
   - Vosk offline Catalan if on-device `ca-ES` is missing;
   - free-speech + LLM extraction (server, consent, text only);
   - accept audio or text from the watch teammate's Garmin app into the same dialogue.

### Risks
- A dev build is needed on phones (Expo Go won't run recognition). The team must keep Expo Go and web working, hence the hidden mic button.
- Catalan on-device availability is unknown until phase 0.
- Dysarthria lowers accuracy (§5). Short answers, read-back and the slider fallback cover it.
- iPhone silent mode mutes text-to-speech, so always show the text too.

## 10. Plan: "Mode veu", the whole app by voice (proposal 2026-12-12, owner Sami)

**Status (2026-12-12, built):** Mode veu works on all four tabs. Start it with the "Inicia el mode veu" button (Avui) or, opt-in,
by saying "Mode veu" (Vosk, offline; also offered aloud on first launch). It says the screen's purpose and main data, lists numbered
options, and understands tab names, option names or numbers, "què hi ha", "ajuda", "repeteix", "surt". "Fer el registre" hands over to
the spoken check-in and Mode veu carries on afterwards. Code: `mobile/src/lib/voice/{commands,screens,session,voice-mode}.ts(x)`,
`components/voice-mode-bar.tsx`. Not built: spoken expenses, PDF export by voice (stays touch-only), changing the Historial period.

**Goal.** Today the voice only covers the check-in and starts with a tap. In "Mode veu" the person says **"Mode veu"** and then uses the whole app
without touching it: the app **describes what is on the screen**, **lists what they can do**, **understands spoken answers** and **changes tabs**.
On every tab it asks what they want to hear and offers the options. This is for people with fatigue, tremor, weak hands, low vision and,
later, ALS (R1, effortless capture; scalable to ALS).

### How it would work, as a conversation
```
Person: "Mode veu"
App:    "Mode veu activat. Ets a Avui. Encara no has fet el registre d'avui. Vols fer-lo ara? Pots dir: sí, Demà, Historial, Cost o ajuda."
Person: "Demà"
App:    "Demà. Previsió: més fatiga del normal, risc de pseudobrot moderat. Què vols saber? 1, per què. 2, l'interval i la confiança.
         3, la setmana. O digues un altre apartat."
Person: "Per què" / "u"
App:    "El que més hi pesa: la calor, 29 graus, efecte moderat. Després, has dormit pitjor del normal ... Vols més detalls?"
Person: "Surt del mode veu"
App:    "Mode veu desactivat. Digues 'Mode veu' quan em necessitis."
```

### Starting it with "Mode veu" (the hard part)
Speech recognition for the check-in listens **once** after a question. "Mode veu" needs the app to **keep listening** for one phrase.

| Option | How | Pros | Cons |
|---|---|---|---|
| **A. Button + open in voice mode** (first) | A "Mode veu" button on every tab (top bar) plus a setting "Obre l'app en mode veu", and a link `elmeudia://mode-veu` | Simple, works today, no extra mic use | Still one tap (or one assistant command) to start |
| **B. Listen for the phrase while the app is open** (second) | **Vosk** with the Catalan model (`vosk-model-small-ca-0.4`, ~42 MB) and a **grammar limited to "mode veu"**, running on the phone only | Offline: no audio leaves the phone; Catalan; cheap with a 2-word grammar | Native module (dev build); app must be open (OS limits); battery to measure; react-native-vosk on SDK 58 to check ⚠️ |
| B'. Same with `expo-speech-recognition` in a loop | Restart recognition every time it ends, look for "mode veu" | No new library | Android beeps on each restart, audio may go to Google unless on-device, heavy on battery. **Not recommended** |
| C. From outside the app | Android App Actions / Gemini ("obre El meu dia") and iOS Siri Shortcuts with the phrase "Mode veu", both opening the `mode-veu` link | Works from the lock screen | Platform work; Catalan support of assistants unclear ⚠️ |
| Commercial wake word | Picovoice Porcupine custom keyword | Robust | Needs an account and key; Catalan not offered, would use the Spanish model ⚠️ |

Plan: **A for the demo**, then **B** as an opt-in setting ("Escolta 'Mode veu' mentre l'app està oberta"), off by default, with a visible mic
indicator. Never listen in the background. **C** is a stretch.

### Architecture (one controller, screens only describe themselves)
1. **`VoiceModeProvider`** in `src/app/_layout.tsx`, around the tabs. It owns the only microphone session and runs the loop
   *speak → listen → understand → act*. The check-in dialogue becomes one sub-dialogue it can run (same code as today).
2. **Each screen registers what it shows**, with one hook call: `useVoiceScreen({ id, describe, options })`.
   - `describe()` returns short text built from **the same data the screen draws** (forecast, report, cost summary), so voice and screen never disagree.
   - `options` is a list of `{ label, phrases, run }`, numbered when read ("1, per què").
   - Text-building functions live in `src/lib/voice/screens/*.ts`, pure and testable like the parser.
3. **Command parser** (`src/lib/voice/commands.ts`, pure, tested with `npm run test:voice`). Global commands, usable everywhere:
   - tabs: "Avui", "Demà", "Historial", "Cost" (also "registre", "previsió", "despeses"); navigate with `router.navigate()`, as the tab bar does;
   - "què hi ha" / "llegeix" (describe again), "opcions" / "ajuda", "repeteix", "més a poc a poc", "enrere", "surt del mode veu" / "atura";
   - **numbers** pick an option ("u", "dos"), because a short number is easier with dysarthria than a phrase (§5).
4. **What each tab says** (short first, details only when asked):

| Tab | First thing it says | Options |
|---|---|---|
| **Avui** | Check-in done or not; if a relapse was reported today, the relapse alert **first** | Do the check-in (today's dialogue), hear today's record, safety advice |
| **Demà** | The label ("Més fatiga del normal"), the pseudo-relapse risk; or why there is no forecast | Why (top 3 reasons, then "més"), interval and confidence, this week, tomorrow's temperature and place |
| **Historial** | Period and its key numbers | Change period ("l'últim mes"), how each factor affects you, high-fatigue days (last 3, then more), possible relapses, export the PDF |
| **Cost** | Out of pocket so far, days waited | Where the money goes (top 3 categories), application status, **add an expense** ("45 euros de fisio" → read back → "sí") |

5. **UI while active:** a bar above the tab bar shows "Mode veu", what was heard, and an "Atura" button; the element being read is highlighted.

### Rules
- **Safety first:** a relapse alert is always read before anything else, with the same words as `RelapseAlert`. Never diagnose (scope rule).
- **No risky actions by voice:** deleting data, changing consent and sharing the PDF either stay touch-only or need a read-back and a spoken "sí".
- **Short turns:** at most 3–4 options per turn; "ajuda" lists all. After 2 silent turns: "Segueixo aquí" and back to waiting for "Mode veu".
- **Privacy:** same as §6. Phrase spotting (B) runs on the phone only. No audio or transcripts stored.
- **Not a screen reader:** TalkBack/VoiceOver already read the screen element by element. Mode veu is a *conversation* (summaries + choices),
  and every control keeps its accessibility label so both work.

### Steps
1. Commands parser + tests; `VoiceModeProvider` with the button (option A) and tab changes. (~half a day)
2. Demà and Avui descriptions and options (the demo story). (~half a day)
3. Historial and Cost, including the spoken expense. (~1 day)
4. Option B (Vosk phrase spotting) behind a setting; measure battery and false starts. (~1 day ⚠️ depends on the SDK 58 check)
5. Option C if time is left.

**Touches teammates' files:** one `useVoiceScreen(...)` line in each screen (Miquel's) and the provider in `_layout.tsx`. Ask Miquel before step 1.

**Open questions:** does Vosk spot "mode veu" reliably with dysarthric speech and background TV? Is a Catalan voice available on most phones
(otherwise the read-out needs a fallback)? Do the mentors want the PDF shareable by voice?

## Sources
- Expo Speech (SDK 58): <https://docs.expo.dev/versions/v58.0.0/sdk/speech/> · expo-speech-recognition: <https://github.com/jamsch/expo-speech-recognition> · npm: <https://www.npmjs.com/package/expo-speech-recognition> · react-native-vosk: <https://github.com/riderodd/react-native-vosk> · ona: <https://github.com/assistent-cat/ona>
- Android `SpeechRecognizer`: <https://developer.android.com/reference/android/speech/SpeechRecognizer> · `RecognitionSupport`: <https://developer.android.com/reference/android/speech/RecognitionSupport.html> · ML Kit GenAI speech: <https://developers.google.com/ml-kit/genai/speech-recognition/android> · on-device ASR/TTS blog: <https://developers.googleblog.com/en/on-device-speech-recognition-and-text-to-speech-in-google-ai-edge-gallery/>
- Vosk models: <https://alphacephei.com/vosk/models> · Vosk Android: <https://alphacephei.com/vosk/android> · Catalan ASR benchmark: <https://awesome.ecosyste.ms/projects/github.com%2Fccoreilly%2Fcatalan-speech-recognition-benchmark> · LocalSTT: <https://github.com/ccoreilly/LocalSTT> · react-native-vosk: <https://app.unpkg.com/react-native-vosk@2.1.6/files/README.md>
- whisper.cpp: <https://github.com/ggml-org/whisper.cpp> · Softcatalà Whisper notes: <https://huggingface.co/softcatala/whisper-small-ca/blob/main/TRAINING.md> · model sizes: <https://gist.github.com/danielrosehill/8de84be9e906b5a2d3b94e554e8961af>
- Projecte AINA: <https://huggingface.co/projecte-aina> · <https://huggingface.co/projecte-aina/whisper-large-v3-ca-3catparla> · BSC announcement: <https://bsc.es/node/63327> · ConMamba: <https://huggingface.co/BSC-LT/ConMamba-small-ca>
- ML Kit Prompt API (Gemini Nano): <https://developers.google.com/ml-kit/genai/prompt/android> · <https://android-developers.googleblog.com/2025/10/ml-kit-genai-prompt-api-alpha-release.html> · <https://developers.google.com/ml-kit/genai>
- Connect IQ microphone (SDK 9.3): <https://the5krunner.com/2026/10/24/quick-read-connect-iq-now-let-your-apps-access-the-microphone> · <https://garminrumors.com/connect-iq-sdk-9-3-microphone-speaker-lte/> · <https://gadgetsandwearables.com/2026/10/23/garmin-connect-iq-9-3-audio-api/>
- Assistant → Gemini: <https://www.9to5google.com/2026/09/28/google-assistant-gemini-android/> · <https://www.techrepublic.com/article/news-google-assistant-shutdown-android-gemini/>
- Dysarthria and ASR: MS <https://link.springer.com/article/10.1007/s10772-021-09836-w> · ALS <https://pmc.ncbi.nlm.nih.gov/articles/PMC9567308> · ALS dysarthria note <https://pubs.asha.org/doi/pdf/10.1044/2024_JSLHR-24-00097?download=true> · severity <https://pubmed.ncbi.nlm.nih.gov/33190131/>
- Voice-administered PROs: pain voice diary (JMIR 2006) <https://www.jmir.org/2006/4/e30/> · PRO-CTCAE modes <https://hqlo.biomedcentral.com/track/pdf/10.1186/s12955-016-0426-6> · NRS/IVR mode effects <https://link.springer.com/article/10.1186/s41687-021-00368-0>
