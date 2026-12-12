/** Native date picker: iOS compact pill (opens the system calendar), Android system dialog. */
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { Colors, Ink, Type } from '@/constants/theme';
import { dayKey, formatShortDate, parseDayKey } from '@/lib/dates';

export type DateFieldProps = {
  value: string;
  onChange: (value: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
};

export function DateField({ value, onChange, minimumDate, maximumDate }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const date = parseDayKey(value);

  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        value={date}
        mode="date"
        display="compact"
        locale="ca-ES"
        accentColor={Colors.blue}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onValueChange={(_, d) => onChange(dayKey(d))}
      />
    );
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={styles.pill} accessibilityRole="button">
        <Text style={[Type.body, { color: Ink.blue }]}>{formatShortDate(date)}</Text>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={date}
          mode="date"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_, d) => {
            setOpen(false);
            onChange(dayKey(d));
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
