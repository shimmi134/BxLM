/**
 * "Configuració": opened from the gear at the top right of every tab, on top of the tabs (root stack), so the phone's back
 * button or gesture, or "Enrere", goes back. For now it holds the daily check-in reminder (notifications).
 */
import { ReminderCard } from '@/components/reminder-card';
import { BackButton, Card, Row, Screen, Section } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { REMINDERS_SUPPORTED } from '@/lib/reminders';

export default function SettingsScreen() {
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
    </Screen>
  );
}
