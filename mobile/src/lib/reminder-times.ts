/** When the daily check-in reminders go off (pure, tested in scripts/health-smoke.ts). */

export type ReminderSettings = { enabled: boolean; hour: number; minute: number };

/** Default: on, at 20:00 (team decision 2026-12-12). */
export const DEFAULT_REMINDER: ReminderSettings = { enabled: true, hour: 20, minute: 0 };

/** Reminders are scheduled one by one this many days ahead, and topped up every time the app opens. */
export const REMINDER_DAYS_AHEAD = 14;

/**
 * The next reminders at `hour:minute`, local time: today only if its check-in is not done yet and the time has not
 * passed, then one per day. A day already done never gets a reminder.
 */
export function reminderTimes(
  now: Date,
  todayDone: boolean,
  hour: number,
  minute: number,
  days = REMINDER_DAYS_AHEAD,
): Date[] {
  const out: Date[] = [];
  for (let i = 0; i < days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute, 0, 0);
    if (i === 0 && (todayDone || at <= now)) continue;
    out.push(at);
  }
  return out;
}

/** "20:00" */
export const formatReminderTime = (s: Pick<ReminderSettings, 'hour' | 'minute'>) =>
  `${String(s.hour).padStart(2, '0')}:${String(s.minute).padStart(2, '0')}`;
