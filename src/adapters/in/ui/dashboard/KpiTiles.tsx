import { Card } from '@kit';
import type { ReactNode } from 'react';
import type { DashboardModel } from '../../../../application/ports/in';
import { isSingleMonth, monthCount } from '../../../../domain/period';
import { eur } from '../common/format';

export const KpiTiles = ({ model }: { model: DashboardModel }) => {
  const { kpis, source, period } = model;
  const change = kpis.previousSpent ? (kpis.spent - kpis.previousSpent) / kpis.previousSpent : null;
  const prevLabel = isSingleMonth(period) ? 'last month' : `previous ${monthCount(period)} months`;
  return (
    <div className="kpis">
      <Tile label="Spent" value={eur(kpis.spent)}>
        {change !== null && (
          <><span className={change > 0 ? 'delta up' : 'delta down'}>
            {change > 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(0)}%</span> <span className="muted">vs {prevLabel}
          </span></>
        )}
      </Tile>
      {source.hasIncome && <Tile label="Income" value={eur(kpis.income)} />}
      {source.hasIncome && (
        <Tile label="Net" value={eur(kpis.net)}>
          <span className="muted">{kpis.net >= 0 ? 'saved' : 'overspent'}</span>
        </Tile>
      )}
      {!isSingleMonth(period) && <Tile label="Average per month" value={eur(kpis.averagePerMonth)} />}
      <Tile label={`${source.itemNoun[0].toUpperCase()}${source.itemNoun.slice(1)}s`} value={String(kpis.itemCount)} />
      {model.heldApart && (
        <Tile label={model.heldApart.label} value={eur(model.heldApart.outstandingCents)}>
          <span className="muted">
            {eur(model.heldApart.paidCents)} paid · {eur(model.heldApart.refundedCents)} back in this period
          </span>
        </Tile>
      )}
    </div>
  );
};

const Tile = ({ label, value, children }: { label: string; value: string; children?: ReactNode }) => (
  <Card>
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {children && <div className="kpi-foot">{children}</div>}
    </div>
  </Card>
);
