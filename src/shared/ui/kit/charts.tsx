/** Charts take plain data, names and formatters; the chart library stays in this file. */
import { useId, type ReactElement } from 'react';
import {
  Area,
  AreaChart as ReAreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart as ReLineChart,
  Pie,
  PieChart,
  Rectangle,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type RectangleProps,
} from 'recharts';
import { seriesCss, type SeriesColor } from './series';

type Format = (value: number) => string;

const TICK = { fill: 'var(--ui-text-muted)', fontSize: 12 };
const GRID = { vertical: false, stroke: 'var(--ui-border-strong)', strokeDasharray: '3 5' };
const X_AXIS = { dataKey: 'label', tickLine: false, axisLine: { stroke: 'var(--ui-border-strong)' }, tick: TICK, tickMargin: 8 };
const Y_AXIS = { tickLine: false, axisLine: false, width: 52, tick: TICK };
const TOOLTIP = {
  contentStyle: {
    background: 'var(--ui-surface-raised)',
    border: '1px solid var(--ui-border)',
    borderRadius: 'var(--ui-radius-md)',
    boxShadow: 'var(--ui-shadow-raised)',
    fontSize: 13,
  },
  // The legend comes later in the DOM and would otherwise be drawn over it. Stays below the top bar (10).
  wrapperStyle: { zIndex: 1 },
};

/** Grows with its card to line up with the one next to it, but only so far. */
const Frame = ({ small, children }: { small?: boolean; children: ReactElement }) => (
  <div className={small ? 'relative h-44 w-full' : 'relative max-h-[26rem] min-h-72 w-full flex-1'}>
    <div className="absolute inset-0">
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  </div>
);

/** One value over time. */
export const AreaChart = ({
  data,
  name,
  format,
  formatAxis = format,
}: {
  data: readonly { label: string; value: number }[];
  /** What the value is, shown in the tooltip. */
  name: string;
  format: Format;
  formatAxis?: Format;
}) => {
  const fill = useId();
  return (
    <Frame>
      <ReAreaChart data={[...data]} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ui-accent)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--ui-accent)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID} />
        <XAxis {...X_AXIS} interval="preserveStartEnd" minTickGap={24} />
        <YAxis {...Y_AXIS} tickFormatter={formatAxis} />
        <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--ui-border-strong)' }} formatter={(v) => format(Number(v))} />
        <Area
          type="monotone"
          dataKey="value"
          name={name}
          stroke="var(--ui-accent)"
          strokeWidth={2.5}
          fill={`url(#${fill})`}
          dot={false}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </ReAreaChart>
    </Frame>
  );
};

/** A measure over time, spaced by when it was taken. The axis does not start at zero, so that small changes show. */
export const TimeLineChart = ({
  data,
  name,
  format,
  formatAxis = format,
  formatTime,
  target,
  small,
}: {
  /** `time` in milliseconds, oldest first. */
  data: readonly { time: number; value: number }[];
  name: string;
  format: Format;
  formatAxis?: Format;
  formatTime: Format;
  /** Drawn as a dashed line across. */
  target?: { value: number; label: string };
  /** For a card among others, rather than the main thing on the page. */
  small?: boolean;
}) => (
  <Frame small={small}>
    <ReLineChart data={[...data]} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis {...X_AXIS} dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatTime} minTickGap={32} />
      <YAxis
        {...Y_AXIS}
        tickFormatter={formatAxis}
        domain={[(min: number) => Math.floor(Math.min(min, target?.value ?? min) - 0.5), (max: number) => Math.ceil(Math.max(max, target?.value ?? max) + 0.5)]}
        allowDecimals={false}
      />
      <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--ui-border-strong)' }} labelFormatter={(time) => formatTime(Number(time))} formatter={(v) => format(Number(v))} />
      {target && (
        <ReferenceLine
          y={target.value}
          stroke="var(--ui-text-muted)"
          strokeDasharray="6 4"
          label={{ value: target.label, position: 'insideBottomRight', fill: 'var(--ui-text-muted)', fontSize: 12 }}
        />
      )}
      <Line
        type="linear"
        dataKey="value"
        name={name}
        stroke="var(--ui-accent)"
        strokeWidth={2}
        // Few enough to tell apart; a single one would not show as a line at all.
        dot={data.length <= 31 ? { r: 4, fill: 'var(--ui-accent)', stroke: 'var(--ui-surface)', strokeWidth: 2 } : false}
        activeDot={{ r: 5 }}
        isAnimationActive={false}
      />
    </ReLineChart>
  </Frame>
);

export interface ChartSeries {
  id: string;
  name: string;
  color: SeriesColor;
}

/** Several measures over the same evenly spaced times, to compare how they develop. */
export const MultiLineChart = ({
  data,
  series,
  format,
  formatAxis = format,
}: {
  data: readonly { label: string; values: Readonly<Record<string, number>> }[];
  series: readonly ChartSeries[];
  format: Format;
  formatAxis?: Format;
}) => (
  <Frame>
    <ReLineChart data={[...data]} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis {...X_AXIS} interval="preserveStartEnd" minTickGap={24} />
      <YAxis {...Y_AXIS} width={64} tickFormatter={formatAxis} />
      <Tooltip
        {...TOOLTIP}
        cursor={{ stroke: 'var(--ui-border-strong)' }}
        formatter={(v) => format(Number(v))}
        itemSorter={(item) => -Number(item.value)}
      />
      <Legend
        itemSorter={null}
        formatter={(name) => <span className="text-sm text-muted-foreground">{name}</span>}
        iconType="circle"
        iconSize={8}
        wrapperStyle={{ paddingTop: 12 }}
      />
      {series.map((s) => (
        <Line
          key={s.id}
          type="linear"
          dataKey={(row: (typeof data)[number]) => row.values[s.id] ?? 0}
          name={s.name}
          stroke={seriesCss(s.color)}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      ))}
    </ReLineChart>
  </Frame>
);

/** Totals split into series, stacked in the order given. */
export const StackedBarChart = ({
  data,
  series,
  format,
  formatAxis = format,
}: {
  data: readonly { label: string; values: Readonly<Record<string, number>> }[];
  series: readonly ChartSeries[];
  format: Format;
  formatAxis?: Format;
}) => {
  // Only the topmost piece of each bar has rounded corners, and which one that is differs per bar.
  const rows = data.map((d) => ({ ...d, top: series.filter((s) => (d.values[s.id] ?? 0) > 0).at(-1)?.id }));
  type Row = (typeof rows)[number];
  return (
    <Frame>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis {...X_AXIS} />
        <YAxis {...Y_AXIS} tickFormatter={formatAxis} />
        <Tooltip
          {...TOOLTIP}
          cursor={{ fill: 'var(--ui-hover)' }}
          formatter={(v) => format(Number(v))}
          itemSorter={(item) => -Number(item.value)}
        />
        <Legend
          itemSorter={null}
          formatter={(name) => <span className="text-sm text-muted-foreground">{name}</span>}
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ paddingTop: 12 }}
        />
        {series.map((s) => (
          <Bar
            key={s.id}
            dataKey={(row: Row) => row.values[s.id] ?? 0}
            name={s.name}
            stackId="all"
            fill={seriesCss(s.color)}
            stroke="var(--ui-surface)"
            strokeWidth={1}
            maxBarSize={36}
            isAnimationActive={false}
            shape={(p: unknown) => {
              const props = p as RectangleProps & { payload: Row };
              return <Rectangle {...props} radius={props.payload.top === s.id ? [8, 8, 0, 0] : 0} />;
            }}
          />
        ))}
      </BarChart>
    </Frame>
  );
};

/** Shares of a whole. Show the exact values next to it: a ring alone is hard to read precisely. */
export const DonutChart = ({
  slices,
  format,
  centerLabel,
  centerValue,
}: {
  slices: readonly (ChartSeries & { value: number })[];
  format: Format;
  centerLabel: string;
  centerValue: string;
}) => (
  <div className="relative mx-auto size-44 shrink-0">
    <div className="absolute inset-0 grid place-content-center text-center">
      <span className="text-xs text-muted-foreground">{centerLabel}</span>
      <span className="text-lg font-semibold tracking-tight tabular-nums">{centerValue}</span>
    </div>
    <ResponsiveContainer width="100%" height="100%">
      <PieChart accessibilityLayer={false}>
        <Pie
          data={slices.map((s) => ({ name: s.name, value: s.value }))}
          dataKey="value"
          innerRadius="68%"
          outerRadius="100%"
          startAngle={90}
          endAngle={-270}
          stroke="var(--ui-surface)"
          strokeWidth={2}
          rootTabIndex={-1}
          isAnimationActive={false}
        >
          {slices.map((s) => <Cell key={s.id} fill={seriesCss(s.color)} />)}
        </Pie>
        <Tooltip {...TOOLTIP} formatter={(v) => format(Number(v))} />
      </PieChart>
    </ResponsiveContainer>
  </div>
);
