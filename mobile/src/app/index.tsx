/**
 * Screen 1 · "Avui": the daily check-in (R1). Four 0–10 questions plus one yes/no about relapse symptoms, one submission per
 * day. A "yes" means a possible relapse: no forecast for tomorrow, the model does not learn from it, and the person is sent
 * to the clinical team (scope rule of the challenge).
 */
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConsentSheet } from '@/components/consent-sheet';
import { ScaleQuestion, SegmentedBar } from '@/components/scale-question';
import { RelapseAlert, SafetyCard } from '@/components/safety-card';
import { VoiceCheckIn } from '@/components/voice-check-in';
import { VoiceModeSetting } from '@/components/voice-mode-setting';
import { Button, Card, IconTile, Row, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Spacing, Type, inkOf, withAlpha } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { formatTime, timeUntilTomorrow } from '@/lib/dates';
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
  const { ready, today, todayCheckIn, consent, saveConsent } = useAppData();
  const [privacyOpen, setPrivacyOpen] = useState(false);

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
      <SafetyCard />
      <VoiceModeSetting />
      <Section title="Privacitat">
        <Card>
          <Row
            icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
            iconColor={Colors.indigo}
            title="Les teves dades i què comparteixes"
            chevron
            onPress={() => setPrivacyOpen(true)}
          />
        </Card>
      </Section>
      {privacyOpen ? (
        <ConsentSheet
          visible
          initial={consent}
          onClose={() => setPrivacyOpen(false)}
          onSave={(next) => {
            saveConsent(next);
            setPrivacyOpen(false);
          }}
        />
      ) : null}
    </Screen>
  );
}

function CheckInForm() {
  const { submitCheckIn } = useAppData();
  const [values, setValues] = useState<Record<Field, number | null>>({
    fatigue: null,
    stress: null,
    sleep: null,
    activity: null,
  });
  const [relapse, setRelapse] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const missing = Object.values(values).filter((v) => v === null).length + (relapse === null ? 1 : 0);

  const save = async (answers: Record<Field, number>, relapseSymptoms: boolean, source: 'tap' | 'voice') => {
    if (sending) return false;
    setSending(true);
    const ok = await submitCheckIn({ ...answers, relapseSymptoms, source });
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
      relapse!,
      'tap',
    );
  };

  return (
    <>
      <VoiceCheckIn
        onValue={(field, v) => setValues((prev) => ({ ...prev, [field]: v }))}
        onRelapse={setRelapse}
        onSubmit={(answers, relapseSymptoms) => save(answers, relapseSymptoms, 'voice')}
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

      <Section
        title="Símptomes de brot"
        footer="Un brot no es pot predir: si respons que sí, demà no farem la previsió i et recomanarem parlar amb el teu equip clínic.">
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
  submit: { marginTop: -Spacing.md, marginBottom: Spacing.xxl, gap: Spacing.sm },
  submitHint: { ...Type.footnote, color: Colors.secondaryLabel, textAlign: 'center' },
  doneCard: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.sm, marginBottom: Spacing.xxl - 4 },
  doneIcon: { marginBottom: Spacing.xs },
  center: { textAlign: 'center' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 12 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
