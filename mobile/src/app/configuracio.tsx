/**
 * "Configuració": opened from the gear at the top right of every tab, on top of the tabs (root stack), so the phone's back
 * button or gesture, or "Enrere", goes back. It holds the daily check-in reminder (notifications), "Mode veu" and privacy
 * (what the person shares).
 */
import { useState } from 'react';

import { ConsentSheet } from '@/components/consent-sheet';
import { ReminderCard } from '@/components/reminder-card';
import { BackButton, Card, Row, Screen, Section } from '@/components/ui';
import { VoiceModeSetting } from '@/components/voice-mode-setting';
import { Colors } from '@/constants/theme';
import { REMINDERS_SUPPORTED } from '@/lib/reminders';
import { useAppData } from '@/lib/store';

export default function SettingsScreen() {
  const { consent, saveConsent } = useAppData();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  return (
    <Screen title="Configuració" leading={<BackButton />} trailing={null}>
      {REMINDERS_SUPPORTED ? (
        <ReminderCard />
      ) : (
        <Section title="Notificacions">
          <Card>
            <Row
              icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
              iconColor={Colors.gray}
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
    </Screen>
  );
}
