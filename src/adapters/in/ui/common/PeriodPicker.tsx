import { IconButton, SegmentedButtons, Select, TextField } from '@kit';
import { addMonths, isSingleMonth, period, presetPeriod, type Period, type PeriodPreset } from '../../../../domain/period';
import { periodLabel } from './format';
import { currentMonth } from './usePeriod';

const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-3', label: 'Last 3 months' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'last-12', label: 'Last 12 months' },
];

export const PeriodPicker = ({ value, onChange }: { value: Period; onChange: (p: Period) => void }) => {
  const single = isSingleMonth(value);
  const today = currentMonth();
  return (
    <div className="period-picker" role="group" aria-label="Period">
      <SegmentedButtons
        aria-label="Month or range"
        value={single ? 'month' : 'range'}
        options={[{ value: 'month', label: 'Month' }, { value: 'range', label: 'Range' }]}
        onChange={(v) => onChange(v === 'month' ? period(value.to) : period(addMonths(value.from, -2), value.from))}
      />
      {single ? (
        <div className="stepper">
          <IconButton label="Previous month" onClick={() => onChange(period(addMonths(value.from, -1)))}>‹</IconButton>
          <TextField type="month" value={value.from} max={today} aria-label="Month" onChange={(e) => e.target.value && onChange(period(e.target.value))} />
          <IconButton label="Next month" disabled={value.from >= today} onClick={() => onChange(period(addMonths(value.from, 1)))}>›</IconButton>
        </div>
      ) : (
        <div className="stepper">
          <TextField type="month" value={value.from} max={today} aria-label="From month" onChange={(e) => e.target.value && onChange(period(e.target.value, value.to))} />
          <span className="muted">to</span>
          <TextField type="month" value={value.to} max={today} aria-label="To month" onChange={(e) => e.target.value && onChange(period(value.from, e.target.value))} />
        </div>
      )}
      <Select
        aria-label="Quick select"
        value=""
        placeholder="Quick select"
        options={PRESETS}
        onChange={(v) => v && onChange(presetPeriod(v as PeriodPreset, today))}
      />
      <span className="period-label">{periodLabel(value)}</span>
    </div>
  );
};
