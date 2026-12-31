import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { Button, IconButton, type Option } from './components';
import { cn } from './lib/utils';

const monthName = (key: string, month: 'short' | 'long') =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month,
    timeZone: 'UTC',
    ...(month === 'long' && { year: 'numeric' }),
  });

/**
 * A button opening a calendar of months (keys are YYYY-MM). The first pick
 * selects that month right away; the second extends it to a range, in either
 * direction. Picking the same month twice keeps just that month.
 */
export const MonthRangePicker = ({
  from,
  to,
  max,
  label,
  presets,
  onChange,
  onPreset,
  onReset,
}: {
  from: string;
  to: string;
  /** Last month that can be picked. */
  max: string;
  /** Text on the button. */
  label: string;
  /** Shortcuts listed under the months. */
  presets: readonly Option[];
  onChange: (from: string, to: string) => void;
  onPreset: (value: string) => void;
  onReset: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(to.slice(0, 4)));
  /** First month picked since opening; the next pick ends the range. */
  const [start, setStart] = useState<string | null>(null);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setStart(null);
    if (next) setYear(Number(to.slice(0, 4)));
  };
  const pick = (month: string) => {
    if (!start) {
      setStart(month);
      onChange(month, month);
      return;
    }
    onChange(month < start ? month : start, month < start ? start : month);
    onOpenChange(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        aria-label={`Period: ${label}`}
        className="inline-flex h-10 min-w-44 cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm whitespace-nowrap shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {label}
        <ChevronDown aria-hidden className="size-4 opacity-50" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          collisionPadding={12}
          aria-label="Choose months"
          className="z-50 grid w-72 gap-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-md outline-none"
        >
          <div className="flex items-center justify-between">
            <IconButton label="Previous year" onClick={() => setYear(year - 1)}><ChevronLeft /></IconButton>
            <span className="text-sm font-semibold">{year}</span>
            <IconButton label="Next year" disabled={year >= Number(max.slice(0, 4))} onClick={() => setYear(year + 1)}><ChevronRight /></IconButton>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const month = `${year}-${String(i + 1).padStart(2, '0')}`;
              const end = month === from || month === to;
              const inside = month > from && month < to;
              return (
                <button
                  key={month}
                  type="button"
                  disabled={month > max}
                  aria-label={monthName(month, 'long')}
                  aria-pressed={end || inside}
                  onClick={() => pick(month)}
                  className={cn(
                    'h-10 cursor-pointer rounded-md text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-40',
                    end ? 'bg-primary text-primary-foreground' : inside ? 'bg-secondary text-secondary-foreground' : 'enabled:hover:bg-muted',
                  )}
                >
                  {monthName(month, 'short')}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {start ? 'Pick another month for a range' : 'Pick a month'}
            </span>
            <Button variant="text" size="sm" onClick={() => { onReset(); onOpenChange(false); }}>Reset</Button>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t pt-3" role="group" aria-label="Quick select">
            {presets.map((o) => (
              <Button key={o.value} variant="outlined" size="sm" onClick={() => { onPreset(o.value); onOpenChange(false); }}>{o.label}</Button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
