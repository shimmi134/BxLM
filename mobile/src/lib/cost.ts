/**
 * Hidden cost (R4): every expense of the illness (care included, as a category) up to today, the dependency benefit received since
 * its resolution, and what is left out of pocket. The waiting time runs from the application date
 * and the resolution date (or today, if the family is still waiting). See docs/04-hidden-cost.md.
 */
import { Pastel } from '@/constants/palette';
import type { Icon } from '@/data/factors';
import { addDays, addMonths, dayKey, daysBetween, parseDayKey, startOfDay } from '@/lib/dates';
import { formatNumber } from '@/lib/format';

export type ExpenseCategory = 'fisio' | 'transport' | 'material' | 'cura' | 'altres';
export type Recurrence = 'none' | 'weekly' | 'monthly';

export type Expense = {
  id: string;
  category: ExpenseCategory;
  label: string;
  /** Euros per occurrence. */
  amount: number;
  /** First (or only) date, `YYYY-MM-DD`. */
  date: string;
  recurrence: Recurrence;
};

export type CostData = {
  applicationDate: string | null;
  resolved: boolean;
  resolutionDate: string | null;
  expenses: Expense[];
  /** Amount of the dependency benefit, € per month (null = not known yet). */
  aidMonthly: number | null;
  /** True while the screen shows the built-in example instead of the family's own data. */
  example?: boolean;
};

export const EMPTY_COST_DATA: CostData = {
  applicationDate: null,
  resolved: false,
  resolutionDate: null,
  expenses: [],
  aidMonthly: null,
};

export const CATEGORY_INFO: Record<
  ExpenseCategory,
  { label: string; color: string; icon: Icon }
> = {
  fisio: {
    label: 'Fisioteràpia i entrenament',
    color: Pastel.blue,
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
  },
  transport: {
    label: 'Desplaçaments',
    color: Pastel.indigo,
    icon: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  },
  material: {
    label: 'Adaptacions i material',
    color: Pastel.green,
    icon: { ios: 'wrench.and.screwdriver.fill', android: 'build', web: 'build' },
  },
  cura: {
    label: 'Cura i assistència',
    color: Pastel.teal,
    icon: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  },
  altres: {
    label: 'Altres',
    color: Pastel.gray,
    icon: { ios: 'ellipsis.circle.fill', android: 'more_horiz', web: 'more_horiz' },
  },
};

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: 'Un sol cop',
  weekly: 'Cada setmana',
  monthly: 'Cada mes',
};

/** How many times an expense falls inside [from, to] (both inclusive). */
export function occurrencesInRange(expense: Expense, from: Date, to: Date): number {
  const start = parseDayKey(expense.date);
  const lo = startOfDay(from).getTime();
  const hi = startOfDay(to).getTime();
  if (expense.recurrence === 'none') {
    const t = start.getTime();
    return t >= lo && t <= hi ? 1 : 0;
  }
  let count = 0;
  let i = 0;
  // Bounded loop: at most ~10 years of weekly occurrences.
  while (i < 600) {
    const d = expense.recurrence === 'weekly' ? addDays(start, i * 7) : addMonths(start, i);
    const t = d.getTime();
    if (t > hi) break;
    if (t >= lo) count += 1;
    i += 1;
  }
  return count;
}

/**
 * Pla CURA (Generalitat, 2026): target time from application to dependency benefit, in days. Source: the challenge proposal
 * (slide 7) and docs/04-hidden-cost.md §1.
 */
export const PLA_CURA_TARGET_DAYS = 60;

/** "480 dies d'espera (8 vegades més que el Pla Cura)": the wait compared with the Pla CURA target, for Cost and Mode veu. */
export function waitVsPlaCura(daysWaited: number): string {
  const days = `${formatNumber(daysWaited)} ${daysWaited === 1 ? 'dia' : 'dies'} d'espera`;
  if (daysWaited <= PLA_CURA_TARGET_DAYS) return `${days} (dins del termini del Pla Cura)`;
  const times = Math.round((daysWaited / PLA_CURA_TARGET_DAYS) * 10) / 10;
  return `${days} (${formatNumber(times, times % 1 ? 1 : 0)} vegades més que el Pla Cura)`;
}

export type CostSummary = {
  daysWaited: number;
  endDate: Date;
  /** Every expense of the illness up to today (the aid is not subtracted here, nor by category). */
  total: number;
  /** Monthly benefit payments from the resolution date to today (0 while waiting or with no amount). */
  aidPayments: number;
  /** € of benefit received so far: aidMonthly × aidPayments. */
  aidReceived: number;
  /** What the family pays itself: expenses minus the aid received (never below 0). */
  outOfPocket: number;
  byCategory: Record<ExpenseCategory, number>;
  perExpense: Record<string, { occurrences: number; total: number }>;
};

export function summarise(data: CostData, today: Date = new Date()): CostSummary | null {
  if (!data.applicationDate) return null;
  const from = parseDayKey(data.applicationDate);
  const end = data.resolved && data.resolutionDate ? parseDayKey(data.resolutionDate) : startOfDay(today);
  const daysWaited = Math.max(0, daysBetween(from, end));

  const byCategory: Record<ExpenseCategory, number> = { fisio: 0, transport: 0, material: 0, cura: 0, altres: 0 };
  const perExpense: CostSummary['perExpense'] = {};
  let total = 0;
  // Every expense counts, from its own date up to today: the screen shows what the illness costs, before and after the aid.
  const now = startOfDay(today);
  for (const e of data.expenses) {
    const occurrences = occurrencesInRange(e, parseDayKey(e.date), now);
    const expenseTotal = occurrences * e.amount;
    perExpense[e.id] = { occurrences, total: expenseTotal };
    byCategory[e.category] += expenseTotal;
    total += expenseTotal;
  }

  // Benefit received: one monthly payment per month from the resolution date to today (both inclusive).
  const aidPayments =
    data.resolved && data.resolutionDate && data.aidMonthly
      ? occurrencesInRange(
          { id: 'aid', category: 'altres', label: '', amount: data.aidMonthly, date: data.resolutionDate, recurrence: 'monthly' },
          parseDayKey(data.resolutionDate),
          startOfDay(today),
        )
      : 0;

  return {
    daysWaited,
    endDate: end,
    total,
    aidPayments,
    aidReceived: aidPayments * (data.aidMonthly ?? 0),
    outOfPocket: Math.max(0, total - aidPayments * (data.aidMonthly ?? 0)),
    byCategory,
    perExpense,
  };
}

/**
 * Example household for the demo. The amounts are made-up inputs a family might type, not statistics.
 * The wait is set to 261 days, the average in Catalonia (Observatori Estatal de la Dependència, Oct 2026; proposal slide 7).
 */
export function exampleCostData(today: Date = new Date()): CostData {
  const app = addDays(startOfDay(today), -261);
  const key = dayKey;
  return {
    applicationDate: key(app),
    resolved: false,
    resolutionDate: null,
    aidMonthly: null,
    example: true,
    expenses: [
      { id: 'ex-fisio', category: 'fisio', label: 'Fisioteràpia neurològica', amount: 45, date: key(addDays(app, 4)), recurrence: 'weekly' },
      { id: 'ex-taxi', category: 'transport', label: 'Taxi a rehabilitació', amount: 60, date: key(addDays(app, 10)), recurrence: 'monthly' },
      { id: 'ex-banys', category: 'material', label: 'Adaptació del bany', amount: 1800, date: key(addDays(app, 35)), recurrence: 'none' },
      { id: 'ex-cura', category: 'cura', label: 'Cuidadora a domicili', amount: 90, date: key(addDays(app, 14)), recurrence: 'weekly' },
      { id: 'ex-cadira', category: 'material', label: 'Cadira de dutxa', amount: 95, date: key(addDays(app, 20)), recurrence: 'none' },
    ],
  };
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
