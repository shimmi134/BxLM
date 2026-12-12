/**
 * Runs the spoken check-in: asks the four 0–10 questions, the relapse-symptoms yes/no and a read-back.
 * Recognised values go straight into the sliders (`onValue`), so the person can see and fix them; nothing is submitted
 * without a spoken "sí" to the read-back. Audio and transcripts are never stored.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  missingMessage,
  readBack,
  SAY,
  VOICE_LANG,
  VOICE_QUESTIONS,
  type CheckInField,
  type CheckInValues,
} from '@/lib/voice/dialogue';
import { CONTEXTUAL_STRINGS, firstParsed, parseScore, parseYesNo } from '@/lib/voice/parse';
import { listenOnce, requestVoicePermission, say, stopVoice, type ListenErrorCode } from '@/lib/voice/speech';

export type VoiceStatus = 'idle' | 'running' | 'finished';
export type VoicePhase = 'speaking' | 'listening';

type Handlers = {
  onValue: (field: CheckInField, value: number) => void;
  /** The relapse-symptoms answer, as soon as it is understood (sets the form's Sí/No). */
  onRelapse: (yes: boolean) => void;
  /** Called after a spoken "sí" to the read-back. */
  onSubmit: (values: CheckInValues, relapse: boolean) => Promise<boolean> | void;
};

/** Errors that end the dialogue (asking again would not help). */
const FATAL_MESSAGES: Partial<Record<ListenErrorCode, string>> = {
  'not-allowed': 'Cal permís per fer servir el micròfon i el reconeixement de veu.',
  'service-not-allowed': 'El reconeixement de veu no està disponible en aquest dispositiu.',
  'language-not-supported': 'El reconeixement de veu en català no està disponible en aquest dispositiu.',
  network: 'El reconeixement de veu necessita connexió a internet en aquest dispositiu.',
  'audio-capture': "No s'ha pogut fer servir el micròfon.",
  unavailable: 'El reconeixement de veu no està disponible aquí.',
};

/** Thrown when the run was stopped or replaced by a newer one. */
class Stopped extends Error {}

const MAX_TRIES = 3; // first try + 2 retries, then fall back to the slider

export function useVoiceCheckIn(handlers: Handlers) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [phase, setPhase] = useState<VoicePhase | null>(null);
  const [prompt, setPrompt] = useState('');
  const [heard, setHeard] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);

  /** Every start/stop/unmount bumps this, so an older run notices and quits. */
  const runId = useRef(0);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  // Stop talking and listening if the screen goes away (e.g. after submitting).
  useEffect(
    () => () => {
      runId.current++;
      stopVoice();
    },
    [],
  );

  const start = useCallback(async () => {
    const id = ++runId.current;
    const check = () => {
      if (runId.current !== id) throw new Stopped();
    };

    const speak = async (text: string) => {
      check();
      setPrompt(text);
      setPhase('speaking');
      await say(text, VOICE_LANG);
      check();
    };

    /** Asks (and re-asks) until the answer parses, or gives up with null. */
    const ask = async <T,>(text: string, retryText: string, parse: (t: string) => T | null): Promise<T | null> => {
      for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
        await speak(attempt === 0 ? text : retryText);
        setHeard('');
        setPhase('listening');
        const result = await listenOnce({
          lang: VOICE_LANG,
          contextualStrings: CONTEXTUAL_STRINGS,
          onPartial: (t) => {
            if (runId.current === id) setHeard(t);
          },
        });
        check();
        if (!result.ok) {
          const fatal = FATAL_MESSAGES[result.error];
          if (fatal) throw new Error(fatal);
          continue; // no speech or not understood: ask again
        }
        setHeard(result.alternatives[0] ?? '');
        const value = firstParsed(result.alternatives, parse);
        if (value !== null) return value;
      }
      return null;
    };

    setStatus('running');
    setMessage(null);
    setAlert(false);
    setHeard('');
    try {
      if (!(await requestVoicePermission())) throw new Error(FATAL_MESSAGES['not-allowed']);
      check();

      const collected: Partial<CheckInValues> = {};
      for (const q of VOICE_QUESTIONS) {
        const value = await ask(q.prompt, SAY.retryScore, parseScore);
        if (value === null) {
          await speak(SAY.skipScore);
          continue;
        }
        collected[q.field] = value;
        latest.current.onValue(q.field, value);
      }

      const answer = await ask(SAY.relapse, SAY.retryYesNo, parseYesNo);
      const relapse = answer === null ? null : answer === 'yes';
      if (relapse !== null) latest.current.onRelapse(relapse);
      if (relapse) {
        setAlert(true);
        await speak(SAY.relapseAlert);
      }

      const missing = VOICE_QUESTIONS.map((q) => q.field).filter((f) => collected[f] === undefined);
      if (missing.length > 0 || relapse === null) {
        const text = missingMessage(missing, relapse === null);
        setMessage(text);
        await speak(text);
        return;
      }

      const values = collected as CheckInValues;
      const confirmed = await ask(readBack(values, relapse), SAY.retryYesNo, parseYesNo);
      if (confirmed === 'yes') {
        // Speak before submitting: submitting swaps the form for the "done" view, which stops the voice.
        setMessage(SAY.sending);
        await speak(SAY.sending);
        await latest.current.onSubmit(values, relapse);
      } else {
        setMessage(SAY.correctByHand);
        await speak(SAY.correctByHand);
      }
    } catch (error) {
      if (error instanceof Stopped) return;
      setMessage(error instanceof Error ? error.message : "No s'ha pogut fer servir la veu.");
    } finally {
      if (runId.current === id) {
        setPhase(null);
        setStatus('finished');
      }
    }
  }, []);

  const stop = useCallback(() => {
    runId.current++;
    stopVoice();
    setPhase(null);
    setStatus('idle');
    setMessage(null);
  }, []);

  return { status, phase, prompt, heard, message, alert, start, stop };
}
