/**
 * Builds the printable HTML (A4) of the triggers report for the clinical team.
 * The same HTML is turned into a PDF by expo-print (iOS/Android) or printed from the browser (web).
 */
import { inkOf, withAlpha } from '@/constants/palette';
import { strengthOf, type HighFatigueEpisode, type TriggerFactor, type TriggersReport } from '@/data/factors';
import { formatFullDate, formatShortDate } from '@/lib/dates';
import { CONFIDENCE_DAYS } from '@/lib/forecast';
import { formatNumber, formatSigned } from '@/lib/format';
import { HRR_BANDS, VERY_HARD_WEIGHT } from '@/lib/health/exertion';
import { SCORE } from '@/lib/health/sleep-score';
import { GOOD_HARD_MIN } from '@/lib/health/watch-form';
import { RECOVERY_NORMAL_RUN, RELAPSE_RECOVERY_DAYS } from '@/lib/risk-model';
import { trendGeometry } from '@/lib/trend';

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const WEEKDAY_SHORT = ['dg.', 'dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.'];

function summarySentence(report: TriggersReport): string {
  const harmful = report.factors
    .filter((f) => f.effect > 0 && f.low > 0)
    .sort((a, b) => b.effect - a.effect)
    .slice(0, 3);
  const helpful = report.factors.filter((f) => f.effect < 0 && f.high < 0);
  const unclear = report.factors.filter((f) => f.low <= 0 && f.high >= 0);
  const item = (f: TriggerFactor, capital = false) => {
    const name = capital ? f.name : f.name.charAt(0).toLowerCase() + f.name.slice(1);
    return `<b>${esc(name)}</b> (${formatSigned(f.effect)})`;
  };
  const join = (parts: string[]) =>
    parts.length > 1 ? `${parts.slice(0, -1).join(', ')} i ${parts[parts.length - 1]}` : parts.join('');
  let text = harmful.length
    ? `Els factors associats amb més fatiga en aquest pacient són ${join(harmful.map((f) => item(f)))}.`
    : `Encara no hi ha cap factor amb un efecte clar en aquest pacient: el model ha après de ${report.daysLearnt} ${report.daysLearnt === 1 ? 'dia' : 'dies'} de registres.`;
  if (helpful.length) {
    text += ` ${join(helpful.map((f, i) => item(f, i === 0)))} s'${helpful.length > 1 ? 'associen' : 'associa'} amb menys fatiga.`;
  }
  if (unclear.length && harmful.length + helpful.length > 0) {
    text += ` Encara no és clar l'efecte d'aquests factors: ${unclear.map((f) => esc(f.name.toLowerCase())).join(', ')}.`;
  }
  return text;
}

/** How far the personal model can be trusted, with the same levels (and day thresholds) as the forecast screen. */
function confidenceBlock(report: TriggersReport): string {
  const days = report.daysLearnt;
  const level = days < CONFIDENCE_DAYS.medium ? 'baixa' : days < CONFIDENCE_DAYS.high ? 'mitjana' : 'alta';
  const color = level === 'baixa' ? '#D70015' : level === 'mitjana' ? '#8A5A00' : '#248A3D';
  const learnt = `Ha après de <b>${days} ${days === 1 ? 'dia' : 'dies'}</b> d'aquest pacient (dies amb registre que tenen també el del dia anterior, de tot l'historial i no només d'aquest període, sense brots ni recuperacions).`;
  const meaning =
    level === 'baixa'
      ? `Amb menys de ${CONFIDENCE_DAYS.medium} dies, els efectes encara pesen més els de l'estudi de partida que els d'aquest pacient. Passarà a mitjana amb ${CONFIDENCE_DAYS.medium} dies.`
      : level === 'mitjana'
        ? `Els efectes ja s'han començat a ajustar a aquest pacient, però encara poden canviar. Passarà a alta amb ${CONFIDENCE_DAYS.high} dies.`
        : `Amb ${CONFIDENCE_DAYS.high} dies o més, els efectes s'han ajustat a aquest pacient i són més estables.`;
  return `<div class="conf">
      <div class="conf-title">Confiança del model: <b style="color:${color}">${level}</b></div>
      <div>${learnt} ${meaning} En qualsevol cas, els factors observats pocs dies (columna «Dies amb el factor») són menys fiables.</div>
    </div>`;
}

function timelineSvg(report: TriggersReport): string {
  const W = 680;
  const H = 170;
  const padL = 26;
  const padR = 8;
  const padT = 10;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = report.daily.length;
  const step = plotW / n;
  const yF = (v: number) => padT + plotH - (v / 10) * plotH;

  const parts: string[] = [];
  // Grid and left axis (fatigue)
  for (const g of [0, 5, 10]) {
    const y = yF(g);
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="#E5E5EA" stroke-width="0.6"/>`,
      `<text x="${padL - 6}" y="${y + 3}" font-size="8" text-anchor="end" fill="#8E8E93">${g}</text>`,
    );
  }
  // Bars
  report.daily.forEach((d, i) => {
    const x = padL + i * step + step * 0.15;
    const w = step * 0.7;
    if (d.fatigue === null) return;
    const high = d.high;
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${yF(d.fatigue).toFixed(1)}" width="${w.toFixed(1)}" height="${(plotH - (yF(d.fatigue) - padT)).toFixed(1)}" rx="1" fill="${high ? '#FF3B30' : '#C7C7CC'}"/>`,
    );
  });
  // X labels: first day of each month + period edges
  report.daily.forEach((d, i) => {
    if (d.date.getDate() === 1 || i === 0) {
      const x = padL + i * step;
      parts.push(
        `<line x1="${x}" x2="${x}" y1="${padT + plotH}" y2="${padT + plotH + 4}" stroke="#8E8E93" stroke-width="0.6"/>`,
        `<text x="${x + 2}" y="${H - 6}" font-size="8" fill="#8E8E93">${esc(formatShortDate(d.date, false))}</text>`,
      );
    }
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, Helvetica, Arial, sans-serif">${parts.join('')}</svg>`;
}

/** Bar from −1.5 to +2.5 points showing the factor's average effect (the grey tick is zero). */
function effectBar(f: TriggerFactor): string {
  const lo = -1.5;
  const hi = 2.5;
  const W = 150;
  const H = 18;
  const x = (v: number) => ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * W;
  const zero = x(0);
  const color = strengthOf(f).color;
  const barX = Math.min(zero, x(f.effect));
  const barW = Math.abs(x(f.effect) - zero);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="6" width="${W}" height="6" rx="3" fill="#F2F2F7"/>
    <rect x="${barX.toFixed(1)}" y="5" width="${barW.toFixed(1)}" height="8" rx="2" fill="${color}"/>
    <line x1="${zero.toFixed(1)}" x2="${zero.toFixed(1)}" y1="1" y2="17" stroke="#8E8E93" stroke-width="0.8"/>
  </svg>`;
}

/** One factor's effect over the period: a minimal line on a scale that fits it, with labelled ticks (as in Historial). */
function trendCard(f: TriggerFactor, report: TriggersReport): string {
  const W = 300;
  const H = 80;
  const AXIS = 26;
  const g = trendGeometry(f.trend, 2, 5, W - AXIS - 5, H - 10);
  const ink = inkOf(f.color);
  const ticks = g.ticks
    .map(
      (t) =>
        `<line x1="1" x2="${W - AXIS}" y1="${t.y.toFixed(1)}" y2="${t.y.toFixed(1)}" stroke="${t.value === 0 ? '#8E8E93' : '#C7C7CC'}" stroke-width="1" stroke-linecap="round" stroke-dasharray="0.1 3.5"/>` +
        `<text x="${W}" y="${(t.y + 3).toFixed(1)}" font-size="8" text-anchor="end" fill="#8E8E93">${formatSigned(t.value, g.decimals)}</text>`,
    )
    .join('');
  const mean = f.trend.length ? f.trend.reduce((s, v) => s + v, 0) / f.trend.length : null;
  const meanLine =
    mean === null
      ? ''
      : `<line x1="1" x2="${W - AXIS}" y1="${g.yOf(mean).toFixed(1)}" y2="${g.yOf(mean).toFixed(1)}" stroke="${f.color}" stroke-width="1" stroke-dasharray="4 3"/>`;
  return `<div class="trend">
    <div class="trend-head"><span class="fname"><span class="dot" style="background:${f.color}"></span>${esc(f.name)}</span><span><span class="muted small">mitjana ${mean === null ? '—' : formatSigned(mean)} · ara</span> <b style="color:${ink}">${formatSigned(f.effect)}</b></span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, Helvetica, Arial, sans-serif">
      ${ticks}
      ${meanLine}
      <path d="${g.path}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${g.end.x.toFixed(1)}" cy="${g.end.y.toFixed(1)}" r="2.4" fill="${ink}"/>
    </svg>
    <div class="trend-dates muted"><span>${esc(formatShortDate(report.periodStart, false))}</span><span>${esc(formatShortDate(report.periodEnd, false))}</span></div>
  </div>`;
}

/** Marks an answer that is the watch's estimate (suggested and kept unchanged), explained under the table. */
const WATCH_MARK = '<sup class="watch">†</sup>';

function cell(value: string, flagged: boolean): string {
  return `<td class="num${flagged ? ' flag' : ''}">${value}</td>`;
}

function episodeRow(e: HighFatigueEpisode, factors: TriggerFactor[]): string {
  const present = factors.filter((f) => f.presentOn(e));
  const is = (id: string) => present.some((f) => f.id === id);
  const chips = present
    .map((f) => `<span class="chip" style="background:${withAlpha(f.color, 0.35)};color:${inkOf(f.color)}">${esc(f.name)}</span>`)
    .join(' ');
  return `<tr>
    <td class="date">${WEEKDAY_SHORT[e.date.getDay()]} ${esc(formatShortDate(e.date))}</td>
    <td class="num"><span class="fat">${e.fatigue}</span> <span class="muted">hab. ${formatNumber(e.usual, 1)}${e.usualFromPopulation ? '*' : ''}</span></td>
    ${cell(e.fatiguePrev === null ? '—' : `${e.fatiguePrev}/10`, is('fatigue-prev'))}
    ${cell(e.tMax === null ? '—' : `${e.tMax} °C${e.tMaxDelta === null ? '' : ` <span class="muted">(${formatSigned(e.tMaxDelta, 0)})</span>`}`, is('heat') || is('temp-change'))}
    ${cell(e.tMin === null ? '—' : `${e.tMin} °C`, is('cold'))}
    ${cell(e.sleepPrev === null ? '—' : `${e.sleepPrev}/10${e.sleepPrevWatch ? WATCH_MARK : ''}`, is('sleep'))}
    ${cell(e.stressPrev === null ? '—' : `${e.stressPrev}/10`, is('stress'))}
    ${cell(e.activityPrev === null ? '—' : `${e.activityPrev}/10${e.activityPrevWatch ? WATCH_MARK : ''}`, is('activity'))}
    <td>${chips || '<span class="muted">Cap factor conegut</span>'}</td>
  </tr>`;
}

export function buildTriggersReportHtml(report: TriggersReport, generatedAt: Date = new Date()): string {
  const n = report.episodes.length;
  // Watch data shown in the report: the period's answers, or the day-before answers in the episodes table.
  const watchSleep = report.watchDays.sleep > 0 || report.episodes.some((e) => e.sleepPrevWatch);
  const watchActivity = report.watchDays.activity > 0 || report.episodes.some((e) => e.activityPrevWatch);
  const watchInTable = report.episodes.some((e) => e.sleepPrevWatch || e.activityPrevWatch);
  const days = (k: number) => `${k} ${k === 1 ? 'dia' : 'dies'}`;
  const watchCount = [
    report.watchDays.sleep ? `el son de ${days(report.watchDays.sleep)}` : '',
    report.watchDays.activity ? `l'activitat de ${days(report.watchDays.activity)}` : '',
  ]
    .filter(Boolean)
    .join(' i ');
  const sorted = [...report.factors].sort((a, b) => b.effect - a.effect);

  const factorRows = sorted
    .map((f) => {
      const s = strengthOf(f);
      const count = report.episodes.filter((e) => f.presentOn(e)).length;
      return `<tr>
        <td><div class="fname"><span class="dot" style="background:${f.color}"></span>${esc(f.name)}</div><div class="muted small">${esc(f.definition)}</div></td>
        <td class="num"><b style="color:${inkOf(s.color)}">${formatSigned(f.effect)}</b></td>
        <td>${effectBar(f)}</td>
        <td class="num"><b>${count}</b> de ${n}<div class="ebar"><span style="width:${(count / Math.max(1, n)) * 100}%;background:${f.color}"></span></div></td>
        <td class="num">${f.daysObserved}</td>
        <td><span class="tag" style="background:${withAlpha(s.color, 0.35)};color:${inkOf(s.color)}">${s.label}</span></td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="ca">
<head>
<meta charset="utf-8" />
<title>Informe de desencadenants · ${esc(report.patientCode)}</title>
<style>
  @page { size: A4; margin: 14mm 13mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif;
         color: #1C1C1E; font-size: 10.5px; line-height: 1.4; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 22px; letter-spacing: -0.3px; margin: 0; }
  h2 { font-size: 13px; margin: 18px 0 6px; letter-spacing: -0.1px; }
  .muted { color: #8E8E93; }
  .small { font-size: 9px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1C1C1E; padding-bottom: 10px; }
  .subtitle { color: #6E6E73; font-size: 11px; margin-top: 2px; }
  .meta { text-align: right; font-size: 10px; color: #3A3A3C; }
  .meta b { color: #1C1C1E; }
  .proto { display: inline-block; background: #FFF4CC; color: #8A5A00; font-weight: 700; font-size: 8.5px; letter-spacing: 0.5px;
           padding: 2px 7px; border-radius: 99px; margin-top: 6px; }
  .kpis { display: flex; margin-top: 12px; }
  .kpi { flex: 1; display: flex; align-items: center; gap: 14px; background: #F2F2F7; border-radius: 10px; padding: 9px 12px; }
  .kpi .days { flex: none; }
  .conf { flex: 1; border-left: 1px solid #D1D1D6; padding-left: 14px; font-size: 9.5px; color: #3A3A3C; }
  .conf-title { font-size: 11px; font-weight: 600; color: #1C1C1E; margin-bottom: 2px; }
  .kpi .v { font-size: 19px; font-weight: 700; letter-spacing: -0.3px; }
  .kpi .l { font-size: 9px; color: #6E6E73; }
  .summary { background: #F2F2F7; border-left: 3px solid #007AFF; border-radius: 6px; padding: 9px 12px; margin-top: 10px; font-size: 11px; }
  .card { border: 1px solid #E5E5EA; border-radius: 10px; padding: 10px 12px; }
  .legend { display: flex; gap: 14px; font-size: 9px; color: #6E6E73; margin-top: 4px; }
  .legend i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.4px; color: #8E8E93; font-weight: 600;
       border-bottom: 1px solid #D1D1D6; padding: 5px 6px; }
  td { border-bottom: 1px solid #F2F2F7; padding: 6px; vertical-align: middle; }
  tr { page-break-inside: avoid; }
  td.num { white-space: nowrap; }
  td.flag { color: #D70015; font-weight: 700; }
  td.date { white-space: nowrap; font-weight: 600; }
  .fname { font-weight: 600; display: flex; align-items: center; gap: 6px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .tag { font-size: 9px; font-weight: 600; padding: 2px 7px; border-radius: 99px; white-space: nowrap; }
  .chip { display: inline-block; font-size: 8.5px; font-weight: 600; padding: 1px 6px; border-radius: 99px; margin: 1px 0; white-space: nowrap; }
  .fat { display: inline-block; min-width: 22px; text-align: center; background: #FF3B30; color: white; font-weight: 700; border-radius: 6px; padding: 1px 5px; }
  .ebar { height: 4px; background: #F2F2F7; border-radius: 2px; margin-top: 3px; width: 60px; overflow: hidden; }
  .ebar span { display: block; height: 4px; border-radius: 2px; }
  .notes { margin-top: 14px; font-size: 9.5px; color: #3A3A3C; columns: 2; column-gap: 18px; }
  .notes p { margin: 0 0 6px; break-inside: avoid; }
  sup.watch { color: #8A5A00; font-weight: 700; margin-left: 1px; }
  footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #E5E5EA; font-size: 8.5px; color: #8E8E93; display: flex; justify-content: space-between; }
  .avoid-break { page-break-inside: avoid; }
  .trends { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; }
  .trend { border: 1px solid #E5E5EA; border-radius: 10px; padding: 7px 10px 5px; page-break-inside: avoid; }
  .trend-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
  .trend-dates { display: flex; justify-content: space-between; font-size: 8px; padding-right: 26px; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>Informe de desencadenants de fatiga</h1>
      <div class="subtitle">El meu dia amb EM · Esclerosi múltiple · Per a l'equip clínic</div>
      <span class="proto">${report.demo ? 'PROTOTIP · PACIENT SIMULAT, DADES INVENTADES' : 'PROTOTIP'}</span>
    </div>
    <div class="meta">
      Pacient: <b>${esc(report.patientCode)}</b><br/>
      Període: <b>${esc(formatShortDate(report.periodStart))} – ${esc(formatShortDate(report.periodEnd))}</b><br/>
      Generat el ${esc(formatFullDate(generatedAt))}
    </div>
  </header>

  <div class="kpis">
    <div class="kpi">
      <div class="days"><div class="v">${report.daysLogged}<span class="muted" style="font-size:12px"> / ${report.daysInPeriod}</span></div><div class="l">dies amb registre</div></div>
      ${confidenceBlock(report)}
    </div>
  </div>

  <div class="summary">${summarySentence(report)}</div>

  <h2>Evolució de la fatiga</h2>
  <div class="card avoid-break">
    ${timelineSvg(report)}
    <div class="legend">
      <span><i style="background:#C7C7CC"></i>Fatiga diària</span>
      <span><i style="background:#FF3B30"></i>Episodi de fatiga alta</span>
      <span>Els buits són dies sense registre.</span>
    </div>
  </div>

  <h2>Com afecta cada factor</h2>
  <table class="avoid-break">
    <thead><tr>
      <th style="width:31%">Factor i definició</th>
      <th>Efecte</th>
      <th>Efecte (−1,5 a +2,5 punts)</th>
      <th>Present en episodis</th>
      <th>Dies amb el factor</th>
      <th>Valoració</th>
    </tr></thead>
    <tbody>${factorRows}</tbody>
  </table>
  <div class="muted small" style="margin-top:4px">Efecte: punts de fatiga (sobre 10) que el model afegeix quan el factor té la mida descrita, tenint en compte la resta de factors. La temperatura és la del mateix dia; la fatiga, el son, l'estrès i l'activitat són els registrats el dia anterior. Model lineal bayesià: pesos inicials d'un estudi amb 58 persones amb EM (ETH Zuric, Zenodo 10497826) ajustats amb ${report.daysLearnt} dies d'aquest pacient.</div>

  <h2>Evolució de l'efecte de cada factor</h2>
  <div class="trends">${sorted.map((f) => trendCard(f, report)).join('')}</div>
  <div class="muted small" style="margin-top:4px">Efecte de cada factor (punts de fatiga, amb la mida descrita a la taula) segons el que el model havia après al final de cada dia del període. La línia discontínua i la «mitjana» són l'efecte mitjà al llarg del període; «ara», el del darrer dia. L'escala de cada gràfic s'ajusta a la seva línia: compareu els números de l'eix, no l'alçada. Una línia plana vol dir que l'efecte ja és estable; els primers dies parteix dels pesos de l'estudi i s'ajusta a mesura que hi ha registres.</div>

  <h2>Episodis de fatiga alta i condicions en què es van donar <span style="color:#FF3B30">· ${n} ${n === 1 ? 'dia' : 'dies'}</span></h2>
  <table>
    <thead><tr>
      <th>Data</th><th>Fatiga (habitual)</th><th>Fatiga dia ant.</th><th>T. màx. (Δ dia ant.)</th><th>T. mín.</th>
      <th>Son dia ant.</th><th>Estrès dia ant.</th><th>Activitat dia ant.</th><th>Factors presents</th>
    </tr></thead>
    <tbody>${
      report.episodes.length
        ? report.episodes.map((e) => episodeRow(e, report.factors)).join('')
        : '<tr><td colspan="9" class="muted">Cap episodi de fatiga alta en aquest període.</td></tr>'
    }</tbody>
  </table>
  <div class="muted small" style="margin-top:4px">En vermell, els valors que compleixen la definició d'algun factor. El son, l'estrès i l'activitat es marquen quan s'allunyen almenys una desviació típica dels 90 dies anteriors del pacient (la mateixa comparació que fa el model), no per un valor fix. La temperatura és la del mateix dia; la fatiga, el son, l'estrès i l'activitat del dia anterior són els registrats aquell dia.${report.episodes.some((e) => e.usualFromPopulation) ? ' * Amb menys de 5 dies de registre previs, la fatiga habitual és la mitjana de persones amb EM.' : ''}${watchInTable ? ` <b>† Dada del rellotge:</b> valor que va suggerir el rellotge i que el pacient va acceptar sense canviar-lo. És una estimació calculada a partir del rellotge, no la valoració del pacient, i pot no ser comparable amb els dies que va respondre ell mateix (vegeu com es calcula a les notes).` : ''}</div>

  ${
    report.relapseDays.length
      ? `<h2>Dies amb possibles símptomes de brot</h2>
  <p class="small">El pacient va indicar símptomes nous, o que van empitjorar i van durar més de 24 hores, aquests dies: <b>${report.relapseDays
    .map((d) => esc(formatShortDate(d)))
    .join(', ')}</b>. Aquests dies i la recuperació posterior (fins a ${RELAPSE_RECOVERY_DAYS} dies, menys si la fatiga torna abans al nivell previ al brot durant ${RECOVERY_NORMAL_RUN} dies seguits${report.recoveryDaysLogged ? `; ${report.recoveryDaysLogged} dies registrats en aquest període` : ''}) no compten com a episodis de fatiga alta i el model no n'aprèn. Requereixen valoració clínica.</p>`
      : ''
  }

  <div class="notes">
    <p><b>Què és un episodi de fatiga alta.</b> Un dia en què el pacient registra una fatiga de ${report.threshold}/10 o més, o ${formatNumber(report.deltaThreshold, 1)} punts o més per sobre de la seva fatiga habitual (mitjana dels 90 dies anteriors amb registre, sense l'efecte de la temperatura). És la mateixa definició que fa servir la previsió. No és un brot: els símptomes nous o que duren més de 24 hores requereixen valoració clínica i l'app els deriva a l'equip.</p>
    <p><b>D'on surten les dades.</b> Registre diari del pacient a l'app (fatiga, estrès, qualitat del son i activitat física intensa, escales de 0 a 10; si el pacient té rellotge, el son i l'activitat se suggereixen a partir de Health Connect i el pacient els pot corregir) i temperatura màxima i mínima de la seva zona (Open-Meteo, ubicació aproximada).</p>
    ${
      watchCount
        ? `<p><b>Dades del rellotge.</b> En aquest període, ${watchCount} són el que va suggerir el rellotge i el pacient va acceptar sense canviar-ho. Són estimacions del rellotge (Health Connect), no la valoració del pacient: poden fallar si el rellotge no es porta prou o no detecta bé el son, i el model les tracta igual que les respostes a mà.</p>`
        : ''
    }
    ${
      watchSleep
        ? `<p><b>Puntuació de son del rellotge.</b> De 0 a 100, pròpia de l'app: 70 punts per la durada (plena entre ${SCORE.duration.minHours} i ${SCORE.duration.maxHours} h, ${SCORE.duration.minHours}–${SCORE.duration.maxHoursFrom65} h a partir de 65 anys, 0 amb ${SCORE.duration.zeroAtHours} h o menys; rangs de la National Sleep Foundation) i 30 per la continuïtat, perquè a l'EM el son sobretot es fragmenta: temps despert després d'adormir-se (${SCORE.waso.points} punts; plens fins a ${SCORE.waso.goodMin} min, cap a ${SCORE.waso.zeroAtMin} min), despertars de més de ${SCORE.awakenings.minLengthMin} min (${SCORE.awakenings.points}; plens amb ${SCORE.awakenings.good}, cap amb ${SCORE.awakenings.zeroAt}) i eficiència (${SCORE.efficiency.points}; plena des del ${SCORE.efficiency.good * 100} %, cap al ${SCORE.efficiency.zeroAt * 100} %). Si el rellotge no registra fases, només compta la durada. La resposta suggerida (0–10) és la puntuació dividida per 10. Els pesos són criteri de l'equip, no una escala validada.</p>`
        : ''
    }
    ${
      watchActivity
        ? `<p><b>Activitat intensa del rellotge.</b> Minuts d'esforç dur = minuts vigorosos (${HRR_BANDS.vigorous * 100}–${HRR_BANDS.veryHard * 100 - 1} % de la reserva de freqüència cardíaca) + ${VERY_HARD_WEIGHT} × minuts molt intensos (≥ ${HRR_BANDS.veryHard * 100} %), amb FC màxima = 208 − 0,7 × edat (Tanaka) i FC de repòs = mediana durant el son de les últimes 28 nits; l'activitat lleu i moderada no compta. Sense freqüència cardíaca útil, compten els entrenaments vigorosos registrats (córrer, nedar…). ${GOOD_HARD_MIN} minuts, una sessió com les de les guies d'exercici en EM, equivalen a 5/10, i cada vegada que es doblen sumen 2 punts (≈ 60 min → 7, ≈ 2 h → 9). El pes ×${VERY_HARD_WEIGHT} i l'escala són criteri de l'equip; els betablocadors o la disautonomia poden alterar les zones de freqüència.</p>`
        : ''
    }
    <p><b>Limitacions.</b> Són associacions, no causes. La temperatura ambient només és una aproximació de la temperatura corporal. Els efectes amb pocs dies observats són menys fiables.</p>
    <p><b>Model.</b> Model interpretable (sense caixes negres) amb set factors: fatiga del dia anterior, calor, fred, canvis bruscos de temperatura, son, estrès i activitat física. Cada efecte és un coeficient que es pot llegir directament i s'ajusta a mesura que el pacient acumula dies de registre.</p>
  </div>

  <footer>
    <span>Generat amb «El meu dia amb EM» (prototip, bitsxlaMarató 2026). No és un diagnòstic.</span>
    <span>Pacient ${esc(report.patientCode)}</span>
  </footer>
</body>
</html>`;
}
