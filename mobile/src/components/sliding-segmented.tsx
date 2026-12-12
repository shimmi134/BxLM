/**
 * A row of text buttons with the look of the bottom tab bar: a white rounded bar, the selected option on a slightly darker
 * rounded rectangle with its label in blue, and that rectangle sliding to the new option when it changes.
 */
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { Colors, Ink, Spacing, Type } from '@/constants/theme';

const PADDING = 4;
const GAP = 4;

export function SlidingSegmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const [width, setWidth] = useState(0);
  // Position of the highlight, in options (0 = first). Starts on the current option, then springs to each new one.
  const [position] = useState(() => new Animated.Value(index));

  useEffect(() => {
    Animated.spring(position, { toValue: index, useNativeDriver: false, speed: 16, bounciness: 2 }).start();
  }, [index, position]);

  const n = options.length;
  const optionWidth = width > 0 ? (width - 2 * PADDING - (n - 1) * GAP) / n : 0;

  return (
    <View
      style={styles.bar}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}>
      {optionWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.highlight,
            {
              width: optionWidth,
              transform: [
                {
                  translateX: position.interpolate({
                    inputRange: [0, Math.max(1, n - 1)],
                    outputRange: [0, Math.max(1, n - 1) * (optionWidth + GAP)],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.label, { color: selected ? Ink.blue : '#8E8E93' }, selected && { fontWeight: '600' }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    padding: PADDING,
    gap: GAP,
    borderRadius: 24,
    backgroundColor: Colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    marginBottom: Spacing.lg,
  },
  highlight: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: 20,
    backgroundColor: 'rgba(120, 120, 128, 0.16)',
  },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 20, cursor: 'pointer' },
  label: { ...Type.subheadline, fontWeight: '500' },
});
