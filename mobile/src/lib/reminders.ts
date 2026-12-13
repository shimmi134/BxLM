/**
 * Daily reminder to do the check-in, at a time the person chooses (20:00 by default; it can be turned off). Local
 * notifications only: nothing goes through a server. A day already done gets no reminder: instead of one repeating
 * notification, the next 14 days are scheduled one by one and rescheduled when the app opens, when the day changes, when
 * the time changes and when the check-in is sent. iOS and Android only (web has no scheduled notifications).
 *
 * Exact time on Android: the app declares SCHEDULE_EXACT_ALARM and schedules with `delivery: 'alarmClock'`. Android 14+
 * denies that permission by default, so the card offers a button to allow it (system settings); until then Android
 * delivers the reminder at an approximate time. Alarm-clock delivery can show Android's alarm icon / "next alarm" in the
 * status bar.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { EncryptedStorage } from '@/lib/encrypted-storage';
import { DEFAULT_REMINDER, reminderTimes, type ReminderSettings } from '@/lib/reminder-times';

export const REMINDERS_SUPPORTED = Platform.OS === 'ios' || Platform.OS === 'android';

const SETTINGS_KEY = 'bxlm.reminder.v1';
const ASKED_KEY = 'bxlm.reminder-asked.v1';
const CHANNEL_ID = 'daily-checkin';
const KIND = 'daily-checkin';

export type ReminderPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** Whether Android lets the reminder go off at the exact time (always true on iOS). */
async function exactAlarmAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

if (REMINDERS_SUPPORTED) {
  // Show the reminder even if the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel() {
  // Android 13+ only shows the permission prompt once a channel exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Recordatori del registre diari',
      importance: AndroidImportance.DEFAULT,
    });
  }
}

const isGranted = (p: Notifications.NotificationPermissionsStatus) =>
  p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL;

/** Current permission; with `ask`, shows the system prompt if it can still be shown. */
async function permission(ask: boolean): Promise<ReminderPermission> {
  if (!REMINDERS_SUPPORTED) return 'unsupported';
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (isGranted(current)) return 'granted';
  if (!ask || !current.canAskAgain) return current.status === 'undetermined' ? 'undetermined' : 'denied';
  return isGranted(await Notifications.requestPermissionsAsync()) ? 'granted' : 'denied';
}

/** Cancels our pending reminders and, if on, schedules the next ones. */
async function reschedule(settings: ReminderSettings, todayDone: boolean) {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending
      .filter((n) => n.content.data?.kind === KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!settings.enabled) return;
  for (const date of reminderTimes(new Date(), todayDone, settings.hour, settings.minute)) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Com et trobes avui?',
        body: "Fes el registre d'avui: són menys de 10 segons.",
        data: { kind: KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: CHANNEL_ID,
        // Exact time when Android allows exact alarms; otherwise it falls back to an approximate time by itself.
        delivery: 'alarmClock',
      },
    });
  }
}

export type ReminderState = {
  settings: ReminderSettings;
  permission: ReminderPermission;
  /** Android: false while exact alarms are not allowed (the reminder then arrives at an approximate time). */
  exact: boolean;
  /** Android: opens the system screen to allow exact alarms, then reschedules. */
  allowExact: () => void;
  /** Changes the setting; turning it on or changing the time asks for permission if needed. */
  update: (change: Partial<ReminderSettings>) => void;
  /** Opens the phone's settings for this app (when notifications are blocked). */
  openSettings: () => void;
  /** Back to the default settings in memory, as after a fresh install (used when every saved datum is erased). */
  reset: () => void;
};

export function useReminder(ready: boolean, today: string, todayDone: boolean): ReminderState {
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER);
  const [loaded, setLoaded] = useState(!REMINDERS_SUPPORTED);
  const [perm, setPerm] = useState<ReminderPermission>(REMINDERS_SUPPORTED ? 'undetermined' : 'unsupported');
  const [exact, setExact] = useState(true);
  const [exactCheck, setExactCheck] = useState(0);
  const askNext = useRef(false);

  useEffect(() => {
    if (!REMINDERS_SUPPORTED) return;
    let cancelled = false;
    Promise.all([EncryptedStorage.getItem(SETTINGS_KEY), EncryptedStorage.getItem(ASKED_KEY)])
      .then(([raw, asked]) => {
        if (cancelled) return;
        if (raw) setSettings({ ...DEFAULT_REMINDER, ...JSON.parse(raw) });
        // The first time, the system prompt is shown once by itself (the reminder is on by default).
        askNext.current = asked !== '1';
      })
      .catch((e) => console.warn('Could not read reminder settings', e))
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the scheduled reminders in step with the settings, the day and whether today's check-in is done.
  useEffect(() => {
    if (!REMINDERS_SUPPORTED || !loaded || !ready) return;
    const ask = settings.enabled && askNext.current;
    askNext.current = false;
    let cancelled = false;
    permission(ask)
      .then(async (p) => {
        if (ask) await EncryptedStorage.setItem(ASKED_KEY, '1');
        const allowed = await exactAlarmAllowed();
        if (cancelled) return;
        setPerm(p);
        setExact(allowed);
        // Scheduled again after exact alarms are allowed, so the pending reminders use them.
        if (p === 'granted' || !settings.enabled) await reschedule(settings, todayDone);
      })
      .catch((e) => console.warn('Could not schedule the reminder', e));
    return () => {
      cancelled = true;
    };
  }, [loaded, ready, settings, today, todayDone, exactCheck]);

  const update = useCallback(
    (change: Partial<ReminderSettings>) => {
      const next = { ...settings, ...change };
      if (next.enabled) askNext.current = true;
      setSettings(next);
      EncryptedStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch((e) => console.warn('Could not save reminder', e));
    },
    [settings],
  );

  const openSettings = useCallback(() => {
    Linking.openSettings().catch(() => {});
  }, []);

  const allowExact = useCallback(() => {
    Notifications.requestExactAlarmPermissionsAsync()
      .catch((e) => console.warn('Could not open the exact alarm settings', e))
      .finally(() => setExactCheck((n) => n + 1));
  }, []);

  const reset = useCallback(() => setSettings(DEFAULT_REMINDER), []);

  return useMemo(
    () => ({ settings, permission: perm, exact, allowExact, update, openSettings, reset }),
    [settings, perm, exact, allowExact, update, openSettings, reset],
  );
}
