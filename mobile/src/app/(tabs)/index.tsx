/**
 * Screen 1 · "Avui": the daily check-in (R1). Four 0–10 questions plus one yes/no about relapse symptoms, one submission per
 * day. A "yes" means a possible relapse: no forecast for tomorrow, the model does not learn from it, and the person is sent
 * to the clinical team (scope rule of the challenge). On Android, the "Dades del rellotge" card connects Health Connect: the
 * watch then suggests the sleep answer (our sleep score) and the activity answer (exertion from heart rate or workouts); the
 * person can change them. The daily reminder, "Mode veu" and privacy are in Configuració (gear at the top right).
 */
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { HealthCard } from '@/components/health-card';
import { ScaleQuestion, SegmentedBar } from '@/components/scale-question';
import { RelapseAlert } from '@/components/relapse-alert';
import { VoiceCheckIn } from '@/components/voice-check-in';
import { Button, Card, IconTile, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Spacing, Type, inkOf, withAlpha } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatTime, timeUntilTomorrow } from '@/lib/dates';
import { formatSleepHours } from '@/lib/health/model-inputs';
import { watchSuggestion, type WatchSuggestion } from '@/lib/health/watch-form';
import { useAppData, type CheckIn } from '@/lib/store';

type Field = 'fatigue' | 'stress' | 'sleep' | 'activity';

const RELAPSE_ICON: Icon = { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' };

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
    color: Colors.blue,
    icon: { ios: 'battery.25percent', android: 'battery_2_bar', web: 'battery_2_bar' },
  },
  {
    field: 'stress',
    title: 'Estrès',
    question: "Quin nivell d'estrès has tingut avui?",
    low: 'Gens',
    high: 'Molt alt',
    color: Colors.teal,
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
  // The day whose check-in is being changed (the form opens again with its answers); null = not editing.
  const [editingDay, setEditingDay] = useState<string | null>(null);
  const editing = !!todayCheckIn && editingDay === today;

  if (!ready) {
    return (
      <Screen title="Avui">
        <ActivityIndicator style={{ marginTop: Spacing.xxl }} />
      </Screen>
    );
  }

  return (
    <Screen title="Avui">
      {todayCheckIn && !editing ? (
        <DoneView checkIn={todayCheckIn} onEdit={() => setEditingDay(today)} />
      ) : (
        <CheckInForm
          key={`${today}-${editing}`}
          initial={editing ? todayCheckIn : undefined}
          onDone={() => setEditingDay(null)}
        />
      )}
      <HealthCard />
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
    return `Del rellotge: ${what}. Ho pots canviar.`;
  }
  return undefined;
}

function CheckInForm({ initial, onDone }: { /** Today's check-in, when it is being changed. */ initial?: CheckIn; onDone: () => void }) {
  const { submitCheckIn, health } = useAppData();
  // What the watch suggests for sleep and activity (only with Health Connect on). It fills in those questions until the
  // person moves the slider; the person's answer is what is saved. `dataDay` is today, or a developer's test day (demo).
  const suggestion = useMemo<WatchSuggestion>(
    () => (health.enabled ? watchSuggestion(health.log, health.dataDay, health.age) : {}),
    [health.enabled, health.log, health.dataDay, health.age],
  );
  const [touched, setTouched] = useState<Record<Field, number | null>>({
    fatigue: initial?.fatigue ?? null,
    stress: initial?.stress ?? null,
    sleep: initial?.sleep ?? null,
    activity: initial?.activity ?? null,
  });
  const suggested = (field: Field) =>
    field === 'sleep' ? suggestion.sleep?.value : field === 'activity' ? suggestion.activity?.value : undefined;
  const values = Object.fromEntries(
    QUESTIONS.map((q) => [q.field, touched[q.field] ?? suggested(q.field) ?? null]),
  ) as Record<Field, number | null>;
  const [relapse, setRelapse] = useState<boolean | null>(initial ? !!initial.relapseSymptoms : null);
  const [sending, setSending] = useState(false);
  const missing = Object.values(values).filter((v) => v === null).length + (relapse === null ? 1 : 0);

  const save = async (answers: Record<Field, number>, relapseSymptoms: boolean, source: 'tap' | 'voice') => {
    if (sending) return false;
    setSending(true);
    const accepted = (['sleep', 'activity'] as const).filter((f) => suggested(f) !== undefined && answers[f] === suggested(f));
    const ok = await submitCheckIn(
      {
        ...answers,
        relapseSymptoms,
        source,
        ...(suggestion.sleep || suggestion.activity ? { watch: { ...suggestion, accepted } } : {}),
      },
      { edit: !!initial },
    );
    if (ok && Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setSending(false);
    if (ok) onDone();
    return ok;
  };

  const submit = async () => {
    if (missing > 0) return;
    await save(
      { fatigue: values.fatigue!, stress: values.stress!, sleep: values.sleep!, activity: values.activity! },
      relapse!,
      'tap',
    );
  };

  return (
    <>
      <VoiceCheckIn
        onValue={(field, v) => setTouched((prev) => ({ ...prev, [field]: v }))}
        onRelapse={setRelapse}
        onSubmit={(answers, relapseSymptoms) => save(answers, relapseSymptoms, 'voice')}
      />

      <Section title="Com et trobes avui?">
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

      <Section
        title="Símptomes de brot"
        info="Un brot no es pot predir: si respons que sí, demà no farem la previsió i et recomanarem parlar amb el teu equip clínic.">
        <Card style={styles.relapseCard}>
          <View style={styles.relapseHeader}>
            <IconTile icon={RELAPSE_ICON} color={Colors.red} />
            <Text style={[Type.subheadline, { flex: 1 }]}>
              Tens algun símptoma nou, o que ha empitjorat i et dura més de 24 hores? Per exemple: visió borrosa o doble,
              pèrdua de força, formigueig o problemes d&apos;equilibri.
            </Text>
          </View>
          <View style={styles.yesNo}>
            {([false, true] as const).map((v) => {
              const selected = relapse === v;
              const color = v ? Colors.red : Colors.green;
              return (
                <Pressable
                  key={String(v)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setRelapse(v)}
                  style={[styles.yesNoOption, selected && { backgroundColor: withAlpha(color, 0.45), borderColor: color }]}>
                  <Text style={[Type.headline, { color: selected ? inkOf(color) : Colors.secondaryLabel }]}>{v ? 'Sí' : 'No'}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      </Section>

      <View style={styles.submit}>
        <Button
          title={sending ? 'Enviant…' : initial ? 'Desa els canvis' : "Envia el registre d'avui"}
          onPress={submit}
          disabled={missing > 0 || sending}
        />
        {initial ? <Button title="Cancel·la" variant="plain" onPress={onDone} /> : null}
      </View>
    </>
  );
}

function DoneView({ checkIn, onEdit }: { checkIn: CheckIn; onEdit: () => void }) {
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

      {checkIn.relapseSymptoms ? <RelapseAlert /> : null}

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
                    <Text style={[Type.headline, { color: inkOf(q.color) }]}>{checkIn[q.field]}/10</Text>
                  </View>
                  <SegmentedBar value={checkIn[q.field]} color={q.color} />
                </View>
              </View>
            </View>
          ))}
          <Separator inset={57} />
          <View style={styles.summaryRow}>
            <IconTile icon={RELAPSE_ICON} color={Colors.red} />
            <Text style={[Type.body, { flex: 1 }]}>Símptomes nous o de més de 24 h</Text>
            <Text style={[Type.headline, { color: checkIn.relapseSymptoms ? inkOf(Colors.red) : Colors.secondaryLabel }]}>
              {checkIn.relapseSymptoms ? 'Sí' : 'No'}
            </Text>
          </View>
        </Card>
      </Section>

      <Button
        title="Modifica el registre"
        variant="tinted"
        icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
        onPress={onEdit}
      />
    </>
  );
}

const styles = StyleSheet.create({
  relapseCard: { padding: Spacing.lg, gap: Spacing.md },
  relapseHeader: { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  yesNo: { flexDirection: 'row', gap: Spacing.sm },
  yesNoOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.separator,
  },
  submit: { gap: Spacing.sm },
  doneCard: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.sm },
  doneIcon: { marginBottom: Spacing.xs },
  center: { textAlign: 'center' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 12 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
