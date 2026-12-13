/** One 0–10 question of the daily check-in: icon, title, big value and a segmented 0–10 slider. */
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { IconTile, SFIcon, useScrollLock } from '@/components/ui';
import { Colors, Fonts, Spacing, Type, inkOf, weight } from '@/constants/theme';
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
  hint,
}: {
  icon: Icon;
  color: string;
  title: string;
  question: string;
  lowLabel: string;
  highLabel: string;
  value: number | null;
  onChange: (value: number) => void;
  /** A line under the question, e.g. what the watch measured when it suggested the answer. */
  hint?: string;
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
          style={[styles.value, { color: answered ? inkOf(color) : Colors.tertiaryLabel }]}
          accessibilityLabel={answered ? `${title}: ${value} de 10` : `${title}: sense resposta`}>
          {answered ? value : '–'}
          <Text style={styles.valueMax}>/10</Text>
        </Text>
      </View>

      {hint ? (
        <View style={styles.hint}>
          <SFIcon icon={{ ios: 'applewatch', android: 'watch', web: 'watch' }} size={13} color={Colors.secondaryLabel} />
          <Text style={styles.hintText}>{hint}</Text>
        </View>
      ) : null}

      <SegmentedSlider value={value} color={color} title={title} onChange={onChange} />

      <View style={styles.scaleLabels}>
        <Text style={styles.scaleText}>0 · {lowLabel}</Text>
        <Text style={styles.scaleText}>{highLabel} · 10</Text>
      </View>
    </View>
  );
}

const STEPS = 10;

/**
 * The same dashed 0–10 line as the slider, read-only: 10 segments, those up to `value` in `color`. Used to show answers
 * already sent (screen "Avui" after the check-in).
 */
export function SegmentedBar({ value, color }: { value: number; color: string }) {
  return (
    <View style={styles.readOnlyBar} accessible accessibilityLabel={`${value} de 10`}>
      {Array.from({ length: STEPS }, (_, k) => (
        <View key={k} style={[styles.readOnlySegment, { backgroundColor: k < value ? color : '#E5E5EA' }]} />
      ))}
    </View>
  );
}

const THUMB = 22;
const GAP = 6; // space between two segments, where the thumb sits
const INSET = THUMB / 2; // so the thumb fits at 0 and 10

/**
 * A 0–10 slider for whole numbers: the line is cut into 10 segments, with a gap at every value, and the thumb always rests
 * on a gap. Segments up to the value take the question's colour. Tap or drag anywhere on it; releasing counts as an answer
 * (so leaving it on 0 is possible). Until answered, the thumb waits on 0 and the line is grey. While a finger is on it,
 * the page does not scroll, so moving the thumb never scrolls by accident.
 */
function SegmentedSlider({
  value,
  color,
  title,
  onChange,
}: {
  value: number | null;
  color: string;
  title: string;
  onChange: (value: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const shown = value ?? 0;
  const lockScroll = useScrollLock();
  const answered = value !== null;
  const usable = Math.max(0, width - 2 * INSET);
  const xOf = (v: number) => INSET + (v / STEPS) * usable;

  // Where the slider starts on screen, saved when a touch begins (events only, never read during render).
  const origin = useRef(0);
  const valueAt = (pageX: number) =>
    usable > 0 ? Math.max(0, Math.min(STEPS, Math.round(((pageX - origin.current - INSET) / usable) * STEPS))) : 0;
  const set = (v: number) => {
    if (v !== value) {
      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
      onChange(v);
    }
  };

  return (
    <View
      style={styles.slider}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${title}, de 0 a 10`}
      accessibilityValue={{ min: 0, max: STEPS, now: answered ? shown : undefined }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const next = e.nativeEvent.actionName === 'increment' ? Math.min(STEPS, shown + 1) : Math.max(0, shown - 1);
        onChange(next);
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        lockScroll(true);
        // Children ignore touches, so locationX is measured from the slider itself.
        origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        set(valueAt(e.nativeEvent.pageX));
      }}
      onResponderMove={(e) => set(valueAt(e.nativeEvent.pageX))}
      // Releasing also counts as an answer, so leaving the thumb on 0 is possible.
      onResponderRelease={(e) => {
        lockScroll(false);
        onChange(valueAt(e.nativeEvent.pageX));
      }}
      onResponderTerminate={() => lockScroll(false)}>
      {width > 0 ? (
        <>
          {Array.from({ length: STEPS }, (_, k) => {
            const left = xOf(k) + GAP / 2;
            const right = xOf(k + 1) - GAP / 2;
            const filled = answered && k < shown;
            return (
              <View
                key={k}
                pointerEvents="none"
                style={[styles.segment, { left, width: Math.max(0, right - left), backgroundColor: filled ? color : '#E5E5EA' }]}
              />
            );
          })}
          <View
            pointerEvents="none"
            style={[styles.thumb, { left: xOf(shown) - THUMB / 2 }, !answered && { borderColor: '#D1D1D6' }]}
          />
        </>
      ) : null}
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
    ...weight('700'),
    fontVariant: ['tabular-nums'],
  },
  valueMax: { fontSize: 15, ...weight('600'), color: Colors.tertiaryLabel },
  slider: { width: '100%', height: 40, marginTop: Spacing.xs, justifyContent: 'center', cursor: 'pointer' },
  readOnlyBar: { flexDirection: 'row', gap: 6 },
  readOnlySegment: { flex: 1, height: 4, borderRadius: 2 },
  segment: { position: 'absolute', top: 18, height: 4, borderRadius: 2 },
  thumb: {
    position: 'absolute',
    top: (40 - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.06)',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.sm },
  hintText: { ...Type.footnote, color: Colors.secondaryLabel, flex: 1 },
  scaleText: { ...Type.caption1, color: Colors.secondaryLabel },
});
