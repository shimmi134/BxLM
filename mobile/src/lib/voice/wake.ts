/**
 * Listens for the phrase "Mode veu" with Vosk, entirely on the phone (docs/09-voice-capture.md §10, option B).
 * The recogniser only knows a few outcomes ("mode veu", "mode", "veu" or something else), so it is light and no audio or text
 * leaves the device. The Catalan model is bundled by the react-native-vosk config plugin (app.json, assets/model-ca).
 *
 * The native module is missing in Expo Go and its import throws there, so it is loaded lazily, like speech recognition.
 * The web build uses wake.web.ts instead (no Vosk in the browser).
 */
import { TurboModuleRegistry } from 'react-native';

import { parseYesNo, type YesNo } from '@/lib/voice/parse';

type VoskModule = typeof import('react-native-vosk');

const MODEL = 'model-ca';
const PHRASE = 'mode veu';
/**
 * "mode" and "veu" on their own are in the grammar too: with only the full phrase and [unk], Vosk forced a lone "mode"
 * onto "mode veu". Only final results count (a partial "mode" could still grow into the phrase).
 */
const WAKE_GRAMMAR = [PHRASE, 'mode', 'veu', '[unk]'];

let moduleLoad: Promise<VoskModule | null> | null = null;
let modelLoad: Promise<boolean> | null = null;

function loadVosk(): Promise<VoskModule | null> {
  // Check for the native module first: importing the library without it (Expo Go, an older build) throws a red error.
  if (TurboModuleRegistry.get('Vosk') == null) return Promise.resolve(null);
  moduleLoad ??= import('react-native-vosk').then(
    (m) => m,
    () => null,
  );
  return moduleLoad;
}

/** True when this build can listen for the phrase (a development or release build with Vosk and the model). */
export async function isWakeAvailable(): Promise<boolean> {
  return (await loadVosk()) !== null;
}

/** True if the recognised text contains the phrase ("mode veu", any case or spacing). */
export function heardWakePhrase(text: string): boolean {
  return text.toLowerCase().replace(/\s+/g, ' ').includes(PHRASE);
}

export type WakeSession = { stop: () => void };

async function ensureModel(vosk: VoskModule): Promise<boolean> {
  modelLoad ??= vosk.loadModel(MODEL).then(
    () => true,
    () => {
      modelLoad = null; // allow a retry later
      return false;
    },
  );
  return modelLoad;
}

/** Words for a yes/no answer; words missing from the model's vocabulary are ignored by Vosk. */
const YES_NO_GRAMMAR = ['sí', 'si', 'no', 'vale', 'clar', 'res', "d'acord", '[unk]'];

/**
 * Listens offline for one "sí" or "no" (used before consent, so nothing may leave the phone). Resolves with the answer,
 * or null after `timeoutMs` without one, on error, or when `signal` is aborted (for example a button was pressed).
 */
export async function listenYesNoOffline(timeoutMs: number, signal?: AbortSignal): Promise<YesNo | null> {
  const vosk = await loadVosk();
  if (!vosk || signal?.aborted || !(await ensureModel(vosk))) return null;

  return new Promise<YesNo | null>((resolve) => {
    let done = false;
    const subscriptions: { remove: () => void }[] = [];
    const finish = (answer: YesNo | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      subscriptions.forEach((s) => s.remove());
      try {
        vosk.stop();
      } catch {
        // already stopped
      }
      resolve(answer);
    };
    const onAbort = () => finish(null);
    const timer = setTimeout(() => finish(null), timeoutMs);
    signal?.addEventListener('abort', onAbort);
    const check = (text: string) => {
      const answer = parseYesNo(text);
      if (answer) finish(answer);
    };
    subscriptions.push(vosk.onResult(check), vosk.onFinalResult(check), vosk.onError(() => finish(null)));
    vosk.start({ grammar: YES_NO_GRAMMAR }).catch(() => finish(null));
  });
}

/**
 * Starts listening. Calls `onHeard` once when the phrase is recognised (the session then stops itself) and `onError`
 * if the model or the microphone fails. Resolves with a handle to stop it.
 */
export async function startWake({
  onHeard,
  onError,
}: {
  onHeard: () => void;
  onError: (message: string) => void;
}): Promise<WakeSession | null> {
  const vosk = await loadVosk();
  if (!vosk) return null;
  if (!(await ensureModel(vosk))) {
    onError("No s'ha pogut carregar el model de veu en català.");
    return null;
  }

  let done = false;
  const subscriptions: { remove: () => void }[] = [];
  const stop = () => {
    if (done) return;
    done = true;
    subscriptions.forEach((s) => s.remove());
    try {
      vosk.stop();
    } catch {
      // already stopped
    }
  };
  const check = (text: string) => {
    if (!done && heardWakePhrase(text)) {
      stop();
      onHeard();
    }
  };

  subscriptions.push(
    vosk.onResult(check),
    vosk.onError((e) => {
      if (done) return;
      stop();
      onError(`El micròfon no ha pogut escoltar (${String(e)}).`);
    }),
  );

  try {
    await vosk.start({ grammar: WAKE_GRAMMAR });
  } catch {
    stop();
    onError('Cal permís per fer servir el micròfon.');
    return null;
  }
  return { stop };
}
