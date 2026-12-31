import { Banner, Button, Card, EmptyState, Icon, PageTitle, Text } from '@kit';
import { Link } from 'react-router';
import type { DashboardModel } from '../../../../application/ports/in';
import { contains } from '../../../../domain/period';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { periodQuery, usePeriod } from '../common/usePeriod';
import { useServices } from '../ServicesContext';
import { BudgetCard } from './BudgetCard';
import { CategoryBreakdown } from './CategoryBreakdown';
import { KpiTiles } from './KpiTiles';
import { RankedList } from './RankedList';
import { TrendChart } from './TrendChart';

/**
 * Where a click on a category leads, per source. Add an entry when adding a source with its own list page.
 * byEntry: that page can also show a single item or merchant (?item=, ?merchant=).
 */
const DRILL_DOWN: Record<string, { path: string; label: string; byEntry?: boolean }> = {
  expenses: { path: '/transactions', label: 'See all transactions', byEntry: true },
  shopping: { path: '/shopping/receipts', label: 'See all receipts' },
};

/**
 * One page for every source. It renders only what the model contains, so the
 * Overview and Shopping dashboards differ by data alone.
 */
export const DashboardPage = ({ sourceId }: { sourceId: string }) => {
  const { analytics } = useServices();
  const [p, setP] = usePeriod();
  const [state, retry] = useAsync(() => analytics.dashboard(sourceId, p), [analytics, sourceId, p.from, p.to]);
  const model = state.data;
  const drill = DRILL_DOWN[sourceId];
  const drillHref = (category?: string) =>
    drill ? `${drill.path}${periodQuery(p, category ? { category } : {})}` : undefined;

  const entryHref = (key: 'item' | 'merchant') =>
    drill?.byEntry ? (name: string) => `${drill.path}${periodQuery(p, { [key]: name })}` : undefined;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{model?.source.title ?? analytics.sources().find((s) => s.id === sourceId)?.title}</PageTitle>
        <PeriodPicker value={p} onChange={setP} />
      </div>

      {state.status === 'error' && (
        <Banner tone="error">
          Could not load data: {state.error.message}
          <Button variant="text" size="sm" onClick={retry}>Retry</Button>
        </Banner>
      )}
      {!model && state.status === 'loading' && <Card><Text muted>Loading…</Text></Card>}

      {model && !model.hasAnyData && <NoData sourceId={sourceId} />}

      {model && model.hasAnyData && (
        <div className={`dashboard ${state.status === 'loading' ? 'is-loading' : ''}`} aria-busy={state.status === 'loading'}>
          <KpiTiles model={model} />
          {/* Budgets are about now, so they would mislead next to another month's figures. */}
          {sourceId === 'expenses' && contains(p, new Date().toISOString()) && <BudgetCard />}
          {model.kpis.itemCount === 0 ? (
            <Card><Text muted>Nothing recorded in this period.</Text></Card>
          ) : (
            <>
              <div className="grid-2">
                <TrendChart model={model} />
                <CategoryBreakdown model={model} hrefFor={drill ? drillHref : undefined} />
              </div>
              <div className="grid-2">
                <RankedList
                  title={model.source.itemNoun === 'product' ? 'Top products' : 'Biggest items'}
                  entries={model.topLabels}
                  categories={model.categories}
                  hrefFor={entryHref('item')}
                />
                {model.merchantCount > 1 && (
                  <RankedList
                    title={sourceId === 'shopping' ? 'By store' : 'Top merchants'}
                    entries={model.topMerchants}
                    categories={model.categories}
                    hrefFor={entryHref('merchant')}
                  />
                )}
              </div>
              {drill && (
                <div className="row">
                  <Button asChild variant="outlined">
                    <Link to={drillHref()!}>{drill.label} <Icon name="chevron-right" /></Link>
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

const NoData = ({ sourceId }: { sourceId: string }) => {
  const shopping = sourceId === 'shopping';
  return (
    <EmptyState
      title={shopping ? 'No tickets scanned yet' : 'No expenses yet'}
      action={
        <Button asChild>
          <Link to={shopping ? '/shopping/scan' : '/transactions'}>{shopping ? 'Scan a ticket' : 'Add an expense'}</Link>
        </Button>
      }
    >
      {shopping
        ? 'Scan a supermarket ticket to see what you spend on groceries, product by product.'
        : 'Add your first expense to get started.'}
    </EmptyState>
  );
};

export type { DashboardModel };
