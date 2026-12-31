/** Components for reaching a daily goal: how far it is, and the amounts that add up to it. They receive finished text. */
import type { ReactNode } from 'react';
import { IconButton, TextField } from './components';
import { Meter, type MeterTone } from './data';
import { cn } from './lib/utils';

const RING_TONE: Record<MeterTone, string> = { ok: 'text-primary', warning: 'text-warning', danger: 'text-danger' };
const RADIUS = 44;
const AROUND = 2 * Math.PI * RADIUS;

/** The main goal: a ring that fills up around what is left. */
export const GoalRing = ({ fraction, tone, value, label, note }: { fraction: number; tone: MeterTone; value: string; label: string; note: string }) => (
  <div className="relative mx-auto size-44 shrink-0">
    <svg aria-hidden viewBox="0 0 100 100" className={cn('size-full -rotate-90', RING_TONE[tone])} fill="none" strokeWidth={8}>
      <circle cx={50} cy={50} r={RADIUS} className="stroke-hover" />
      {fraction > 0 && (
        <circle cx={50} cy={50} r={RADIUS} stroke="currentColor" strokeLinecap="round" strokeDasharray={`${Math.min(1, fraction) * AROUND} ${AROUND}`} />
      )}
    </svg>
    <div className="absolute inset-0 grid place-content-center text-center">
      <span className="text-[2rem] leading-tight font-semibold tracking-tight tabular-nums">{value}</span>
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{note}</span>
    </div>
  </div>
);

/** A smaller goal next to the main one. */
export const GoalBar = ({ label, used, limit, remaining, fraction, tone }: { label: string; used: string; limit: string; remaining: string; fraction: number; tone: MeterTone }) => (
  <div className="grid min-w-0 content-start gap-1.5">
    <span className="text-sm font-medium">{label}</span>
    <Meter fraction={fraction} tone={tone} label={`${label}: ${used} ${limit}`} />
    <span className="text-xs text-muted-foreground tabular-nums">
      <span className="text-sm font-semibold text-foreground">{used}</span> {limit}
    </span>
    <span className="text-xs font-medium tabular-nums">{remaining}</span>
  </div>
);

/** An amount to type, with buttons for a bit less and a bit more. */
export const AmountField = ({
  label,
  unit,
  value,
  onChange,
  onDone,
  less,
  more,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (text: string) => void;
  /** Left the field, or pressed Enter. */
  onDone: () => void;
  /** Without `onClick` there is no less to go to. */
  less: { label: string; onClick?: () => void };
  more: { label: string; onClick: () => void };
}) => (
  <div className="flex items-center gap-1">
    <IconButton icon="minus" label={less.label} disabled={!less.onClick} onClick={less.onClick} />
    <TextField
      width="narrow"
      align="right"
      inputMode="decimal"
      aria-label={label}
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
    <span className="w-7 text-sm text-muted-foreground">{unit}</span>
    <IconButton icon="add" label={more.label} onClick={more.onClick} />
  </div>
);

/** Stays at the bottom of the screen while what it sums up, its parent, is in view. Goes last in it. */
export const StickySummary = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="sticky bottom-3 z-[5] flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl border bg-popover px-4 py-2.5 shadow-raised">
    <span className="font-semibold tabular-nums">{title}</span>
    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">{children}</span>
  </div>
);
