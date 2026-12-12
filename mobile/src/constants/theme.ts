/**
 * Apple-style design tokens (iOS system colours, Human Interface Guidelines type scale).
 * The prototype is light-only for now; every colour lives here so a dark palette can be added later.
 */
import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

export const Colors = {
  // Backgrounds (grouped style, as in Settings / Health)
  background: '#F2F2F7',
  card: '#FFFFFF',
  fill: 'rgba(120, 120, 128, 0.12)',
  fillStrong: 'rgba(120, 120, 128, 0.2)',
  separator: 'rgba(60, 60, 67, 0.18)',

  // Labels
  label: '#000000',
  secondaryLabel: 'rgba(60, 60, 67, 0.6)',
  tertiaryLabel: 'rgba(60, 60, 67, 0.3)',

  // System colours
  blue: '#007AFF',
  green: '#34C759',
  orange: '#FF9500',
  red: '#FF3B30',
  yellow: '#FFCC00',
  indigo: '#5856D6',
  purple: '#AF52DE',
  teal: '#30B0C7',
  pink: '#FF2D55',
  mint: '#00C7BE',
  gray: '#8E8E93',
} as const;

/** Light tints used behind coloured icons and banners. */
export const Tints = {
  blue: 'rgba(0, 122, 255, 0.12)',
  green: 'rgba(52, 199, 89, 0.14)',
  orange: 'rgba(255, 149, 0, 0.14)',
  red: 'rgba(255, 59, 48, 0.12)',
  yellow: 'rgba(255, 204, 0, 0.18)',
  indigo: 'rgba(88, 86, 214, 0.12)',
  purple: 'rgba(175, 82, 222, 0.12)',
  teal: 'rgba(48, 176, 199, 0.14)',
} as const;

const webFont =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "Segoe UI", Roboto, sans-serif';
const webRounded = '"SF Pro Rounded", ui-rounded, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const Fonts = {
  sans: Platform.select({ ios: 'System', web: webFont, default: undefined }),
  rounded: Platform.select({ ios: 'ui-rounded', web: webRounded, default: undefined }),
};

const base: TextStyle = { fontFamily: Fonts.sans, color: Colors.label };

/** iOS Dynamic Type sizes (Large, the default). */
export const Type = {
  largeTitle: { ...base, fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 },
  title1: { ...base, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.36 },
  title2: { ...base, fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { ...base, fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { ...base, fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41 },
  body: { ...base, fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.41 },
  callout: { ...base, fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 },
  subheadline: { ...base, fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 },
  footnote: { ...base, fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption1: { ...base, fontSize: 12, lineHeight: 16, fontWeight: '400' },
  caption2: { ...base, fontSize: 11, lineHeight: 13, fontWeight: '400', letterSpacing: 0.07 },
} satisfies Record<string, TextStyle>;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 32,
} as const;

export const Radius = {
  card: 12,
  large: 20,
  button: 14,
  icon: 8,
} as const;

/** Space kept free at the bottom of each screen for the tab bar. */
/** Space under each screen's content so the floating tab bar does not cover it (the safe area is added separately). */
export const BottomTabInset = Platform.select({ ios: 72, android: 76, web: 104 }) ?? 0;
export const MaxContentWidth = 640;

/** Colour that represents a fatigue level 0–10. */
export function fatigueColor(value: number): string {
  if (value >= 7) return Colors.red;
  if (value >= 4) return Colors.orange;
  return Colors.green;
}

export function fatigueLabel(value: number): string {
  if (value >= 7) return 'alta';
  if (value >= 4) return 'moderada';
  return 'baixa';
}
