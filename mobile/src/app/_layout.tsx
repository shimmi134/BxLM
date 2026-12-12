import { DefaultTheme, Stack, ThemeProvider, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { ConsentSheet } from '@/components/consent-sheet';
import { Colors } from '@/constants/theme';
import { AppDataProvider, useAppData } from '@/lib/store';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Colors.background, primary: Colors.blue, card: Colors.card },
};

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <AppDataProvider>
        <StatusBar style="dark" />
        {/* The tabs, and Configuració pushed on top of them (the phone's back button returns to the tabs). */}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="configuracio" />
        </Stack>
        <StartScreen />
        <ConsentGate />
      </AppDataProvider>
    </ThemeProvider>
  );
}

/** First launch: the consent screen covers the app until the person accepts (nothing is asked or sent before). */
function ConsentGate() {
  const { ready, consent, saveConsent } = useAppData();
  if (!ready || consent) return null;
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
