/**
 * Test builds only (Android): "what reaches Health Connect on this phone". Reads the last 7 days of sleep, steps,
 * HRV and heart rate, says which app wrote each one, and the mean heart rate while asleep, so the team can check a
 * watch before relying on it. Nothing is stored; the full result can be shared as text (and is printed to Metro).
 *
 * Shown in development builds and in the EAS `preview` APK (eas.json sets EXPO_PUBLIC_HEALTH_DIAGNOSTICS=1).
 */
import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, View } from 'react-native';

import { Card, Label, Row, Section, Separator } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatShortDate, formatTime, parseDayKey, weekdayInitial } from '@/lib/dates';
import { runHealthDiagnostics } from '@/lib/health/health-connect';
import { formatSleepHours } from '@/lib/health/model-inputs';
import type { HealthDiagnostics, HealthTypeCheck } from '@/lib/health/types';

const DAYS = 7;

/** Development builds, or a test build made with EXPO_PUBLIC_HEALTH_DIAGNOSTICS=1 (EAS `preview` profile). */
export const HEALTH_DIAGNOSTICS_ENABLED = __DEV__ || process.env.EXPO_PUBLIC_HEALTH_DIAGNOSTICS === '1';

/** Apps whose package name we are sure of; any other is shown as its package name. */
const KNOWN_APPS: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.fitbit.FitbitMobile': 'Fitbit / Google Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.ouraring.oura': 'Oura',
};

const LOOK: Record<HealthTypeCheck['type'], { title: string; icon: Icon; color: string }> = {
  SleepSession: { title: 'Son', icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' }, color: Colors.indigo },
  Steps: {
    title: 'Passos',
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
    color: Colors.green,
  },
  HeartRateVariabilityRmssd: {
    title: 'VFC (variabilitat cardíaca)',
    icon: { ios: 'waveform.path.ecg', android: 'monitor_heart', web: 'monitor_heart' },
    color: Colors.purple,
  },
  HeartRate: { title: 'Pols', icon: { ios: 'heart.fill', android: 'favorite', web: 'favorite' }, color: Colors.red },
};

type State =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; result: HealthDiagnostics }
  | { status: 'error'; error: string };

const appName = (pkg: string) => KNOWN_APPS[pkg] ?? pkg;

function describe(check: HealthTypeCheck): string {
  if (!check.granted) return 'Sense permís: no es pot comprovar';
  if (check.error) return `Error: ${check.error}`;
  if (!check.records) return `No arriba res en ${DAYS} dies`;
  const latest = check.latest ? new Date(check.latest) : null;
  return [
    `${check.records} registres en ${check.days} de ${DAYS} dies`,
    `de: ${check.origins.map(appName).join(', ') || 'app desconeguda'}`,
    latest ? `últim: ${formatShortDate(latest, false)} ${formatTime(latest)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One-line answer to "does this work with my watch?". */
function verdicts(result: HealthDiagnostics): string[] {
  const by = (type: HealthTypeCheck['type']) => result.types.find((t) => t.type === type)!;
  const out: string[] = [];
  const hrv = by('HeartRateVariabilityRmssd');
  if (hrv.granted && !hrv.error) {
    out.push(
      hrv.records
        ? '✓ Arriba la VFC: l’estrès pot venir del rellotge.'
        : '✗ No arriba cap VFC: amb aquest rellotge, l’estrès vindrà de la barra del registre.',
    );
  }
  const withHr = result.nights.filter((n) => n.bpm !== null).length;
  if (by('HeartRate').granted && result.nights.length) {
    out.push(
      withHr >= 3
        ? `✓ Hi ha pols durant el son en ${withHr} de ${result.nights.length} nits: la proposta del pols nocturn funcionaria.`
        : withHr > 0
          ? `~ Pols durant el son només en ${withHr} de ${result.nights.length} nits: massa poc per fiar-s’hi encara.`
          : '✗ No arriba pols durant el son: la proposta del pols nocturn no serviria amb aquest rellotge.',
    );
  } else if (!result.nights.length) {
    out.push('✗ No arriba cap nit de son, així que tampoc es pot calcular el pols nocturn.');
  }
  return out;
}

export function HealthDiagnosticsSection() {
  const [state, setState] = useState<State>({ status: 'idle' });
  const running = state.status === 'running';

  const run = () => {
    if (running) return;
    setState({ status: 'running' });
    runHealthDiagnostics(DAYS)
      .then((result) => {
        console.log('[Health Connect] diagnòstic', JSON.stringify(result, null, 2));
        setState({ status: 'done', result });
      })
      .catch((e: unknown) => setState({ status: 'error', error: e instanceof Error ? e.message : String(e) }));
  };

  return (
    <Section
      title="Diagnòstic de Health Connect"
      footer={`Només a les builds de prova. Llegeix els últims ${DAYS} dies i no desa res.`}>
      <Card>
        <Row
          icon={{ ios: 'stethoscope', android: 'stethoscope', web: 'stethoscope' }}
          iconColor={Colors.teal}
          title="Comprova què arriba del rellotge"
          subtitle="Son, passos, VFC i pols durant el son"
          onPress={run}
          right={running ? <ActivityIndicator /> : undefined}
          chevron={!running}
        />
        {state.status === 'error' ? <Text style={styles.error}>{state.error}</Text> : null}
        {state.status === 'done' ? <Results result={state.result} /> : null}
      </Card>
    </Section>
  );
}

function Results({ result }: { result: HealthDiagnostics }) {
  const share = () => {
    Share.share({ message: JSON.stringify(result, null, 2) }).catch(() => {});
  };
  return (
    <>
      <View style={styles.verdicts}>
        {verdicts(result).map((v) => (
          <Text key={v} style={Type.subheadline}>
            {v}
          </Text>
        ))}
      </View>
      {result.types.map((check) => (
        <View key={check.type}>
          <Separator inset={57} />
          <Row
            icon={LOOK[check.type].icon}
            iconColor={check.records ? LOOK[check.type].color : Colors.gray}
            title={LOOK[check.type].title}
            subtitle={describe(check)}
          />
        </View>
      ))}
      <Separator />
      <View style={styles.nights}>
        <Label>Nits (dia en què et lleves): hores dormides i pols mitjà dormint</Label>
        {result.nights.length ? (
          result.nights.map((n) => {
            const date = parseDayKey(n.day);
            return (
              <Text key={n.day} style={Type.footnote}>
                {weekdayInitial(date)} {formatShortDate(date, false)}: {formatSleepHours(n.sleepHours)} ·{' '}
                {n.bpm === null ? 'sense pols' : `${Math.round(n.bpm)} bpm (${n.samples} mostres)`}
              </Text>
            );
          })
        ) : (
          <Text style={Type.footnote}>Cap nit</Text>
        )}
      </View>
      <Separator />
      <Row
        icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
        iconColor={Colors.blue}
        title="Comparteix el resultat (text)"
        subtitle="Per enviar-lo a l’equip o enganxar-lo a un xat"
        onPress={share}
        chevron
      />
    </>
  );
}

const styles = StyleSheet.create({
  verdicts: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: Spacing.xs },
  nights: { padding: Spacing.lg, gap: 2 },
  error: { ...Type.footnote, color: Colors.red, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
});
