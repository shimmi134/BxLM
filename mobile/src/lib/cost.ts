/**
 * Hidden-cost metric (R4): out-of-pocket cost borne between the dependency-benefit application date
 * and the resolution date (or today, if the family is still waiting). See docs/04-hidden-cost.md.
 */
import type { Icon } from '@/data/factors';
import { addDays, addMonths, dayKey, daysBetween, parseDayKey, startOfDay } from '@/lib/dates';

export type ExpenseCategory = 'fisio' | 'transport' | 'material' | 'altres';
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
  /** Unpaid care given by family, hours per week. */
  careHoursPerWeek: number;
  /** €/h used to value informal care (replacement-cost method). Editable. */
  careHourlyRate: number;
  /** True while the screen shows the built-in example instead of the family's own data. */
  example?: boolean;
};

/** Legal maximum from application to resolution, Llei 39/2006 (proposal slide 7). */
export const LEGAL_MAX_DAYS = 180;
/** Pla CURA target (Govern de Catalunya, 2026; proposal slide 7). */
export const PLA_CURA_TARGET_DAYS = 60;
/**
 * Default hourly value of informal care: upper end of the €7.67–12.71/h range used in Spanish informal-care
 * studies (2008 prices; docs/04-hidden-cost.md). ⚠️ Should be updated to a current home-care wage.
 */
export const DEFAULT_CARE_HOURLY_RATE = 12.71;

export const EMPTY_COST_DATA: CostData = {
  applicationDate: null,
  resolved: false,
  resolutionDate: null,
  expenses: [],
  careHoursPerWeek: 0,
  careHourlyRate: DEFAULT_CARE_HOURLY_RATE,
};

export const CATEGORY_INFO: Record<
  ExpenseCategory,
  { label: string; color: string; icon: Icon }
> = {
  fisio: {
    label: 'Fisioteràpia i entrenament',
    color: '#30B0C7',
    icon: { ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' },
  },
  transport: {
    label: 'Desplaçaments',
    color: '#007AFF',
    icon: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  },
  material: {
    label: 'Adaptacions i material',
    color: '#AF52DE',
    icon: { ios: 'wrench.and.screwdriver.fill', android: 'build', web: 'build' },
  },
  altres: {
    label: 'Altres',
    color: '#8E8E93',
    icon: { ios: 'ellipsis.circle.fill', android: 'more_horiz', web: 'more_horiz' },
  },
};

export const CARE_COLOR = '#FF2D55';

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

export type CostSummary = {
  daysWaited: number;
  endDate: Date;
  cashTotal: number;
  careTotal: number;
  total: number;
  perDay: number;
  byCategory: Record<ExpenseCategory, number>;
  perExpense: Record<string, { occurrences: number; total: number }>;
  daysOverLegal: number;
  daysOverTarget: number;
};

export function summarise(data: CostData, today: Date = new Date()): CostSummary | null {
  if (!data.applicationDate) return null;
  const from = parseDayKey(data.applicationDate);
  const end = data.resolved && data.resolutionDate ? parseDayKey(data.resolutionDate) : startOfDay(today);
  const daysWaited = Math.max(0, daysBetween(from, end));

  const byCategory: Record<ExpenseCategory, number> = { fisio: 0, transport: 0, material: 0, altres: 0 };
  const perExpense: CostSummary['perExpense'] = {};
  let cashTotal = 0;
  for (const e of data.expenses) {
    const occurrences = occurrencesInRange(e, from, end);
    const total = occurrences * e.amount;
    perExpense[e.id] = { occurrences, total };
    byCategory[e.category] += total;
    cashTotal += total;
  }

  const careTotal = (daysWaited / 7) * data.careHoursPerWeek * data.careHourlyRate;
  const total = cashTotal + careTotal;

  return {
    daysWaited,
    endDate: end,
    cashTotal,
    careTotal,
    total,
    perDay: daysWaited > 0 ? total / daysWaited : 0,
    byCategory,
    perExpense,
    daysOverLegal: Math.max(0, daysWaited - LEGAL_MAX_DAYS),
    daysOverTarget: Math.max(0, daysWaited - PLA_CURA_TARGET_DAYS),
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
    careHoursPerWeek: 12,
    careHourlyRate: DEFAULT_CARE_HOURLY_RATE,
    example: true,
    expenses: [
      { id: 'ex-fisio', category: 'fisio', label: 'Fisioteràpia neurològica', amount: 45, date: key(addDays(app, 4)), recurrence: 'weekly' },
      { id: 'ex-taxi', category: 'transport', label: 'Taxi a rehabilitació', amount: 60, date: key(addDays(app, 10)), recurrence: 'monthly' },
      { id: 'ex-banys', category: 'material', label: 'Adaptació del bany', amount: 1800, date: key(addDays(app, 35)), recurrence: 'none' },
      { id: 'ex-cadira', category: 'material', label: 'Cadira de dutxa', amount: 95, date: key(addDays(app, 20)), recurrence: 'none' },
    ],
  };
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
