/**
 * "Configuració": opened from the gear at the top right of every tab, on top of the tabs (root stack), so the phone's back
 * button or gesture, or "Enrere", goes back. It holds the daily check-in reminder (notifications), "Mode veu" and privacy
 * (what the person shares).
 */
import { router } from 'expo-router';
import { useState } from 'react';

import { ConsentSheet } from '@/components/consent-sheet';
import { useDialog } from '@/components/dialog';
import { PrivacyPolicySheet } from '@/components/privacy-policy';
import { ReminderCard } from '@/components/reminder-card';
import { BackButton, Card, Row, Screen, Section, Separator } from '@/components/ui';
import { VoiceModeSetting } from '@/components/voice-mode-setting';
import { Colors } from '@/constants/theme';
import { exportMyData } from '@/lib/my-data';
import { REMINDERS_SUPPORTED } from '@/lib/reminders';
import { useAppData } from '@/lib/store';
import { useVoiceMode } from '@/lib/voice/voice-mode';

const ERASE_TITLE = 'Vols esborrar totes les teves dades?';
const ERASE_TEXT =
  'S’esborraran d’aquest mòbil els registres diaris, les despeses, les temperatures desades, les dades del rellotge i la ' +
  'configuració. No es pot desfer.';

export default function SettingsScreen() {
  const { consent, saveConsent, eraseAllData } = useAppData();
  const { setWakeEnabled } = useVoiceMode();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const dialog = useDialog();
  const showError = (message: string) =>
    dialog.show({ title: 'No s’ha pogut fer', message, actions: [{ label: 'D’acord', style: 'cancel' }] });

  // Right to erasure (Art. 17); also how the whole consent is withdrawn (Art. 7.3): every saved datum and the key go.
  const erase = () => {
    setWakeEnabled(false); // stop listening for "Mode veu" before its setting is deleted
    eraseAllData()
      .then(() => {
        if (router.canGoBack()) router.back();
      })
      .catch((e) => {
        console.warn('Could not erase', e);
        showError('No s’han pogut esborrar totes les dades. Torna-ho a provar.');
      });
  };

  const exportData = () => {
    if (exporting) return;
    setExporting(true);
    exportMyData()
      .catch((e) => {
        console.warn('Could not export', e);
        showError('No s’han pogut exportar les dades. Torna-ho a provar.');
      })
      .finally(() => setExporting(false));
  };
  return (
    <Screen title="Configuració" leading={<BackButton />} trailing={null}>
      {REMINDERS_SUPPORTED ? (
        <ReminderCard />
      ) : (
        <Section title="Notificacions">
          <Card>
            <Row
              icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
              iconColor={Colors.orange}
              title="Recordatori diari"
              subtitle="Només funciona a l’app del mòbil (iPhone o Android)."
            />
          </Card>
        </Section>
      )}
      <VoiceModeSetting />
      <Section title="Privacitat">
        <Card>
          <Row
            icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
            iconColor={Colors.indigo}
            title="Les teves dades i què comparteixes"
            chevron
            onPress={() => setPrivacyOpen(true)}
          />
          <Separator inset={57} />
          <Row
            icon={{ ios: 'doc.text.fill', android: 'policy', web: 'policy' }}
            iconColor={Colors.indigo}
            title="Política de privacitat"
            chevron
            onPress={() => setPolicyOpen(true)}
          />
          <Separator inset={57} />
          <Row
            icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'download' }}
            iconColor={Colors.indigo}
            title={exporting ? 'Exportant…' : 'Exporta les meves dades'}
            subtitle="Totes les dades en un fitxer (JSON)."
            chevron
            onPress={exportData}
          />
          <Separator inset={57} />
          <Row
            icon={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
            iconColor={Colors.red}
            title="Esborra totes les meves dades"
            destructive
            onPress={() =>
              dialog.show({
                title: ERASE_TITLE,
                message: ERASE_TEXT,
                actions: [
                  { label: 'Cancel·la', style: 'cancel' },
                  { label: 'Esborra-ho tot', style: 'destructive', onPress: erase },
                ],
              })
            }
          />
        </Card>
      </Section>
      {privacyOpen ? (
        <ConsentSheet
          visible
          initial={consent}
          onClose={() => setPrivacyOpen(false)}
          onSave={(next) => {
            saveConsent(next);
            setPrivacyOpen(false);
          }}
        />
      ) : null}
      <PrivacyPolicySheet visible={policyOpen} onClose={() => setPolicyOpen(false)} />
      {dialog.element}
    </Screen>
  );
}
