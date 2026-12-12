/**
 * "Configuració": opened from the gear at the top left of every tab, on top of the tabs (root stack), so the phone's back
 * button or gesture, or "Enrere", goes back. For now it holds the daily check-in reminder (notifications).
 */
import { Text } from 'react-native';

import { ReminderCard } from '@/components/reminder-card';
import { BackButton, Screen, Section } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { REMINDERS_SUPPORTED } from '@/lib/reminders';

export default function SettingsScreen() {
  return (
    <Screen title="Configuració" leading={<BackButton />}>
      {REMINDERS_SUPPORTED ? (
        <ReminderCard />
      ) : (
        <Section title="Notificacions">
          <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>
            El recordatori diari només funciona a l’app del mòbil (iPhone o Android).
          </Text>
        </Section>
      )}
    </Screen>
  );
}
