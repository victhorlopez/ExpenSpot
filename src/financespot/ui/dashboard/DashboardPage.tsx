import { Banner, Button, Card, EmptyState, Icon, PageTitle, Text } from '@kit';
import { Link } from 'react-router';
import type { DashboardModel } from '../../application/ports/in';
import { contains } from '../../domain/period';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { periodQuery, usePeriod } from '../common/usePeriod';
import { useI18n } from '../i18n/useI18n';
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
const DRILL_DOWN: Record<string, { path: string; label: 'allTransactions' | 'allReceipts'; byEntry?: boolean }> = {
  expenses: { path: '/transactions', label: 'allTransactions', byEntry: true },
  shopping: { path: '/shopping/receipts', label: 'allReceipts' },
};

/**
 * One page for every source. It renders only what the model contains, so the
 * Overview and Shopping dashboards differ by data alone.
 */
export const DashboardPage = ({ sourceId }: { sourceId: string }) => {
  const { analytics } = useServices();
  const { t, errorText, sourceTitle } = useI18n();
  const [p, setP] = usePeriod();
  const [state, retry] = useAsync(() => analytics.dashboard(sourceId, p), [analytics, sourceId, p.from, p.to]);
  const model = state.data;
  const source = model?.source ?? analytics.sources().find((s) => s.id === sourceId);
  const drill = DRILL_DOWN[sourceId];
  const drillHref = (category?: string) =>
    drill ? `${drill.path}${periodQuery(p, category ? { category } : {})}` : undefined;

  const entryHref = (key: 'item' | 'merchant') =>
    drill?.byEntry ? (name: string) => `${drill.path}${periodQuery(p, { [key]: name })}` : undefined;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{source && sourceTitle(source)}</PageTitle>
        <PeriodPicker value={p} onChange={setP} />
      </div>

      {state.status === 'error' && (
        <Banner tone="error">
          {t.dashboard.loadError(errorText(state.error))}
          <Button variant="text" size="sm" onClick={retry}>{t.dashboard.retry}</Button>
        </Banner>
      )}
      {!model && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}

      {model && !model.hasAnyData && <NoData sourceId={sourceId} />}

      {model && model.hasAnyData && (
        <div className={`dashboard ${state.status === 'loading' ? 'is-loading' : ''}`} aria-busy={state.status === 'loading'}>
          <KpiTiles model={model} />
          {/* Budgets are about now, so they would mislead next to another month's figures. */}
          {sourceId === 'expenses' && contains(p, new Date().toISOString()) && <BudgetCard />}
          {model.kpis.itemCount === 0 ? (
            <Card><Text muted>{t.dashboard.nothingInPeriod}</Text></Card>
          ) : (
            <>
              <div className="grid-2">
                <TrendChart model={model} />
                <CategoryBreakdown model={model} hrefFor={drill ? drillHref : undefined} />
              </div>
              <div className="grid-2">
                <RankedList
                  title={model.source.itemNoun === 'product' ? t.dashboard.topProducts : t.dashboard.biggestItems}
                  entries={model.topLabels}
                  categories={model.categories}
                  hrefFor={entryHref('item')}
                />
                {model.merchantCount > 1 && (
                  <RankedList
                    title={sourceId === 'shopping' ? t.dashboard.byStore : t.dashboard.topMerchants}
                    entries={model.topMerchants}
                    categories={model.categories}
                    hrefFor={entryHref('merchant')}
                  />
                )}
              </div>
              {drill && (
                <div className="row">
                  <Button asChild variant="outlined">
                    <Link to={drillHref()!}>{t.dashboard[drill.label]} <Icon name="chevron-right" /></Link>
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
  const { t } = useI18n();
  const shopping = sourceId === 'shopping';
  return (
    <EmptyState
      title={shopping ? t.dashboard.noTickets : t.dashboard.noExpenses}
      action={
        <Button asChild>
          <Link to={shopping ? '/shopping/scan' : '/transactions'}>{shopping ? t.receipts.scan : t.dashboard.addExpense}</Link>
        </Button>
      }
    >
      {shopping ? t.dashboard.noTicketsText : t.dashboard.noExpensesText}
    </EmptyState>
  );
};

export type { DashboardModel };
