import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';

import { ConsentSheet, needsConsent } from '@/components/consent-sheet';
import { VoiceModeBar } from '@/components/voice-mode-bar';
import { VoiceModeIntro } from '@/components/voice-mode-intro';
import { Colors, InterFiles } from '@/constants/theme';
import { AppDataProvider, useAppData } from '@/lib/store';
import { useVoiceMode, VoiceModeProvider } from '@/lib/voice/voice-mode';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Colors.background, primary: Colors.blue, card: Colors.card },
};

export default function RootLayout() {
  // Inter, the typeface used outside iOS (see `Fonts` in theme.ts). If it fails to load, the system font is used.
  const [fontsLoaded, fontError] = useFonts(InterFiles);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider value={theme}>
      <AppDataProvider>
        <StatusBar style="dark" />
        <VoiceModeProvider>
          {/* The tabs, and Configuració pushed on top of them (the phone's back button returns to the tabs). */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="configuracio" />
          </Stack>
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
  if (!ready || !needsConsent(consent) || !wakeChecked) return null;
  // Asked only on a first launch, not when an updated privacy notice is shown again.
  if (wakeAvailable && !voiceAsked && consent === null) return <VoiceModeIntro onDone={() => setVoiceAsked(true)} />;
  return <ConsentSheet visible initial={consent} onSave={saveConsent} />;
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
