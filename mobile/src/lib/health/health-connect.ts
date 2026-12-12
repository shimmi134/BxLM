/**
 * Health Connect is Android only. This file is what iOS and web load (Metro picks `health-connect.android.ts` on
 * Android): nothing is available, and the app keeps using the check-in sliders. Apple Health (HealthKit) would need its
 * own `health-connect.ios.ts` with the same functions.
 */
import type { HealthAvailability, HealthDiagnostics, HealthLog, HealthMetric } from './types';

export const HEALTH_SUPPORTED: boolean = false;

export async function getHealthAvailability(): Promise<HealthAvailability> {
  return 'unsupported';
}

/** Shows Health Connect's permission screen; returns the metrics the person allowed. */
export async function requestHealthPermissions(): Promise<HealthMetric[]> {
  return [];
}

/** Metrics the app may read now (the person can change it in Health Connect at any time). */
export async function getGrantedMetrics(): Promise<HealthMetric[]> {
  return [];
}

/** Daily summaries of `metrics` from local day `from` to the moment `to`. */
export async function readHealthLog(_from: Date, _to: Date, _metrics: readonly HealthMetric[]): Promise<HealthLog> {
  return {};
}

/** Opens Health Connect, where the person manages or revokes the app's permissions. */
export function openHealthSettings(): void {}

/** Opens the Play Store page to install or update Health Connect (Android 13 and older). */
export function openHealthConnectInStore(): void {}

/**
 * Development check: asks for the read permissions (plus heart rate) and reports what Health Connect holds for the last
 * `days` days, which app wrote it, and the heart rate while asleep. Nothing is stored.
 */
export async function runHealthDiagnostics(_days: number): Promise<HealthDiagnostics> {
  throw new Error('Health Connect només existeix a Android.');
}
