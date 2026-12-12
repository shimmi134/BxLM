/**
 * "Veu" section on the Avui tab: a button to start "Mode veu" (where speech recognition works: development build or a
 * browser with speech recognition), and the opt-in switch to start it by saying "Mode veu" (only where the phone can
 * listen for the phrase with Vosk: not in Expo Go or on the web). The switch is off by default.
 */
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Card, IconTile, Section, Separator } from '@/components/ui';
import { Colors, Ink, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { VOICE_LANG } from '@/lib/voice/dialogue';
import { getVoiceSupport } from '@/lib/voice/speech';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const WAVE: Icon = { ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' };

export function VoiceModeSetting() {
  const { wakeAvailable, wakeEnabled, setWakeEnabled, wakeStatus, wakeError, modeActive, startMode } = useVoiceMode();
  const [recognition, setRecognition] = useState(false);
  useEffect(() => {
    let alive = true;
    getVoiceSupport(VOICE_LANG)
      .then((s) => {
        if (alive) setRecognition(s.recognition);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!recognition && !wakeAvailable) return null;

  const status = !wakeEnabled
    ? null
    : wakeStatus === 'listening'
      ? 'Escoltant «Mode veu»…'
      : wakeStatus === 'error'
        ? (wakeError ?? 'No s’ha pogut escoltar.')
        : null;

  return (
    <Section
      title="Mode veu"
      footer={
        'En el mode veu, l’app t’explica cada pantalla, què hi ha i què pots fer, i hi respons parlant: digues «Demà», «Historial», ' +
        '«ajuda» o «surt».' +
        (wakeAvailable
          ? ' Si actives la frase, mentre l’app està oberta el mòbil escolta només «Mode veu», sense connexió: l’àudio no surt del mòbil i no es desa.'
          : '')
      }>
      <Card>
        {recognition ? (
          <View style={styles.button}>
            <Button title={modeActive ? 'Mode veu actiu' : 'Inicia el mode veu'} onPress={startMode} disabled={modeActive} />
          </View>
        ) : null}
        {recognition && wakeAvailable ? <Separator /> : null}
        {wakeAvailable ? (
          <View style={styles.row}>
            <IconTile icon={WAVE} color={Colors.blue} />
            <View style={{ flex: 1 }}>
              <Text style={Type.body}>Activa’l dient «Mode veu»</Text>
              {status ? (
                <Text style={[Type.footnote, { color: wakeStatus === 'error' ? Ink.red : Colors.secondaryLabel }]}>
                  {status}
                </Text>
              ) : null}
            </View>
            <Switch
              value={wakeEnabled}
              onValueChange={setWakeEnabled}
              accessibilityLabel="Activa el mode veu dient Mode veu"
              trackColor={{ true: Colors.green, false: '#E9E9EA' }}
              thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
            />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  button: { padding: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 12 },
});
