/**
 * Pastel colour palette. Plain TypeScript (no React Native imports) so the data and model files can use it too.
 *
 * - `Pastel`: soft colours for fills: icons, bars, chart slices, tag and tile backgrounds.
 * - `Ink`: a deeper tone of the same hue for coloured text on white or on a pastel tint, so it stays readable.
 */
export const Pastel = {
  blue: '#8EB8F5',
  green: '#93D9A8',
  orange: '#FFC48A',
  red: '#F4A3A3',
  yellow: '#FCE08E',
  indigo: '#A9ABF0',
  purple: '#D0AAEE',
  teal: '#93D5E0',
  pink: '#F6A9C4',
  mint: '#93E2D8',
  gray: '#B4B4BA',
} as const;

export const Ink = {
  blue: '#2D63AD',
  green: '#2B7D47',
  orange: '#A85A12',
  red: '#B83A3A',
  yellow: '#856A00',
  indigo: '#4B4FB0',
  purple: '#7E43A8',
  teal: '#1F7A8A',
  pink: '#AE3762',
  mint: '#1E8276',
  gray: '#6E6E73',
} as const;

const INK_BY_PASTEL: Record<string, string> = Object.fromEntries(
  (Object.keys(Pastel) as (keyof typeof Pastel)[]).map((k) => [Pastel[k].toUpperCase(), Ink[k]]),
);

/** The readable text tone for a palette colour (the colour itself if it is not one of the pastels). */
export function inkOf(color: string): string {
  return INK_BY_PASTEL[color.toUpperCase()] ?? color;
}

/** A `#RRGGBB` colour with an alpha (0–1); other formats are returned as they are. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) return color;
  return `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase()}`;
}
