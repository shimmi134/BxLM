/**
 * Screen 2 · "Demà": expected fatigue for tomorrow and the reasons behind it (R2 + R3).
 * Tomorrow's temperature is real (Open-Meteo, person's coarse location). The fatigue number and its explanation come from
 * the personal model (`lib/forecast.ts` → `lib/risk-model.ts`, docs/07-risk-model.md).
 */
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { FatigueRing } from '@/components/fatigue-ring';
import { Button, Card, ExampleDataBadge, IconTile, Label, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing, Tints, Type, fatigueColor, fatigueLabel } from '@/constants/theme';
import type { FatigueForecast, Icon } from '@/data/factors';
import { addDays, dayKey, formatLongDate, parseDayKey, startOfDay, weekdayInitial } from '@/lib/dates';
import { getForecast } from '@/lib/forecast';
import { formatNumber, formatSigned } from '@/lib/format';
import { useAppData } from '@/lib/store';
import { useTomorrowWeather, type WeatherState } from '@/lib/weather';

export default function TomorrowScreen() {
  const { todayCheckIn, checkIns, today, weatherLog, recordWeather, demo } = useAppData();
  const weather = useTomorrowWeather(today);

  // Keep today's and tomorrow's temperatures: tomorrow the model learns from them.
  useEffect(() => {
    const w = weather.weather;
    if (!w) return;
    const tomorrow = dayKey(addDays(parseDayKey(today), 1));
    recordWeather({ [today]: { tMax: w.tMaxToday, tMin: w.tMinToday }, [tomorrow]: { tMax: w.tMaxTomorrow, tMin: w.tMinTomorrow } });
  }, [weather.weather, today, recordWeather]);

  const forecast = useMemo(
    () => getForecast({ weather: weather.weather, todayKey: today, checkIns, weatherLog }),
    [weather.weather, today, checkIns, weatherLog],
  );
  const color = fatigueColor(forecast.expected);

  return (
    <Screen eyebrow={formatLongDate(forecast.date)} title="Demà" accessory={demo ? <ExampleDataBadge /> : undefined}>
      {!todayCheckIn ? (
        <View style={styles.banner}>
          <SFIcon icon={{ ios: 'info.circle.fill', android: 'info', web: 'info' }} size={20} color="#B25000" />
          <View style={{ flex: 1, gap: Spacing.sm }}>
            <Text style={Type.subheadline}>
              Encara no has fet el registre d&apos;avui. Sense ell no podem tenir en compte el son, l&apos;estrès ni
              l&apos;activitat física.
            </Text>
            <Button title="Fes-lo ara" variant="tinted" onPress={() => router.navigate('/')} style={styles.bannerButton} />
          </View>
        </View>
      ) : null}

      <TemperatureCard state={weather} />

      {/* Hero */}
      <Card style={styles.hero}>
        <Text style={[Type.footnote, styles.heroEyebrow]}>FATIGA ESPERADA</Text>
        <FatigueRing value={forecast.expected} />
        <Text style={[Type.title2, { color, textAlign: 'center' }]}>Fatiga {fatigueLabel(forecast.expected)}</Text>
        <Text style={[Type.subheadline, styles.heroText]}>{forecast.summary}</Text>
        <View style={styles.heroFacts}>
          <Fact label="Interval probable" value={`${formatNumber(forecast.low, 1)} – ${formatNumber(forecast.high, 1)}`} />
          <View style={styles.factDivider} />
          <Fact label="Confiança" value={forecast.confidence} />
          <View style={styles.factDivider} />
          <Fact label="Dies de dades" value={String(forecast.daysOfData)} />
        </View>
      </Card>

      {/* Explanation, step by step */}
      <Section title="Per què aquesta previsió?" footer={<ExplanationFooter forecast={forecast} />}>
        <Card>
          <Step
            icon={{ ios: 'person.fill', android: 'person', web: 'person' }}
            iconColor={Colors.gray}
            title="La teva fatiga habitual"
            detail={
              forecast.daysOfData >= 5
                ? 'La mitjana dels teus últims registres.'
                : 'Encara tens pocs registres: fem servir la mitjana de persones amb EM.'
            }
            valueText={formatNumber(forecast.baseline, 1)}
            from={0}
            to={forecast.baseline}
            barColor="#AEAEB2"
          />
          {forecast.reasons.map((reason, i) => {
            const from = forecast.baseline + forecast.reasons.slice(0, i).reduce((s, r) => s + r.contribution, 0);
            return (
              <View key={reason.id}>
                <Separator inset={57} />
                <Step
                  icon={reason.icon}
                  iconColor={reason.color}
                  title={reason.title}
                  detail={reason.detail}
                  valueText={formatSigned(reason.contribution)}
                  valueColor={reason.contribution > 0 ? Colors.red : Colors.green}
                  from={from}
                  to={from + reason.contribution}
                  barColor={reason.color}
                />
              </View>
            );
          })}
          {forecast.reasons.length === 0 ? (
            <>
              <Separator inset={57} />
              <View style={styles.noFactors}>
                <SFIcon icon={{ ios: 'checkmark.seal.fill', android: 'verified', web: 'verified' }} size={18} color={Colors.green} />
                <Text style={[Type.subheadline, { flex: 1 }]}>Cap factor mou la previsió de demà.</Text>
              </View>
            </>
          ) : null}
          <Separator />
          <Step
            title="Fatiga esperada demà"
            detail={
              forecast.reasons.length
                ? `${formatNumber(forecast.baseline, 1)} ${forecast.reasons.map((r) => formatSigned(r.contribution)).join(' ')} = ${formatNumber(forecast.expected, 1)}`
                : 'Igual que la teva fatiga habitual.'
            }
            valueText={formatNumber(forecast.expected, 1)}
            valueColor={color}
            from={0}
            to={forecast.expected}
            barColor={color}
            total
          />
          <View style={styles.axis}>
            <Label>0 · gens</Label>
            <Label>5</Label>
            <Label>esgotat · 10</Label>
          </View>
        </Card>
      </Section>

      {/* Week */}
      <Section title="La teva fatiga aquesta setmana">
        <Card style={{ padding: Spacing.lg }}>
          <WeekChart forecast={forecast} todayFatigue={todayCheckIn?.fatigue ?? null} checkIns={checkIns} />
        </Card>
      </Section>

      <Text style={styles.disclaimer}>
        Previsió orientativa, no és un diagnòstic. La temperatura ambient només és una aproximació de la temperatura
        corporal. Si tens símptomes nous o que duren més de 24 hores, contacta amb el teu equip clínic.
      </Text>
    </Screen>
  );
}

function ExplanationFooter({ forecast }: { forecast: FatigueForecast }) {
  const notes = [
    'Partim de la teva fatiga habitual i hi sumem el pes de cada factor. Els pesos surten d’un estudi amb 58 persones amb EM ' +
      `(ETH Zuric) i s’ajusten amb els teus registres: de moment, ${forecast.daysLearnt} ${forecast.daysLearnt === 1 ? 'dia' : 'dies'}.`,
  ];
  if (forecast.uncertainty) notes.push(forecast.uncertainty);
  if (forecast.missing.includes('temperatura')) {
    notes.push('Sense la temperatura de demà no podem tenir en compte la calor, el fred ni els canvis bruscos.');
  }
  if (forecast.missing.includes('registre')) {
    notes.push("Fes el registre d'avui per tenir en compte el son, l'estrès i l'activitat física.");
  }
  return <Label>{notes.join(' ')}</Label>;
}

function TemperatureCard({ state }: { state: WeatherState & { reload: () => void } }) {
  if (state.status === 'loading') {
    return (
      <Card style={[styles.tempCard, styles.tempSpacing]}>
        <ActivityIndicator />
        <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>Obtenint la temperatura de demà…</Text>
      </Card>
    );
  }
  if (state.status === 'error') {
    return (
      <Card style={[styles.tempCard, styles.tempSpacing, { alignItems: 'flex-start' }]}>
        <SFIcon icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off', web: 'wifi_off' }} size={20} color={Colors.orange} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={Type.subheadline}>No hem pogut obtenir la temperatura de demà.</Text>
          <Label>{state.error}</Label>
          <Button title="Torna-ho a provar" variant="tinted" onPress={state.reload} style={styles.bannerButton} />
        </View>
      </Card>
    );
  }
  const w = state.weather;
  const delta = Math.round(w.tMaxTomorrow - w.tMaxToday);
  const place = w.place ?? 'la teva zona';
  return (
    <View style={{ marginBottom: Spacing.xxl - 4 }}>
      <Card style={styles.tempCard}>
        <IconTile icon={{ ios: 'thermometer.medium', android: 'device_thermostat', web: 'device_thermostat' }} color={Colors.orange} />
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>Demà a {place}</Text>
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>
            Màxima {Math.round(w.tMaxTomorrow)} °C · mínima {Math.round(w.tMinTomorrow)} °C
          </Text>
        </View>
        <View style={styles.tempRight}>
          <Text style={styles.tempValue}>{Math.round(w.tMaxTomorrow)}°</Text>
          <Text style={[Type.caption1, { color: Math.abs(delta) >= 5 ? Colors.red : Colors.secondaryLabel, fontWeight: '600' }]}>
            {delta === 0 ? 'Igual que avui' : `${formatSigned(delta, 0)} °C vs avui`}
          </Text>
        </View>
      </Card>
      <Label style={styles.tempFooter}>
        {w.isDefaultPlace
          ? 'No tenim accés a la teva ubicació: fem servir Barcelona. '
          : 'Fem servir la teva ubicació aproximada (≈1 km), mai l’exacta. '}
        Temperatura: Open-Meteo.com.
      </Label>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={[Type.headline, { textTransform: 'capitalize' }]}>{value}</Text>
      <Label style={{ textAlign: 'center' }}>{label}</Label>
    </View>
  );
}

/**
 * One step of the explanation: the factor and how much it adds, with a 0–10 bar where the part already accumulated
 * is light grey and this step's push is coloured. The last row shows the result.
 */
function Step({
  icon,
  iconColor,
  title,
  detail,
  valueText,
  valueColor = Colors.label,
  from,
  to,
  barColor,
  total,
}: {
  icon?: Icon;
  iconColor?: string;
  title: string;
  detail: string;
  valueText: string;
  valueColor?: string;
  from: number;
  to: number;
  barColor: string;
  total?: boolean;
}) {
  const pct = (v: number) => Math.max(0, Math.min(10, v)) * 10;
  return (
    <View style={[styles.step, total && styles.stepTotal]}>
      <View style={styles.stepTop}>
        {icon ? <IconTile icon={icon} color={iconColor ?? Colors.gray} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={total ? Type.headline : Type.body}>{title}</Text>
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{detail}</Text>
        </View>
        <Text style={[styles.stepValue, { color: valueColor }, total && { fontSize: 28 }]}>{valueText}</Text>
      </View>
      <View style={[styles.stepTrack, total && { height: 14, borderRadius: 7 }]}>
        {Math.min(from, to) > 0 ? (
          <View style={[styles.stepBar, { left: 0, width: `${pct(Math.min(from, to))}%`, backgroundColor: '#D1D1D6' }]} />
        ) : null}
        <View
          style={[
            styles.stepBar,
            { left: `${pct(Math.min(from, to))}%`, width: `${Math.abs(pct(to) - pct(from))}%`, backgroundColor: barColor },
            to < from && { opacity: 0.45 },
          ]}
        />
      </View>
    </View>
  );
}

/** Six past days and today (check-ins; empty if not logged) and tomorrow (forecast with its range). */
function WeekChart({
  forecast,
  todayFatigue,
  checkIns,
}: {
  forecast: FatigueForecast;
  todayFatigue: number | null;
  checkIns: Record<string, { fatigue: number }>;
}) {
  const days = useMemo(() => {
    const today = startOfDay(new Date());
    const past = [6, 5, 4, 3, 2, 1].map((ago) => {
      const date = addDays(today, -ago);
      return { date, value: checkIns[dayKey(date)]?.fatigue ?? null, kind: 'past' as const };
    });
    return [
      ...past,
      { date: today, value: todayFatigue, kind: 'today' as const },
      { date: addDays(today, 1), value: forecast.expected, kind: 'tomorrow' as const },
    ];
  }, [forecast.expected, todayFatigue, checkIns]);

  const H = 120;
  return (
    <View>
      <View style={[styles.chart, { height: H }]}>
        {[2.5, 5, 7.5].map((g) => (
          <View key={g} style={[styles.gridLine, { bottom: (g / 10) * H }]} />
        ))}
        {days.map((d) => {
          const v = d.value;
          const color = v === null ? Colors.fill : fatigueColor(v);
          const isTomorrow = d.kind === 'tomorrow';
          return (
            <View key={d.date.toISOString()} style={styles.chartCol}>
              {isTomorrow ? (
                <View
                  style={[
                    styles.range,
                    { bottom: (forecast.low / 10) * H, height: ((forecast.high - forecast.low) / 10) * H, borderColor: color },
                  ]}
                />
              ) : null}
              {v === null ? (
                <View style={[styles.chartBar, styles.emptyBar, { height: 16 }]} />
              ) : (
                <View
                  style={[
                    styles.chartBar,
                    { height: Math.max(4, (v / 10) * H), backgroundColor: color },
                    isTomorrow && { opacity: 0.45 },
                  ]}
                />
              )}
            </View>
          );
        })}
      </View>
      <View style={styles.chartLabels}>
        {days.map((d) => (
          <Text key={d.date.toISOString()} style={[styles.chartLabel, d.kind !== 'past' && { color: Colors.label, fontWeight: '600' }]}>
            {d.kind === 'today' ? 'Avui' : d.kind === 'tomorrow' ? 'Demà' : weekdayInitial(d.date)}
          </Text>
        ))}
      </View>
      <Label style={{ marginTop: Spacing.sm }}>
        Demà es mostra més clar, amb l&apos;interval probable (80%). Els dies sense registre surten buits.
      </Label>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Tints.yellow,
    borderRadius: Radius.card,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  bannerButton: { alignSelf: 'flex-start', minHeight: 34, paddingHorizontal: Spacing.md, borderRadius: 999 },
  tempCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    minHeight: 64,
  },
  tempSpacing: { marginBottom: Spacing.xxl - 4 },
  tempRight: { alignItems: 'flex-end' },
  tempValue: { fontFamily: Fonts.rounded, fontSize: 30, lineHeight: 34, fontWeight: '600', color: Colors.label },
  tempFooter: { marginTop: 7, paddingHorizontal: Spacing.lg },
  hero: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.md, marginBottom: Spacing.xxl - 4 },
  heroEyebrow: { color: Colors.secondaryLabel, fontWeight: '600', letterSpacing: 0.4 },
  heroText: { textAlign: 'center', color: Colors.secondaryLabel },
  heroFacts: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    marginTop: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.separator,
  },
  fact: { flex: 1, alignItems: 'center', gap: 2 },
  factDivider: { width: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  step: { paddingHorizontal: Spacing.lg, paddingVertical: 12, gap: 10 },
  stepTotal: { backgroundColor: '#FAFAFC' },
  stepTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepValue: { fontFamily: Fonts.rounded, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stepTrack: { height: 8, borderRadius: 4, backgroundColor: Colors.fill, overflow: 'hidden' },
  stepBar: { position: 'absolute', top: 0, bottom: 0 },
  noFactors: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: 12 },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    backgroundColor: '#FAFAFC',
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  chartCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  chartBar: { width: '70%', maxWidth: 28, borderRadius: 6 },
  emptyBar: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.tertiaryLabel },
  range: { position: 'absolute', width: '86%', maxWidth: 34, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed' },
  chartLabels: { flexDirection: 'row', gap: Spacing.sm, marginTop: 6 },
  chartLabel: { flex: 1, textAlign: 'center', ...Type.caption1, color: Colors.secondaryLabel },
  disclaimer: { ...Type.footnote, color: Colors.secondaryLabel, textAlign: 'center', paddingHorizontal: Spacing.lg },
});
