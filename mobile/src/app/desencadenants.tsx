/**
 * Screen 3 · "Historial" (route `desencadenants`): how much each factor affects this person and the high-fatigue
 * episodes with the conditions they happened in. Exportable as a PDF for the clinical team.
 * Numbers come from the personal model (`lib/forecast.ts` → `lib/risk-model.ts`). With few check-ins the person can load a
 * simulated patient (demo mode) to see how it works.
 */
import { useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { SlidingSegmented } from '@/components/sliding-segmented';
import { Badge, Button, Card, ExampleDataBadge, IconTile, Label, Screen, Section, Separator } from '@/components/ui';
import { Colors, Fonts, Spacing, Type } from '@/constants/theme';
import {
  strengthOf,
  type HighFatigueEpisode,
  type ReportPeriod,
  type TriggerFactor,
  type TriggersReport,
} from '@/data/factors';
import { formatLongDate, formatShortDate, parseDayKey } from '@/lib/dates';
import { exportPdf } from '@/lib/export-pdf';
import { getTriggersReport } from '@/lib/forecast';
import { formatNumber, formatSigned } from '@/lib/format';
import { buildTriggersReportHtml } from '@/lib/report-html';
import { useAppData } from '@/lib/store';

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: '90d', label: '90 dies' },
  { value: '1y', label: '1 any' },
  { value: 'max', label: 'Màx.' },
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
      getTriggersReport(checkIns, weatherLog, parseDayKey(today), demo ? 'Pacient simulat' : 'Sense codi', demo, reportPeriod),
    [checkIns, weatherLog, demo, today, reportPeriod],
  );
  const [exporting, setExporting] = useState(false);
  const factors = useMemo(() => [...report.factors].sort((a, b) => b.effect - a.effect), [report]);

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
      subtitle="Com t'afecta cada factor i quan has tingut fatiga alta"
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
            <Kpi value={`${report.episodes.length}`} label="dies de fatiga alta" color={Colors.red} />
          </View>
          <Timeline report={report} />
        </Card>
      </Section>

      <Section
        title="Com t'afecta cada factor"
        footer={`Efecte: quants punts afegeix el model a la teva fatiga quan hi ha el factor tal com es descriu. La temperatura és la d'aquell dia; la fatiga, el son, l'estrès i l'activitat són els que vas registrar el dia anterior. Els pesos surten d'un estudi amb 58 persones amb EM (ETH Zuric) i s'ajusten amb els teus registres (${report.daysLearnt} dies fins ara). «Efecte no clar» vol dir que encara no hi ha prou dades per saber-ho.`}>
        <Card>
          {factors.map((f, i) => (
            <View key={f.id}>
              {i > 0 ? <Separator inset={57} /> : null}
              <FactorRow factor={f} episodes={report.episodes} />
            </View>
          ))}
        </Card>
      </Section>

      <Section
        title="Dies de fatiga alta"
        footer={`Un dia de fatiga alta és quan arribes a ${report.threshold}/10 o quan puges ${formatNumber(report.deltaThreshold, 1)} punts o més per sobre de la teva fatiga habitual. En vermell, les condicions que compleixen la definició d'algun factor; el son, l'estrès i l'activitat es comparen amb el que és habitual en tu, com fa el model. Un dia de fatiga alta no és un brot: si tens símptomes nous o que duren més de 24 hores, contacta amb el teu equip clínic.`}>
        <Card>
          {report.episodes.map((e, i) => (
            <View key={e.date.toISOString()}>
              {i > 0 ? <Separator /> : null}
              <EpisodeRow episode={e} factors={report.factors} />
            </View>
          ))}
        </Card>
      </Section>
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

const EFFECT_MIN = -1.5;
const EFFECT_MAX = 2.5;

function FactorRow({ factor, episodes }: { factor: TriggerFactor; episodes: HighFatigueEpisode[] }) {
  const s = strengthOf(factor);
  const count = episodes.filter((e) => factor.presentOn(e)).length;
  const zero = ((0 - EFFECT_MIN) / (EFFECT_MAX - EFFECT_MIN)) * 100;
  const end = ((Math.max(EFFECT_MIN, Math.min(EFFECT_MAX, factor.effect)) - EFFECT_MIN) / (EFFECT_MAX - EFFECT_MIN)) * 100;
  const textColor = s.color === '#FFCC00' ? '#A07C00' : s.color;

  return (
    <View style={styles.factor}>
      <IconTile icon={factor.icon} color={factor.color} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.factorTop}>
          <Text style={[Type.headline, { flex: 1 }]}>{factor.name}</Text>
          <Text style={[styles.effect, { color: textColor }]}>{formatSigned(factor.effect)}</Text>
        </View>
        <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{factor.definition}</Text>

        <View style={styles.effectTrack}>
          <View style={styles.effectRail} />
          <View style={[styles.zero, { left: `${zero}%` }]} />
          <View
            style={[
              styles.effectBar,
              { left: `${Math.min(zero, end)}%`, width: `${Math.abs(end - zero)}%`, backgroundColor: s.color },
            ]}
          />
        </View>

        <View style={styles.factorMeta}>
          <Badge label={s.label} color={textColor} tint={`${s.color}24`} />
          <Label>
            {count} de {episodes.length} dies de fatiga alta · {factor.daysObserved} dies amb el factor
          </Label>
        </View>
      </View>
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
          <Text style={[Type.caption1, { color: Colors.secondaryLabel }]}>La teva fatiga habitual era {formatNumber(e.usual, 1)}</Text>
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
          present.map((f) => <Badge key={f.id} label={f.name} color={f.color === '#FFCC00' ? '#A07C00' : f.color} tint={`${f.color}1F`} />)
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
      <Text style={[Type.subheadline, { fontWeight: '600', fontVariant: ['tabular-nums'] }, flagged && { color: Colors.red }]}>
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
                  fill={d.high ? Colors.red : '#C7C7CC'}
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
        <LegendSwatch color="#C7C7CC" label="Fatiga" />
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
  factor: { flexDirection: 'row', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 14 },
  factorTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  effect: { fontFamily: Fonts.rounded, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  effectTrack: { height: 16, justifyContent: 'center', marginVertical: 2 },
  effectRail: { position: 'absolute', left: 0, right: 0, top: 5, height: 6, borderRadius: 3, backgroundColor: Colors.fill },
  zero: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: Colors.tertiaryLabel },
  effectBar: { position: 'absolute', height: 8, borderRadius: 3, top: 4 },
  factorMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.sm },
  episode: { paddingHorizontal: Spacing.lg, paddingVertical: 14, gap: Spacing.sm },
  episodeTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  fatiguePill: { backgroundColor: Colors.red, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  fatiguePillText: { ...Type.subheadline, color: '#FFFFFF', fontWeight: '700', fontVariant: ['tabular-nums'] },
  conditions: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm },
  condition: { width: '33.333%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  timelineLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.lg, marginTop: Spacing.sm },
});
