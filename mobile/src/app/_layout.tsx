import { DefaultTheme, ThemeProvider, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';

import AppTabs from '@/components/app-tabs';
import { ConsentSheet } from '@/components/consent-sheet';
import { VoiceModeBar } from '@/components/voice-mode-bar';
import { VoiceModeIntro } from '@/components/voice-mode-intro';
import { Colors } from '@/constants/theme';
import { AppDataProvider, useAppData } from '@/lib/store';
import { useVoiceMode, VoiceModeProvider } from '@/lib/voice/voice-mode';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Colors.background, primary: Colors.blue, card: Colors.card },
};

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <AppDataProvider>
        <StatusBar style="dark" />
        <VoiceModeProvider>
          <AppTabs />
          <VoiceModeBar />
          <StartScreen />
          <ConsentGate />
        </VoiceModeProvider>
      </AppDataProvider>
    </ThemeProvider>
  );
}

/**
 * First launch: first "Mode veu?" (asked aloud, where the phone can listen for it), then the consent screen, which covers
 * the app until the person accepts (nothing is asked or sent before).
 */
function ConsentGate() {
  const { ready, consent, saveConsent } = useAppData();
  const { wakeAvailable, wakeChecked } = useVoiceMode();
  const [voiceAsked, setVoiceAsked] = useState(false);
  if (!ready || consent || !wakeChecked) return null;
  if (wakeAvailable && !voiceAsked) return <VoiceModeIntro onDone={() => setVoiceAsked(true)} />;
  return <ConsentSheet visible initial={null} onSave={saveConsent} />;
}

/**
 * Which screen the app opens on: "Avui" (the check-in form) while today's check-in is missing, and "Demà" (tomorrow's
 * forecast) once it is done. Decided once, when the saved data has loaded; a link to another screen is left alone.
 */
function StartScreen() {
  const { ready, todayCheckIn } = useAppData();
  const pathname = usePathname();
  const decided = useRef(false);

  useEffect(() => {
    if (!ready || decided.current) return;
    decided.current = true;
    if (todayCheckIn && pathname === '/') router.navigate('/dema');
  }, [ready, todayCheckIn, pathname]);

  return null;
}
