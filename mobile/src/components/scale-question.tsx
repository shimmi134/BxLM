/** One 0–10 question of the daily check-in: icon, title, big value and a native slider. */
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { IconTile } from '@/components/ui';
import { Colors, Fonts, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';

export function ScaleQuestion({
  icon,
  color,
  title,
  question,
  lowLabel,
  highLabel,
  value,
  onChange,
}: {
  icon: Icon;
  color: string;
  title: string;
  question: string;
  lowLabel: string;
  highLabel: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  const answered = value !== null;
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <IconTile icon={icon} color={color} />
        <View style={styles.titles}>
          <Text style={Type.headline}>{title}</Text>
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{question}</Text>
        </View>
        <Text
          style={[styles.value, { color: answered ? color : Colors.tertiaryLabel }]}
          accessibilityLabel={answered ? `${title}: ${value} de 10` : `${title}: sense resposta`}>
          {answered ? value : '–'}
          <Text style={styles.valueMax}>/10</Text>
        </Text>
      </View>

      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={10}
        step={1}
        value={value ?? 5}
        tapToSeek
        minimumTrackTintColor={answered ? color : Colors.fillStrong}
        maximumTrackTintColor={Platform.OS === 'web' ? '#E5E5EA' : undefined}
        // iOS keeps the native white thumb with its shadow; elsewhere the thumb takes the colour so it stays visible.
        thumbTintColor={Platform.OS === 'ios' ? undefined : answered ? color : '#AEAEB2'}
        onValueChange={(v) => {
          const rounded = Math.round(v);
          if (rounded !== value) {
            if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
            onChange(rounded);
          }
        }}
        // Releasing the thumb also counts as an answer, so leaving it on 5 is possible.
        onSlidingComplete={(v) => onChange(Math.round(v))}
        accessibilityLabel={`${title}, de 0 a 10`}
      />

      <View style={styles.scaleLabels}>
        <Text style={styles.scaleText}>0 · {lowLabel}</Text>
        <Text style={styles.scaleText}>{highLabel} · 10</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  titles: { flex: 1 },
  value: {
    fontFamily: Fonts.rounded,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  valueMax: { fontSize: 15, fontWeight: '600', color: Colors.tertiaryLabel },
  slider: { width: '100%', height: 40, marginTop: Spacing.xs },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  scaleText: { ...Type.caption1, color: Colors.secondaryLabel },
});
