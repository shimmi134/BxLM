/**
 * "Dades del rellotge" on the Avui tab (Android only): connect Health Connect, see what was read today, and whether the
 * forecast already uses each measure instead of the check-in slider. Hidden on iOS and web (no Health Connect there).
 */
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { HEALTH_DIAGNOSTICS_ENABLED, HealthDiagnosticsSection } from '@/components/health-diagnostics';
import { Button, Card, IconTile, Label, Row, Section, Separator } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatTime } from '@/lib/dates';
import { formatSleepHours, formatSteps, stepsCoverHours, wearableDayCounts } from '@/lib/health/model-inputs';
import { HEALTH_METRICS, type HealthDay, type HealthMetric } from '@/lib/health/types';
import type { HealthState } from '@/lib/health/use-health';
import { MIN_DAYS_FOR_BASELINE } from '@/lib/risk-model';
import { useAppData } from '@/lib/store';

const WATCH_ICON: Icon = { ios: 'applewatch', android: 'watch', web: 'watch' };

/** Same icons and colours as the check-in question each measure replaces. */
const METRIC_LOOK: Record<HealthMetric, { title: string; icon: Icon; color: string }> = {
  sleep: { title: 'Son', icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: Colors.indigo },
  activity: {
    title: 'Passos',
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
    color: Colors.green,
  },
  stress: {
    title: 'Variabilitat cardíaca (VFC)',
    icon: { ios: 'waveform.path.ecg', android: 'monitor_heart', web: 'monitor_heart' },
    color: Colors.purple,
  },
};

function todayValue(
  metric: HealthMetric,
  day: HealthDay | undefined,
  todayKey: string,
): { value: string; when: string } {
  if (metric === 'sleep') {
    return { value: day?.sleepHours ? formatSleepHours(day.sleepHours) : 'Sense dades', when: 'Aquesta nit' };
  }
  if (metric === 'activity') {
    const partial = stepsCoverHours(day, todayKey) < 24;
    return { value: day?.steps ? formatSteps(day.steps) : 'Sense dades', when: partial ? 'Avui, fins ara' : 'Avui' };
  }
  return { value: day?.hrvRmssd ? `${Math.round(day.hrvRmssd)} ms` : 'Sense dades', when: 'Mitjana d’avui (RMSSD)' };
}

export function HealthCard() {
  const { health, today, demo } = useAppData();
  if (health.availability === 'unsupported') return null;

  const footer = health.enabled
    ? `Quan una mesura té dades de ${MIN_DAYS_FOR_BASELINE} dies o més en les últimes 4 setmanes, la previsió la fa servir en lloc de la barra del registre. Les dades es queden al mòbil.`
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
          subtitle="Cal per llegir el son, els passos i la VFC del teu rellotge o mòbil."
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
            Llegirem de Health Connect el son, els passos i la variabilitat cardíaca (VFC) per afinar la previsió, sense
            haver de fer res més.
          </Text>
          {health.error ? <Text style={styles.error}>{health.error}</Text> : null}
          <Button title="Connecta amb Health Connect" onPress={health.connect} />
        </View>
      );
  }
}

function Connected({ health, today, demo }: { health: HealthState; today: string; demo: boolean }) {
  const day = health.log[today];
  const counts = wearableDayCounts(health.log, today);
  return (
    <>
      {HEALTH_METRICS.map((metric, i) => {
        const look = METRIC_LOOK[metric];
        const allowed = health.granted.includes(metric);
        const { value, when } = todayValue(metric, day, today);
        const used = counts[metric] >= MIN_DAYS_FOR_BASELINE;
        const status = !allowed
          ? 'Sense permís: toca per donar-lo'
          : demo
            ? `${when} · en mode d’exemple la previsió no el fa servir`
            : used
              ? `${when} · la previsió ja el fa servir`
              : `${when} · ${counts[metric]} de ${MIN_DAYS_FOR_BASELINE} dies per començar a fer-lo servir`;
        return (
          <View key={metric}>
            {i > 0 ? <Separator inset={57} /> : null}
            <Row
              icon={look.icon}
              iconColor={allowed ? look.color : Colors.gray}
              title={look.title}
              subtitle={status}
              value={allowed ? value : undefined}
              onPress={allowed ? undefined : health.connect}
              chevron={!allowed}
            />
          </View>
        );
      })}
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
  error: { ...Type.footnote, color: Colors.red },
  errorConnected: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
});
