/**
 * Colour palette. Plain TypeScript (no React Native imports) so the data and model files can use it too.
 *
 * The app's own colours are the green-blue of the wash at the top of every screen: green, teal (a cyan), blue and indigo (a
 * lilac). Every icon, chart slice and control uses one of them. Red and orange are only for status (a high-
 * fatigue day, a strong effect, a warning, deleting) and gray for "no data / unclear".
 *
 * - `Pastel`: soft colours for fills: icons, bars, chart slices, tag and tile backgrounds.
 * - `Ink`: a deeper tone of the same hue for coloured text on white or on a pastel tint, so it stays readable.
 */
export const Pastel = {
  green: '#9ADDB0',
  teal: '#84D0E6',
  blue: '#88ACF2',
  indigo: '#BCAEF0',
  orange: '#FFC48A',
  red: '#F4A3A3',
  gray: '#B4B4BA',
} as const;

export const Ink = {
  green: '#26784A',
  teal: '#13708C',
  blue: '#2B57A8',
  indigo: '#5C48A8',
  orange: '#A85A12',
  red: '#B83A3A',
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
