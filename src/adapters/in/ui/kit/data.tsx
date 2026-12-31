/** Components that present figures and lists. They receive finished text; formatting is up to the page. */
import type { ReactNode } from 'react';
import { Card } from './components';
import { Icon, type IconName } from './Icon';
import { cn } from './lib/utils';
import { seriesCss, type SeriesColor } from './series';

/** An icon in a circle tinted with a chart colour. */
export const IconBadge = ({ icon, color }: { icon: IconName; color: SeriesColor }) => (
  <span
    aria-hidden
    className="grid size-9 shrink-0 place-items-center rounded-full text-base"
    style={{ color: seriesCss(color), background: `color-mix(in srgb, ${seriesCss(color)} 16%, transparent)` }}
  >
    <Icon name={icon} />
  </span>
);

/** A dot in a chart colour, followed by what it stands for. */
export const Swatch = ({ color, children }: { color: SeriesColor; children: ReactNode }) => (
  <span className="inline-flex min-w-0 items-center gap-1.5">
    <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: seriesCss(color) }} />
    {children}
  </span>
);

export type MeterTone = 'ok' | 'warning' | 'danger';
const METER_TONE: Record<MeterTone, string> = { ok: 'bg-primary', warning: 'bg-warning', danger: 'bg-danger' };

/** How much of a limit is used. */
export const Meter = ({
  fraction,
  tone,
  label,
  mark,
}: {
  fraction: number;
  tone: MeterTone;
  label: string;
  /** A threshold drawn as a line across the bar. */
  mark?: { fraction: number; label: string };
}) => (
  <div
    role="meter"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(Math.max(0, Math.min(1, fraction)) * 100)}
    aria-valuetext={label}
    aria-label={label}
    className="relative h-2.5 w-full rounded-full bg-hover"
  >
    <div className={cn('h-full rounded-full', METER_TONE[tone])} style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }} />
    {mark && (
      <div title={mark.label} className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground/60" style={{ left: `${mark.fraction * 100}%` }} />
    )}
  </div>
);

export const StatTile = ({
  label,
  value,
  change,
  note,
}: {
  label: string;
  value: string;
  /** Difference with an earlier value; `good` decides the colour, as more is not always better. Leave it out when neither. */
  change?: { direction: 'up' | 'down'; good?: boolean; text: string };
  note?: ReactNode;
}) => (
  <Card>
    <div className="grid gap-1">
      <div className="text-sm font-medium text-muted-foreground">{label}</div>
      <div className="text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums">{value}</div>
      {(change || note) && (
        <div className="flex flex-wrap items-center gap-x-1.5 text-[0.8rem] text-muted-foreground">
          {change && (
            <span className={cn('inline-flex items-center gap-0.5 font-semibold', change.good !== undefined && (change.good ? 'text-good' : 'text-danger'))}>
              <Icon name={change.direction} />
              {change.text}
            </span>
          )}
          {note}
        </div>
      )}
    </div>
  </Card>
);

export interface BarListItem {
  key: string;
  icon: IconName;
  color: SeriesColor;
  /** Text, or a link. */
  label: ReactNode;
  /** Length of the bar, 0 to 1. */
  fraction: number;
  value: string;
  share: string;
  tooltip?: string;
}

/** Magnitudes on a common baseline, which compares more precisely than a ring. */
export const BarList = ({ items }: { items: readonly BarListItem[] }) => (
  <ul className="grid gap-1">
    {items.map((i) => (
      <li key={i.key} title={i.tooltip} className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 text-sm hover:bg-hover">
        <IconBadge icon={i.icon} color={i.color} />
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-medium [&_a]:text-inherit [&_a]:hover:underline">{i.label}</span>
            <span className="whitespace-nowrap tabular-nums">
              {i.value} <span className="inline-block w-9 text-right text-muted-foreground">{i.share}</span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-hover">
            <div className="h-full min-w-1 rounded-full" style={{ width: `${i.fraction * 100}%`, background: seriesCss(i.color) }} />
          </div>
        </div>
      </li>
    ))}
  </ul>
);

export interface ItemListItem {
  key: string;
  icon: IconName;
  color: SeriesColor;
  /** Text, or a link that then covers the whole row. */
  title: ReactNode;
  meta: ReactNode;
  value?: string;
  tooltip?: string;
  /** Icon buttons; on phones they move below the text. */
  actions?: ReactNode;
}

/**
 * Entries in order of importance. `numbered` shows the position, for when the order has an effect.
 * `divided` draws lines between the rows: for full-width lists, where the two ends of a row are far apart.
 */
export const ItemList = ({ items, numbered, divided }: { items: readonly ItemListItem[]; numbered?: boolean; divided?: boolean }) => (
  <ol className={cn('grid', divided ? 'divide-y' : 'gap-0.5')}>
    {items.map((i, n) => (
      <li
        key={i.key}
        title={i.tooltip}
        className={cn('relative flex items-center gap-3 px-1.5 hover:bg-hover', divided ? 'py-3' : 'rounded-lg py-2', i.actions && 'max-sm:flex-wrap')}
      >
        {numbered && <span className="w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{n + 1}</span>}
        <IconBadge icon={i.icon} color={i.color} />
        <div className="grid min-w-0 flex-1">
          <span className="truncate text-[0.95rem] font-medium [&_a]:text-inherit [&_a]:outline-none [&_a]:after:absolute [&_a]:after:inset-0 [&_a]:after:rounded-lg [&_a]:hover:underline [&_a]:focus-visible:after:outline-2 [&_a]:focus-visible:after:outline-ring">
            {i.title}
          </span>
          <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">{i.meta}</span>
        </div>
        {i.value && <span className="text-[0.95rem] font-semibold whitespace-nowrap tabular-nums">{i.value}</span>}
        {i.actions && <div className="flex justify-end gap-1 text-muted-foreground max-sm:basis-full">{i.actions}</div>}
      </li>
    ))}
  </ol>
);

const STATUS_TONE: Record<MeterTone, string> = {
  ok: 'bg-secondary text-secondary-foreground',
  warning: 'bg-warning-soft text-on-warning-soft',
  danger: 'bg-danger-soft text-on-danger-soft',
};

/** A short state in words. */
export const Tag = ({ tone, children }: { tone: MeterTone; children: ReactNode }) => (
  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', STATUS_TONE[tone])}>{children}</span>
);

export interface LimitListItem {
  key: string;
  icon: IconName;
  color: SeriesColor;
  title: string;
  /** Next to the title, e.g. the dates it covers. */
  meta: string;
  tone: MeterTone;
  /** The tone in words. */
  status: string;
  /** Used part of the limit; more than 1 is over it. */
  fraction: number;
  mark?: { fraction: number; label: string };
  used: string;
  /** Follows `used`, e.g. "of €200". */
  limit: string;
  /** Below the bar: how full it is, and what that leaves. */
  usage: string;
  remaining: string;
  actions?: ReactNode;
}

/** Limits and how much of each is used. */
export const LimitList = ({ items }: { items: readonly LimitListItem[] }) => (
  <ul className="grid divide-y">
    {items.map((i) => (
      <li key={i.key} className="flex items-start gap-3 py-5 first:pt-1 last:pb-1">
        <IconBadge icon={i.icon} color={i.color} />
        <div className="grid min-w-0 flex-1 gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">{i.title}</span>
            <Tag tone={i.tone}>{i.status}</Tag>
            <span className="text-xs text-muted-foreground">{i.meta}</span>
            <span className="whitespace-nowrap tabular-nums sm:ml-auto">
              <span className="text-lg font-semibold tracking-tight">{i.used}</span>{' '}
              <span className="text-sm text-muted-foreground">{i.limit}</span>
            </span>
          </div>
          <Meter fraction={i.fraction} tone={i.tone} label={i.usage} mark={i.mark} />
          <div className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground tabular-nums">
            <span>{i.usage}</span>
            <span className={cn('font-medium', i.tone === 'danger' ? 'text-danger' : 'text-foreground')}>{i.remaining}</span>
          </div>
          {i.actions && <div className="-mb-1 flex justify-end gap-1 text-muted-foreground sm:hidden">{i.actions}</div>}
        </div>
        {i.actions && <div className="flex gap-1 text-muted-foreground max-sm:hidden">{i.actions}</div>}
      </li>
    ))}
  </ul>
);

export interface DisclosureListItem {
  key: string;
  icon: IconName;
  color: SeriesColor;
  title: string;
  meta: ReactNode;
  value: string;
  /** Shown below the row while it is open. */
  details: ReactNode;
}

/** Rows that open to show their details, one at a time. */
export const DisclosureList = ({
  items,
  open,
  onToggle,
}: {
  items: readonly DisclosureListItem[];
  /** Key of the open row. */
  open: string | null;
  onToggle: (key: string | null) => void;
}) => (
  <ul className="grid divide-y">
    {items.map((i) => {
      const isOpen = open === i.key;
      return (
        <li key={i.key} className="min-w-0">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => onToggle(isOpen ? null : i.key)}
            className="flex w-full cursor-pointer items-center gap-3 px-1.5 py-3 text-left outline-none hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <IconBadge icon={i.icon} color={i.color} />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="truncate font-medium">{i.title}</span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">{i.meta}</span>
            </span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{i.value}</span>
            <span className="text-muted-foreground"><Icon name={isOpen ? 'chevron-down' : 'chevron-right'} /></span>
          </button>
          {isOpen && <div className="grid gap-4 px-1.5 pt-1 pb-5 sm:pl-[3.375rem] [&>*]:min-w-0">{i.details}</div>}
        </li>
      );
    })}
  </ul>
);
