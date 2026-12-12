---
name: voice-capture
description: How the MS/ALS hackathon app captures daily values (fatigue, sleep, stress, red flags, expenses) by speech, covering speech-to-text options with Catalan/Spanish/English (Android SpeechRecognizer, Vosk, Whisper, Projecte AINA), turning transcripts into values (guided dialogue vs LLM extraction with Gemini Nano), entry points (app, notification, Garmin Connect IQ microphone, assistants), dysarthria accessibility and privacy. Use when designing or discussing voice input, choosing an ASR engine, or planning the screenless/ALS experience.
---

# Voice capture of daily values

Full notes with sources: `docs/09-voice-capture.md`.

**Owner: Sami** (since 2026-12-12; see `docs/decisions.md`). The watch part belongs to a teammate. Both feed the **app's existing `CheckIn`**
(`mobile/src/lib/store.tsx`: fatigue, stress, sleep, activity, all 0–10; **sleep is quality, 10 = very good**), plus optional `source` and `confirmed`.
No audio or transcript is stored (`docs/09` §8).

**Phase 1 is built on branch `feat/voice-checkin` (2026-12-12):** `mobile/src/lib/voice/*` and `mobile/src/components/voice-check-in.tsx`.
Run `npm run test:voice` after changing the parser. Usage and platform notes are in `mobile/README.md` → "Voice check-in".

**Integration plan for the Expo app: `docs/09` §9. Plan for "Mode veu" (whole app by voice, wake phrase, per-tab options): `docs/09` §10.**
- Libraries: `expo-speech` (TTS, works in Expo Go) and `expo-speech-recognition` 58.x (STT; iOS, Android and web; **needs a dev build** on phones).
- New `src/lib/voice/{parse,speech,dialogue}.ts` and `src/components/voice-check-in.tsx`. The guided dialogue **fills the existing sliders**,
  then reads back, and submits through the same `submitCheckIn()`.
- Red flag "sí" opens `SafetyCard`. The mic button hides where recognition is unavailable (Expo Go).
- It touches Miquel's files (`index.tsx`, `safety-card.tsx`, `store.tsx`, `app.json`), so agree with him first and work on a branch.
- `assistent-cat/ona` was checked: a 2021 Mycroft server stack, AGPL, not for the app.

Key points:

- **Pipeline:** mic → on-device ASR → text → extract values → **read back and confirm** → store numbers only, **delete the audio**.
  Red flags (new symptoms, > 24 h, fever) → "contact your clinical team".
- **Speech-to-text:**
  - Android `SpeechRecognizer` is the easiest; Catalan on-device is **unconfirmed**, so check `checkRecognitionSupport()` on a phone.
  - **Vosk `vosk-model-small-ca-0.4`** gives offline Catalan (~42 MB, Apache 2.0).
  - Whisper via whisper.cpp is heavier.
  - **Projecte AINA** `whisper-large-v3-ca-3catparla` is the best Catalan, but server-only. BSC co-organises the hackathon.
  - Cloud ASR is accurate but sends health audio off the phone.
- **Extraction:**
  - **(A) guided mini-dialogue:** 0–10 fatigue, sleep well/OK/badly, 0–10 stress, red-flag question; rule-based number parsing in ca/es/en. It works offline and is the baseline.
  - **(B) free speech + LLM** into a fixed JSON schema, which can also log **expenses for R4**. On-device: ML Kit GenAI **Prompt API** (Gemini Nano,
    typed structured output, flagship phones only, foreground only). Server LLM only with consent, text only.
- **Entry points:** in-app mic button or widget, an evening notification with voice reply, and the **Garmin watch mic** (Connect IQ 9.3, Oct 2026, on supported
  watches, only while the app is open). Google Assistant was retired on Android phones in Sep 2026 in favour of Gemini, and App Actions support is unclear, so
  don't depend on it. Smart speakers are future work (cloud).
- **Accessibility:** dysarthria lowers ASR accuracy in MS (worse with disease duration) and is very common in ALS (about a third report it as the first symptom).
  Keep answers short, always confirm, and always offer one-tap fallbacks.
- **Privacy:** audio is Art. 9 health data (and possibly biometric). Process it on-device, store only values, and get separate consent for any cloud processing.

No code yet in this repo phase; ask the teammate before writing any.
