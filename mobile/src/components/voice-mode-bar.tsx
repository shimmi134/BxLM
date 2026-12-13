/**
 * Floating bar above the tab bar while "Mode veu" runs: what the app is saying, what it heard, and a button to leave.
 * Shown on every tab (rendered once in the root layout).
 */
import { usePathname } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, SFIcon } from '@/components/ui';
import { Colors, Ink, MaxContentWidth, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { TAB_HREF } from '@/lib/voice/screens';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const MIC: Icon = { ios: 'mic.fill', android: 'mic', web: 'mic' };
const SPEAKER: Icon = { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' };
const WARNING: Icon = { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' };

export function VoiceModeBar() {
  const { modeActive, modePhase, modePrompt, modeHeard, modeNotice, dismissNotice, stopMode, skipSpeech } = useVoiceMode();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  // At the bottom of the app: just above the floating tab bar on the tabs, at the very bottom elsewhere (Configuració).
  const onTabs = (Object.values(TAB_HREF) as string[]).includes(pathname);
  const bottom = (insets.bottom > 0 ? insets.bottom : Spacing.md) + (onTabs ? 76 : 0);
  if (!modeActive && modeNotice) {
    // It could not run: say why and stay until the person closes it.
    return (
      <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
        <View style={styles.bar} accessibilityLiveRegion="polite">
          <View style={styles.top}>
            <SFIcon icon={WARNING} size={17} color={Ink.red} />
            <Text style={[Type.headline, { color: Ink.red, flex: 1 }]}>No s’ha pogut iniciar el mode veu</Text>
          </View>
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{modeNotice}</Text>
          <View style={styles.actions}>
            <Button title="D’acord" variant="tinted" onPress={dismissNotice} style={styles.action} />
          </View>
        </View>
      </View>
    );
  }
  if (!modeActive) return null;

  const listening = modePhase === 'listening';
  const color = listening ? Ink.red : Ink.blue;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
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
