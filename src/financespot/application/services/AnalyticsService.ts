import { analyse } from '../../domain/analytics';
import { contains, type Period } from '../../domain/period';
import type { SpendItem } from '../../domain/spend';
import type { AnalyticsUseCases, DashboardModel, HeldApartSummary, SourceInfo } from '../ports/in';
import type { SpendSource } from '../sources/SpendSource';

export class AnalyticsService implements AnalyticsUseCases {
  private readonly registry: ReadonlyMap<string, SpendSource>;

  constructor(sources: SpendSource[]) {
    this.registry = new Map(sources.map((s) => [s.id, s]));
  }

  sources(): SourceInfo[] {
    return [...this.registry.values()].map(({ id, title, itemNoun, hasIncome }) => ({ id, title, itemNoun, hasIncome }));
  }

  async dashboard(sourceId: string, period: Period): Promise<DashboardModel> {
    const source = this.registry.get(sourceId);
    if (!source) throw new Error(`Unknown source: ${sourceId}`);
    const [all, allCategories] = await Promise.all([source.items(), source.categories()]);
    const apart = source.heldApart;
    const items = apart ? all.filter((i) => i.categoryId !== apart.categoryId) : all;
    const categories = apart ? allCategories.filter((c) => c.id !== apart.categoryId) : allCategories;
    const { id, title, itemNoun, hasIncome } = source;
    return {
      ...analyse(items, period),
      source: { id, title, itemNoun, hasIncome },
      period,
      categories,
      hasAnyData: all.length > 0,
      heldApart: apart ? heldApart(all.filter((i) => i.categoryId === apart.categoryId), apart.label, period) : undefined,
    };
  }
}

const heldApart = (items: readonly SpendItem[], label: string, period: Period): HeldApartSummary | undefined => {
  if (!items.length) return undefined;
  const inPeriod = items.filter((i) => contains(period, i.date));
  return {
    label,
    outstandingCents: items.filter((i) => i.date.slice(0, 7) <= period.to).reduce((s, i) => s + i.cents, 0),
    paidCents: inPeriod.filter((i) => i.cents > 0).reduce((s, i) => s + i.cents, 0),
    refundedCents: -inPeriod.filter((i) => i.cents < 0).reduce((s, i) => s + i.cents, 0),
  };
}
