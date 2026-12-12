/** Activity-ring style gauge for a 0–10 fatigue value. */
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Colors, Fonts, fatigueColor, inkOf } from '@/constants/theme';
import { formatNumber } from '@/lib/format';

export function FatigueRing({ value, size = 168, stroke = 16 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / 10));
  const color = fatigueColor(value);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`Fatiga esperada ${formatNumber(value, 1)} de 10`}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={`${color}26`} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.value, { color: inkOf(color) }]}>{formatNumber(value, 1)}</Text>
        <Text style={styles.max}>de 10</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  value: { fontFamily: Fonts.rounded, fontSize: 48, lineHeight: 54, fontWeight: '700', fontVariant: ['tabular-nums'] },
  max: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.secondaryLabel },
});
