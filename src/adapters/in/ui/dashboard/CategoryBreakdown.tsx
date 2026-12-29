import { Card } from '@kit';
import { Link } from 'react-router';
import type { DashboardModel } from '../../../../application/ports/in';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';

/** Spend per category as horizontal bars: magnitudes compare best on a common baseline. */
export const CategoryBreakdown = ({
  model,
  hrefFor,
}: {
  model: DashboardModel;
  hrefFor?: (categoryId: string) => string | undefined;
}) => {
  const rows = model.byCategory.filter((c) => c.cents > 0);
  const max = Math.max(...rows.map((r) => r.cents), 1);
  const total = model.kpis.spent || 1;
  return (
    <Card title="Spending by category">
      <ul className="hbars">
        {rows.map((r) => {
          const name = categoryName(model.categories, r.categoryId);
          const href = hrefFor?.(r.categoryId);
          const label = (
            <span className="with-swatch">
              <span className="swatch" style={{ background: categoryColor(model.categories, r.categoryId) }} aria-hidden />
              {name}
            </span>
          );
          return (
            <li key={r.categoryId} title={`${name}: ${eur(r.cents)} · ${r.count} item${r.count === 1 ? '' : 's'}`}>
              <span className="hbar-name">{href ? <Link to={href}>{label}</Link> : label}</span>
              <span className="hbar-track">
                <span
                  className="hbar"
                  style={{ width: `${(r.cents / max) * 100}%`, background: categoryColor(model.categories, r.categoryId) }}
                />
              </span>
              <span className="num">{eur(r.cents)}</span>
              <span className="num muted share">{Math.round((r.cents / total) * 100)}%</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
