/**
 * Apple-style design tokens (Human Interface Guidelines type scale) with a pastel palette (`palette.ts`).
 * The prototype is light-only for now; every colour lives here so a dark palette can be added later.
 */
import '@/global.css';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Platform, type TextStyle } from 'react-native';

import { Ink, Pastel, inkOf, withAlpha } from '@/constants/palette';

export { Ink, Pastel, inkOf, withAlpha };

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

  // Pastel palette for fills (icons, bars, tags); coloured text uses `Ink` / `inkOf`.
  ...Pastel,
} as const;

/** Light tints used behind coloured icons and banners. */
export const Tints = {
  blue: withAlpha(Pastel.blue, 0.35),
  green: withAlpha(Pastel.green, 0.35),
  orange: withAlpha(Pastel.orange, 0.35),
  red: withAlpha(Pastel.red, 0.35),
  indigo: withAlpha(Pastel.indigo, 0.35),
  teal: withAlpha(Pastel.teal, 0.35),
};

/**
 * Typeface. iOS uses Apple's own SF Pro (and SF Pro Rounded for numbers). SF Pro may only be used on Apple devices, so
 * Android and web use Inter (SIL Open Font License), the free typeface closest to it. Inter is loaded in app/_layout.tsx,
 * one font file per weight: on Android a custom font ignores `fontWeight`, so every weight names its own file (`weight`).
 */
export const InterFiles = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
};

const INTER_BY_WEIGHT: Record<string, keyof typeof InterFiles> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
};

const isApple = Platform.OS === 'ios';

export const Fonts = {
  sans: isApple ? 'System' : 'Inter_400Regular',
  rounded: isApple ? 'ui-rounded' : 'Inter_700Bold',
};

/** A font weight that works everywhere: on iOS the weight itself, elsewhere the Inter file of that weight. */
export function weight(w: '400' | '500' | '600' | '700'): Pick<TextStyle, 'fontWeight' | 'fontFamily'> {
  return isApple ? { fontWeight: w } : { fontWeight: w, fontFamily: INTER_BY_WEIGHT[w] };
}

const base: TextStyle = { fontFamily: Fonts.sans, color: Colors.label };

/** iOS Dynamic Type sizes (Large, the default). */
export const Type = {
  largeTitle: { ...base, fontSize: 34, lineHeight: 41, ...weight('700'), letterSpacing: 0.37 },
  title1: { ...base, fontSize: 28, lineHeight: 34, ...weight('700'), letterSpacing: 0.36 },
  title2: { ...base, fontSize: 22, lineHeight: 28, ...weight('700'), letterSpacing: 0.35 },
  title3: { ...base, fontSize: 20, lineHeight: 25, ...weight('600'), letterSpacing: 0.38 },
  headline: { ...base, fontSize: 17, lineHeight: 22, ...weight('600'), letterSpacing: -0.41 },
  body: { ...base, fontSize: 17, lineHeight: 22, ...weight('400'), letterSpacing: -0.41 },
  callout: { ...base, fontSize: 16, lineHeight: 21, ...weight('400'), letterSpacing: -0.32 },
  subheadline: { ...base, fontSize: 15, lineHeight: 20, ...weight('400'), letterSpacing: -0.24 },
  footnote: { ...base, fontSize: 13, lineHeight: 18, ...weight('400'), letterSpacing: -0.08 },
  caption1: { ...base, fontSize: 12, lineHeight: 16, ...weight('400') },
  caption2: { ...base, fontSize: 11, lineHeight: 13, ...weight('400'), letterSpacing: 0.07 },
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

/** Space under each screen's content so the floating tab bar does not cover it (the safe area is added separately). */
export const BottomTabInset = Platform.select({ ios: 72, android: 76, web: 104 }) ?? 0;
export const MaxContentWidth = 640;
