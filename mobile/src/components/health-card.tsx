/**
 * "Dades del rellotge" on the Avui tab (Android only): connect Health Connect and see what the watch measured today: our
 * sleep score and the day's hard exertion (which fill in the check-in) and HRV (which replaces the stress slider in the
 * forecast once there are enough days). The person's age, needed for heart-rate zones, is entered here. Hidden on iOS and
 * web (no Health Connect there).
 */
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { HEALTH_DIAGNOSTICS_ENABLED, HealthDiagnosticsSection } from '@/components/health-diagnostics';
import { Button, Card, IconTile, Label, Row, Section, Separator } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatTime } from '@/lib/dates';
import { dailyExertion, heartRateBlocker } from '@/lib/health/exertion';
import { formatSleepHours, formatSteps, hrvDayCount } from '@/lib/health/model-inputs';
import { sleepScore } from '@/lib/health/sleep-score';
import type { HealthState } from '@/lib/health/use-health';
import { MIN_DAYS_FOR_BASELINE } from '@/lib/risk-model';
import { useAppData } from '@/lib/store';

const WATCH_ICON: Icon = { ios: 'applewatch', android: 'watch', web: 'watch' };

/** Same icons and colours as the check-in question each measure answers. */
const LOOK = {
  sleep: { title: 'Son', icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: Colors.indigo },
  exertion: {
    title: 'Esforç dur (caminar no compta)',
    icon: { ios: 'figure.run', android: 'directions_run', web: 'directions_run' },
    color: Colors.green,
  },
  hrv: {
    title: 'Variabilitat cardíaca (VFC)',
    icon: { ios: 'waveform.path.ecg', android: 'monitor_heart', web: 'monitor_heart' },
    color: Colors.purple,
  },
} satisfies Record<string, { title: string; icon: Icon; color: string }>;

export function HealthCard() {
  const { health, today, demo } = useAppData();
  if (health.availability === 'unsupported') return null;

  const footer = health.enabled
    ? 'El son i l’esforç omplen les preguntes del registre, i sempre les pots canviar. Les dades es queden al mòbil.'
    : 'Les dades es llegeixen de Health Connect i es queden al mòbil. Ho pots desconnectar quan vulguis.';

  return (
    <>
      <Section title="Dades del rellotge" footer={footer}>
        <Card>
          {health.enabled ? <Connected health={health} today={today} demo={demo} /> : <NotConnected health={health} />}
        </Card>
      </Section>
      {HEALTH_DIAGNOSTICS_ENABLED && health.availability === 'available' ? <HealthDiagnosticsSection /> : null}
    </>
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
            Llegirem de Health Connect el son, el pols, els entrenaments i la variabilitat cardíaca (VFC): el rellotge
            t’omplirà les preguntes de son i activitat del registre.
          </Text>
          {health.error ? <Text style={styles.error}>{health.error}</Text> : null}
          <Button title="Connecta amb Health Connect" onPress={health.connect} />
        </View>
      );
  }
}

function Connected({ health, today, demo }: { health: HealthState; today: string; demo: boolean }) {
  const day = health.log[today];
  const can = (record: (typeof health.granted)[number]) => health.granted.includes(record);

  // Sleep: our score of last night (fills in "Com has dormit aquesta nit?").
  const sleepAllowed = can('SleepSession');
  const sleepValue = day?.sleep ? `${sleepScore(day.sleep, health.age)}/100` : undefined;
  const sleepStatus = day?.sleep
    ? `Aquesta nit: ${formatSleepHours(day.sleep.hours)}${day.sleep.staged ? '' : ' (només durada)'} · omple el registre`
    : 'Encara no hi ha dades d’aquesta nit';

  // Hard exertion: vigorous + 3 × very hard minutes (fills in "Quanta activitat física intensa has fet avui?").
  const exertionAllowed = can('HeartRate') || can('ExerciseSession');
  const exertion = dailyExertion(health.log, today, health.age);
  const partial = !!day?.asOf;
  const steps = day?.steps ? ` · ${formatSteps(day.steps)} passos` : '';
  const blocker = can('HeartRate') ? heartRateBlocker(health.log, today, health.age) : null;
  const exertionStatus = exertion
    ? exertion.source === 'heart-rate'
      ? `Avui${partial ? ' fins ara' : ''}: ${exertion.vigorousMin} min intensos + ${exertion.veryHardMin} molt intensos${steps} · omple el registre`
      : `Avui: entrenaments intensos registrats${steps} · omple el registre`
    : blocker === 'no-age'
      ? 'Escriu la teva edat (a sota) per mesurar-lo amb el pols'
      : blocker === 'no-rest'
        ? `Cal el pols de 3 nits per saber el teu pols en repòs${steps}`
        : `Encara no hi ha prou pols ni entrenaments d’avui${steps}`;

  // HRV: replaces the stress slider in the forecast with enough days.
  const hrvAllowed = can('HeartRateVariabilityRmssd');
  const hrvDays = hrvDayCount(health.log, today);
  const hrvStatus = demo
    ? 'En mode d’exemple la previsió no la fa servir'
    : hrvDays >= MIN_DAYS_FOR_BASELINE
      ? 'Mitjana d’avui · la previsió ja la fa servir per a l’estrès'
      : `${hrvDays} de ${MIN_DAYS_FOR_BASELINE} dies per fer-la servir per a l’estrès (si el rellotge la comparteix)`;

  const rows = [
    { key: 'sleep', look: LOOK.sleep, allowed: sleepAllowed, value: sleepValue, status: sleepStatus },
    {
      key: 'exertion',
      look: LOOK.exertion,
      allowed: exertionAllowed,
      value: exertion ? `${exertion.load} min` : undefined,
      status: exertionStatus,
    },
    {
      key: 'hrv',
      look: LOOK.hrv,
      allowed: hrvAllowed,
      value: day?.hrvRmssd ? `${Math.round(day.hrvRmssd)} ms` : undefined,
      status: hrvStatus,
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

const styles = StyleSheet.create({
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
  ageInput: { ...Type.body, color: Colors.blue, width: 56, textAlign: 'right', paddingVertical: 4 },
  error: { ...Type.footnote, color: Colors.red },
  errorConnected: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
});
