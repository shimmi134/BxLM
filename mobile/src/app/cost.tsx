/**
 * Screen 4 · "El cost de l'espera" (R4): what the family pays out of pocket between the dependency-benefit
 * application and its resolution. Data stays on the device.
 */
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { DateField } from '@/components/date-field';
import { ExpenseSheet } from '@/components/expense-sheet';
import { Button, Card, IconTile, Label, Row, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing, Tints, Type } from '@/constants/theme';
import {
  CATEGORY_INFO,
  EMPTY_COST_DATA,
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

  const header = { title: 'Cost' };

  if (!ready) return <Screen {...header}>{null}</Screen>;

  if (!cost.applicationDate || !summary) {
    return (
      <Screen {...header}>
        <Card style={styles.empty}>
          <IconTile icon={{ ios: 'eurosign', android: 'euro', web: 'euro' }} color={Colors.pink} size={56} />
          <Text style={[Type.title3, { textAlign: 'center' }]}>Aquest cost no surt en cap estadística</Text>
          <Text style={[Type.subheadline, styles.emptyText]}>
            Anota la data en què vau demanar l&apos;ajut i les despeses mentre espereu: teràpies, desplaçaments, material i
            cuidadores. L&apos;app ho converteix en una xifra.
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
  // Biggest spend first, in the ring and in its legend (categories at 0 € go last).
  const categories = (Object.keys(CATEGORY_INFO) as ExpenseCategory[]).sort((a, b) => summary.byCategory[b] - summary.byCategory[a]);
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

      {/* Hero: expenses − aid received = out of pocket */}
      <Card style={styles.hero}>
        <Text style={[Type.subheadline, styles.heroEyebrow]}>
          {stillWaiting ? 'PORTEU PAGAT DE LA VOSTRA BUTXACA' : 'HEU PAGAT DE LA VOSTRA BUTXACA'}
        </Text>
        <Text style={styles.heroValue} adjustsFontSizeToFit numberOfLines={1}>
          {formatEuro(summary.outOfPocket)}
        </Text>
        <Text style={[Type.subheadline, { color: Colors.secondaryLabel, textAlign: 'center' }]}>
          {stillWaiting ? `Porteu ${summary.daysWaited} dies esperant l'ajut` : `Vau esperar l'ajut ${summary.daysWaited} dies`}
        </Text>
        <View style={styles.heroSeparator} />
        <View style={styles.heroRow}>
          <Text style={[Type.body, { flex: 1 }]}>Despeses totals</Text>
          <Text style={[Type.headline, { fontVariant: ['tabular-nums'] }]}>{formatEuro(summary.total)}</Text>
        </View>
        <View style={styles.heroRow}>
          <Text style={[Type.body, { flex: 1 }]}>Ajut rebut</Text>
          <Text style={[Type.headline, { fontVariant: ['tabular-nums'] }]}>
            {summary.aidReceived > 0 ? `− ${formatEuro(summary.aidReceived)}` : formatEuro(0)}
          </Text>
        </View>
        <Label style={{ alignSelf: 'stretch' }}>
          {!cost.resolved
            ? "Encara no ha arribat la resolució de l'ajut."
            : cost.aidMonthly === null
              ? "Indica l'import de l'ajut a la sol·licitud per veure'l aquí."
              : `${summary.aidPayments} ${summary.aidPayments === 1 ? 'mes' : 'mesos'} de ${formatEuro(cost.aidMonthly, cost.aidMonthly % 1 ? 2 : 0)} des de la resolució.`}
        </Label>
      </Card>

      {/* Where the money goes, by category (always shown, also at 0 €) */}
      <Section title="On van els diners">
        <Card style={{ padding: Spacing.lg, gap: Spacing.lg }}>
          <CategoryPie
            parts={categories.map((c) => ({ key: c, value: summary.byCategory[c], color: CATEGORY_INFO[c].color }))}
            total={summary.total}
          />
          <View style={{ gap: Spacing.sm }}>
            {categories.map((c) => (
              <LegendRow
                key={c}
                label={CATEGORY_INFO[c].label}
                value={summary.byCategory[c]}
                color={CATEGORY_INFO[c].color}
              />
            ))}
          </View>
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
          <Separator />
          <View style={styles.formRow}>
            <Text style={[Type.body, { flex: 1 }]}>Import de l&apos;ajut</Text>
            <MoneyInput
              value={cost.aidMonthly}
              unit="€/mes"
              accessibilityLabel="Import de l'ajut en euros al mes"
              onChange={(v) => updateCost((p) => ({ ...p, aidMonthly: v }))}
            />
          </View>
        </Card>
      </Section>

      {/* Expenses */}
      <Section title="Despeses">
        <Card>
          <Row
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            iconColor={Colors.green}
            title="Afegeix una despesa"
            onPress={openSheet}
          />
          {cost.expenses.map((e) => {
            const info = CATEGORY_INFO[e.category];
            const calc = summary.perExpense[e.id];
            const when =
              e.recurrence === 'none'
                ? formatShortDate(parseDayKey(e.date))
                : `${RECURRENCE_LABEL[e.recurrence]} des del ${formatShortDate(parseDayKey(e.date))} · ${calc.occurrences} ${calc.occurrences === 1 ? 'cop' : 'cops'}`;
            return (
              <View key={e.id}>
                <Separator inset={57} />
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
        </Card>
      </Section>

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

const PIE_SIZE = 160;
const RING_HOLE = 0.62; // inner radius as a share of the outer one
const RING_GAP = 3; // px of white between two segments
const RING_CORNER = 6; // px, slight rounding of each segment's corners

/**
 * Share of each category in the total spent: a ring chart (grey ring while nothing is spent). Each segment is an annular
 * sector with a constant gap to the next one and slightly rounded corners: the sector is drawn inset by RING_CORNER and
 * stroked in its own colour with round joins, which gives corners of that radius.
 */
function CategoryPie({ parts, total }: { parts: { key: string; value: number; color: string }[]; total: number }) {
  const c = PIE_SIZE / 2;
  const ro = c - RING_CORNER; // outer radius of the inset shape
  const ri = c * RING_HOLE + RING_CORNER; // inner radius of the inset shape
  const slices = parts.filter((p) => p.value > 0);
  const xy = (r: number, a: number) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  // Angle to leave at each end so the gap is RING_GAP px wide at every radius (parallel edges).
  const trim = (r: number) => (RING_GAP / 2 + RING_CORNER) / r;

  let angle = -Math.PI / 2; // start at 12 o'clock
  const segments = slices.map((p) => {
    const sweep = (p.value / total) * 2 * Math.PI;
    const mid = angle + sweep / 2;
    const ends = (r: number) => {
      const a1 = angle + trim(r);
      const a2 = angle + sweep - trim(r);
      return a2 > a1 ? [a1, a2] : [mid, mid]; // too thin: collapse to a line (drawn as a small rounded bar)
    };
    const [o1, o2] = ends(ro);
    const [i1, i2] = ends(ri);
    angle += sweep;
    const d =
      `M ${xy(ro, o1)} A ${ro} ${ro} 0 ${o2 - o1 > Math.PI ? 1 : 0} 1 ${xy(ro, o2)} ` +
      `L ${xy(ri, i2)} A ${ri} ${ri} 0 ${i2 - i1 > Math.PI ? 1 : 0} 0 ${xy(ri, i1)} Z`;
    return (
      <Path key={p.key} d={d} fill={p.color} stroke={p.color} strokeWidth={RING_CORNER * 2} strokeLinejoin="round" />
    );
  });

  const width = c * (1 - RING_HOLE);
  return (
    <View style={{ alignItems: 'center' }} accessibilityRole="image" accessibilityLabel="Gràfic circular de les despeses per categoria">
      <Svg width={PIE_SIZE} height={PIE_SIZE}>
        {total <= 0 || slices.length === 0 ? (
          <Circle cx={c} cy={c} r={c - width / 2} fill="none" stroke={Colors.fill} strokeWidth={width} />
        ) : slices.length === 1 ? (
          <Circle cx={c} cy={c} r={c - width / 2} fill="none" stroke={slices[0].color} strokeWidth={width} />
        ) : (
          segments
        )}
      </Svg>
    </View>
  );
}

function LegendRow({ label, value, color }: { label: string; value: number; color: string }) {
  const empty = value <= 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: empty ? Colors.fill : color }} />
      <Text style={[Type.subheadline, { flex: 1 }, empty && { color: Colors.secondaryLabel }]}>{label}</Text>
      <Text style={[Type.subheadline, { fontVariant: ['tabular-nums'] }, empty && { color: Colors.secondaryLabel }]}>
        {formatEuro(value)}
      </Text>
    </View>
  );
}

function MoneyInput({
  value,
  unit,
  accessibilityLabel,
  onChange,
}: {
  value: number | null;
  unit: string;
  accessibilityLabel: string;
  onChange: (v: number | null) => void;
}) {
  const show = (v: number | null) => (v === null ? '' : formatNumber(v, 2));
  const [text, setText] = useState(show(value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => {
          if (text.trim() === '') {
            onChange(null);
            return;
          }
          const v = parseDecimal(text);
          if (Number.isFinite(v) && v >= 0) {
            onChange(Math.round(v * 100) / 100);
            setText(formatNumber(v, 2));
          } else {
            setText(show(value));
          }
        }}
        placeholder="—"
        placeholderTextColor={Colors.tertiaryLabel}
        keyboardType="decimal-pad"
        style={styles.moneyInput}
        accessibilityLabel={accessibilityLabel}
      />
      <Text style={[Type.body, { color: Colors.secondaryLabel }]}>{unit}</Text>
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
  heroSeparator: { alignSelf: 'stretch', height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator, marginVertical: Spacing.md },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, alignSelf: 'stretch', paddingVertical: 2 },
  heroEyebrow: { color: Colors.label, fontWeight: '700', letterSpacing: 0.3, textAlign: 'center' },
  heroValue: {
    fontFamily: Fonts.rounded,
    fontSize: 52,
    lineHeight: 60,
    fontWeight: '700',
    color: Colors.label,
    fontVariant: ['tabular-nums'],
  },
  waitDays: { fontFamily: Fonts.rounded, fontSize: 34, lineHeight: 40, fontWeight: '700', color: Colors.label, fontVariant: ['tabular-nums'] },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 8, minHeight: 50 },
  expenseRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  moneyInput: {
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

