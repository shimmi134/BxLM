/**
 * Screen 4 · "El cost de l'espera" (R4): what the family pays out of pocket between the dependency-benefit
 * application and its resolution. Data stays on the device.
 */
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { ExpenseSheet } from '@/components/expense-sheet';
import { Bar, Button, Card, IconTile, Label, Row, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing, Tints, Type } from '@/constants/theme';
import {
  CARE_COLOR,
  CATEGORY_INFO,
  DEFAULT_CARE_HOURLY_RATE,
  EMPTY_COST_DATA,
  LEGAL_MAX_DAYS,
  PLA_CURA_TARGET_DAYS,
  RECURRENCE_LABEL,
  exampleCostData,
  summarise,
  type ExpenseCategory,
} from '@/lib/cost';
import { dayKey, formatShortDate, parseDayKey } from '@/lib/dates';
import { formatEuro, formatNumber, parseDecimal } from '@/lib/format';
import { useAppData } from '@/lib/store';

export default function CostScreen() {
  const { ready, cost, updateCost, today } = useAppData();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);
  const openSheet = () => {
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  };
  const summary = useMemo(() => summarise(cost, parseDayKey(today)), [cost, today]);

  const header = {
    title: "El cost de l'espera",
    subtitle: 'El que pagueu de la vostra butxaca abans que arribin els ajuts a la dependència',
  };

  if (!ready) return <Screen {...header}>{null}</Screen>;

  if (!cost.applicationDate || !summary) {
    return (
      <Screen {...header}>
        <Card style={styles.empty}>
          <IconTile icon={{ ios: 'eurosign', android: 'euro', web: 'euro' }} color={Colors.pink} size={56} />
          <Text style={[Type.title3, { textAlign: 'center' }]}>Aquest cost no surt en cap estadística</Text>
          <Text style={[Type.subheadline, styles.emptyText]}>
            Anota la data en què vau demanar l&apos;ajut i les despeses mentre espereu: teràpies, desplaçaments, material i
            hores de cura de la família. L&apos;app ho converteix en una xifra.
          </Text>
          <Button
            title="Comença"
            onPress={() => updateCost(() => ({ ...EMPTY_COST_DATA, applicationDate: dayKey() }))}
            style={{ alignSelf: 'stretch' }}
          />
          <Button title="Mostra un exemple" variant="plain" onPress={() => updateCost(() => exampleCostData())} />
        </Card>
        <PrivacyNote />
      </Screen>
    );
  }

  const appDate = parseDayKey(cost.applicationDate);
  const categories = (Object.keys(CATEGORY_INFO) as ExpenseCategory[]).filter((c) => summary.byCategory[c] > 0);
  const maxPart = Math.max(summary.careTotal, ...categories.map((c) => summary.byCategory[c]), 1);
  const stillWaiting = !cost.resolved;

  return (
    <Screen {...header}>
      {cost.example ? (
        <View style={styles.exampleBanner}>
          <Text style={[Type.subheadline, { flex: 1 }]}>Estàs veient un exemple amb imports inventats.</Text>
          <Pressable onPress={() => updateCost(() => EMPTY_COST_DATA)} hitSlop={8}>
            <Text style={[Type.subheadline, { color: Colors.blue, fontWeight: '600' }]}>Comença de zero</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Hero */}
      <Card style={styles.hero}>
        <Text style={[Type.footnote, styles.heroEyebrow]}>
          {stillWaiting ? 'PORTEU PAGAT DE LA VOSTRA BUTXACA' : 'HEU PAGAT DE LA VOSTRA BUTXACA'}
        </Text>
        <Text style={styles.heroValue} adjustsFontSizeToFit numberOfLines={1}>
          {formatEuro(summary.total)}
        </Text>
        <Text style={[Type.subheadline, { color: Colors.secondaryLabel, textAlign: 'center' }]}>
          en {summary.daysWaited} dies d&apos;espera · {formatEuro(summary.perDay, 2)} per dia
        </Text>

        <View style={styles.split}>
          <View style={[styles.splitPart, { flex: Math.max(summary.cashTotal, 0.0001), backgroundColor: Colors.blue }]} />
          <View style={[styles.splitPart, { flex: Math.max(summary.careTotal, 0.0001), backgroundColor: CARE_COLOR }]} />
        </View>
        <View style={styles.splitLegend}>
          <LegendValue color={Colors.blue} label="Diners gastats" value={formatEuro(summary.cashTotal)} />
          <LegendValue color={CARE_COLOR} label="Valor de la cura informal" value={formatEuro(summary.careTotal)} />
        </View>
      </Card>

      {/* Waiting time */}
      <Section
        title="Temps d'espera"
        footer={`Termini legal: ${LEGAL_MAX_DAYS} dies (Llei 39/2006). Objectiu del Pla CURA: ${PLA_CURA_TARGET_DAYS} dies (Govern de Catalunya, 2026).`}>
        <Card style={{ padding: Spacing.lg, gap: Spacing.md }}>
          <WaitBar label={stillWaiting ? 'Vosaltres (i seguiu esperant)' : 'Vosaltres'} days={summary.daysWaited} max={Math.max(summary.daysWaited, LEGAL_MAX_DAYS)} color={summary.daysOverLegal > 0 ? Colors.red : Colors.orange} bold />
          <WaitBar label="Termini legal" days={LEGAL_MAX_DAYS} max={Math.max(summary.daysWaited, LEGAL_MAX_DAYS)} color={Colors.gray} />
          <WaitBar label="Objectiu Pla CURA" days={PLA_CURA_TARGET_DAYS} max={Math.max(summary.daysWaited, LEGAL_MAX_DAYS)} color={Colors.green} />
          {summary.daysOverLegal > 0 ? (
            <View style={styles.overBox}>
              <SFIcon icon={{ ios: 'clock.badge.exclamationmark.fill', android: 'schedule', web: 'schedule' }} size={18} color={Colors.red} />
              <Text style={[Type.subheadline, { flex: 1 }]}>
                <Text style={{ fontWeight: '600' }}>{summary.daysOverLegal} dies més</Text> del termini legal. En aquests dies
                heu pagat {formatEuro(summary.perDay * summary.daysOverLegal)}.
              </Text>
            </View>
          ) : null}
        </Card>
      </Section>

      {/* Application */}
      <Section title="Sol·licitud de l'ajut">
        <Card>
          <View style={styles.formRow}>
            <Text style={[Type.body, { flex: 1 }]}>Data de sol·licitud</Text>
            <DateField
              value={cost.applicationDate}
              maximumDate={new Date()}
              onChange={(v) => updateCost((p) => ({ ...p, applicationDate: v }))}
            />
          </View>
          <Separator />
          <View style={styles.formRow}>
            <Text style={[Type.body, { flex: 1 }]}>Ja ha arribat la resolució?</Text>
            <Switch
              value={cost.resolved}
              trackColor={{ true: Colors.green, false: '#E9E9EA' }}
              thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
              {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
              onValueChange={(v) =>
                updateCost((p) => ({ ...p, resolved: v, resolutionDate: v ? p.resolutionDate ?? dayKey() : p.resolutionDate }))
              }
            />
          </View>
          {cost.resolved ? (
            <>
              <Separator />
              <View style={styles.formRow}>
                <Text style={[Type.body, { flex: 1 }]}>Data de resolució</Text>
                <DateField
                  value={cost.resolutionDate ?? dayKey()}
                  minimumDate={appDate}
                  maximumDate={new Date()}
                  onChange={(v) => updateCost((p) => ({ ...p, resolutionDate: v }))}
                />
              </View>
            </>
          ) : null}
        </Card>
      </Section>

      {/* Expenses */}
      <Section
        title="Despeses"
        footer="Només es compten les despeses fetes entre la sol·licitud i la resolució (o avui, si encara espereu).">
        <Card>
          {cost.expenses.map((e, i) => {
            const info = CATEGORY_INFO[e.category];
            const calc = summary.perExpense[e.id];
            const when =
              e.recurrence === 'none'
                ? formatShortDate(parseDayKey(e.date))
                : `${RECURRENCE_LABEL[e.recurrence]} des del ${formatShortDate(parseDayKey(e.date))} · ${calc.occurrences} ${calc.occurrences === 1 ? 'cop' : 'cops'}`;
            return (
              <View key={e.id}>
                {i > 0 ? <Separator inset={57} /> : null}
                <Row
                  icon={info.icon}
                  iconColor={info.color}
                  title={e.label}
                  subtitle={`${formatEuro(e.amount, e.amount % 1 ? 2 : 0)} · ${when}`}
                  right={
                    <View style={styles.expenseRight}>
                      <Text style={[Type.body, { fontVariant: ['tabular-nums'] }, calc.total === 0 && { color: Colors.tertiaryLabel }]}>
                        {formatEuro(calc.total, calc.total % 1 ? 2 : 0)}
                      </Text>
                      <Pressable
                        onPress={() => updateCost((p) => ({ ...p, expenses: p.expenses.filter((x) => x.id !== e.id) }))}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={`Esborra ${e.label}`}>
                        <SFIcon icon={{ ios: 'minus.circle.fill', android: 'remove_circle', web: 'remove_circle' }} size={20} color={Colors.red} />
                      </Pressable>
                    </View>
                  }
                />
              </View>
            );
          })}
          {cost.expenses.length > 0 ? <Separator inset={57} /> : null}
          <Row
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            iconColor={Colors.green}
            title="Afegeix una despesa"
            onPress={openSheet}
          />
        </Card>
      </Section>

      {/* Informal care */}
      <Section
        title="Cura informal"
        footer={`Hores que la família dedica a cuidar sense cobrar, valorades al preu d'una cuidadora professional (mètode del cost de reemplaçament). Valor per defecte: ${formatNumber(DEFAULT_CARE_HOURLY_RATE, 2)} €/h, el màxim del rang de 7,67–12,71 €/h d'estudis espanyols (preus de 2008). Ajusteu-lo al sou actual.`}>
        <Card>
          <View style={styles.formRow}>
            <IconTile icon={{ ios: 'heart.fill', android: 'favorite', web: 'favorite' }} color={CARE_COLOR} />
            <Text style={[Type.body, { flex: 1 }]}>Hores per setmana</Text>
            <Stepper
              value={cost.careHoursPerWeek}
              onChange={(v) => updateCost((p) => ({ ...p, careHoursPerWeek: v }))}
            />
          </View>
          <Separator inset={57} />
          <View style={styles.formRow}>
            <IconTile icon={{ ios: 'eurosign', android: 'euro', web: 'euro' }} color={Colors.gray} />
            <Text style={[Type.body, { flex: 1 }]}>Valor per hora</Text>
            <RateInput value={cost.careHourlyRate} onChange={(v) => updateCost((p) => ({ ...p, careHourlyRate: v }))} />
          </View>
        </Card>
      </Section>

      {/* Breakdown */}
      {summary.total > 0 ? (
        <Section title="On van els diners">
          <Card style={{ padding: Spacing.lg, gap: Spacing.md }}>
            {categories.map((c) => (
              <BreakdownRow
                key={c}
                label={CATEGORY_INFO[c].label}
                value={summary.byCategory[c]}
                max={maxPart}
                total={summary.total}
                color={CATEGORY_INFO[c].color}
              />
            ))}
            {summary.careTotal > 0 ? (
              <BreakdownRow label="Cura informal (valor imputat)" value={summary.careTotal} max={maxPart} total={summary.total} color={CARE_COLOR} />
            ) : null}
          </Card>
        </Section>
      ) : null}

      <PrivacyNote />
      <Button
        title="Esborra totes les dades del cost"
        variant="plain"
        onPress={() => updateCost(() => EMPTY_COST_DATA)}
        style={{ marginTop: Spacing.sm }}
      />

      <ExpenseSheet
        key={sheetKey}
        visible={sheetOpen}
        defaultDate={dayKey()}
        onClose={() => setSheetOpen(false)}
        onSave={(expense) => {
          updateCost((p) => ({ ...p, expenses: [...p.expenses, expense] }));
          setSheetOpen(false);
        }}
      />
    </Screen>
  );
}

function LegendValue({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        <Label>{label}</Label>
      </View>
      <Text style={[Type.headline, { fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
  );
}

function WaitBar({ label, days, max, color, bold }: { label: string; days: number; max: number; color: string; bold?: boolean }) {
  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[Type.subheadline, bold && { fontWeight: '600' }]}>{label}</Text>
        <Text style={[Type.subheadline, { fontWeight: '600', color: bold ? color : Colors.secondaryLabel, fontVariant: ['tabular-nums'] }]}>
          {days} dies
        </Text>
      </View>
      <Bar value={days} max={max} color={color} height={bold ? 10 : 6} />
    </View>
  );
}

function BreakdownRow({ label, value, max, total, color }: { label: string; value: number; max: number; total: number; color: string }) {
  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.sm }}>
        <Text style={[Type.subheadline, { flex: 1 }]}>{label}</Text>
        <Text style={[Type.subheadline, { fontVariant: ['tabular-nums'] }]}>
          {formatEuro(value)} <Text style={{ color: Colors.secondaryLabel }}>· {formatNumber((value / total) * 100)} %</Text>
        </Text>
      </View>
      <Bar value={value} max={max} color={color} />
    </View>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.stepperWrap}>
      <Text style={[Type.body, styles.stepperValue]}>{value} h</Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => onChange(Math.max(0, value - 1))}
          style={({ pressed }) => [styles.stepperBtn, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Menys hores">
          <SFIcon icon={{ ios: 'minus', android: 'remove', web: 'remove' }} size={15} color={Colors.label} weight="semibold" />
        </Pressable>
        <View style={styles.stepperDivider} />
        <Pressable
          onPress={() => onChange(Math.min(168, value + 1))}
          style={({ pressed }) => [styles.stepperBtn, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Més hores">
          <SFIcon icon={{ ios: 'plus', android: 'add', web: 'add' }} size={15} color={Colors.label} weight="semibold" />
        </Pressable>
      </View>
    </View>
  );
}

function RateInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(formatNumber(value, 2));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => {
          const v = parseDecimal(text);
          if (Number.isFinite(v) && v >= 0) {
            onChange(Math.round(v * 100) / 100);
            setText(formatNumber(v, 2));
          } else {
            setText(formatNumber(value, 2));
          }
        }}
        keyboardType="decimal-pad"
        style={styles.rateInput}
        accessibilityLabel="Valor per hora en euros"
      />
      <Text style={[Type.body, { color: Colors.secondaryLabel }]}>€/h</Text>
    </View>
  );
}

function PrivacyNote() {
  return (
    <View style={styles.privacy}>
      <SFIcon icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={13} color={Colors.secondaryLabel} />
      <Label style={{ flex: 1 }}>
        Aquestes dades només es guarden en aquest telèfon. Compartir-les de forma anònima per a estadístiques serà
        opcional i sempre amb el teu consentiment.
      </Label>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.md, marginBottom: Spacing.xl },
  emptyText: { textAlign: 'center', color: Colors.secondaryLabel },
  exampleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Tints.yellow,
    borderRadius: Radius.card,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
  },
  hero: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.xs, marginBottom: Spacing.xxl - 4 },
  heroEyebrow: { color: Colors.secondaryLabel, fontWeight: '700', letterSpacing: 0.4, textAlign: 'center' },
  heroValue: {
    fontFamily: Fonts.rounded,
    fontSize: 52,
    lineHeight: 60,
    fontWeight: '700',
    color: Colors.label,
    fontVariant: ['tabular-nums'],
  },
  split: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', alignSelf: 'stretch', marginTop: Spacing.md, gap: 2 },
  splitPart: { height: 10 },
  splitLegend: { flexDirection: 'row', alignSelf: 'stretch', gap: Spacing.lg, marginTop: Spacing.sm },
  overBox: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
    backgroundColor: Tints.red,
    borderRadius: 10,
    padding: Spacing.md,
  },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 8, minHeight: 50 },
  expenseRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepperWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepperValue: { color: Colors.secondaryLabel, fontVariant: ['tabular-nums'], minWidth: 42, textAlign: 'right' },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(118,118,128,0.12)', borderRadius: 8 },
  stepperBtn: { width: 46, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepperDivider: { width: 1, height: 18, backgroundColor: Colors.separator },
  rateInput: {
    ...Type.body,
    color: Colors.blue,
    textAlign: 'right',
    width: 84,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: Colors.fill,
    borderRadius: 8,
  },
  privacy: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.lg, alignItems: 'flex-start' },
});

