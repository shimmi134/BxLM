/**
 * "Exporta les meves dades" (GDPR Art. 15 right of access and Art. 20 portability): every value the app saved on this
 * device, decrypted, in one JSON file (structured, commonly used and machine-readable), shared or downloaded by the
 * person. Simulated demo data is never saved, so it is never exported.
 */
import { dayKey } from '@/lib/dates';
import { EncryptedStorage } from '@/lib/encrypted-storage';
import { shareTextFile } from '@/lib/share-file';

/** Readable names for the storage names; anything not listed keeps its storage name, so nothing is ever left out. */
const NAMES: Record<string, string> = {
  'bxlm.checkins.v1': 'registre_diari',
  'bxlm.cost.v1': 'cost_ocult',
  'bxlm.weather.v1': 'temperatures',
  'bxlm.consent.v1': 'consentiment',
  'bxlm.demo.v1': 'mode_demostracio',
  'bxlm.health.v2': 'rellotge_resums_diaris',
  'bxlm.health-on.v1': 'rellotge_connectat',
  'bxlm.health-sync.v2': 'rellotge_darrera_sincronitzacio',
  'bxlm.health-age.v1': 'edat',
  'bxlm.reminder.v1': 'recordatori',
  'bxlm.reminder-asked.v1': 'recordatori_permis_demanat',
  'bxlm.voiceMode.v1': 'mode_veu',
};

export function buildExport(saved: Record<string, unknown>, now: Date = new Date()) {
  const dades: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(saved)) dades[NAMES[name] ?? name] = value;
  return {
    app: 'El meu dia amb EM',
    exportat: now.toISOString(),
    descripcio:
      'Totes les dades que l’app tenia desades en aquest mòbil, en format JSON (Reglament general de protecció de dades, articles 15 i 20).',
    dades,
  };
}

export async function exportMyData(): Promise<void> {
  const json = JSON.stringify(buildExport(await EncryptedStorage.exportAll()), null, 2);
  await shareTextFile(json, `el-meu-dia-amb-em-dades-${dayKey()}.json`, 'application/json', 'public.json');
}
