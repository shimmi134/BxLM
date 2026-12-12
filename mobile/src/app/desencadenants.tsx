/**
 * Screen 3 · "Historial" (route `desencadenants`): how much each factor affects this person and the high-fatigue
 * episodes with the conditions they happened in. Exportable as a PDF for the clinical team.
 * Numbers come from the personal model (`lib/forecast.ts` → `lib/risk-model.ts`). With few check-ins the person can load a
 * simulated patient (demo mode) to see how it works.
 */
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { SlidingSegmented } from '@/components/sliding-segmented';
import { Badge, Button, Card, ExampleDataBadge, Label, Screen, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Ink, Spacing, Type, inkOf, withAlpha } from '@/constants/theme';
import {
  FACTOR_TIPS,
  FATIGUE_BAR_COLOR,
  strengthOf,
  type HighFatigueEpisode,
  type ReportPeriod,
  type TriggerFactor,
  type TriggersReport,
} from '@/data/factors';
import { formatLongDate, formatShortDate, parseDayKey } from '@/lib/dates';
import { exportPdf } from '@/lib/export-pdf';
import { getTriggersReport } from '@/lib/forecast';
import { RELAPSE_RECOVERY_DAYS } from '@/lib/risk-model';
import { formatNumber, formatSigned } from '@/lib/format';
import { buildTriggersReportHtml } from '@/lib/report-html';
import { useAppData } from '@/lib/store';
import { trendGeometry } from '@/lib/trend';

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: '90d', label: '90 dies' },
  { value: '1y', label: '1 any' },
  { value: 'max', label: 'Màx' },
];

const PERIOD_TITLE: Record<ReportPeriod, string> = {
  '90d': 'Últims 90 dies',
  '1y': 'Últim any',
  max: "Tot l'historial",
};

export default function TriggersScreen() {
  const { checkIns, weatherLog, demo, setDemo, today } = useAppData();
  // `period` moves the picker at once; the report (which re-learns the model, ~0.1 s) follows once the highlight has
  // finished sliding, so the animation is not frozen by the calculation.
  const [period, setPeriod] = useState<ReportPeriod>('90d');
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('90d');
  const choosePeriod = (p: ReportPeriod) => {
    setPeriod(p);
    setTimeout(() => setReportPeriod(p), 280);
  };
  const report = useMemo(
    () =>
      getTriggersReport(
        checkIns,
        weatherLog,
        parseDayKey(today),
        demo ? 'Pacient simulat' : 'Sense codi',
        demo,
        reportPeriod,
      ),
    [checkIns, weatherLog, demo, today, reportPeriod],
  );
  const [exporting, setExporting] = useState(false);
  const factors = useMemo(() => [...report.factors].sort((a, b) => b.effect - a.effect), [report]);
  // The factor whose chart is open (one at a time).
  const [openFactor, setOpenFactor] = useState<TriggerFactor['id'] | null>(null);

  const onExport = async () => {
    setExporting(true);
    try {
      await exportPdf(buildTriggersReportHtml(report), 'Informe de desencadenants');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (Platform.OS === 'web') window.alert(`No s'ha pogut exportar: ${message}`);
      else Alert.alert("No s'ha pogut exportar", message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen
      title="Historial"
      accessory={demo ? <ExampleDataBadge /> : undefined}>
      <SlidingSegmented
        options={PERIODS}
        value={period}
        onChange={choosePeriod}
        accessibilityLabel="Període de l'historial"
      />

      <DemoCard demo={demo} daysLearnt={report.daysLearnt} onChange={setDemo} />

      <Button
        title={exporting ? 'Preparant el PDF…' : 'Exporta l’informe per al metge (PDF)'}
        icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'picture_as_pdf' }}
        onPress={onExport}
        disabled={exporting}
        style={{ marginBottom: Spacing.xxl - 4 }}
      />

      {/* The period's numbers and its daily chart, in one card */}
      <Section title={PERIOD_TITLE[reportPeriod]}>
        <Card style={{ padding: Spacing.lg, paddingTop: Spacing.sm }}>
          <View style={styles.kpis}>
            <Kpi value={`${report.daysLogged}`} label="dies registrats" />
            <Kpi value={report.daysLogged ? formatNumber(report.meanFatigue, 1) : '—'} label="fatiga mitjana" />
            <Kpi value={`${report.episodes.length}`} label="dies de fatiga alta" color={Ink.red} />
          </View>
          <Timeline report={report} />
        </Card>
      </Section>

      <Section
        title="Com t'afecta cada factor"
        footer="Els punts indiquen quant sol pujar la teva fatiga quan hi ha aquest factor, comparat amb un dia normal per a tu. L'app ho aprèn dels teus registres i ho afina amb cada dia nou. Toca un factor per veure com ha canviat. Els consells són orientatius.">
        <Card>
          {factors.map((f, i) => (
            <View key={f.id}>
              {i > 0 ? <Separator inset={54} /> : null}
              <FactorRow
                factor={f}
                open={openFactor === f.id}
                onPress={() => setOpenFactor((cur) => (cur === f.id ? null : f.id))}
              />
              {openFactor === f.id ? <EffectTrend factor={f} report={report} /> : null}
            </View>
          ))}
        </Card>
      </Section>

      <Section
        title="Dies de fatiga alta"
        footer={`Aquí tens els dies en què vas estar més cansat/da: ${report.threshold}/10 o més, o ${formatNumber(report.deltaThreshold, 1)} punts per sobre del que és normal per a tu. En vermell, el que aquell dia (o el dia abans) et podria haver afectat. Un dia de fatiga alta no vol dir que tinguis un brot, però si tens símptomes nous o que et duren més de 24 hores, parla amb el teu equip clínic.`}>
        <Card>
          {report.episodes.map((e, i) => (
            <View key={e.date.toISOString()}>
              {i > 0 ? <Separator /> : null}
              <EpisodeRow episode={e} factors={report.factors} />
            </View>
          ))}
          {report.episodes.length === 0 ? (
            <View style={styles.emptyEpisodes}>
              <SFIcon icon={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }} size={22} color={Colors.green} />
              <Text style={[Type.subheadline, { flex: 1, color: Colors.secondaryLabel }]}>
                {report.daysLogged === 0
                  ? 'Encara no hi ha registres en aquest període. Quan facis el registre diari, aquí veuràs els dies de més fatiga.'
                  : 'Cap dia de fatiga alta en aquest període.'}
              </Text>
            </View>
          ) : null}
        </Card>
      </Section>

      {report.relapseDays.length ? (
        <Section
          title="Possibles brots"
          footer={`Dies en què vas indicar símptomes nous o de més de 24 hores. Un brot no és un pseudobrot: aquests dies i la recuperació (fins a ${RELAPSE_RECOVERY_DAYS} dies, menys si la fatiga torna abans al nivell d'abans del brot) no compten com a fatiga alta i l'app no n'aprèn. Comenta'ls amb el teu equip clínic.`}>
          <Card>
            {report.relapseDays.map((d, i) => (
              <View key={d.toISOString()}>
                {i > 0 ? <Separator inset={54} /> : null}
                <View style={styles.factor}>
                  <View style={styles.factorIcon}>
                    <SFIcon icon={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }} size={20} color={Colors.red} />
                  </View>
                  <Text style={[Type.body, { flex: 1 }]}>{formatLongDate(d)}</Text>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

/** Demo mode switch: with few check-ins, show a simulated patient so the model has something to learn from. */
function DemoCard({ demo, daysLearnt, onChange }: { demo: boolean; daysLearnt: number; onChange: (on: boolean) => void }) {
  if (!demo && daysLearnt >= 14) return null;
  return (
    <Card style={styles.demoCard}>
      <Text style={Type.subheadline}>
        {demo
          ? 'Estàs veient un pacient simulat (120 dies inventats, sensible a la calor i al mal son) per veure com aprèn el model. Les teves dades es mantenen.'
          : `El model encara té pocs dies teus per aprendre (${daysLearnt}). Pots veure com funciona amb un pacient simulat.`}
      </Text>
      <Button
        title={demo ? 'Torna a les meves dades' : 'Mostra un pacient d’exemple'}
        variant="tinted"
        onPress={() => onChange(!demo)}
        style={styles.demoButton}
      />
    </Card>
  );
}

function Kpi({ value, label, color = Colors.label }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Label style={{ textAlign: 'center' }}>{label}</Label>
    </View>
  );
}

/**
 * The grey line under a factor: a tip only when it clearly raises your fatigue. Same rules as `strengthOf`
 * (unclear = its 90% interval includes 0).
 */
function factorNote(factor: TriggerFactor): string {
  if (factor.low <= 0 && factor.high >= 0) return 'De moment no s’hi veu cap efecte clar en tu.';
  if (factor.effect <= 0) return 'Amb les teves dades, no t’augmenta la fatiga.';
  return FACTOR_TIPS[factor.id];
}

/**
 * One factor, laid out like the reasons on "Demà": its icon as the bullet, its name and, small and grey, a tip to lower it.
 * On the right, how much it affects you (same labels as before) and its points, small.
 */
function FactorRow({ factor, open, onPress }: { factor: TriggerFactor; open: boolean; onPress: () => void }) {
  const s = strengthOf(factor);
  const textColor = inkOf(s.color);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityHint="Mostra com ha canviat l'efecte en el període"
      style={({ pressed }) => [styles.factor, pressed && { backgroundColor: Colors.fill }]}>
      <View style={styles.factorIcon}>
        <SFIcon icon={factor.icon} size={22} color={factor.color} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={Type.body}>{factor.name}</Text>
        <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{factorNote(factor)}</Text>
      </View>
      <View style={styles.factorRight}>
        <View style={[styles.strengthTag, { backgroundColor: withAlpha(s.color, 0.35) }]}>
          <Text style={[styles.strengthText, { color: textColor }]}>{s.label}</Text>
        </View>
        <Text style={styles.points}>{`${formatSigned(factor.effect)} punts`}</Text>
      </View>
      <SFIcon
        icon={open ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
        size={14}
        color={Colors.tertiaryLabel}
      />
    </Pressable>
  );
}

/** How the factor's effect (points) changed over the chosen period: one minimal line on a scale that fits it, with labelled ticks. */
function EffectTrend({ factor, report }: { factor: TriggerFactor; report: TriggersReport }) {
  const [width, setWidth] = useState(0);
  const H = 96;
  const AXIS = 34; // right gutter for the tick labels
  const g = width > 0 ? trendGeometry(factor.trend, 2, 6, width - AXIS - 6, H - 12) : null;
  const ink = inkOf(factor.color);
  return (
    <View style={styles.trend}>
      <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: H }}>
        {g ? (
          <Svg width={width} height={H} accessibilityLabel={`Evolució de l'efecte de ${factor.name}, en punts`}>
            {g.ticks.map((t) => (
              <Line
                key={`l${t.value}`}
                x1={1}
                x2={width - AXIS}
                y1={t.y}
                y2={t.y}
                stroke={t.value === 0 ? '#8E8E93' : '#C7C7CC'}
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeDasharray="0.1 4"
              />
            ))}
            {g.ticks.map((t) => (
              <SvgText key={`t${t.value}`} x={width} y={t.y + 3.5} fontSize={10} fill={Colors.secondaryLabel} textAnchor="end">
                {formatSigned(t.value, g.decimals)}
              </SvgText>
            ))}
            <Path d={g.path} fill="none" stroke={ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={g.end.x} cy={g.end.y} r={3} fill={ink} />
          </Svg>
        ) : null}
      </View>
      <View style={[styles.timelineLabels, { paddingRight: AXIS, marginTop: 2 }]}>
        <Label>{formatShortDate(report.periodStart, false)}</Label>
        <Label>Avui</Label>
      </View>
      <Label style={{ marginTop: 2 }}>Efecte en punts de fatiga, segons el que l&apos;app sabia cada dia.</Label>
    </View>
  );
}

function EpisodeRow({ episode: e, factors }: { episode: HighFatigueEpisode; factors: TriggerFactor[] }) {
  const present = factors.filter((f) => f.presentOn(e));
  const has = (id: string) => present.some((f) => f.id === id);
  const title = formatLongDate(e.date);
  return (
    <View style={styles.episode}>
      <View style={styles.episodeTop}>
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>{title.charAt(0).toUpperCase() + title.slice(1)}</Text>
          <Text style={[Type.caption1, { color: Colors.secondaryLabel }]}>
            {e.usualFromPopulation
              ? `Encara tenies pocs registres: comparat amb la mitjana de persones amb EM (${formatNumber(e.usual, 1)})`
              : `La teva fatiga habitual era ${formatNumber(e.usual, 1)}`}
          </Text>
        </View>
        <View style={styles.fatiguePill}>
          <Text style={styles.fatiguePillText}>{e.fatigue}/10</Text>
        </View>
      </View>
      <View style={styles.conditions}>
        <Condition label="Fatiga dia ant." value={e.fatiguePrev === null ? '—' : `${e.fatiguePrev}/10`} flagged={has('fatigue-prev')} />
        <Condition
          label="Màxima"
          value={e.tMax === null ? '—' : `${e.tMax} °C${e.tMaxDelta === null ? '' : ` (${formatSigned(e.tMaxDelta, 0)})`}`}
          flagged={has('heat') || has('temp-change')}
        />
        <Condition label="Mínima" value={e.tMin === null ? '—' : `${e.tMin} °C`} flagged={has('cold')} />
        <Condition label="Son dia ant." value={e.sleepPrev === null ? '—' : `${e.sleepPrev}/10`} flagged={has('sleep')} />
        <Condition label="Estrès dia ant." value={e.stressPrev === null ? '—' : `${e.stressPrev}/10`} flagged={has('stress')} />
        <Condition label="Activitat dia ant." value={e.activityPrev === null ? '—' : `${e.activityPrev}/10`} flagged={has('activity')} />
      </View>
      <View style={styles.chips}>
        {present.length ? (
          present.map((f) => <Badge key={f.id} label={f.name} color={f.color} />)
        ) : (
          <Label>Cap factor conegut</Label>
        )}
      </View>
    </View>
  );
}

function Condition({ label, value, flagged }: { label: string; value: string; flagged?: boolean }) {
  return (
    <View style={styles.condition}>
      <Text style={[Type.caption1, { color: Colors.secondaryLabel }]}>{label}</Text>
      <Text style={[Type.subheadline, { fontWeight: '600', fontVariant: ['tabular-nums'] }, flagged && { color: Ink.red }]}>
        {value}
      </Text>
    </View>
  );
}

/** Daily fatigue (bars, red when high). */
function Timeline({ report }: { report: TriggersReport }) {
  const [width, setWidth] = useState(0);
  const H = 130;
  const TOP = 6; // room for the "10" label
  const BOTTOM = 5; // room for the "0" label
  const AXIS = 22; // right gutter for the 0 / 5 / 10 labels
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const n = report.daily.length;
  const plotW = Math.max(0, width - AXIS);
  const step = plotW / n;
  const yF = (v: number) => H - BOTTOM - (v / 10) * (H - TOP - BOTTOM);

  return (
    <View>
      <View onLayout={onLayout} style={{ height: H }}>
        {width > 0 ? (
          <Svg width={width} height={H}>
            {/* Fatigue scale on the right, with faint guide lines */}
            {[0, 5, 10].map((g) => (
              // Small grey dots behind the bars: readable as guides, not mistaken for data, not loud.
              <Line
                key={`g${g}`}
                x1={1}
                // up to just before its number (about 6 px per digit at this size)
                x2={width - String(g).length * 6 - 4}
                y1={yF(g)}
                y2={yF(g)}
                stroke="#AEAEB2"
                strokeWidth={1.2}
                strokeLinecap="round"
                strokeDasharray="0.1 4"
              />
            ))}
            {[0, 5, 10].map((g) => (
              <SvgText key={`t${g}`} x={width} y={yF(g) + 3.5} fontSize={10} fill={Colors.secondaryLabel} textAnchor="end">
                {g}
              </SvgText>
            ))}
            {report.daily.map((d, i) =>
              d.fatigue === null ? null : (
                <Rect
                  key={i}
                  x={i * step + step * 0.15}
                  y={yF(d.fatigue)}
                  width={Math.max(1, step * 0.7)}
                  height={yF(0) - yF(d.fatigue)}
                  rx={1}
                  fill={d.high ? Colors.red : FATIGUE_BAR_COLOR}
                />
              ),
            )}
          </Svg>
        ) : null}
      </View>
      <View style={[styles.timelineLabels, { paddingRight: AXIS }]}>
        <Label>{formatShortDate(report.periodStart, false)}</Label>
        <Label>Avui</Label>
      </View>
      <View style={styles.timelineLegend}>
        <LegendSwatch color={FATIGUE_BAR_COLOR} label="Fatiga" />
        <LegendSwatch color={Colors.red} label="Fatiga alta" />
      </View>
    </View>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <Label>{label}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', paddingBottom: Spacing.lg },
  demoCard: { padding: Spacing.lg, gap: Spacing.sm, marginBottom: Spacing.lg },
  demoButton: { alignSelf: 'flex-start', minHeight: 34, paddingHorizontal: Spacing.md, borderRadius: 999 },
  kpi: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: Spacing.xs },
  kpiValue: { fontFamily: Fonts.rounded, fontSize: 28, lineHeight: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  emptyEpisodes: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  factor: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 11 },
  factorIcon: { width: 26, alignItems: 'center' },
  trend: { paddingLeft: 54, paddingRight: Spacing.lg, paddingBottom: Spacing.md },
  factorRight: { alignItems: 'flex-end', gap: 3 },
  strengthTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  strengthText: { ...Type.caption1, fontWeight: '600' },
  points: { ...Type.caption2, color: Colors.secondaryLabel, fontVariant: ['tabular-nums'] },
  episode: { paddingHorizontal: Spacing.lg, paddingVertical: 14, gap: Spacing.sm },
  episodeTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  fatiguePill: { backgroundColor: Colors.red, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  fatiguePillText: { ...Type.subheadline, color: Ink.red, fontWeight: '700', fontVariant: ['tabular-nums'] },
  conditions: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm },
  condition: { width: '33.333%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  timelineLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.lg, marginTop: Spacing.sm },
});
