import {
  contains,
  daysInMonth,
  isSingleMonth,
  monthCount,
  monthsIn,
  previousPeriod,
  type Period,
} from './period';
import { labelKey, type SpendItem } from './spend';

export interface CategoryTotal {
  readonly categoryId: string;
  readonly cents: number;
  readonly count: number;
}

export interface TrendPoint {
  /** YYYY-MM for monthly buckets, YYYY-MM-DD for daily ones. */
  readonly key: string;
  readonly total: number;
  /** Running total since the start of the period (used for the daily view). */
  readonly cumulative: number;
  readonly byCategory: Readonly<Record<string, number>>;
}

export interface RankedEntry {
  readonly name: string;
  readonly cents: number;
  readonly count: number;
  /** Categories of the items behind this entry, the one with the most spend first. */
  readonly categoryIds: readonly string[];
}

export interface Kpis {
  readonly spent: number;
  readonly income: number;
  readonly net: number;
  readonly previousSpent: number;
  readonly averagePerMonth: number;
  readonly itemCount: number;
}

export interface Analytics {
  readonly kpis: Kpis;
  readonly byCategory: readonly CategoryTotal[];
  readonly granularity: 'day' | 'month';
  readonly trend: readonly TrendPoint[];
  readonly topLabels: readonly RankedEntry[];
  readonly topMerchants: readonly RankedEntry[];
  /** Distinct merchants among the spend in the period. */
  readonly merchantCount: number;
}

const sum = (xs: readonly SpendItem[]) => xs.reduce((s, x) => s + x.cents, 0);

const rank = (items: readonly SpendItem[], key: (i: SpendItem) => string | undefined, limit: number) => {
  const map = new Map<string, { display: string; cents: number; count: number; categories: Map<string, number> }>();
  for (const i of items) {
    const raw = key(i)?.trim();
    if (!raw) continue;
    const k = labelKey(raw);
    const e = map.get(k) ?? { display: raw, cents: 0, count: 0, categories: new Map<string, number>() };
    e.cents += i.cents;
    e.count += 1;
    e.categories.set(i.categoryId, (e.categories.get(i.categoryId) ?? 0) + i.cents);
    map.set(k, e);
  }
  return [...map.values()]
    .filter((e) => e.cents > 0)
    .sort((a, b) => b.cents - a.cents)
    .slice(0, limit)
    .map(({ display, cents, count, categories }) => ({
      name: display,
      cents,
      count,
      categoryIds: [...categories].sort((a, b) => b[1] - a[1]).map(([id]) => id),
    }));
};

/** Everything a dashboard shows, computed from plain items. Pure; no I/O. */
export const analyse = (all: readonly SpendItem[], p: Period, topN = 8): Analytics => {
  const inPeriod = all.filter((i) => contains(p, i.date));
  const spend = inPeriod.filter((i) => i.kind === 'spend');
  const income = inPeriod.filter((i) => i.kind === 'income');
  const prev = previousPeriod(p);
  const spent = sum(spend);
  const incomeCents = sum(income);

  const cats = new Map<string, { cents: number; count: number }>();
  for (const i of spend) {
    const c = cats.get(i.categoryId) ?? { cents: 0, count: 0 };
    c.cents += i.cents;
    c.count += 1;
    cats.set(i.categoryId, c);
  }
  const byCategory = [...cats.entries()]
    .map(([categoryId, v]) => ({ categoryId, ...v }))
    .sort((a, b) => b.cents - a.cents);

  const granularity = isSingleMonth(p) ? 'day' : 'month';
  const keys =
    granularity === 'month'
      ? monthsIn(p)
      : Array.from({ length: daysInMonth(p.from) }, (_, d) => `${p.from}-${String(d + 1).padStart(2, '0')}`);
  const buckets = new Map(keys.map((k) => [k, { total: 0, byCategory: {} as Record<string, number> }]));
  for (const i of spend) {
    const b = buckets.get(granularity === 'month' ? i.date.slice(0, 7) : i.date);
    if (!b) continue;
    b.total += i.cents;
    b.byCategory[i.categoryId] = (b.byCategory[i.categoryId] ?? 0) + i.cents;
  }
  let running = 0;
  const trend = keys.map((key) => {
    const b = buckets.get(key)!;
    running += b.total;
    return { key, total: b.total, cumulative: running, byCategory: b.byCategory };
  });

  return {
    kpis: {
      spent,
      income: incomeCents,
      net: incomeCents - spent,
      previousSpent: sum(all.filter((i) => i.kind === 'spend' && contains(prev, i.date))),
      averagePerMonth: Math.round(spent / monthCount(p)),
      itemCount: spend.length,
    },
    byCategory,
    granularity,
    trend,
    topLabels: rank(spend, (i) => i.label, topN),
    topMerchants: rank(spend, (i) => i.merchant, topN),
    merchantCount: new Set(spend.map((i) => i.merchant?.trim().toLowerCase()).filter(Boolean)).size,
  };
};
