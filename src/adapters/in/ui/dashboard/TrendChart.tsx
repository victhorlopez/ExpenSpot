import { AreaChart, Card, LinkButton, StackedBarChart, Table, TBody, Td, Th, THead, Tr } from '@kit';
import { useState } from 'react';
import type { DashboardModel } from '../../../../application/ports/in';
import { categoryColor } from '../common/colors';
import { dayLabel, eur, eurShort, monthLabel } from '../common/format';

/**
 * A range shows monthly spend stacked by category; a single month shows the
 * running total day by day (how fast the month is being spent).
 */
export const TrendChart = ({ model }: { model: DashboardModel }) => {
  const [asTable, setAsTable] = useState(false);
  const monthly = model.granularity === 'month';
  // Stack order = fixed category order, so colours and positions stay stable across periods.
  const present = model.categories.filter((c) => model.trend.some((t) => (t.byCategory[c.id] ?? 0) > 0));
  const data = model.trend.map((t) => ({ ...t, label: monthly ? monthLabel(t.key) : dayLabel(t.key) }));

  return (
    <Card
      title={monthly ? 'Monthly spending' : 'Spending through the month'}
      actions={<LinkButton onClick={() => setAsTable((v) => !v)}>{asTable ? 'Show chart' : 'Show as table'}</LinkButton>}
    >
      {asTable ? (
        <div className="table-scroll">
          <Table>
            <THead>
              <Tr>
                <Th>{monthly ? 'Month' : 'Day'}</Th>
                {monthly && present.map((c) => <Th key={c.id} numeric>{c.name}</Th>)}
                <Th numeric>{monthly ? 'Total' : 'Spent that day'}</Th>
                {!monthly && <Th numeric>Running total</Th>}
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
          series={present.map((c) => ({ id: c.id, name: c.name, color: categoryColor(model.categories, c.id) }))}
          format={eur}
          formatAxis={eurShort}
        />
      ) : (
        <AreaChart
          data={data.map((d) => ({ label: d.label, value: d.cumulative }))}
          name="Spent so far"
          format={eur}
          formatAxis={eurShort}
        />
      )}
    </Card>
  );
};
