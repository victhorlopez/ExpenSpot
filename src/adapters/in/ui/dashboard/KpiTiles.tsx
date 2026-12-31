import { StatTile } from '@kit';
import type { DashboardModel } from '../../../../application/ports/in';
import { isSingleMonth, monthCount } from '../../../../domain/period';
import { eur } from '../common/format';

export const KpiTiles = ({ model }: { model: DashboardModel }) => {
  const { kpis, source, period } = model;
  const change = kpis.previousSpent ? (kpis.spent - kpis.previousSpent) / kpis.previousSpent : null;
  const prevLabel = isSingleMonth(period) ? 'last month' : `previous ${monthCount(period)} months`;
  return (
    <div className="kpis">
      <StatTile
        label="Spent"
        value={eur(kpis.spent)}
        change={
          change === null
            ? undefined
            : { direction: change > 0 ? 'up' : 'down', good: change <= 0, text: `${Math.abs(change * 100).toFixed(0)}%` }
        }
        note={change !== null && `vs ${prevLabel}`}
      />
      {source.hasIncome && <StatTile label="Income" value={eur(kpis.income)} />}
      {source.hasIncome && <StatTile label="Net" value={eur(kpis.net)} note={kpis.net >= 0 ? 'saved' : 'overspent'} />}
      {!isSingleMonth(period) && <StatTile label="Average per month" value={eur(kpis.averagePerMonth)} />}
      <StatTile label={`${source.itemNoun[0].toUpperCase()}${source.itemNoun.slice(1)}s`} value={String(kpis.itemCount)} />
      {model.heldApart && (
        <StatTile
          label={model.heldApart.label}
          value={eur(model.heldApart.outstandingCents)}
          note={`${eur(model.heldApart.paidCents)} paid · ${eur(model.heldApart.refundedCents)} back in this period`}
        />
      )}
    </div>
  );
};
