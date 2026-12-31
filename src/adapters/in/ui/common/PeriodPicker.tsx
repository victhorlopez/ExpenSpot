import { IconButton, MonthRangePicker } from '@kit';
import { addMonths, period, presetPeriod, type Period, type PeriodPreset } from '../../../../domain/period';
import { periodLabel } from './format';
import { currentMonth } from './usePeriod';

// "This month" is the calendar's Reset button.
const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'last-month', label: 'Last month' },
  { value: 'last-3', label: 'Last 3 months' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'last-12', label: 'Last 12 months' },
];

export const PeriodPicker = ({ value, onChange }: { value: Period; onChange: (p: Period) => void }) => {
  const today = currentMonth();
  const shift = (n: number) => onChange(period(addMonths(value.from, n), addMonths(value.to, n)));
  return (
    <div className="period-picker" role="group" aria-label="Period">
      <div className="stepper">
        <IconButton icon="chevron-left" label="One month back" onClick={() => shift(-1)} />
        <MonthRangePicker
          from={value.from}
          to={value.to}
          max={today}
          label={periodLabel(value)}
          presets={PRESETS}
          onChange={(from, to) => onChange(period(from, to))}
          onPreset={(v) => onChange(presetPeriod(v as PeriodPreset, today))}
          onReset={() => onChange(period(today))}
        />
        <IconButton icon="chevron-right" label="One month forward" disabled={value.to >= today} onClick={() => shift(1)} />
      </div>
    </div>
  );
};
