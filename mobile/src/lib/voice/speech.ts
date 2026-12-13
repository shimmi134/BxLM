/**
 * Thin wrapper over `expo-speech` (text-to-speech) and `expo-speech-recognition` (speech-to-text) for the voice check-in.
 *
 * - The recognition module has native code that Expo Go does not include, and its import throws there, so it is loaded
 *   lazily: where it is missing, `getVoiceSupport()` says so and the mic button stays hidden.
 * - On the web it uses the browser's Web Speech API (Chrome, Edge, Safari; not Firefox).
 * - Nothing is recorded to disk and no transcript is kept here (docs/09-voice-capture.md §6).
 */
import * as Speech from 'expo-speech';
import type {
  ExpoSpeechRecognitionErrorCode,
  ExpoSpeechRecognitionModule as RecognitionModuleValue,
} from 'expo-speech-recognition';
import { Platform } from 'react-native';

type RecognitionModule = typeof RecognitionModuleValue;

export type ListenErrorCode = ExpoSpeechRecognitionErrorCode | 'unavailable';
export type ListenResult = { ok: true; alternatives: string[] } | { ok: false; error: ListenErrorCode };

export type VoiceSupport = {
  /** Speech recognition works here (development build or a browser with the Web Speech API). */
  recognition: boolean;
  /** Recognition of this language runs on the device, so no audio leaves the phone. */
  onDevice: boolean;
  /** A text-to-speech voice for this language is installed. Without one, the questions are only shown on screen. */
  tts: boolean;
};

let recognitionLoad: Promise<RecognitionModule | null> | null = null;

function loadRecognition(): Promise<RecognitionModule | null> {
  recognitionLoad ??= import('expo-speech-recognition')
    .then((m) => m.ExpoSpeechRecognitionModule)
    .catch(() => null); // Expo Go: native module not included
  return recognitionLoad;
}

/** "ca-ES", "ca_ES", "ca" and "cat-ESP" all count as the same language as "ca-ES". */
function sameLanguage(tag: string, lang: string): boolean {
  const base = (t: string) => t.toLowerCase().split(/[-_]/)[0];
  const a = base(tag);
  const b = base(lang);
  return a === b || (a.length === 3 && a.startsWith(b)) || (b.length === 3 && b.startsWith(a));
}

/** Languages whose recognition model is installed on the device (filled by `getVoiceSupport`). */
const onDeviceLanguages = new Set<string>();

export async function getVoiceSupport(lang: string): Promise<VoiceSupport> {
  const support: VoiceSupport = { recognition: false, onDevice: false, tts: false };
  const rec = await loadRecognition();
  if (rec) {
    try {
      support.recognition = rec.isRecognitionAvailable();
      if (support.recognition && Platform.OS !== 'web' && rec.supportsOnDeviceRecognition()) {
        const { installedLocales } = await rec.getSupportedLocales({});
        support.onDevice = installedLocales.some((l) => sameLanguage(l, lang));
      }
    } catch {
      // Keep what we know; on-device stays false.
    }
  }
  if (support.onDevice) onDeviceLanguages.add(lang);
  else onDeviceLanguages.delete(lang);
  support.tts = (await voiceFor(lang)) !== null;
  return support;
}

export type VoicePermission = 'granted' | 'denied' | 'unavailable';

/**
 * Asks for the microphone and speech recognition, with the system's own dialog if the person hasn't answered yet, and
 * says how it went. On the web the recognition module always answers "granted", so the microphone is asked for
 * directly (the browser's prompt; refused or blocked = denied).
 */
export async function requestVoicePermission(): Promise<VoicePermission> {
  const rec = await loadRecognition();
  if (!rec) return 'unavailable';
  if (Platform.OS === 'web') {
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!media?.getUserMedia) return 'unavailable';
    try {
      const stream = await media.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    } catch {
      return 'denied';
    }
  }
  try {
    const result = await rec.requestPermissionsAsync();
    return result.granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/* ---------------------------- Text-to-speech ---------------------------- */

const voices = new Map<string, Speech.Voice | null>();

async function voiceFor(lang: string): Promise<Speech.Voice | null> {
  if (voices.has(lang)) return voices.get(lang) ?? null;
  let found: Speech.Voice | null = null;
  try {
    // Some browsers never announce their voices; don't wait forever.
    const list = await Promise.race([
      Speech.getAvailableVoicesAsync(),
      new Promise<Speech.Voice[]>((resolve) => setTimeout(() => resolve([]), 2000)),
    ]);
    const matching = list.filter((v) => sameLanguage(v.language, lang));
    found = matching.find((v) => v.quality === Speech.VoiceQuality.Enhanced) ?? matching[0] ?? null;
  } catch {
    found = null;
  }
  voices.set(lang, found);
  return found;
}

/** Pauses the voice leaves, so long texts are easier to follow (people with MS fatigue or cognitive slowing). */
const SENTENCE_PAUSE_MS = 450;
// Short: each comma part is its own utterance, and starting one already adds a small pause.
const COMMA_PAUSE_MS = 50;
/** Slower than the default (1.0). */
const RATE = 0.9;

/** Bumped by `stopVoice`, so a text being spoken piece by piece stops at the next piece. */
let speakGeneration = 0;

/**
 * Splits a text into sentences, and each sentence into the parts between commas. "8,0" is not split (no space after the
 * comma).
 */
export function speechChunks(text: string): string[][] {
  return text
    .replace(/([.!?:])\s+/g, '$1\n')
    .split('\n')
    .map((sentence) =>
      sentence
        .split(/,\s+/)
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .filter((parts) => parts.length > 0);
}

function speakOne(text: string, lang: string, voice: Speech.Voice): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(fallback);
      resolve();
    };
    // Safety net in case no callback arrives (seen on some browsers).
    const fallback = setTimeout(done, 2000 + text.length * 130);
    Speech.speak(text, { language: lang, voice: voice.identifier, rate: RATE, onDone: done, onStopped: done, onError: done });
  });
}

/**
 * Speaks `text` and resolves when it has finished, with a pause after each sentence and a shorter one at each comma.
 * If there is no voice for the language, it resolves after a short pause (the text is on screen) rather than reading
 * Catalan with a foreign voice.
 */
export async function say(text: string, lang: string): Promise<void> {
  const generation = ++speakGeneration;
  const voice = await voiceFor(lang);
  if (!voice) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return;
  }
  const sentences = speechChunks(text);
  for (let i = 0; i < sentences.length; i++) {
    const parts = sentences[i];
    for (let j = 0; j < parts.length; j++) {
      if (generation !== speakGeneration) return;
      await speakOne(parts[j], lang, voice);
      const last = i === sentences.length - 1 && j === parts.length - 1;
      if (!last) await new Promise((resolve) => setTimeout(resolve, j === parts.length - 1 ? SENTENCE_PAUSE_MS : COMMA_PAUSE_MS));
    }
  }
}

/* ---------------------------- Speech-to-text ---------------------------- */

/**
 * Listens for one answer. Resolves with up to 3 alternative transcripts (best first) or an error code.
 * `onPartial` receives the live transcript while the person speaks.
 */
export async function listenOnce({
  lang,
  contextualStrings,
  onPartial,
  timeoutMs = 20_000,
}: {
  lang: string;
  contextualStrings?: string[];
  onPartial?: (text: string) => void;
  timeoutMs?: number;
}): Promise<ListenResult> {
  const rec = await loadRecognition();
  if (!rec) return { ok: false, error: 'unavailable' };

  return new Promise<ListenResult>((resolve) => {
    let finished = false;
    let alternatives: string[] = [];
    let error: ListenErrorCode | null = null;

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(stopTimer);
      clearTimeout(hardTimer);
      subscriptions.forEach((s) => s.remove());
      resolve(alternatives.length > 0 ? { ok: true, alternatives } : { ok: false, error: error ?? 'no-speech' });
    };

    const subscriptions = [
      rec.addListener('result', (event) => {
        const texts = event.results.map((r) => r.transcript.trim()).filter(Boolean);
        if (texts.length > 0) alternatives = texts;
        if (!event.isFinal) onPartial?.(texts[0] ?? '');
      }),
      rec.addListener('error', (event) => {
        error = event.error;
      }),
      // Resolve on "end" (not on the final result) so the recogniser is idle before the next question.
      rec.addListener('end', finish),
    ];

    // If the person keeps talking or the recogniser hangs, ask it to stop (it then sends the final result and "end"),
    // and give up a little later if even that does not arrive.
    const stopTimer = setTimeout(() => rec.stop(), timeoutMs);
    const hardTimer = setTimeout(() => {
      rec.abort();
      finish();
    }, timeoutMs + 4_000);

    try {
      rec.start({
        lang,
        interimResults: true,
        maxAlternatives: 3,
        continuous: false,
        contextualStrings,
        requiresOnDeviceRecognition: onDeviceLanguages.has(lang),
        addsPunctuation: false,
        recordingOptions: { persist: false },
        // Wait longer for the end of an answer: slow or slurred speech (MS, ALS) has long pauses. Some recognisers
        // ignore these hints. ⚠️
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 1500,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 1000,
        },
      });
    } catch {
      error = 'unknown';
      finish();
    }
  });
}

/** Stops what is being said (the rest of the text too), so the dialogue goes on to listen at once ("Respon ja"). */
export function skipSpeaking(): void {
  speakGeneration++;
  Speech.stop().catch(() => {});
}

/** Stops any speech and any listening right away. */
export function stopVoice(): void {
  speakGeneration++;
  Speech.stop().catch(() => {});
  loadRecognition()
    .then((rec) => rec?.abort())
    .catch(() => {});
}
