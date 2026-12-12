/**
 * Floating bar above the tab bar while "Mode veu" runs: what the app is saying, what it heard, and a button to leave.
 * Shown on every tab (rendered once in the root layout).
 */
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SFIcon } from '@/components/ui';
import { Colors, Ink, MaxContentWidth, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const MIC: Icon = { ios: 'mic.fill', android: 'mic', web: 'mic' };
const SPEAKER: Icon = { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' };

export function VoiceModeBar() {
  const { modeActive, modePhase, modePrompt, modeHeard, stopMode, skipSpeech } = useVoiceMode();
  const insets = useSafeAreaInsets();
  if (!modeActive) return null;

  const listening = modePhase === 'listening';
  const color = listening ? Ink.red : Ink.blue;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: (insets.bottom > 0 ? insets.bottom : 18) + 76 }]}>
      <View style={styles.bar} accessibilityLiveRegion="polite">
        <View style={styles.top}>
          <SFIcon icon={listening ? MIC : SPEAKER} size={17} color={color} />
          <Text style={[Type.headline, { color, flex: 1 }]}>{listening ? 'Mode veu · T’escolto…' : 'Mode veu'}</Text>
        </View>
        {modePrompt ? (
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]} numberOfLines={3}>
            {modePrompt}
          </Text>
        ) : null}
        {listening && modeHeard ? <Text style={styles.heard}>«{modeHeard}»</Text> : null}
        {/* Big targets: tremor and weak hands. "Respon ja" cuts the speech and listens at once. */}
        <View style={styles.actions}>
          {!listening ? (
            <Button title="Respon ja" variant="tinted" onPress={skipSpeech} style={styles.action} />
          ) : null}
          <Button title="Surt" variant="plain" onPress={stopMode} style={styles.action} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing.md },
  bar: {
    width: '100%',
    maxWidth: MaxContentWidth,
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: Spacing.md,
    gap: Spacing.xs,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  heard: { ...Type.subheadline, fontStyle: 'italic', color: Colors.label },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  action: { flex: 1 },
});
