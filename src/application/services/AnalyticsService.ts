import { analyse } from '../../domain/analytics';
import type { Period } from '../../domain/period';
import type { AnalyticsUseCases, DashboardModel, SourceInfo } from '../ports/in';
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
    const [items, categories] = await Promise.all([source.items(), source.categories()]);
    const { id, title, itemNoun, hasIncome } = source;
    return {
      ...analyse(items, period),
      source: { id, title, itemNoun, hasIncome },
      period,
      categories,
      hasAnyData: items.length > 0,
    };
  }
}
