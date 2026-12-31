import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { cn } from './lib/utils';

export interface CalendarDay {
  readonly id: string;
  /** "Mon" */
  readonly weekday: string;
  /** "28 Dec" */
  readonly date: string;
  readonly title: ReactNode;
  readonly today?: boolean;
  /** Shown quietly, such as a rest day. */
  readonly quiet?: boolean;
  /** Text for the tick of a day that is done. */
  readonly done?: string;
}

/** Seven days side by side, or below each other on a phone. One is chosen. */
export const WeekCalendar = ({ label, days, chosen, onChoose }: { label: string; days: readonly CalendarDay[]; chosen: string; onChoose: (id: string) => void }) => (
  <div role="group" aria-label={label} className="grid gap-2 md:grid-cols-7">
    {days.map((d) => (
      <button
        key={d.id}
        type="button"
        aria-pressed={d.id === chosen}
        aria-current={d.today ? 'date' : undefined}
        onClick={() => onChoose(d.id)}
        className={cn(
          'flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-2.5 text-left outline-none hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-28 md:flex-col md:items-start md:gap-1 md:p-3',
          d.quiet && 'bg-transparent',
          d.id === chosen && 'border-primary ring-1 ring-primary',
        )}
      >
        <span className={cn('w-24 shrink-0 text-sm text-muted-foreground md:w-auto', d.today && 'font-semibold text-primary')}>
          {d.weekday} <span className="whitespace-nowrap">{d.date}</span>
        </span>
        <span className={cn('min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]', d.quiet && 'font-normal text-muted-foreground')}>{d.title}</span>
        {d.done && <span className="flex items-center gap-1 text-sm text-good"><Icon name="check" />{d.done}</span>}
      </button>
    ))}
  </div>
);
