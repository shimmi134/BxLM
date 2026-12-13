/**
 * "Mode veu": use the whole app by voice (docs/09-voice-capture.md §10). Started by saying "Mode veu" (opt-in, listened
 * for on the phone with Vosk, offline: wake.ts) or with the button in Configuració. In Mode veu the app says which screen you are
 * on, what it shows and what you can do; you answer by voice to change tab, hear an option or do the check-in
 * (session.ts, screens.ts, commands.ts).
 *
 * Only one thing uses the microphone at a time: listening for the phrase pauses while Mode veu or the check-in dialogue
 * runs (`setVoiceBusy`), while the app is in the background, and before the person has accepted the consent screen.
 * After a check-in started from Mode veu, Mode veu carries on.
 */
import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { EncryptedStorage } from '@/lib/encrypted-storage';
import { useAppData } from '@/lib/store';
import { COMMAND_WORDS } from '@/lib/voice/commands';
import { FATAL_MESSAGES, VOICE_LANG } from '@/lib/voice/dialogue';
import { buildScreen, settingsScreen, TAB_HREF, tabOfPath } from '@/lib/voice/screens';
import { runVoiceSession, type SessionStart } from '@/lib/voice/session';
import { listenOnce, requestVoicePermission, say, skipSpeaking, stopVoice } from '@/lib/voice/speech';
import { isWakeAvailable, startWake } from '@/lib/voice/wake';

const SETTING_KEY = 'bxlm.voiceMode.v1';

/** The path is one of the four tabs (not Configuració). */
const onTab = (pathname: string) => (Object.values(TAB_HREF) as string[]).includes(pathname);

export type WakeStatus = 'off' | 'starting' | 'listening' | 'error';
export type ModePhase = 'speaking' | 'listening' | null;

type VoiceMode = {
  /** This build can listen for the phrase (not in Expo Go or on the web). */
  wakeAvailable: boolean;
  /** True once we know whether the phone can listen for the phrase (the first-launch question waits for it). */
  wakeChecked: boolean;
  wakeEnabled: boolean;
  setWakeEnabled: (on: boolean) => void;
  wakeStatus: WakeStatus;
  wakeError: string | null;
  /** Mode veu is running. */
  modeActive: boolean;
  modePhase: ModePhase;
  /** What Mode veu is saying, and what it heard. */
  modePrompt: string;
  modeHeard: string;
  /** Why Mode veu could not run (no microphone, no speech recognition…), kept on screen after it stops. */
  modeNotice: string | null;
  dismissNotice: () => void;
  startMode: () => void;
  stopMode: () => void;
  /** Cuts what Mode veu is saying and listens at once. */
  skipSpeech: () => void;
  /** True when the check-in should start by voice (asked by Mode veu), until the check-in card picks it up. */
  pendingStart: boolean;
  clearPendingStart: () => void;
  /** The check-in dialogue is using the microphone. */
  setVoiceBusy: (busy: boolean) => void;
};

const VoiceModeContext = createContext<VoiceMode | null>(null);

/** Thrown inside a session when it was stopped or replaced. */
class Stopped extends Error {}

export function VoiceModeProvider({ children }: { children: ReactNode }) {
  const appData = useAppData();
  const { ready, consent } = appData;
  const pathname = usePathname();
  const [wakeAvailable, setWakeAvailable] = useState(false);
  const [wakeChecked, setWakeChecked] = useState(false);
  const [wakeEnabled, setWakeEnabledState] = useState(false);
  /** Status of the current listening session; shown as 'off' whenever it shouldn't listen. */
  const [sessionStatus, setWakeStatus] = useState<WakeStatus>('starting');
  const [wakeError, setWakeError] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState(false);
  const [busy, setVoiceBusy] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [modeActive, setModeActive] = useState(false);
  const [modePhase, setModePhase] = useState<ModePhase>(null);
  const [modePrompt, setModePrompt] = useState('');
  const [modeHeard, setModeHeard] = useState('');
  const [modeNotice, setModeNotice] = useState<string | null>(null);

  // The session reads the latest data and screen through refs, so it always describes what is on screen now.
  const dataRef = useRef(appData);
  const pathRef = useRef(pathname);
  useEffect(() => {
    dataRef.current = appData;
    pathRef.current = pathname;
  });
  const runId = useRef(0);
  /** A check-in started from Mode veu: resume Mode veu when it ends. */
  const resumeAfterCheckIn = useRef(false);

  useEffect(() => {
    isWakeAvailable()
      .then(setWakeAvailable, () => setWakeAvailable(false))
      .finally(() => setWakeChecked(true));
    EncryptedStorage.getItem(SETTING_KEY).then(
      (v) => setWakeEnabledState(v === 'on'),
      () => {},
    );
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const setWakeEnabled = useCallback((on: boolean) => {
    setWakeEnabledState(on);
    setWakeError(null);
    EncryptedStorage.setItem(SETTING_KEY, on ? 'on' : 'off').catch(() => {});
  }, []);

  const runMode = useCallback(async (start: SessionStart) => {
    const id = ++runId.current;
    const check = () => {
      if (runId.current !== id) throw new Stopped();
    };
    setModeHeard('');
    setModeNotice(null);
    // Permission first, before anything shows: the system asks if needed, then one pop-up only, either the Mode veu bar
    // (allowed) or the notice saying why it can't start (refused).
    const permission = await requestVoicePermission();
    if (runId.current !== id) return;
    if (permission !== 'granted') {
      const notice =
        permission === 'unavailable'
          ? (FATAL_MESSAGES.unavailable as string)
          : 'Cal permís per fer servir el micròfon. Pots donar-lo a la configuració del mòbil o del navegador.';
      setModeNotice(notice);
      say(notice, VOICE_LANG).catch(() => {});
      return;
    }
    setModeActive(true);
    // A listening error that stops the session: shown once it has ended, so the bar doesn't just vanish.
    let fatal: string | null = null;
    try {
      const end = await runVoiceSession(
        {
          speak: async (text) => {
            check();
            setModePrompt(text);
            setModePhase('speaking');
            await say(text, VOICE_LANG);
            check();
          },
          listen: async () => {
            check();
            setModeHeard('');
            setModePhase('listening');
            const result = await listenOnce({
              lang: VOICE_LANG,
              contextualStrings: COMMAND_WORDS,
              onPartial: (t) => {
                if (runId.current === id) setModeHeard(t);
              },
            });
            check();
            if (result.ok) setModeHeard(result.alternatives[0] ?? '');
            else fatal = FATAL_MESSAGES[result.error] ?? null;
            return result;
          },
          currentTab: () => tabOfPath(pathRef.current),
          goTo: (tab) => router.navigate(TAB_HREF[tab]),
          // Outside the tabs (Configuració) the person hears where they really are, not the tab behind it.
          screen: (tab) => (onTab(pathRef.current) ? buildScreen(tab, dataRef.current) : settingsScreen()),
        },
        start,
      );
      if (end === 'checkIn' && runId.current === id) {
        resumeAfterCheckIn.current = true;
        setPendingStart(true);
      }
    } catch (error) {
      if (!(error instanceof Stopped)) console.warn('Mode veu failed', error);
    } finally {
      if (runId.current === id) {
        setModeActive(false);
        setModePhase(null);
        if (fatal) setModeNotice(fatal);
      }
    }
  }, []);

  const startMode = useCallback(() => {
    stopVoice();
    runMode('start');
  }, [runMode]);

  const dismissNotice = useCallback(() => setModeNotice(null), []);

  const stopMode = useCallback(() => {
    runId.current++;
    resumeAfterCheckIn.current = false;
    stopVoice();
    setModeActive(false);
    setModePhase(null);
    setModeNotice(null);
  }, []);

  // Carry on with Mode veu once a check-in it started has finished.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && resumeAfterCheckIn.current) {
      resumeAfterCheckIn.current = false;
      // Check-in sent: offer tomorrow's forecast. Stopped or not finished: just carry on where the person is.
      runMode(dataRef.current.todayCheckIn ? 'afterCheckIn' : 'resume');
    }
    wasBusy.current = busy;
  }, [busy, runMode]);

  const shouldListen =
    wakeAvailable && wakeEnabled && ready && !!consent && active && !busy && !pendingStart && !modeActive;

  useEffect(() => {
    if (!shouldListen) return;
    let cancelled = false;
    let session: { stop: () => void } | null = null;
    startWake({
      onHeard: () => {
        if (cancelled) return;
        startMode();
      },
      onError: (message) => {
        if (cancelled) return;
        setWakeError(message);
        setWakeStatus('error');
      },
    }).then((s) => {
      if (cancelled) s?.stop();
      else if (s) {
        session = s;
        setWakeError(null);
        setWakeStatus('listening');
      }
    });
    return () => {
      cancelled = true;
      session?.stop();
      setWakeStatus('starting');
    };
  }, [shouldListen, startMode]);

  const clearPendingStart = useCallback(() => setPendingStart(false), []);
  const wakeStatus: WakeStatus = shouldListen ? sessionStatus : 'off';

  // If nothing picks the request up (for example the check-in was already done), don't wait for it forever.
  useEffect(() => {
    if (!pendingStart) return;
    const t = setTimeout(() => {
      setPendingStart(false);
      if (resumeAfterCheckIn.current) {
        resumeAfterCheckIn.current = false;
        runMode('resume');
      }
    }, 8000);
    return () => clearTimeout(t);
  }, [pendingStart, runMode]);

  const value = useMemo<VoiceMode>(
    () => ({
      wakeAvailable,
      wakeChecked,
      wakeEnabled,
      setWakeEnabled,
      wakeStatus,
      wakeError,
      modeActive,
      modePhase,
      modePrompt,
      modeHeard,
      modeNotice,
      dismissNotice,
      startMode,
      stopMode,
      skipSpeech: skipSpeaking,
      pendingStart,
      clearPendingStart,
      setVoiceBusy,
    }),
    [
      wakeAvailable,
      wakeChecked,
      wakeEnabled,
      setWakeEnabled,
      wakeStatus,
      wakeError,
      modeActive,
      modePhase,
      modePrompt,
      modeHeard,
      modeNotice,
      dismissNotice,
      startMode,
      stopMode,
      pendingStart,
      clearPendingStart,
    ],
  );

  return <VoiceModeContext.Provider value={value}>{children}</VoiceModeContext.Provider>;
}

export function useVoiceMode(): VoiceMode {
  const ctx = useContext(VoiceModeContext);
  if (!ctx) throw new Error('useVoiceMode must be used inside VoiceModeProvider');
  return ctx;
}
