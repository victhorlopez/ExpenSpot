import { StatTile } from '@kit';
import type { DashboardModel } from '../../../../application/ports/in';
import { isSingleMonth, monthCount } from '../../../../domain/period';
import { useI18n } from '../i18n/I18nContext';

export const KpiTiles = ({ model }: { model: DashboardModel }) => {
  const { t, eur } = useI18n();
  const { kpis, source, period } = model;
  const change = kpis.previousSpent ? (kpis.spent - kpis.previousSpent) / kpis.previousSpent : null;
  const versus = isSingleMonth(period) ? t.dashboard.vsLastMonth : t.dashboard.vsPrevious(monthCount(period));
  return (
    <div className="kpis">
      <StatTile
        label={t.dashboard.spent}
        value={eur(kpis.spent)}
        change={
          change === null
            ? undefined
            : { direction: change > 0 ? 'up' : 'down', good: change <= 0, text: `${Math.abs(change * 100).toFixed(0)}%` }
        }
        note={change !== null && versus}
      />
      {source.hasIncome && <StatTile label={t.dashboard.income} value={eur(kpis.income)} />}
      {source.hasIncome && <StatTile label={t.dashboard.net} value={eur(kpis.net)} note={kpis.net >= 0 ? t.dashboard.saved : t.dashboard.overspent} />}
      {!isSingleMonth(period) && <StatTile label={t.dashboard.averagePerMonth} value={eur(kpis.averagePerMonth)} />}
      <StatTile label={source.itemNoun === 'product' ? t.dashboard.products : t.nav.transactions} value={String(kpis.itemCount)} />
      {model.heldApart && (
        <StatTile
          label={source.id === 'shopping' ? t.dashboard.depositOutstanding : model.heldApart.label}
          value={eur(model.heldApart.outstandingCents)}
          note={t.dashboard.paidAndBack(eur(model.heldApart.paidCents), eur(model.heldApart.refundedCents))}
        />
      )}
    </div>
  );
};
