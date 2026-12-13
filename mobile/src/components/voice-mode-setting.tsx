/**
 * "Veu" section in Configuració: a button to start "Mode veu" (where speech recognition works: development build or a
 * browser with speech recognition), and the opt-in switch to start it by saying "Mode veu" (only where the phone can
 * listen for the phrase with Vosk: not in Expo Go or on the web). The switch is off by default.
 */
import { useEffect, useState } from 'react';
import { Card, Row, Section, Separator, Toggle } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { VOICE_LANG } from '@/lib/voice/dialogue';
import { getVoiceSupport } from '@/lib/voice/speech';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const WAVE: Icon = { ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' };
const MIC: Icon = { ios: 'mic.fill', android: 'mic', web: 'mic' };

export function VoiceModeSetting() {
  const { wakeAvailable, wakeEnabled, setWakeEnabled, wakeStatus, wakeError, modeActive, startMode, stopMode } = useVoiceMode();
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
      info={
        'En el mode veu, l’app t’explica cada pantalla, què hi ha i què pots fer, i hi respons parlant: digues «Demà», «Historial», ' +
        '«ajuda» o «surt».' +
        (wakeAvailable
          ? ' Si actives la frase, mentre l’app està oberta el mòbil escolta només «Mode veu», sense connexió: l’àudio no surt del mòbil i no es desa.'
          : '')
      }>
      <Card>
        {recognition ? (
          <Row
            icon={WAVE}
            iconColor={Colors.blue}
            title="Mode veu"
            subtitle="L’app et diu què hi ha a cada pantalla i hi respons parlant."
            right={
              <Toggle
                value={modeActive}
                onChange={(on) => (on ? startMode() : stopMode())}
                label="Mode veu"
              />
            }
          />
        ) : null}
        {recognition && wakeAvailable ? <Separator inset={57} /> : null}
        {wakeAvailable ? (
          <Row
            icon={MIC}
            iconColor={Colors.blue}
            title="Activa’l dient «Mode veu»"
            subtitle={status ?? undefined}
            right={<Toggle value={wakeEnabled} onChange={setWakeEnabled} label="Activa el mode veu dient Mode veu" />}
          />
        ) : null}
      </Card>
    </Section>
  );
}
