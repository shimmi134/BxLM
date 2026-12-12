/**
 * Screen 3 · "Els meus desencadenants": how much each factor affects this person and the high-fatigue
 * episodes with the conditions they happened in. Exportable as a PDF for the clinical team.
 * Numbers come from `getTriggersReport()` (example data) until the model exists.
 */
import { useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Polyline, Rect } from 'react-native-svg';

import { Badge, Button, Card, ExampleDataBadge, IconTile, Label, Screen, Section, Separator } from '@/components/ui';
import { Colors, Fonts, Spacing, Type } from '@/constants/theme';
import { getTriggersReport, strengthOf, type HighFatigueEpisode, type TriggerFactor, type TriggersReport } from '@/data/mock';
import { formatLongDate, formatShortDate } from '@/lib/dates';
import { exportPdf } from '@/lib/export-pdf';
import { formatNumber, formatSigned } from '@/lib/format';
import { buildTriggersReportHtml } from '@/lib/report-html';

export default function TriggersScreen() {
  const report = useMemo(() => getTriggersReport(), []);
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
      eyebrow={`${formatShortDate(report.periodStart)} – ${formatShortDate(report.periodEnd)}`}
      title="Els meus desencadenants"
      subtitle="Com t'afecta cada factor i quan has tingut fatiga alta"
      accessory={<ExampleDataBadge />}>
      <Card style={styles.kpis}>
        <Kpi value={`${report.daysLogged}`} label={`dies registrats de ${report.daysInPeriod}`} />
        <View style={styles.kpiDivider} />
        <Kpi value={formatNumber(report.meanFatigue, 1)} label="fatiga mitjana" />
        <View style={styles.kpiDivider} />
        <Kpi value={`${report.episodes.length}`} label={`dies de fatiga alta (≥ ${report.threshold})`} color={Colors.red} />
      </Card>

      <Button
        title={exporting ? 'Preparant el PDF…' : 'Exporta l’informe per al metge (PDF)'}
        icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'picture_as_pdf' }}
        onPress={onExport}
        disabled={exporting}
        style={{ marginBottom: Spacing.xxl - 4 }}
      />

      <Section title="Últims 90 dies">
        <Card style={{ padding: Spacing.lg }}>
          <Timeline report={report} />
        </Card>
      </Section>

      <Section
        title="Com t'afecta cada factor"
        footer="Efecte: quants punts puja (o baixa) de mitjana la teva fatiga els dies que hi ha aquest factor. La línia fina és el marge d'incertesa: si travessa el zero, encara no és clar.">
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
        title={`Dies de fatiga alta (≥ ${report.threshold}/10)`}
        footer="En vermell, les condicions que compleixen la definició d'algun factor. Un dia de fatiga alta no és un brot: si tens símptomes nous o que duren més de 24 hores, contacta amb el teu equip clínic.">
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
  const pos = (v: number) => `${((Math.max(EFFECT_MIN, Math.min(EFFECT_MAX, v)) - EFFECT_MIN) / (EFFECT_MAX - EFFECT_MIN)) * 100}%` as const;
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
          <View style={[styles.ci, { left: pos(factor.low), width: `${((factor.high - factor.low) / (EFFECT_MAX - EFFECT_MIN)) * 100}%` }]} />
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
        <Text style={[Type.headline, { flex: 1 }]}>{title.charAt(0).toUpperCase() + title.slice(1)}</Text>
        <View style={styles.fatiguePill}>
          <Text style={styles.fatiguePillText}>{e.fatigue}/10</Text>
        </View>
      </View>
      <View style={styles.conditions}>
        <Condition label="Màxima" value={`${e.tMax} °C (${formatSigned(e.tMaxDelta, 0)})`} flagged={has('heat') || has('temp-change')} />
        <Condition label="Mínima" value={`${e.tMin} °C`} flagged={has('cold')} />
        <Condition label="Son" value={`${e.sleep}/10`} flagged={has('sleep')} />
        <Condition label="Estrès" value={`${e.stress}/10`} flagged={has('stress')} />
        <Condition label="Activitat dia ant." value={`${e.activityPrev}/10`} flagged={has('activity')} />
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

/** Daily fatigue (bars, red when high) with the max temperature line on top. */
function Timeline({ report }: { report: TriggersReport }) {
  const [width, setWidth] = useState(0);
  const H = 130;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const n = report.daily.length;
  const step = width / n;
  const temps = report.daily.map((d) => d.tMax);
  const tLo = Math.min(...temps) - 2;
  const tHi = Math.max(...temps) + 2;
  const yF = (v: number) => H - (v / 10) * H;
  const yT = (v: number) => H - ((v - tLo) / (tHi - tLo)) * H;

  return (
    <View>
      <View onLayout={onLayout} style={{ height: H }}>
        {width > 0 ? (
          <Svg width={width} height={H}>
            <Line x1={0} x2={width} y1={yF(report.threshold)} y2={yF(report.threshold)} stroke={Colors.red} strokeWidth={0.8} strokeDasharray="3 3" />
            {report.daily.map((d, i) =>
              d.fatigue === null ? null : (
                <Rect
                  key={i}
                  x={i * step + step * 0.15}
                  y={yF(d.fatigue)}
                  width={Math.max(1, step * 0.7)}
                  height={H - yF(d.fatigue)}
                  rx={1}
                  fill={d.fatigue >= report.threshold ? Colors.red : '#C7C7CC'}
                />
              ),
            )}
            <Polyline
              points={report.daily.map((d, i) => `${i * step + step / 2},${yT(d.tMax)}`).join(' ')}
              fill="none"
              stroke={Colors.orange}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
      <View style={styles.timelineLabels}>
        <Label>{formatShortDate(report.periodStart, false)}</Label>
        <Label>Avui</Label>
      </View>
      <View style={styles.timelineLegend}>
        <LegendSwatch color="#C7C7CC" label="Fatiga" />
        <LegendSwatch color={Colors.red} label="Fatiga alta" />
        <LegendSwatch color={Colors.orange} label="Temperatura màxima" line />
      </View>
    </View>
  );
}

function LegendSwatch({ color, label, line }: { color: string; label: string; line?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: line ? 2 : 10, borderRadius: 2, backgroundColor: color }} />
      <Label>{label}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', paddingVertical: Spacing.lg, marginBottom: Spacing.lg },
  kpi: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: Spacing.xs },
  kpiValue: { fontFamily: Fonts.rounded, fontSize: 28, lineHeight: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  kpiDivider: { width: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  factor: { flexDirection: 'row', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 14 },
  factorTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  effect: { fontFamily: Fonts.rounded, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  effectTrack: { height: 16, justifyContent: 'center', marginVertical: 2 },
  effectRail: { position: 'absolute', left: 0, right: 0, top: 5, height: 6, borderRadius: 3, backgroundColor: Colors.fill },
  zero: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: Colors.tertiaryLabel },
  effectBar: { position: 'absolute', height: 8, borderRadius: 3, top: 4 },
  ci: { position: 'absolute', height: 2, top: 7, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 1 },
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
