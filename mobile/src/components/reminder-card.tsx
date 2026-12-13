/** "Notificacions" in Configuració: turn the daily check-in reminder on or off and choose its time (20:00 by default). */
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { Card, Row, Section, Separator, Toggle } from '@/components/ui';
import { Colors, Type } from '@/constants/theme';
import { formatReminderTime, type ReminderSettings } from '@/lib/reminder-times';
import { REMINDERS_SUPPORTED } from '@/lib/reminders';
import { useAppData } from '@/lib/store';

export function ReminderCard() {
  const { reminder } = useAppData();
  if (!REMINDERS_SUPPORTED) return null;
  const { settings, permission, exact, allowExact, update, openSettings } = reminder;
  const blocked = settings.enabled && permission === 'denied';
  const inexact = settings.enabled && permission === 'granted' && !exact;

  return (
    <Section
      title="Notificacions"
      info={
        settings.enabled
          ? `Cada dia a les ${formatReminderTime(settings)}, si encara no has fet el registre. La notificació es genera al mòbil.`
          : 'Sense recordatori. El pots tornar a activar quan vulguis.'
      }>
      <Card>
        <Row
          icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          iconColor={Colors.orange}
          title="Recordatori diari"
          subtitle="Si encara no has fet el registre."
          right={<Toggle value={settings.enabled} onChange={(enabled) => update({ enabled })} label="Recordatori diari" />}
        />
        {settings.enabled ? (
          <>
            <Separator inset={57} />
            <Row
              icon={{ ios: 'clock.fill', android: 'schedule', web: 'schedule' }}
              iconColor={Colors.orange}
              title="Hora"
              right={<TimeField value={settings} onChange={(hour, minute) => update({ hour, minute })} />}
            />
          </>
        ) : null}
        {inexact ? (
          <>
            <Separator inset={57} />
            <Row
              icon={{ ios: 'alarm.fill', android: 'alarm', web: 'alarm' }}
              iconColor={Colors.orange}
              title="Fes que soni a l’hora exacta"
              subtitle="Android pot endarrerir el recordatori uns minuts. Toca per permetre alarmes i recordatoris a l’app."
              onPress={allowExact}
              chevron
            />
          </>
        ) : null}
        {blocked ? (
          <>
            <Separator inset={57} />
            <Row
              icon={{ ios: 'bell.slash.fill', android: 'notifications_off', web: 'notifications_off' }}
              iconColor={Colors.red}
              title="Les notificacions estan desactivades"
              subtitle="Activa-les a la configuració del mòbil perquè el recordatori pugui sonar."
              onPress={openSettings}
              chevron
              destructive
            />
          </>
        ) : null}
      </Card>
    </Section>
  );
}

/** Native time picker: iOS compact pill, Android system clock dialog (as `DateField` does for dates). */
function TimeField({
  value,
  onChange,
}: {
  value: Pick<ReminderSettings, 'hour' | 'minute'>;
  onChange: (hour: number, minute: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const date = new Date(2000, 0, 1, value.hour, value.minute);

  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        value={date}
        mode="time"
        display="compact"
        locale="ca-ES"
        accentColor={Colors.blue}
        onValueChange={(_, d) => onChange(d.getHours(), d.getMinutes())}
      />
    );
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.pill}
        accessibilityRole="button"
        accessibilityLabel="Canvia l’hora">
        <Text style={[Type.body, { color: Colors.blue }]}>{formatReminderTime(value)}</Text>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={date}
          mode="time"
          is24Hour
          onValueChange={(_, d) => {
            setOpen(false);
            onChange(d.getHours(), d.getMinutes());
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  pill: { backgroundColor: Colors.fill, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
});
