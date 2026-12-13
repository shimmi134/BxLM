/**
 * What "Mode veu" says on each tab: what the screen is for, its main data and what the person can do
 * (docs/09-voice-capture.md §10). Built from the same functions the screens draw with (getForecast, getTriggersReport,
 * summarise), so the voice and the screen never disagree. Short first; details only when asked.
 */
import { contributionStrength, pseudoRelapseRisk, strengthOf } from '@/data/factors';
import { CATEGORY_INFO, summarise, waitVsPlaCura, type ExpenseCategory } from '@/lib/cost';
import { formatLongDate, parseDayKey } from '@/lib/dates';
import { getForecast, getTriggersReport, getUsualFatigue, getWeek } from '@/lib/forecast';
import { formatNumber } from '@/lib/format';
import type { AppData } from '@/lib/store';
import type { VoiceTab } from '@/lib/voice/commands';

/** What an option does: say something, or start the spoken check-in, or change data and say something. */
export type VoiceAction = { say: string; run?: () => void } | { checkIn: true } | { goTo: VoiceTab };

export type VoiceOption = { label: string; phrases: string[]; action: () => VoiceAction };

export type VoiceScreen = {
  tab: VoiceTab;
  /** Said when arriving: what the screen is for and its main data. */
  intro: string;
  options: VoiceOption[];
  /** Option picked by "sí" after the intro's question, if it asks one. */
  yesOption?: number;
};

export type VoiceData = Pick<
  AppData,
  'today' | 'checkIns' | 'todayCheckIn' | 'weatherLog' | 'weather' | 'demo' | 'setDemo' | 'cost'
>;

export const TAB_HREF: Record<VoiceTab, '/' | '/dema' | '/desencadenants' | '/cost'> = {
  avui: '/',
  dema: '/dema',
  historial: '/desencadenants',
  cost: '/cost',
};

export function tabOfPath(pathname: string): VoiceTab {
  if (pathname.startsWith('/dema')) return 'dema';
  if (pathname.startsWith('/desencadenants')) return 'historial';
  if (pathname.startsWith('/cost')) return 'cost';
  return 'avui';
}

const n1 = (v: number) => formatNumber(v, 1);
const euros = (v: number) => `${formatNumber(Math.round(v))} euros`;

/** Same words as the relapse alert on Avui and Demà (scope rule: refer, never diagnose). */
const RELAPSE =
  'Avui has indicat símptomes nous, o que han empitjorat i et duren més de 24 hores. Podria ser un brot. Un brot no es pot predir: ' +
  "parla amb la teva unitat d'EM o el teu centre de salut. Si és urgent, truca al 112.";

const SAFETY =
  'Si tens símptomes nous, febre, o símptomes que et duren més de 24 hores, no és fatiga normal: parla amb el teu equip clínic. ' +
  'Si és urgent, truca al 112.';

const CHECK_IN: VoiceOption = {
  label: "fer el registre d'avui",
  phrases: ['registre', 'fer lo', 'fes lo', 'comenca', 'respondre', 'preguntes'],
  action: () => ({ checkIn: true }),
};

/** "Digues 1 per saber per què. Digues 2 per … O digues el nom d'una pantalla: …" (labels start with a verb). */
export function optionsText(screen: VoiceScreen): string {
  const list = screen.options.map((o, i) => `Digues ${i + 1} per ${o.label}.`).join(' ');
  const tabs = "el nom d'una pantalla: Avui, Demà, Historial o Cost.";
  return list ? `${list} O digues ${tabs}` : `Digues ${tabs}`;
}

/** The short reminder used after the first full list on a screen. */
export function shortOptions(screen: VoiceScreen): string {
  const n = screen.options.length;
  if (n === 0) return 'Digues una altra pantalla, o «ajuda».';
  return n === 1 ? 'Digues 1, una altra pantalla, o «ajuda».' : `Digues un número del 1 al ${n}, una altra pantalla, o «ajuda».`;
}

/** Configuració is not a tab: Mode veu can be switched on there, so it says where the person is and how to move on. */
export function settingsScreen(): VoiceScreen {
  return {
    tab: 'avui', // not used: the screen has no options that change data
    intro: 'Ets a Configuració: el recordatori diari, el mode veu i la privacitat.',
    options: [],
  };
}

/** Said when Mode veu resumes after a check-in it started: straight to the forecast, the core of the app. */
export function afterCheckInScreen(): VoiceScreen {
  return {
    tab: 'avui',
    intro: 'Registre enviat. Vols saber la previsió de demà?',
    options: [
      {
        label: 'saber la previsió de demà',
        phrases: ['previsio', 'dema'],
        action: () => ({ goTo: 'dema' }),
      },
    ],
    yesOption: 0,
  };
}

export const HELP_TEXT =
  "En el mode veu pots dir el nom d'una pantalla: Avui, Demà, Historial o Cost. A cada pantalla, digues el número d'una opció. " +
  'Digues «què hi ha» per tornar a sentir la pantalla, «repeteix» per repetir, i «surt» per sortir del mode veu.';

export function buildScreen(tab: VoiceTab, data: VoiceData): VoiceScreen {
  switch (tab) {
    case 'avui':
      return avui(data);
    case 'dema':
      return dema(data);
    case 'historial':
      return historial(data);
    case 'cost':
      return cost(data);
  }
}

function avui({ todayCheckIn: ci }: VoiceData): VoiceScreen {
  const safety: VoiceOption = { label: 'escoltar els consells de seguretat', phrases: ['seguretat', 'consells'], action: () => ({ say: SAFETY }) };
  if (!ci) {
    return {
      tab: 'avui',
      intro:
        "Ets a Avui, la pantalla del registre diari: quatre preguntes del 0 al 10, fatiga, estrès, son i activitat, i una sobre símptomes. " +
        "Encara no l'has fet avui. Vols fer-lo ara?",
      options: [CHECK_IN, safety],
      yesOption: 0,
    };
  }
  const values = `fatiga ${ci.fatigue}, estrès ${ci.stress}, son ${ci.sleep} i activitat ${ci.activity}`;
  return {
    tab: 'avui',
    intro: `${ci.relapseSymptoms ? `${RELAPSE} ` : ''}Ets a Avui. Ja has fet el registre d'avui. El proper, demà.`,
    options: [
      {
        label: "escoltar el registre d'avui",
        phrases: ['escoltar', 'el meu registre', 'que vaig dir', 'valors'],
        action: () => ({
          say: `Avui has apuntat ${values}, ${ci.relapseSymptoms ? 'amb' : 'sense'} símptomes nous.`,
        }),
      },
      safety,
    ],
  };
}

function dema(data: VoiceData): VoiceScreen {
  const { todayCheckIn, checkIns, weatherLog, today, weather } = data;
  const what = 'Ets a Demà, la previsió de la teva fatiga per demà, segons el teu model personal i la temperatura.';
  if (todayCheckIn?.relapseSymptoms) {
    return { tab: 'dema', intro: `${what} Avui no hi ha previsió. ${RELAPSE}`, options: [] };
  }
  const forecast = getForecast({ weather: weather.weather, todayKey: today, checkIns, weatherLog });
  if (!forecast) {
    if (!todayCheckIn) {
      return {
        tab: 'dema',
        intro: `${what} Per veure-la, primer has de fer el registre d'avui. Vols fer-lo ara?`,
        options: [CHECK_IN],
        yesOption: 0,
      };
    }
    return { tab: 'dema', intro: `${what} Encara no tenim la temperatura de demà. Torna-ho a provar d'aquí a una estona.`, options: [] };
  }

  const risk = pseudoRelapseRisk(forecast.risk).label;
  const w = weather.weather;
  return {
    tab: 'dema',
    intro: `${what} Previsió: ${forecast.level.label}. Fatiga esperada, ${n1(forecast.expected)} sobre 10. Risc de pseudobrot ${risk}.`,
    options: [
      {
        label: 'saber per què',
        phrases: ['per que', 'motius', 'raons', 'explicacio', 'factors'],
        action: () => {
          const reasons = forecast.reasons
            .filter((r) => r.id !== 'other' && r.status !== 'none')
            .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
            .slice(0, 3);
          if (reasons.length === 0) return { say: 'Avui tot és com sempre, així que la previsió és la teva fatiga habitual.' };
          const parts = reasons.map((r) => {
            const effect = r.status === 'unclear' ? 'efecte no clar' : contributionStrength(r.contribution).label.toLowerCase();
            return `${r.title}: ${r.detail.toLowerCase()}, ${effect}`;
          });
          return { say: `El que més hi pesa. ${parts.join('. ')}.` };
        },
      },
      {
        label: "saber l'interval i la confiança",
        phrases: ['interval', 'confianca', 'marge', 'segur'],
        action: () => ({
          say:
            `Hi ha un 80 per cent de probabilitat que la fatiga quedi entre ${n1(forecast.low)} i ${n1(forecast.high)}. ` +
            `Confiança ${forecast.confidence}: el model ha après de ${forecast.daysLearnt} dies.`,
        }),
      },
      {
        label: 'saber com ha anat la setmana',
        phrases: ['setmana', 'aquesta setmana', 'grafic'],
        action: () => {
          const week = getWeek(checkIns, weatherLog, today, forecast).filter((d) => d.kind !== 'tomorrow' && d.value !== null);
          const usual = getUsualFatigue(checkIns, weatherLog, today);
          if (week.length === 0) return { say: 'Aquesta setmana encara no hi ha cap registre.' };
          const mean = week.reduce((s, d) => s + (d.value ?? 0), 0) / week.length;
          const high = week.filter((d) => d.high).length;
          return {
            say:
              `Aquesta setmana has fet ${week.length} registres, amb una fatiga mitjana de ${n1(mean)}. ` +
              `${high === 0 ? 'Cap dia de fatiga alta' : high === 1 ? 'Un dia de fatiga alta' : `${high} dies de fatiga alta`}. ` +
              `La teva fatiga habitual és ${n1(usual.usual)}.`,
          };
        },
      },
      {
        label: 'saber el temps de demà',
        phrases: ['temps', 'temperatura', 'calor', 'fred', 'graus'],
        action: () => ({
          say: w
            ? `Demà${w.place ? ` a ${w.place}` : ''}: màxima de ${Math.round(w.tMaxTomorrow)} graus i mínima de ${Math.round(w.tMinTomorrow)}. ` +
              (w.isDefaultPlace ? 'És la temperatura de Barcelona, perquè no tenim la teva ubicació.' : '')
            : 'No tenim la temperatura de demà.',
        }),
      },
    ],
  };
}

function historial(data: VoiceData): VoiceScreen {
  const { checkIns, weatherLog, today, demo, setDemo } = data;
  const report = getTriggersReport(checkIns, weatherLog, parseDayKey(today), demo ? 'Pacient simulat' : 'Sense codi', demo, '90d');
  const what = "Ets a Historial: com t'afecta cada factor i els teus dies de fatiga alta. També en pots exportar un informe per al metge.";
  const demoOption: VoiceOption = {
    label: demo ? 'tornar a les teves dades' : "veure un pacient d'exemple",
    phrases: ['exemple', 'pacient', 'meves dades', 'teves dades', 'demo'],
    action: () => ({
      say: demo ? 'Fet. Tornes a veure les teves dades.' : "Fet. Ara veus un pacient d'exemple, amb 120 dies de dades.",
      run: () => setDemo(!demo),
    }),
  };
  if (report.daysLogged === 0) {
    return {
      tab: 'historial',
      intro: `${what} Encara no hi ha registres en els últims 90 dies. Pots veure un pacient d'exemple per entendre com funciona.`,
      options: [demoOption],
    };
  }
  const episodes = [...report.episodes].filter((e) => !e.relapse).sort((a, b) => b.date.getTime() - a.date.getTime());
  return {
    tab: 'historial',
    intro:
      `${what} ${demo ? "Ara mostra un pacient d'exemple. " : ''}En els últims 90 dies hi ha ${report.daysLogged} registres, ` +
      `amb una fatiga mitjana de ${n1(report.meanFatigue)}, i ${episodes.length === 1 ? 'un dia' : `${episodes.length} dies`} de fatiga alta.`,
    options: [
      {
        label: "saber com t'afecta cada factor",
        phrases: ['factor', 'factors', 'afecta', 'desencadenants', 'causes'],
        action: () => {
          const sorted = [...report.factors].sort((a, b) => b.effect - a.effect);
          const clear = sorted.filter((f) => !(f.low <= 0 && f.high >= 0));
          const unclear = sorted.length - clear.length;
          if (clear.length === 0) return { say: 'De moment cap factor té un efecte clar en tu. Amb més dies de registre ho sabrem.' };
          const parts = clear.slice(0, 3).map((f) => `${f.name}: ${strengthOf(f).label.toLowerCase()}`);
          return {
            say: `Els que més t'afecten. ${parts.join('. ')}.${unclear > 0 ? ` ${unclear === 1 ? 'Un factor encara no té' : `${unclear} factors encara no tenen`} un efecte clar.` : ''}`,
          };
        },
      },
      {
        label: 'escoltar els dies de fatiga alta',
        phrases: ['dies', 'fatiga alta', 'dies dolents', 'episodis'],
        action: () => {
          if (episodes.length === 0) return { say: 'En els últims 90 dies no hi ha cap dia de fatiga alta.' };
          const parts = episodes.slice(0, 3).map((e) => `${formatLongDate(e.date)}, fatiga ${n1(e.fatigue)}`);
          return { say: `Els més recents. ${parts.join('. ')}.` };
        },
      },
      {
        label: 'saber si hi ha possibles brots',
        phrases: ['brot', 'brots', 'recaigudes'],
        action: () => {
          const days = report.relapseDays;
          if (days.length === 0) return { say: 'No has indicat cap dia amb símptomes de possible brot.' };
          return {
            say: `Has indicat símptomes de possible brot ${days.length === 1 ? 'un dia' : `${days.length} dies`}, l'últim el ${formatLongDate(days[0])}. Aquests dies no compten com a fatiga alta.`,
          };
        },
      },
      demoOption,
    ],
  };
}

function cost({ cost: data, today }: VoiceData): VoiceScreen {
  const what = "Ets a Cost, on es compta el que us costa la malaltia mentre espereu l'ajut de dependència.";
  const summary = summarise(data, parseDayKey(today));
  if (!summary) {
    return {
      tab: 'cost',
      intro: `${what} Encara no has començat: cal posar la data de la sol·licitud de l'ajut, amb la pantalla.`,
      options: [],
    };
  }
  const waiting = !data.resolved;
  return {
    tab: 'cost',
    intro:
      `${what} ${data.example ? "Ara mostra un exemple. " : ''}De la vostra butxaca, fins avui: ${euros(summary.outOfPocket)}. ` +
      `${waitVsPlaCura(summary.daysWaited)}.`,
    options: [
      {
        label: 'saber on van els diners',
        phrases: ['on van', 'categories', 'diners', 'en que'],
        action: () => {
          const cats = (Object.keys(summary.byCategory) as ExpenseCategory[])
            .filter((c) => summary.byCategory[c] > 0)
            .sort((a, b) => summary.byCategory[b] - summary.byCategory[a])
            .slice(0, 3);
          if (cats.length === 0) return { say: 'Encara no hi ha cap despesa.' };
          return {
            say: `En total, ${euros(summary.total)}. ${cats.map((c) => `${CATEGORY_INFO[c].label}: ${euros(summary.byCategory[c])}`).join('. ')}.`,
          };
        },
      },
      {
        label: "saber com està l'ajut",
        phrases: ['ajut', 'ajuda de dependencia', 'sollicitud', 'resolucio'],
        action: () => ({
          say: waiting
            ? `L'ajut encara no s'ha resolt. Porteu ${summary.daysWaited} dies esperant.`
            : `L'ajut es va resoldre. Fins avui n'heu rebut ${euros(summary.aidReceived)}, i les despeses sumen ${euros(summary.total)}.`,
        }),
      },
      {
        label: 'escoltar les últimes despeses',
        phrases: ['despeses', 'ultimes', 'llista'],
        action: () => {
          const last = [...data.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
          if (last.length === 0) return { say: 'Encara no hi ha cap despesa. Les pots afegir amb el botó de la pantalla.' };
          return {
            say: `${last.map((e) => `${e.label}, ${euros(e.amount)}, el ${formatLongDate(parseDayKey(e.date))}`).join('. ')}.`,
          };
        },
      },
    ],
  };
}
