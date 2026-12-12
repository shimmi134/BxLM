/** Catalan text for the watch data on the screens. Pure TypeScript (no React Native imports). */

/** "6 h 40 min" */
export function formatSleepHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "4.230" (Catalan thousands separator, no Intl so it is the same on every platform). */
export function formatSteps(steps: number): string {
  return String(Math.round(steps)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
