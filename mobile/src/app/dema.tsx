/**
 * Screen 2 · "Demà": expected fatigue for tomorrow and the reasons behind it (R2 + R3).
 * Tomorrow's temperature is real (Open-Meteo, person's coarse location, fetched when the app opens). The fatigue number
 * and its explanation come from the personal model (`lib/forecast.ts` → `lib/risk-model.ts`, docs/07-risk-model.md).
 */
import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

import { FatigueRing } from '@/components/fatigue-ring';
import { RelapseAlert } from '@/components/relapse-alert';
import { Button, Card, ExampleDataBadge, Label, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Spacing, Tints, Type, inkOf, withAlpha } from '@/constants/theme';
import {
  contributionStrength,
  FATIGUE_BAR_COLOR,
  pseudoRelapseRisk,
  type FatigueForecast,
  type ForecastReason,
  type TomorrowWeather,
} from '@/data/factors';
import { formatShortDate, weekdayInitial } from '@/lib/dates';
import { RECOVERY_NORMAL_RUN } from '@/lib/risk-model';
import { CONFIDENCE_DAYS, getForecast, getRelapseRecovery, getUsualFatigue, getWeek, type WeekDay } from '@/lib/forecast';
import { formatNumber, formatSigned } from '@/lib/format';
import { useAppData } from '@/lib/store';

export default function TomorrowScreen() {
  // The weather is fetched (and saved for the model) by the app store when the app opens, not by this screen.
  const { todayCheckIn, checkIns, today, weatherLog, weather, demo } = useAppData();

  // Null until the model has every input: today's check-in and today's and tomorrow's temperature.
  const forecast = useMemo(
    () => getForecast({ weather: weather.weather, todayKey: today, checkIns, weatherLog }),
    [weather.weather, today, checkIns, weatherLog],
  );
  const usual = useMemo(() => getUsualFatigue(checkIns, weatherLog, today), [checkIns, weatherLog, today]);
  const week = useMemo(() => getWeek(checkIns, weatherLog, today, forecast), [checkIns, weatherLog, today, forecast]);
  const recovery = useMemo(() => getRelapseRecovery(checkIns, today), [checkIns, today]);

  return (
    <Screen title="Demà" accessory={demo ? <ExampleDataBadge /> : undefined}>
      {recovery ? (
        <Card style={styles.recovery}>
          <SFIcon icon={{ ios: 'info.circle.fill', android: 'info', web: 'info' }} size={20} color={Colors.indigo} />
          <Text style={[Type.footnote, { flex: 1 }]}>
            El dia {formatShortDate(recovery.lastRelapse, false)} vas indicar símptomes d&apos;un possible brot. Fins al dia{' '}
            {formatShortDate(recovery.until, false)} l&apos;app no aprèn dels teus registres, perquè la recuperació d&apos;un brot no és un
            pseudobrot. Si abans la teva fatiga torna al nivell d&apos;abans del brot durant {RECOVERY_NORMAL_RUN} dies seguits, tornarà a
            aprendre.
          </Text>
        </Card>
      ) : null}
      {todayCheckIn?.relapseSymptoms ? (
        <RelapseAlert />
      ) : forecast ? (
        <ForecastView forecast={forecast} weather={weather.weather} />
      ) : !todayCheckIn ? (
        <Card style={styles.waiting}>
          <SFIcon icon={{ ios: 'square.and.pencil', android: 'edit_note', web: 'edit_note' }} size={34} color={Colors.blue} />
          <Text style={[Type.headline, { textAlign: 'center' }]}>Fes el registre d&apos;avui per veure la previsió de demà</Text>
          <Text style={[Type.subheadline, styles.waitingText]}>
            La previsió necessita la teva fatiga, el son, l&apos;estrès i l&apos;activitat física d&apos;avui.
          </Text>
          <Button title="Fes el registre" onPress={() => router.navigate('/')} style={styles.waitingButton} />
        </Card>
      ) : weather.status === 'error' ? (
        <Card style={styles.waiting}>
          <SFIcon icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off', web: 'wifi_off' }} size={34} color={Colors.orange} />
          <Text style={[Type.headline, { textAlign: 'center' }]}>No hem pogut obtenir la temperatura de demà</Text>
          <Text style={[Type.subheadline, styles.waitingText]}>Sense ella no podem fer la previsió.</Text>
          <Button title="Torna-ho a provar" variant="tinted" onPress={weather.reload} style={styles.waitingButton} />
        </Card>
      ) : (
        <Card style={styles.waiting}>
          <ActivityIndicator />
          <Text style={[Type.subheadline, styles.waitingText]}>Obtenint la temperatura de demà…</Text>
        </Card>
      )}

      {/* Week */}
      <Section title="La teva fatiga aquesta setmana">
        <Card style={{ padding: Spacing.lg }}>
          <WeekChart days={week} />
        </Card>
      </Section>

      {/* Usual fatigue: the starting point the factors are added to */}
      <Section
        footer={
          !usual.fromPopulation
            ? 'La mitjana dels teus últims 90 dies amb registre, sense l’efecte de la temperatura. La previsió parteix d’aquest valor i hi suma el pes de cada factor.'
            : 'Encara tens pocs registres: fem servir la mitjana de persones amb EM. La previsió parteix d’aquest valor i hi suma el pes de cada factor.'
        }>
        <Card style={styles.usualCard}>
          <View style={[styles.usualIcon, { backgroundColor: Tints.orange }]}>
            <SFIcon icon={{ ios: 'person.fill', android: 'person', web: 'person' }} size={18} color={Colors.orange} />
          </View>
          <Text style={[Type.body, { flex: 1 }]}>La teva fatiga habitual</Text>
          <Text style={[styles.usualValue, { color: Colors.label }]}>{formatNumber(usual.usual, 1)}</Text>
          <Label>/10</Label>
        </Card>
      </Section>

    </Screen>
  );
}

/** Where tomorrow's temperature comes from, with the attribution Open-Meteo's licence (CC BY 4.0) asks for. */
function weatherSource(weather: TomorrowWeather | null): string {
  const credit = 'Dades meteorològiques: Open-Meteo.com.';
  if (!weather) return credit;
  if (weather.isDefaultPlace) return `Temperatura de ${weather.place ?? 'Barcelona'}: no tenim permís per saber la teva ubicació. ${credit}`;
  return `Temperatura de ${weather.place ?? 'la teva zona'}. ${credit}`;
}

/** The forecast and its reasons; only shown when the model has every input. */
function ForecastView({ forecast, weather }: { forecast: FatigueForecast; weather: TomorrowWeather | null }) {
  const { color, label } = forecast.level;
  // Every input added to the usual fatigue, most influential first ("other" = clamping to the 0–10 scale, left out).
  const reasons = forecast.reasons.filter((r) => r.id !== 'other');
  return (
    <>
      <Card style={styles.hero}>
        <Text style={[Type.subheadline, styles.heroEyebrow]}>FATIGA ESPERADA</Text>
        <FatigueRing value={forecast.expected} color={color} />
        <Text style={[Type.title2, { color: inkOf(color), textAlign: 'center' }]}>{label}</Text>
        <PseudoRelapse risk={forecast.risk} />
      </Card>

      {/* Two small cards side by side, under the expected fatigue */}
      <View style={styles.stats}>
        <Stat title="Interval" value={`${formatNumber(forecast.low, 1)} – ${formatNumber(forecast.high, 1)}`}>
          <RangeBar low={forecast.low} high={forecast.high} expected={forecast.expected} color={color} />
          <Label>Hi ha un 80 % de probabilitat de quedar dins d&apos;aquest marge.</Label>
        </Stat>
        <Stat title="Confiança" value={forecast.confidence}>
          <ConfidenceMeter level={forecast.confidence} />
          <Label>{confidenceNote(forecast.daysLearnt)}</Label>
        </Stat>
      </View>

      <Section title="Per què aquesta previsió?" footer={weatherSource(weather)}>
        <Card>
          {reasons.map((reason, i) => (
            <View key={reason.id}>
              {i > 0 ? <Separator inset={54} /> : null}
              <ReasonBullet reason={reason} />
            </View>
          ))}
        </Card>
      </Section>
    </>
  );
}

/**
 * One factor: its check-in icon as the bullet, its name and, small and grey, how it is today. On the right, how much it
 * weighed and its points, small. Three cases: a clear effect (same labels as Desencadenants), "Efecte no clar" (present
 * today, but the model does not yet know how it affects the person) and "Sense efecte demà" (as usual today: adds nothing).
 */
function ReasonBullet({ reason }: { reason: ForecastReason }) {
  // A clear weight that adds 0.0 points tomorrow (a tiny input) reads as no effect, not as "Efecte no clar".
  const none = reason.status === 'none' || (reason.status === 'effect' && reason.contribution === 0);
  const strength =
    none
      ? { label: 'Sense efecte demà', color: Colors.gray }
      : reason.status === 'effect'
      ? contributionStrength(reason.contribution)
      : { label: 'Efecte no clar', color: Colors.gray };
  const textColor = inkOf(strength.color);
  return (
    <View style={styles.bullet}>
      <View style={[styles.bulletIcon, none && { opacity: 0.45 }]}>
        <SFIcon icon={reason.icon} size={22} color={reason.color} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={[Type.body, none && { color: Colors.secondaryLabel }]}>{reason.title}</Text>
        <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{reason.detail}</Text>
      </View>
      <View style={styles.bulletRight}>
        {none ? (
          <Text style={[styles.strengthText, { color: Colors.secondaryLabel, paddingVertical: 2 }]}>{strength.label}</Text>
        ) : (
          <View style={[styles.strengthTag, { backgroundColor: withAlpha(strength.color, 0.35) }]}>
            <Text style={[styles.strengthText, { color: textColor }]}>{strength.label}</Text>
          </View>
        )}
        <Text style={styles.weight}>{`${formatSigned(reason.contribution)} punts`}</Text>
      </View>
    </View>
  );
}

/** A small card with a title (same style as the other cards' titles), one value and what explains it. */
function Stat({ title, value, children }: { title: string; value: string; children: ReactNode }) {
  return (
    <Card style={styles.stat}>
      <Text style={styles.statTitle}>{title.toUpperCase()}</Text>
      <Text style={styles.statValue}>{value.charAt(0).toUpperCase() + value.slice(1)}</Text>
      <View style={styles.statBody}>{children}</View>
    </Card>
  );
}

/** What tomorrow's forecast means for a pseudo-relapse (temporary worsening, under 24 h), in the hero card. */
const PSEUDO_RELAPSE_NOTE: Record<string, string> = {
  alt: 'Demà podria ser un dia de fatiga alta: un empitjorament temporal, de menys de 24 hores, dels símptomes que ja tens.',
  moderat: 'Demà podries notar més fatiga del normal. Si passa, sol durar menys de 24 hores.',
  baix: 'No s’espera que els teus símptomes empitjorin demà.',
};

function PseudoRelapse({ risk }: { risk: number }) {
  const r = pseudoRelapseRisk(risk);
  return (
    <View style={styles.pseudo}>
      <View style={styles.pseudoRow}>
        <Text style={Type.subheadline}>Risc de pseudobrot</Text>
        <View style={[styles.strengthTag, { backgroundColor: withAlpha(r.color, 0.35) }]}>
          <Text style={[styles.strengthText, { color: inkOf(r.color) }]}>{r.label[0].toUpperCase() + r.label.slice(1)}</Text>
        </View>
      </View>
      <Label style={{ textAlign: 'center' }}>{PSEUDO_RELAPSE_NOTE[r.label]}</Label>
    </View>
  );
}

/** The 80% interval on the 0–10 scale, with a mark at the expected fatigue. */
function RangeBar({ low, high, expected, color }: { low: number; high: number; expected: number; color: string }) {
  const pct = (v: number) => `${Math.max(0, Math.min(10, v)) * 10}%` as const;
  return (
    <View>
      <View style={styles.rangeTrack}>
        <View style={[styles.rangeBand, { left: pct(low), width: pct(high - low), backgroundColor: withAlpha(color, 0.45) }]} />
        <View style={[styles.rangeMark, { left: pct(expected), backgroundColor: color }]} />
      </View>
      <View style={styles.rangeScale}>
        <Label>0</Label>
        <Label>10</Label>
      </View>
    </View>
  );
}

const CONFIDENCE_LEVELS = ['baixa', 'mitjana', 'alta'] as const;

/** Three steps (baixa, mitjana, alta), filled up to the current level. */
function ConfidenceMeter({ level }: { level: FatigueForecast['confidence'] }) {
  const n = CONFIDENCE_LEVELS.indexOf(level) + 1;
  return (
    <View>
      <View style={styles.meter}>
        {CONFIDENCE_LEVELS.map((l, i) => (
          <View key={l} style={[styles.meterStep, { backgroundColor: i < n ? Colors.blue : Colors.fill }]} />
        ))}
      </View>
      <View style={styles.rangeScale}>
        <Label>Baixa</Label>
        <Label>Alta</Label>
      </View>
    </View>
  );
}

/** How many days the model has learnt from and, if not yet "alta", how many it needs for the next level. */
function confidenceNote(days: number): string {
  const learnt = `Ha après de ${days} ${days === 1 ? 'dia teu' : 'dies teus'}.`;
  if (days < CONFIDENCE_DAYS.medium) return `${learnt} Amb ${CONFIDENCE_DAYS.medium} passarà a mitjana.`;
  if (days < CONFIDENCE_DAYS.high) return `${learnt} Amb ${CONFIDENCE_DAYS.high} passarà a alta.`;
  return learnt;
}

/** Round blue dots: the week's mean, distinct from the coloured bars and the grey grid lines. */
const MEAN_DOTS = { stroke: Colors.blue, strokeWidth: 2.4, strokeLinecap: 'round', strokeDasharray: '0.1 5' } as const;

/** A bar filled with diagonal stripes: a forecast, not a logged value. */
function HatchedBar({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: withAlpha(color, 0.18), borderWidth: 1.5, borderColor: color }]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern id="tomorrow-hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Line x1={0} y1={0} x2={0} y2={6} stroke={color} strokeWidth={2.5} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tomorrow-hatch)" />
      </Svg>
    </View>
  );
}

/**
 * The last six days, today and tomorrow: grey bars, red on high-fatigue days (the same rule and colours as Historial),
 * tomorrow's forecast striped, and a dotted line at the mean of the logged days.
 */
function WeekChart({ days }: { days: WeekDay[] }) {
  const logged = days.filter((d) => d.kind !== 'tomorrow' && d.value !== null).map((d) => d.value as number);
  const mean = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
  const hasForecast = days.some((d) => d.kind === 'tomorrow' && d.value !== null);

  const H = 120;
  const meanY = mean === null ? 0 : H - (mean / 10) * H;
  return (
    <View>
      <View style={[styles.chart, { height: H }]}>
        {[2.5, 5, 7.5].map((g) => (
          <View key={g} style={[styles.gridLine, { bottom: (g / 10) * H }]} />
        ))}
        {days.map((d) => {
          const v = d.value;
          const color = d.high ? Colors.red : FATIGUE_BAR_COLOR;
          const height = v === null ? 0 : Math.max(4, (v / 10) * H);
          return (
            <View key={d.date.toISOString()} style={styles.chartCol}>
              {v === null ? (
                <View style={[styles.chartBar, styles.emptyBar, { height: 16 }]} />
              ) : d.kind === 'tomorrow' ? (
                <HatchedBar color={color} style={[styles.chartBar, { height }]} />
              ) : (
                <View style={[styles.chartBar, { height, backgroundColor: color }]} />
              )}
            </View>
          );
        })}
        {mean !== null ? (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
            <Line x1="3" x2="100%" y1={meanY} y2={meanY} {...MEAN_DOTS} />
          </Svg>
        ) : null}
      </View>
      <View style={styles.chartLabels}>
        {days.map((d) => (
          <Text key={d.date.toISOString()} style={[styles.chartLabel, d.kind !== 'past' && { color: Colors.label, fontWeight: '600' }]}>
            {d.kind === 'today' ? 'Avui' : d.kind === 'tomorrow' ? 'Demà' : weekdayInitial(d.date)}
          </Text>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendRow}>
          <LegendSwatch color={FATIGUE_BAR_COLOR} label="Fatiga" />
          <LegendSwatch color={Colors.red} label="Fatiga alta" />
          {hasForecast ? (
            <View style={styles.legendItem}>
              <HatchedBar color={FATIGUE_BAR_COLOR} style={styles.legendHatch} />
              <Label>Previsió</Label>
            </View>
          ) : null}
        </View>
        {mean !== null ? (
          <View style={styles.legendItem}>
            <Svg width={22} height={6}>
              <Line x1="3" x2="22" y1="3" y2="3" {...MEAN_DOTS} />
            </Svg>
            <Label>Mitjana setmanal: {formatNumber(mean, 1)}</Label>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <Label>{label}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  recovery: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, marginBottom: Spacing.lg },
  pseudo: { alignSelf: 'stretch', alignItems: 'center', gap: 6, marginTop: Spacing.sm, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.separator },
  pseudoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  waiting: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.md, marginBottom: Spacing.xxl - 4 },
  waitingText: { textAlign: 'center', color: Colors.secondaryLabel },
  waitingButton: { alignSelf: 'stretch', marginTop: Spacing.sm },
  hero: { alignItems: 'center', padding: Spacing.xl, gap: Spacing.md, marginBottom: Spacing.md },
  // Same place and style as the other cards' titles (top-left, bold): the hero has more padding, so it is pulled back.
  heroEyebrow: {
    alignSelf: 'flex-start',
    color: Colors.label,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginLeft: Spacing.lg - Spacing.xl,
    marginTop: Spacing.md - Spacing.xl,
  },
  stats: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.xxl - 4 },
  stat: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  statTitle: { ...Type.subheadline, fontWeight: '700', color: Colors.label, letterSpacing: 0.3 },
  statBody: { gap: Spacing.sm },
  rangeTrack: { height: 10, borderRadius: 5, backgroundColor: Colors.fill, overflow: 'hidden' },
  rangeBand: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  rangeMark: { position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1.5, borderRadius: 1.5 },
  rangeScale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  meter: { flexDirection: 'row', gap: 4 },
  meterStep: { flex: 1, height: 10, borderRadius: 5 },
  statValue: { fontFamily: Fonts.rounded, fontSize: 24, fontWeight: '700', color: Colors.label, fontVariant: ['tabular-nums'] },
  bullet: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 11 },
  bulletIcon: { width: 26, alignItems: 'center' },
  bulletRight: { alignItems: 'flex-end', gap: 3 },
  strengthTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  strengthText: { ...Type.caption1, fontWeight: '600' },
  weight: { ...Type.caption2, color: Colors.secondaryLabel, fontVariant: ['tabular-nums'] },
  usualCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  usualIcon: { width: 30, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  usualValue: { fontFamily: Fonts.rounded, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  legend: { marginTop: Spacing.sm, gap: 4 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendHatch: { width: 14, height: 10, borderRadius: 3 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  chartCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  chartBar: { width: '70%', maxWidth: 28, borderRadius: 6 },
  emptyBar: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.tertiaryLabel },
  chartLabels: { flexDirection: 'row', gap: Spacing.sm, marginTop: 6 },
  chartLabel: { flex: 1, textAlign: 'center', ...Type.caption1, color: Colors.secondaryLabel },
});
