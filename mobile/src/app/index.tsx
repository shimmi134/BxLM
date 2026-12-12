/**
 * Screen 1 · "Avui": the daily check-in (R1). Four 0–10 questions, one submission per day. On Android, the
 * "Dades del rellotge" card connects Health Connect: the watch then suggests the sleep answer (our sleep score) and the
 * activity answer (exertion from heart rate or workouts); the person can change them. The daily reminder is set here too.
 */
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { HealthCard } from '@/components/health-card';
import { ReminderCard } from '@/components/reminder-card';
import { ScaleQuestion, SegmentedBar } from '@/components/scale-question';
import { SafetyCard } from '@/components/safety-card';
import { Button, Card, IconTile, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatTime, timeUntilTomorrow } from '@/lib/dates';
import { formatSleepHours } from '@/lib/health/model-inputs';
import { watchSuggestion, type WatchSuggestion } from '@/lib/health/watch-form';
import { useAppData, type CheckIn } from '@/lib/store';

type Field = 'fatigue' | 'stress' | 'sleep' | 'activity';

const QUESTIONS: {
  field: Field;
  title: string;
  question: string;
  low: string;
  high: string;
  color: string;
  icon: Icon;
}[] = [
  {
    field: 'fatigue',
    title: 'Fatiga',
    question: 'Com de cansat/da et sents avui?',
    low: 'Gens',
    high: 'Esgotat/da',
    color: Colors.orange,
    icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' },
  },
  {
    field: 'stress',
    title: 'Estrès',
    question: "Quin nivell d'estrès has tingut avui?",
    low: 'Gens',
    high: 'Molt alt',
    color: Colors.purple,
    icon: { ios: 'brain.head.profile', android: 'psychology', web: 'psychology' },
  },
  {
    field: 'sleep',
    title: 'Qualitat del son',
    question: 'Com has dormit aquesta nit?',
    low: 'Molt malament',
    high: 'Molt bé',
    color: Colors.indigo,
    icon: { ios: 'bed.double.fill', android: 'bed', web: 'bed' },
  },
  {
    field: 'activity',
    title: 'Activitat física intensa',
    question: 'Quanta activitat física intensa has fet avui?',
    low: 'Cap',
    high: 'Massa',
    color: Colors.green,
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
  },
];

export default function TodayScreen() {
  const { ready, today, todayCheckIn } = useAppData();

  if (!ready) {
    return (
      <Screen title="Avui">
        <ActivityIndicator style={{ marginTop: Spacing.xxl }} />
      </Screen>
    );
  }

  return (
    <Screen title="Avui">
      {todayCheckIn ? <DoneView checkIn={todayCheckIn} /> : <CheckInForm key={today} />}
      <ReminderCard />
      <HealthCard />
      <SafetyCard />
    </Screen>
  );
}

/** The watch's line under a question it answered ("Del rellotge: …"). */
function watchHint(field: Field, suggestion: WatchSuggestion): string | undefined {
  if (field === 'sleep' && suggestion.sleep) {
    const s = suggestion.sleep;
    return `Del rellotge: ${formatSleepHours(s.hours)}, son ${s.score}/100${s.staged ? '' : ' (només durada)'}. Ho pots canviar.`;
  }
  if (field === 'activity' && suggestion.activity) {
    const a = suggestion.activity;
    const detail =
      a.source === 'workouts'
        ? 'entrenaments intensos registrats'
        : `${a.vigorousMin} min intensos + ${a.veryHardMin} molt intensos`;
    const what = a.load ? `${a.load} min d’esforç dur${a.partial ? ' fins ara' : ''} (${detail})` : `cap esforç dur${a.partial ? ' fins ara' : ''}`;
    return `Del rellotge: ${what}. Caminar no compta. Ho pots canviar.`;
  }
  return undefined;
}

function CheckInForm() {
  const { submitCheckIn, health, today } = useAppData();
  // What the watch suggests for sleep and activity (only with Health Connect on). It fills in those questions until the
  // person moves the slider; the person's answer is what is saved.
  const suggestion = useMemo<WatchSuggestion>(
    () => (health.enabled ? watchSuggestion(health.log, today, health.age) : {}),
    [health.enabled, health.log, today, health.age],
  );
  const [touched, setTouched] = useState<Record<Field, number | null>>({
    fatigue: null,
    stress: null,
    sleep: null,
    activity: null,
  });
  const suggested = (field: Field) =>
    field === 'sleep' ? suggestion.sleep?.value : field === 'activity' ? suggestion.activity?.value : undefined;
  const values = Object.fromEntries(
    QUESTIONS.map((q) => [q.field, touched[q.field] ?? suggested(q.field) ?? null]),
  ) as Record<Field, number | null>;
  const [sending, setSending] = useState(false);
  const missing = Object.values(values).filter((v) => v === null).length;

  const submit = async () => {
    if (missing > 0 || sending) return;
    setSending(true);
    const accepted = (['sleep', 'activity'] as const).filter((f) => suggested(f) !== undefined && values[f] === suggested(f));
    const ok = await submitCheckIn({
      fatigue: values.fatigue!,
      stress: values.stress!,
      sleep: values.sleep!,
      activity: values.activity!,
      ...(suggestion.sleep || suggestion.activity ? { watch: { ...suggestion, accepted } } : {}),
    });
    if (ok && Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setSending(false);
  };

  return (
    <>
      <Section
        title="Com et trobes avui?"
        footer={
          suggestion.sleep || suggestion.activity
            ? 'El rellotge ha omplert el que ha pogut mesurar: revisa-ho i mou les barres que calgui. Només pots enviar un registre al dia.'
            : 'Mou cada barra de 0 a 10. Només pots enviar un registre al dia.'
        }>
        <Card>
          {QUESTIONS.map((q, i) => (
            <View key={q.field}>
              {i > 0 ? <Separator /> : null}
              <ScaleQuestion
                icon={q.icon}
                color={q.color}
                title={q.title}
                question={q.question}
                lowLabel={q.low}
                highLabel={q.high}
                value={values[q.field]}
                onChange={(v) => setTouched((prev) => ({ ...prev, [q.field]: v }))}
                hint={watchHint(q.field, suggestion)}
              />
            </View>
          ))}
        </Card>
      </Section>

      <View style={styles.submit}>
        <Button
          title={sending ? 'Enviant…' : "Envia el registre d'avui"}
          onPress={submit}
          disabled={missing > 0 || sending}
        />
        <Text style={styles.submitHint}>
          {missing > 0
            ? missing === 1
              ? 'Falta 1 resposta'
              : `Falten ${missing} respostes`
            : 'Tot a punt. Triges menys de 10 segons cada dia.'}
        </Text>
      </View>
    </>
  );
}

function DoneView({ checkIn }: { checkIn: CheckIn }) {
  const { resetTodayCheckIn } = useAppData();
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <Card style={styles.doneCard}>
        <View style={styles.doneIcon}>
          <SFIcon
            icon={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
            size={60}
            color={Colors.green}
          />
        </View>
        <Text style={[Type.title2, styles.center]}>Registre d&apos;avui fet</Text>
        <Text style={[Type.subheadline, styles.center, { color: Colors.secondaryLabel }]}>
          L&apos;has enviat a les {formatTime(new Date(checkIn.submittedAt))}. El proper el podràs fer demà, d&apos;aquí{' '}
          {timeUntilTomorrow()}.
        </Text>
      </Card>

      <Section title="El teu registre d'avui">
        <Card>
          {QUESTIONS.map((q, i) => (
            <View key={q.field}>
              {i > 0 ? <Separator inset={57} /> : null}
              <View style={styles.summaryRow}>
                <IconTile icon={q.icon} color={q.color} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.summaryTop}>
                    <Text style={Type.body}>{q.title}</Text>
                    <Text style={[Type.headline, { color: q.color }]}>{checkIn[q.field]}/10</Text>
                  </View>
                  <SegmentedBar value={checkIn[q.field]} color={q.color} />
                </View>
              </View>
            </View>
          ))}
        </Card>
      </Section>

      {__DEV__ ? (
        <Button
          variant="plain"
          title="Esborra el registre d'avui (només en desenvolupament)"
          onPress={resetTodayCheckIn}
          style={{ marginBottom: Spacing.lg }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  submit: { marginTop: -Spacing.md, marginBottom: Spacing.xxl, gap: Spacing.sm },
  submitHint: { ...Type.footnote, color: Colors.secondaryLabel, textAlign: 'center' },
  doneCard: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.sm, marginBottom: Spacing.xxl - 4 },
  doneIcon: { marginBottom: Spacing.xs },
  center: { textAlign: 'center' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 12 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
