/**
 * "Dades del rellotge" on the Avui tab (Android only): connect Health Connect and see what the watch measured today: our
 * sleep score and the day's hard exertion, which fill in the check-in. The person's age, needed for heart-rate zones, is
 * entered here. Hidden on iOS and web (no Health Connect there).
 */
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, IconTile, Label, Row, Section, Separator } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { DateField } from '@/components/date-field';
import { formatShortDate, formatTime, parseDayKey } from '@/lib/dates';
import { dailyExertion, heartRateBlocker } from '@/lib/health/exertion';
import { formatSleepHours, formatSteps } from '@/lib/health/model-inputs';
import { sleepScore } from '@/lib/health/sleep-score';
import type { HealthState } from '@/lib/health/use-health';
import { useAppData } from '@/lib/store';

/**
 * Demo branch: show the developer row that picks the day the watch data is read for (to test scenarios). Turn it off
 * before showing the app to people outside the team.
 */
const SHOW_DEV_TOOLS = true;

const WATCH_ICON: Icon = { ios: 'applewatch', android: 'watch', web: 'watch' };

/** Same icons and colours as the check-in question each measure answers. */
const LOOK = {
  sleep: { title: 'Son', icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: Colors.indigo },
  exertion: {
    title: 'Esforç dur',
    icon: { ios: 'figure.run', android: 'directions_run', web: 'directions_run' },
    color: Colors.green,
  },
} satisfies Record<string, { title: string; icon: Icon; color: string }>;

export function HealthCard() {
  const { health } = useAppData();
  if (health.availability === 'unsupported') return null;

  const footer = health.enabled
    ? 'El son i l’esforç omplen les preguntes del registre, i sempre les pots canviar. Les dades es queden al mòbil.'
    : 'Les dades es llegeixen de Health Connect i es queden al mòbil. Ho pots desconnectar quan vulguis.';

  return (
    <Section title="Dades del rellotge" footer={footer}>
      <Card>{health.enabled ? <Connected health={health} /> : <NotConnected health={health} />}</Card>
    </Section>
  );
}

function NotConnected({ health }: { health: HealthState }) {
  switch (health.availability) {
    case 'checking':
      return (
        <Row
          icon={WATCH_ICON}
          iconColor={Colors.gray}
          title="Health Connect"
          subtitle="Comprovant…"
          right={<ActivityIndicator />}
        />
      );
    case 'not-linked':
      return (
        <Row
          icon={WATCH_ICON}
          iconColor={Colors.gray}
          title="Health Connect no és en aquesta versió de l’app"
          subtitle="Cal una build de desenvolupament (npx expo run:android). A Expo Go no funciona."
        />
      );
    case 'not-installed':
    case 'update-required':
      return (
        <Row
          icon={WATCH_ICON}
          iconColor={Colors.blue}
          title={health.availability === 'not-installed' ? 'Instal·la Health Connect' : 'Actualitza Health Connect'}
          subtitle="Cal per llegir el son, el pols i els entrenaments del teu rellotge."
          onPress={health.openStore}
          chevron
        />
      );
    default:
      return (
        <View style={styles.connect}>
          <View style={styles.connectHeader}>
            <IconTile icon={WATCH_ICON} color={Colors.blue} />
            <Text style={[Type.headline, { flex: 1 }]}>Connecta el rellotge</Text>
          </View>
          <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>
            Llegirem de Health Connect el son, el pols, els entrenaments i els passos: el rellotge t’omplirà les
            preguntes de son i activitat del registre.
          </Text>
          {health.error ? <Text style={styles.error}>{health.error}</Text> : null}
          <Button title="Connecta amb Health Connect" onPress={health.connect} />
        </View>
      );
  }
}

function Connected({ health }: { health: HealthState }) {
  // Today, or the developer's test day (demo branch).
  const today = health.dataDay;
  const testDate = health.watchDay ? formatShortDate(parseDayKey(health.watchDay)) : null;
  const night = testDate ? `La nit del ${testDate}` : 'Aquesta nit';
  const dayLabel = testDate ? `El ${testDate}` : 'Avui';
  const day = health.log[today];
  const can = (record: (typeof health.granted)[number]) => health.granted.includes(record);

  // Sleep: our score of last night (fills in "Com has dormit aquesta nit?").
  const sleepAllowed = can('SleepSession');
  const sleepValue = day?.sleep ? `${sleepScore(day.sleep, health.age)}/100` : undefined;
  const sleepStatus = day?.sleep
    ? `${night}: ${formatSleepHours(day.sleep.hours)}${day.sleep.staged ? '' : ' (només durada)'} · omple el registre`
    : testDate
      ? `No hi ha dades de son de la nit del ${testDate}`
      : 'Encara no hi ha dades d’aquesta nit';

  // Hard exertion: vigorous + 3 × very hard minutes (fills in "Quanta activitat física intensa has fet avui?").
  const exertionAllowed = can('HeartRate') || can('ExerciseSession');
  const exertion = dailyExertion(health.log, today, health.age);
  const partial = !!day?.asOf;
  const steps = day?.steps ? ` · ${formatSteps(day.steps)} passos` : '';
  const blocker = can('HeartRate') ? heartRateBlocker(health.log, today, health.age) : null;
  const exertionStatus = exertion
    ? exertion.source === 'heart-rate'
      ? `${dayLabel}${partial ? ' fins ara' : ''}: ${exertion.vigorousMin} min intensos + ${exertion.veryHardMin} molt intensos${steps} · omple el registre`
      : `${dayLabel}: entrenaments intensos registrats${steps} · omple el registre`
    : blocker === 'no-age'
      ? 'Escriu la teva edat (a sota) per mesurar-lo amb el pols'
      : blocker === 'no-rest'
        ? `Cal el pols de 3 nits per saber el teu pols en repòs${steps}`
        : testDate
          ? `No hi ha prou pols ni entrenaments del ${testDate}${steps}`
          : `Encara no hi ha prou pols ni entrenaments d’avui${steps}`;

  const rows = [
    { key: 'sleep', look: LOOK.sleep, allowed: sleepAllowed, value: sleepValue, status: sleepStatus },
    {
      key: 'exertion',
      look: LOOK.exertion,
      allowed: exertionAllowed,
      value: exertion ? `${exertion.load} min` : undefined,
      status: exertionStatus,
    },
  ];

  return (
    <>
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 ? <Separator inset={57} /> : null}
          <Row
            icon={r.look.icon}
            iconColor={r.allowed ? r.look.color : Colors.gray}
            title={r.look.title}
            subtitle={r.allowed ? r.status : 'Sense permís: toca per donar-lo'}
            value={r.allowed ? r.value : undefined}
            onPress={r.allowed ? undefined : health.connect}
            chevron={!r.allowed}
          />
        </View>
      ))}
      <Separator inset={57} />
      <Row
        icon={{ ios: 'person.fill', android: 'person', web: 'person' }}
        iconColor={Colors.gray}
        title="Edat"
        subtitle="Per a les zones de pols i les hores de son recomanades"
        right={
          <TextInput
            defaultValue={health.age === null ? '' : String(health.age)}
            onEndEditing={(e) => health.setAge(e.nativeEvent.text.trim() ? Number(e.nativeEvent.text) : null)}
            keyboardType="number-pad"
            maxLength={3}
            placeholder="—"
            accessibilityLabel="Edat"
            style={styles.ageInput}
          />
        }
      />
      {SHOW_DEV_TOOLS ? <DevWatchDay health={health} /> : null}
      <Separator />
      <View style={styles.footerRow}>
        {health.syncing ? <ActivityIndicator size="small" /> : null}
        <Label style={{ flex: 1 }}>
          {health.syncing
            ? 'Llegint Health Connect…'
            : health.lastSync
              ? `Actualitzat a les ${formatTime(new Date(health.lastSync))}`
              : 'Encara no s’ha llegit'}
        </Label>
        <Button
          title="Actualitza"
          variant="plain"
          onPress={health.sync}
          disabled={health.syncing}
          style={styles.smallButton}
        />
      </View>
      {health.error ? <Text style={[styles.error, styles.errorConnected]}>{health.error}</Text> : null}
      <Separator />
      <Row title="Permisos a Health Connect" onPress={health.openSettings} chevron />
      <Separator />
      <Row title="Desconnecta i esborra aquestes dades de l’app" onPress={health.disconnect} destructive />
    </>
  );
}

/** Demo branch, developers only: which day's watch data fills in the check-in (to test scenarios with past days). */
function DevWatchDay({ health }: { health: HealthState }) {
  const { today } = useAppData();
  return (
    <>
      <Separator inset={57} />
      <Row
        icon={{ ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }}
        iconColor={health.watchDay ? Colors.orange : Colors.gray}
        title="Dia de les dades (proves)"
        subtitle={
          health.watchDay
            ? 'Desenvolupament: el registre d’avui s’omple amb aquest dia'
            : 'Desenvolupament: tria un dia passat per provar escenaris'
        }
        right={<DateField value={health.dataDay} onChange={health.setWatchDay} maximumDate={parseDayKey(today)} />}
      />
      {health.watchDay ? (
        <View style={styles.devReset}>
          <Button title="Torna a avui" variant="plain" onPress={() => health.setWatchDay(null)} style={styles.smallButton} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  devReset: { alignItems: 'flex-end', paddingRight: Spacing.sm },
  connect: { padding: Spacing.lg, gap: Spacing.md },
  connectHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  smallButton: { paddingHorizontal: Spacing.sm },
  // Same pill as the reminder's "Hora" field (reminder-card.tsx).
  ageInput: {
    ...Type.body,
    color: Colors.blue,
    backgroundColor: Colors.fill,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minWidth: 56,
    textAlign: 'center',
  },
  error: { ...Type.footnote, color: Colors.red },
  errorConnected: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
});
