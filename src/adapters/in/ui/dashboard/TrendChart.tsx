import { AreaChart, Card, LinkButton, StackedBarChart, Table, TBody, Td, Th, THead, Tr } from '@kit';
import { useState } from 'react';
import type { DashboardModel } from '../../../../application/ports/in';
import { categoryColor } from '../common/colors';
import { useI18n } from '../i18n/I18nContext';

/**
 * A range shows monthly spend stacked by category; a single month shows the
 * running total day by day (how fast the month is being spent).
 */
export const TrendChart = ({ model }: { model: DashboardModel }) => {
  const { t, eur, eurShort, dayLabel, monthLabel, categoryLabel } = useI18n();
  const [asTable, setAsTable] = useState(false);
  const monthly = model.granularity === 'month';
  // Stack order = fixed category order, so colours and positions stay stable across periods.
  const present = model.categories.filter((c) => model.trend.some((p) => (p.byCategory[c.id] ?? 0) > 0));
  const data = model.trend.map((p) => ({ ...p, label: monthly ? monthLabel(p.key) : dayLabel(p.key) }));

  return (
    <Card
      title={monthly ? t.dashboard.monthlySpending : t.dashboard.dailySpending}
      actions={<LinkButton onClick={() => setAsTable((v) => !v)}>{asTable ? t.dashboard.showChart : t.dashboard.showTable}</LinkButton>}
    >
      {asTable ? (
        <div className="table-scroll">
          <Table>
            <THead>
              <Tr>
                <Th>{monthly ? t.dashboard.month : t.dashboard.day}</Th>
                {monthly && present.map((c) => <Th key={c.id} numeric>{categoryLabel(c)}</Th>)}
                <Th numeric>{monthly ? t.dashboard.total : t.dashboard.spentThatDay}</Th>
                {!monthly && <Th numeric>{t.dashboard.runningTotal}</Th>}
              </Tr>
            </THead>
            <TBody>
              {data.map((d) => (
                <Tr key={d.key}>
                  <Td>{d.label}</Td>
                  {monthly && present.map((c) => <Td key={c.id} numeric>{eur(d.byCategory[c.id] ?? 0)}</Td>)}
                  <Td numeric>{eur(d.total)}</Td>
                  {!monthly && <Td numeric>{eur(d.cumulative)}</Td>}
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : monthly ? (
        <StackedBarChart
          data={data.map((d) => ({ label: d.label, values: d.byCategory }))}
          series={present.map((c) => ({ id: c.id, name: categoryLabel(c), color: categoryColor(model.categories, c.id) }))}
          format={eur}
          formatAxis={eurShort}
        />
      ) : (
        <AreaChart
          data={data.map((d) => ({ label: d.label, value: d.cumulative }))}
          name={t.dashboard.spentSoFar}
          format={eur}
          formatAxis={eurShort}
        />
      )}
    </Card>
  );
};
