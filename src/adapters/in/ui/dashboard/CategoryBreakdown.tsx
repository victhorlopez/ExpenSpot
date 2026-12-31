import { BarList, Card, DonutChart, LinkButton } from '@kit';
import { useState } from 'react';
import { Link } from 'react-router';
import type { DashboardModel } from '../../../../application/ports/in';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';

/** Categories listed before "Show more"; the ring sums up the others in one grey slice. */
const TOP = 5;

/** Spend per category: a ring for the overall picture, bars to compare precisely and to click. */
export const CategoryBreakdown = ({
  model,
  hrefFor,
}: {
  model: DashboardModel;
  hrefFor?: (categoryId: string) => string | undefined;
}) => {
  const [showAll, setShowAll] = useState(false);
  const rows = model.byCategory
    .filter((c) => c.cents > 0)
    .map((c) => ({
      ...c,
      name: categoryName(model.categories, c.categoryId),
      color: categoryColor(model.categories, c.categoryId),
    }));
  const max = Math.max(...rows.map((r) => r.cents), 1);
  const total = model.kpis.spent || 1;
  // Hiding a single category would save no space: its "Show more" is as tall.
  const collapsible = rows.length > TOP + 1;
  const shown = collapsible && !showAll ? rows.slice(0, TOP) : rows;
  const rest = rows.slice(shown.length);
  const restCents = rest.reduce((s, r) => s + r.cents, 0);
  return (
    <Card title="Spending by category">
      <div className="ring-and-list">
        <DonutChart
          slices={[
            ...shown.map((r) => ({ id: r.categoryId, name: r.name, color: r.color, value: r.cents })),
            ...(rest.length ? [{ id: 'rest', name: `${rest.length} more`, color: 'other' as const, value: restCents }] : []),
          ]}
          format={eur}
          centerLabel="Spent"
          centerValue={eur(model.kpis.spent)}
        />
        <BarList
          items={shown.map((r) => {
            const href = hrefFor?.(r.categoryId);
            return {
              key: r.categoryId,
              icon: categoryIcon(r.categoryId),
              color: r.color,
              label: href ? <Link to={href}>{r.name}</Link> : r.name,
              fraction: r.cents / max,
              value: eur(r.cents),
              share: `${Math.round((r.cents / total) * 100)}%`,
              tooltip: `${r.name}: ${eur(r.cents)} · ${r.count} item${r.count === 1 ? '' : 's'}`,
            };
          })}
        />
      </div>
      {collapsible && (
        <div className="row end">
          <LinkButton aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `Show ${rest.length} more · ${eur(restCents)}`}
          </LinkButton>
        </div>
      )}
    </Card>
  );
};
