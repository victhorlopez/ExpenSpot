import { IconButton, MonthRangePicker } from '@kit';
import { addMonths, period, presetPeriod, type Period, type PeriodPreset } from '../../../../domain/period';
import { useI18n } from '../i18n/I18nContext';
import { currentMonth } from './usePeriod';

// "This month" is the calendar's Reset button.
const PRESETS = [
  { value: 'last-month', text: 'lastMonth' },
  { value: 'last-3', text: 'last3' },
  { value: 'ytd', text: 'yearToDate' },
  { value: 'last-12', text: 'last12' },
] as const satisfies readonly { value: PeriodPreset; text: string }[];

export const PeriodPicker = ({ value, onChange }: { value: Period; onChange: (p: Period) => void }) => {
  const { t, locale, periodLabel } = useI18n();
  const today = currentMonth();
  const shift = (n: number) => onChange(period(addMonths(value.from, n), addMonths(value.to, n)));
  return (
    <div className="period-picker" role="group" aria-label={t.common.period}>
      <div className="stepper">
        <IconButton icon="chevron-left" label={t.period.monthBack} onClick={() => shift(-1)} />
        <MonthRangePicker
          from={value.from}
          to={value.to}
          max={today}
          label={periodLabel(value)}
          presets={PRESETS.map(({ value: v, text }) => ({ value: v, label: t.period[text] }))}
          locale={locale}
          texts={{ ...t.period, button: t.period.ariaLabel(periodLabel(value)) }}
          onChange={(from, to) => onChange(period(from, to))}
          onPreset={(v) => onChange(presetPeriod(v as PeriodPreset, today))}
          onReset={() => onChange(period(today))}
        />
        <IconButton icon="chevron-right" label={t.period.monthForward} disabled={value.to >= today} onClick={() => shift(1)} />
      </div>
    </div>
  );
};
