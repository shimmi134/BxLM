/** Screen 1 · "Avui": the daily check-in (R1). Four 0–10 questions, one submission per day. */
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { ScaleQuestion } from '@/components/scale-question';
import { SafetyCard } from '@/components/safety-card';
import { VoiceCheckIn } from '@/components/voice-check-in';
import { Bar, Button, Card, IconTile, Row, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/mock';
import { formatLongDate, formatTime, timeUntilTomorrow } from '@/lib/dates';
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
    title: 'Activitat física',
    question: 'Quanta activitat física has fet avui?',
    low: 'Cap',
    high: 'Molta',
    color: Colors.green,
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
  },
];

export default function TodayScreen() {
  const { ready, today, todayCheckIn } = useAppData();
  const eyebrow = formatLongDate(new Date());
  // The voice check-in opens the safety card when the person answers "sí" to the red-flag question.
  const [safetyOpen, setSafetyOpen] = useState(false);

  if (!ready) {
    return (
      <Screen eyebrow={eyebrow} title="Avui">
        <ActivityIndicator style={{ marginTop: Spacing.xxl }} />
      </Screen>
    );
  }

  return (
    <Screen eyebrow={eyebrow} title="Avui">
      {todayCheckIn ? (
        <DoneView checkIn={todayCheckIn} />
      ) : (
        <CheckInForm key={today} onRedFlag={() => setSafetyOpen(true)} />
      )}
      <SafetyCard open={safetyOpen} onOpenChange={setSafetyOpen} />
    </Screen>
  );
}

function CheckInForm({ onRedFlag }: { onRedFlag: () => void }) {
  const { submitCheckIn } = useAppData();
  const [values, setValues] = useState<Record<Field, number | null>>({
    fatigue: null,
    stress: null,
    sleep: null,
    activity: null,
  });
  const [sending, setSending] = useState(false);
  const missing = Object.values(values).filter((v) => v === null).length;

  const save = async (answers: Record<Field, number>, source: 'tap' | 'voice') => {
    if (sending) return false;
    setSending(true);
    const ok = await submitCheckIn({ ...answers, source });
    if (ok && Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setSending(false);
    return ok;
  };

  const submit = async () => {
    if (missing > 0) return;
    await save(
      { fatigue: values.fatigue!, stress: values.stress!, sleep: values.sleep!, activity: values.activity! },
      'tap',
    );
  };

  return (
    <>
      <VoiceCheckIn
        onValue={(field, v) => setValues((prev) => ({ ...prev, [field]: v }))}
        onSubmit={(answers) => save(answers, 'voice')}
        onRedFlag={onRedFlag}
      />

      <Section
        title="Com et trobes avui?"
        footer="Mou cada barra de 0 a 10. Només pots enviar un registre al dia.">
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
                onChange={(v) => setValues((prev) => ({ ...prev, [q.field]: v }))}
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
                  <Bar value={checkIn[q.field]} max={10} color={q.color} />
                </View>
              </View>
            </View>
          ))}
        </Card>
      </Section>

      <Section>
        <Card>
          <Row
            icon={{ ios: 'cloud.sun.fill', android: 'partly_cloudy_day', web: 'partly_cloudy_day' }}
            iconColor={Colors.blue}
            title="Mira la previsió de demà"
            subtitle="Fatiga esperada i per què"
            chevron
            onPress={() => router.navigate('/dema')}
          />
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
