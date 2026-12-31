import { Card, LinkButton, MultiLineChart, SegmentedButtons, seriesColor, StatTile, Table, TBody, Td, Text, Th, THead, Tr } from '@kit';
import { useState } from 'react';
import type { InvestmentOutlook } from '../../application/ports/in';
import { HORIZONS, project, SCENARIOS, type Horizon, type MonthlySavings } from '../../domain/projection';
import { useI18n } from '../i18n/useI18n';

/** Where saving the same amount every month could lead, at three different returns. */
export const Projections = ({ outlook, savings }: { outlook: InvestmentOutlook; savings: MonthlySavings }) => {
  const { t, eur, eurShort, eurWhole, monthLabel, periodLabel } = useI18n();
  const [years, setYears] = useState<Horizon>(10);
  const [asTable, setAsTable] = useState(false);
  const points = project({ startCents: outlook.startCents, monthlyCents: savings.cents, from: outlook.currentMonth, years });
  const end = points[points.length - 1];
  const series = SCENARIOS.map((s, i) => ({
    id: s.id,
    name: t.investments.scenario(t.investments.scenarios[s.id], Math.round(s.yearlyReturn * 100)),
    color: seriesColor(i),
  }));

  return (
    <>
      <div>
        <SegmentedButtons
          aria-label={t.investments.horizon}
          value={String(years)}
          onChange={(v) => setYears(Number(v) as Horizon)}
          options={HORIZONS.map((h) => ({ value: String(h), label: t.investments.years(h) }))}
        />
      </div>
      <div className="kpis">
        <StatTile label={t.investments.monthlySavings} value={eur(savings.cents)} note={t.investments.averageOf(periodLabel(savings.period))} />
        {series.map((s) => (
          <StatTile key={s.id} label={s.name} value={eurWhole(end.cents[s.id])} note={t.investments.putIn(eurWhole(end.contributedCents))} />
        ))}
      </div>
      <Card
        title={t.investments.projections}
        actions={<LinkButton onClick={() => setAsTable((v) => !v)}>{asTable ? t.dashboard.showChart : t.dashboard.showTable}</LinkButton>}
      >
        {asTable ? (
          <div className="table-scroll">
            <Table>
              <THead>
                <Tr>
                  <Th>{t.dashboard.month}</Th>
                  <Th numeric>{t.investments.contributed}</Th>
                  {series.map((s) => <Th key={s.id} numeric>{s.name}</Th>)}
                </Tr>
              </THead>
              <TBody>
                {points.map((p) => (
                  <Tr key={p.month}>
                    <Td>{monthLabel(p.month)}</Td>
                    <Td numeric>{eurWhole(p.contributedCents)}</Td>
                    {series.map((s) => <Td key={s.id} numeric>{eurWhole(p.cents[s.id])}</Td>)}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        ) : (
          <MultiLineChart
            data={points.map((p) => ({ label: monthLabel(p.month), values: p.cents }))}
            series={series}
            format={eurWhole}
            formatAxis={eurShort}
          />
        )}
        <Text muted>{t.investments.disclaimer}</Text>
      </Card>
    </>
  );
};
