/**
 * The spoken daily check-in on the Avui tab (R1; docs/09-voice-capture.md §9), started from Mode veu.
 * The answers fill the sliders below, so the person can see and change them. There is no start button of its own (the
 * Mode veu card has one): the card only shows while the dialogue runs, or to show its last message or the relapse alert.
 * Hidden where speech recognition is not available (for example in Expo Go, which lacks the native module, or in Firefox).
 */
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Section, SFIcon } from '@/components/ui';
import { Colors, Ink, Spacing, Tints, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { VOICE_LANG, type CheckInField, type CheckInValues } from '@/lib/voice/dialogue';
import { getVoiceSupport, skipSpeaking, type VoiceSupport } from '@/lib/voice/speech';
import { useVoiceCheckIn } from '@/lib/voice/use-voice-check-in';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const MIC: Icon = { ios: 'mic.fill', android: 'mic', web: 'mic' };
const SPEAKER: Icon = { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' };
const WARNING: Icon = { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' };

export function VoiceCheckIn({
  onValue,
  onRelapse,
  onSubmit,
}: {
  onValue: (field: CheckInField, value: number) => void;
  onRelapse: (yes: boolean) => void;
  onSubmit: (values: CheckInValues, relapse: boolean) => Promise<boolean> | void;
}) {
  const [support, setSupport] = useState<VoiceSupport | null>(null);
  const voice = useVoiceCheckIn({ onValue, onRelapse, onSubmit });

  useEffect(() => {
    let alive = true;
    getVoiceSupport(VOICE_LANG)
      .then((s) => {
        if (alive) setSupport(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // "Mode veu" heard (voice-mode.tsx): start the dialogue. While it runs, listening for the phrase pauses.
  const { pendingStart, clearPendingStart, setVoiceBusy } = useVoiceMode();
  const { start } = voice;
  useEffect(() => {
    if (pendingStart && support?.recognition) {
      clearPendingStart();
      start();
    }
  }, [pendingStart, support, clearPendingStart, start]);
  const running = voice.status === 'running';
  useEffect(() => {
    setVoiceBusy(running);
    return () => setVoiceBusy(false);
  }, [running, setVoiceBusy]);

  if (!support?.recognition) return null;
  // Idle with nothing to say: stay mounted (Mode veu starts the dialogue through `pendingStart`) but show nothing.
  if (!running && !voice.message && !voice.alert) return null;

  const listening = voice.phase === 'listening';

  return (
    <Section title="Amb la veu" footer={privacyNote(support)}>
      <Card style={styles.card}>
        {running ? (
          <View style={styles.block} accessibilityLiveRegion="polite">
            <View style={styles.statusRow}>
              <SFIcon icon={listening ? MIC : SPEAKER} size={17} color={listening ? Ink.red : Ink.blue} />
              <Text style={[Type.subheadline, { color: listening ? Ink.red : Ink.blue }]}>
                {listening ? 'T’escolto…' : 'Pregunta'}
              </Text>
            </View>
            <Text style={Type.headline}>{voice.prompt}</Text>
            {voice.heard ? <Text style={styles.heard}>«{voice.heard}»</Text> : null}
            <View style={styles.actions}>
              {!listening ? (
                <Button variant="tinted" title="Respon ja" onPress={skipSpeaking} style={styles.action} />
              ) : null}
              <Button variant="plain" title="Atura" onPress={voice.stop} style={styles.action} />
            </View>
          </View>
        ) : (
          voice.message ? (
            <View style={styles.block}>
              <Text style={Type.subheadline}>{voice.message}</Text>
            </View>
          ) : null
        )}

        {voice.alert ? (
          <View style={styles.alert}>
            <View style={styles.statusRow}>
              <SFIcon icon={WARNING} size={17} color={Ink.red} />
              <Text style={[Type.headline, { color: Ink.red }]}>Podria ser un brot</Text>
            </View>
            <Text style={Type.subheadline}>
              Has dit que tens símptomes nous, o que han empitjorat i et duren més de 24 hores. Parla amb la teva unitat
              d&apos;EM o el teu centre de salut. Si és urgent, truca al 112.
            </Text>
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function privacyNote(support: VoiceSupport): string {
  const where = support.onDevice
    ? 'El reconeixement es fa al dispositiu.'
    : Platform.OS === 'web'
      ? "El navegador pot enviar l'àudio als seus servidors per reconèixer-lo."
      : "El reconeixement pot fer servir els servidors de Google o d'Apple.";
  const tts = support.tts ? '' : ' No hi ha cap veu en català instal·lada: llegeix les preguntes a la pantalla.';
  return `${where} No desem cap gravació ni cap transcripció, només els números.${tts}`;
}

const styles = StyleSheet.create({
  card: { padding: Spacing.lg, gap: Spacing.md },
  block: { gap: Spacing.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  heard: { ...Type.body, color: Colors.secondaryLabel, fontStyle: 'italic' },
  hint: { ...Type.footnote, color: Colors.secondaryLabel },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  action: { flex: 1 },
  alert: { padding: Spacing.md, borderRadius: 10, backgroundColor: Tints.red, gap: Spacing.xs },
});
