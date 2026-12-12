/**
 * "Mode veu" choice on the consent screen (whether saying "Mode veu" starts it). On first launch the app also asks it aloud and listens for "sí" / "no"
 * with Vosk, offline (consent hasn't been given yet, so no audio may leave the phone). Pressing a button works too and
 * stops the listening. Hidden where the phone can't listen for "Mode veu" (Expo Go, web).
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Section, SFIcon } from '@/components/ui';
import { Colors, Spacing, Type, inkOf, withAlpha } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { VOICE_LANG } from '@/lib/voice/dialogue';
import { say, stopVoice } from '@/lib/voice/speech';
import { useVoiceMode } from '@/lib/voice/voice-mode';
import { listenYesNoOffline } from '@/lib/voice/wake';

const MIC: Icon = { ios: 'mic.fill', android: 'mic', web: 'mic' };

const QUESTION =
  'Hola. Vols activar el mode veu? Amb el mode veu, quan diguis «Mode veu» amb l’app oberta, et diré què hi ha a cada pantalla ' +
  'i podràs fer-la servir parlant. ' +
  'Digues sí o no, o prem un botó.';
const RETRY = 'No t’he entès. Digues sí o no.';
const SAID_YES = 'D’acord, mode veu activat. Quan vulguis, digues «Mode veu».';
const SAID_NO = 'D’acord, el mode veu queda desactivat. El pots activar a la pantalla Avui.';

type Phase = 'idle' | 'speaking' | 'listening';

/** `onDone` runs once the person has answered (by voice, after the spoken confirmation, or with a button). */
export function VoiceModeChoice({ first, onDone }: { first: boolean; onDone?: () => void }) {
  const { wakeAvailable, wakeEnabled, setWakeEnabled } = useVoiceMode();
  const [answered, setAnswered] = useState(!first);
  const [phase, setPhase] = useState<Phase>('idle');
  const abort = useRef<AbortController | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  // First launch: ask aloud once, as soon as we know the phone can listen.
  useEffect(() => {
    if (!first || !wakeAvailable) return;
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    (async () => {
      for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
        setPhase('speaking');
        await say(attempt === 0 ? QUESTION : RETRY, VOICE_LANG);
        if (signal.aborted) break;
        setPhase('listening');
        const answer = await listenYesNoOffline(8000, signal);
        if (signal.aborted) break;
        if (answer) {
          const yes = answer === 'yes';
          setWakeEnabled(yes);
          setAnswered(true);
          setPhase('speaking');
          await say(yes ? SAID_YES : SAID_NO, VOICE_LANG);
          if (!signal.aborted) done.current?.();
          break;
        }
      }
      if (!signal.aborted) setPhase('idle');
    })();
    return () => {
      controller.abort();
      stopVoice();
    };
  }, [first, wakeAvailable, setWakeEnabled]);

  if (!wakeAvailable) return null;

  const choose = (yes: boolean) => {
    abort.current?.abort();
    stopVoice();
    setPhase('idle');
    setWakeEnabled(yes);
    setAnswered(true);
    onDone?.();
  };

  return (
    <Section
      title="Mode veu"
      footer="Opcional. El mòbil escolta només la frase «Mode veu» mentre l’app està oberta, sense connexió: l’àudio no surt del mòbil i no es desa. Ho pots canviar a la pantalla Avui.">
      <Card style={styles.card}>
        <Text style={Type.body}>
          Vols fer servir l’app amb la veu? Digues «Mode veu» i t’explicarem cada pantalla, què hi ha i què pots fer, i hi podràs
          respondre parlant.
        </Text>
        {phase !== 'idle' ? (
          <View style={styles.status} accessibilityLiveRegion="polite">
            <SFIcon icon={MIC} size={15} color={phase === 'listening' ? Colors.red : Colors.blue} />
            <Text style={[Type.footnote, { color: phase === 'listening' ? Colors.red : Colors.blue }]}>
              {phase === 'listening' ? 'T’escolto: digues sí o no' : 'Pregunta en veu alta…'}
            </Text>
          </View>
        ) : null}
        <View style={styles.options}>
          {([true, false] as const).map((yes) => {
            const selected = answered && wakeEnabled === yes;
            const color = yes ? Colors.green : Colors.secondaryLabel;
            return (
              <Pressable
                key={String(yes)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => choose(yes)}
                style={[styles.option, selected && { backgroundColor: withAlpha(color, 0.25), borderColor: color }]}>
                <Text style={[Type.headline, { color: selected ? inkOf(color) : Colors.secondaryLabel }]}>
                  {yes ? 'Sí, activa-ho' : 'No, ara no'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.lg, gap: Spacing.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  options: { flexDirection: 'row', gap: Spacing.sm },
  option: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.separator,
  },
});
