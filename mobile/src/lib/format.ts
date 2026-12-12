/** Catalan number formatting: comma for decimals, dot for thousands. */

export function formatNumber(value: number, decimals = 0): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = value < 0 ? '−' : '';
  return dec ? `${sign}${withDots},${dec}` : `${sign}${withDots}`;
}

export function formatEuro(value: number, decimals = 0): string {
  return `${formatNumber(value, decimals)} €`;
}

/** "+1,8" / "−0,6" */
export function formatSigned(value: number, decimals = 1): string {
  if (value > 0) return `+${formatNumber(value, decimals)}`;
  return formatNumber(value, decimals);
}

/** Parses "12,5" or "12.5" typed by the user. Returns NaN when invalid. */
export function parseDecimal(text: string): number {
  const cleaned = text.replace(/\s|€/g, '').replace(',', '.');
  if (cleaned === '') return NaN;
  return Number(cleaned);
}
