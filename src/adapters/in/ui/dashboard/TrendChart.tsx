import { Card, LinkButton, Table, TBody, Td, Th, THead, Tr } from '@kit';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardModel } from '../../../../application/ports/in';
import { categoryColor, categoryName } from '../common/colors';
import { dayLabel, eur, eurShort, monthLabel } from '../common/format';

/** The legend comes after the tooltip in the DOM and would otherwise be drawn over it. Stays below the sticky top bar (10). */
const TOOLTIP_ON_TOP = { zIndex: 1 };

/**
 * A range shows monthly spend stacked by category; a single month shows the
 * running total day by day (how fast the month is being spent).
 */
export const TrendChart = ({ model }: { model: DashboardModel }) => {
  const [asTable, setAsTable] = useState(false);
  const monthly = model.granularity === 'month';
  // Stack order = fixed category order, so colours and positions stay stable across periods.
  const present = model.categories.filter((c) => model.trend.some((t) => (t.byCategory[c.id] ?? 0) > 0));
  const data = model.trend.map((t) => ({
    label: monthly ? monthLabel(t.key) : dayLabel(t.key),
    total: t.total,
    cumulative: t.cumulative,
    ...Object.fromEntries(present.map((c) => [c.id, t.byCategory[c.id] ?? 0])),
  }));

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
              {data.map((d, i) => (
                <Tr key={model.trend[i].key}>
                  <Td>{d.label}</Td>
                  {monthly && present.map((c) => <Td key={c.id} numeric>{eur((d as unknown as Record<string, number>)[c.id])}</Td>)}
                  <Td numeric>{eur(d.total)}</Td>
                  {!monthly && <Td numeric>{eur(d.cumulative)}</Td>}
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : (
        <div className="chart">
          <ResponsiveContainer width="100%" height={280}>
            {monthly ? (
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <YAxis tickFormatter={eurShort} tickLine={false} axisLine={false} width={52} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: 'var(--hover)' }}
                  formatter={(v, id) => [eur(Number(v)), categoryName(model.categories, String(id))]}
                  contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--grid)', borderRadius: 8 }}
                  wrapperStyle={TOOLTIP_ON_TOP}
                  itemSorter={(item) => -Number(item.value)}
                />
                <Legend itemSorter={null} formatter={(id) => <span className="legend-text">{categoryName(model.categories, String(id))}</span>} iconType="circle" iconSize={8} />
                {present.map((c, i) => (
                  <Bar
                    key={c.id}
                    dataKey={c.id}
                    stackId="spend"
                    fill={categoryColor(model.categories, c.id)}
                    stroke="var(--surface-1)"
                    strokeWidth={1}
                    maxBarSize={40}
                    isAnimationActive={false}
                    radius={i === present.length - 1 ? [4, 4, 0, 0] : 0}
                  />
                ))}
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis dataKey="label" tickLine={false} interval="preserveStartEnd" minTickGap={24} axisLine={{ stroke: 'var(--axis)' }} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <YAxis tickFormatter={eurShort} tickLine={false} axisLine={false} width={52} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <Tooltip
                  cursor={{ stroke: 'var(--axis)' }}
                  formatter={(v, key) => [eur(Number(v)), key === 'cumulative' ? 'Spent so far' : 'That day']}
                  contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--grid)', borderRadius: 8 }}
                  wrapperStyle={TOOLTIP_ON_TOP}
                />
                <Line type="monotone" dataKey="cumulative" stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
};
