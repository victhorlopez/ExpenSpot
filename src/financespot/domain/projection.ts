import { addMonths, monthCount, monthOf, monthsIn, type MonthKey, type Period } from './period';
import type { SpendItem } from './spend';

/** Illustrative yearly returns, not forecasts, lowest first. */
export const SCENARIOS = [
  { id: 'cautious', yearlyReturn: 0.02 },
  { id: 'expected', yearlyReturn: 0.05 },
  { id: 'optimistic', yearlyReturn: 0.07 },
] as const;
export type ScenarioId = (typeof SCENARIOS)[number]['id'];

export const HORIZONS = [5, 10, 20, 30] as const;
export type Horizon = (typeof HORIZONS)[number];

/** Enough to even out yearly bills and bonuses. */
const MAX_MONTHS = 12;

export interface MonthlySavings {
  /** Income minus spending in an average month; negative when more was spent. */
  readonly cents: number;
  /** The months behind the average. */
  readonly period: Period;
}

/**
 * Average savings over the last complete months, up to 12. The current month is not over yet,
 * and the first one with data may have started halfway, so it only counts when it is the only one.
 * Months after the last transaction are not counted: they are more likely missing than empty.
 */
export const monthlySavings = (items: readonly SpendItem[], currentMonth: MonthKey): MonthlySavings | undefined => {
  const past = items.filter((i) => monthOf(i.date) < currentMonth);
  if (!past.length) return undefined;
  const months = past.map((i) => monthOf(i.date)).sort();
  const first = months[0];
  const to = months[months.length - 1];
  const earliest = first === to ? first : addMonths(first, 1);
  const windowStart = addMonths(to, 1 - MAX_MONTHS);
  const period = { from: earliest > windowStart ? earliest : windowStart, to };
  const total = past
    .filter((i) => monthOf(i.date) >= period.from)
    .reduce((s, i) => s + (i.kind === 'income' ? i.cents : -i.cents), 0);
  return { cents: Math.round(total / monthCount(period)), period };
};

export interface ProjectionPoint {
  readonly month: MonthKey;
  /** The starting amount plus everything added since, without returns. */
  readonly contributedCents: number;
  readonly cents: Readonly<Record<ScenarioId, number>>;
}

/** What an amount grows to when the same sum is added at the end of every month. Compounded monthly. */
const grow = (startCents: number, monthlyCents: number, yearlyReturn: number, months: number): number => {
  const rate = yearlyReturn / 12;
  if (rate === 0) return startCents + monthlyCents * months;
  const factor = (1 + rate) ** months;
  return Math.round(startCents * factor + (monthlyCents * (factor - 1)) / rate);
};

/** One point a year, from now (the starting amount) to the end of the horizon. */
export const project = (input: {
  startCents: number;
  monthlyCents: number;
  from: MonthKey;
  years: number;
  scenarios?: readonly { id: ScenarioId; yearlyReturn: number }[];
}): ProjectionPoint[] => {
  const { startCents, monthlyCents, from, years, scenarios = SCENARIOS } = input;
  return monthsIn({ from, to: addMonths(from, years * 12) })
    .map((month, i) => ({ month, i }))
    .filter(({ i }) => i % 12 === 0)
    .map(({ month, i }) => ({
      month,
      contributedCents: startCents + monthlyCents * i,
      cents: Object.fromEntries(
        scenarios.map((s) => [s.id, grow(startCents, monthlyCents, s.yearlyReturn, i)]),
      ) as Record<ScenarioId, number>,
    }));
};
