/** Small date helpers with Catalan formatting (no Intl dependency, so it behaves the same on every platform). */

const WEEKDAYS = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];
const MONTHS_WITH_DE = [
  'de gener',
  'de febrer',
  'de març',
  "d'abril",
  'de maig',
  'de juny',
  'de juliol',
  "d'agost",
  'de setembre',
  "d'octubre",
  'de novembre',
  'de desembre',
];
const MONTHS_SHORT = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];

/** Local calendar day as `YYYY-MM-DD`. */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses `YYYY-MM-DD` as a local date at midnight. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function addMonths(date: Date, months: number): Date {
  const copy = new Date(date);
  copy.setMonth(copy.getMonth() + months);
  return copy;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole calendar days from `from` to `to`. */
export function daysBetween(from: Date, to: Date): number {
  const ms = startOfDay(to).getTime() - startOfDay(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** "dissabte, 12 de desembre" */
export function formatLongDate(date: Date): string {
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_WITH_DE[date.getMonth()]}`;
}

/** "12 de desembre de 2026" */
export function formatFullDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_WITH_DE[date.getMonth()]} de ${date.getFullYear()}`;
}

/** "12 des. 2026" */
export function formatShortDate(date: Date, withYear = true): string {
  const base = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return withYear ? `${base} ${date.getFullYear()}` : base;
}

/** "dl." style single weekday initial used in charts. */
export function weekdayInitial(date: Date): string {
  return ['dg', 'dl', 'dt', 'dc', 'dj', 'dv', 'ds'][date.getDay()];
}

export function formatTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "14 h 18 min" until the next local midnight. */
export function timeUntilTomorrow(now: Date = new Date()): string {
  const midnight = startOfDay(addDays(now, 1));
  const minutes = Math.max(0, Math.ceil((midnight.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
