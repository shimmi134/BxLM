/**
 * Health Connect is Android only. This file is what iOS and web load (Metro picks `health-connect.android.ts` on
 * Android): nothing is available, and the app keeps using the check-in sliders. Apple Health (HealthKit) would need its
 * own `health-connect.ios.ts` with the same functions.
 */
import type { HealthAvailability, HealthDiagnostics, HealthLog, HealthRecord } from './types';

export const HEALTH_SUPPORTED: boolean = false;

export async function getHealthAvailability(): Promise<HealthAvailability> {
  return 'unsupported';
}

/** Shows Health Connect's permission screen; returns the record types the person allowed. */
export async function requestHealthPermissions(): Promise<HealthRecord[]> {
  return [];
}

/** Record types the app may read now (the person can change it in Health Connect at any time). */
export async function getGrantedRecords(): Promise<HealthRecord[]> {
  return [];
}

/** Daily summaries of `records` from local day `from` to the moment `to`. */
export async function readHealthLog(_from: Date, _to: Date, _records: readonly HealthRecord[]): Promise<HealthLog> {
  return {};
}

/** Opens Health Connect, where the person manages or revokes the app's permissions. */
export function openHealthSettings(): void {}

/** Opens the Play Store page to install or update Health Connect (Android 13 and older). */
export function openHealthConnectInStore(): void {}

/**
 * Test builds: asks for the read permissions and reports what Health Connect holds for the last `days` days, which app
 * wrote it, our sleep score per night and the minutes of heart rate and workouts per day. Nothing is stored.
 */
export async function runHealthDiagnostics(_days: number, _age: number | null): Promise<HealthDiagnostics> {
  throw new Error('Health Connect només existeix a Android.');
}
