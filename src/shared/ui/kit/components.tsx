/**
 * MyAppSpot UI kit: text, controls and surfaces. The API is ours and library-neutral (no Tailwind classes or Radix types leak
 * out), so swapping shadcn/Tailwind for something else means rewriting this
 * file, not the pages.
 */
import type { ComponentProps, ReactNode, Ref } from 'react';
import { Alert as ShAlert } from './shadcn/alert';
import { Badge } from './shadcn/badge';
import { Button as ShButton } from './shadcn/button';
import { Card as ShCard } from './shadcn/card';
import { Checkbox as ShCheckbox } from './shadcn/checkbox';
import { Input } from './shadcn/input';
import { Select as ShSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from './shadcn/select';
import {
  Table as ShTable,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './shadcn/table';
import { ToggleGroup, ToggleGroupItem } from './shadcn/toggle-group';
import { Icon, type IconName } from './Icon';
import { cn } from './lib/utils';

/* ---------- Text ---------- */

export const PageTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="text-2xl font-bold tracking-tight md:text-[2rem] md:leading-tight">{children}</h1>
);

/** Text that differs from the default: quieter, smaller, or cut short. */
export const Text = ({
  as: As = 'span',
  muted,
  small,
  lines,
  ...props
}: Omit<ComponentProps<'span'>, 'className' | 'style' | 'ref'> & {
  as?: 'span' | 'p' | 'div';
  muted?: boolean;
  small?: boolean;
  /** Longest it may get: one line, or two within a readable width. Give the full text as `title`. */
  lines?: 1 | 2;
}) => (
  <As
    className={cn(
      muted && 'font-normal text-muted-foreground',
      small && 'text-[0.8rem]',
      lines === 1 && 'min-w-0 truncate',
      lines === 2 && 'line-clamp-2 max-w-md [overflow-wrap:anywhere] whitespace-normal',
    )}
    {...props}
  />
);

export const ErrorText = (props: Omit<ComponentProps<'span'>, 'className' | 'style'>) => (
  <span className="text-sm text-danger" {...props} />
);

/** Unformatted text as it came from elsewhere. */
export const RawText = ({ children }: { children: ReactNode }) => (
  <pre className="max-h-72 overflow-auto rounded-lg bg-muted p-3 text-[0.8rem] whitespace-pre-wrap">{children}</pre>
);

/* ---------- Buttons ---------- */

export type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text';

const VARIANT = { filled: 'default', tonal: 'secondary', outlined: 'outline', text: 'ghost' } as const;

type ButtonProps = Omit<ComponentProps<'button'>, 'className' | 'style'> & {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** Render the single child (e.g. a router <Link>) with button styling. */
  asChild?: boolean;
};

export const Button = ({ variant = 'filled', size = 'md', ...props }: ButtonProps) => (
  <ShButton
    variant={VARIANT[variant]}
    size={size === 'sm' ? 'sm' : 'default'}
    className={cn(
      'rounded-full px-5 no-underline has-[>svg]:px-4',
      size === 'md' && 'h-10',
      variant === 'filled' && 'font-semibold text-primary-foreground shadow-accent',
      variant === 'tonal' && 'text-secondary-foreground',
      variant === 'outlined' && 'bg-card text-foreground dark:border-border dark:bg-card',
      variant === 'text' && 'px-3 text-primary hover:text-primary has-[>svg]:px-3',
    )}
    {...props}
  />
);

export const IconButton = ({
  icon,
  label,
  ...props
}: Omit<ButtonProps, 'variant' | 'size' | 'aria-label' | 'asChild' | 'children'> & { icon: IconName; label: string }) => (
  <ShButton variant="ghost" size="icon-sm" className="rounded-full text-[length:inherit]" aria-label={label} title={label} {...props}>
    <Icon name={icon} />
  </ShButton>
);

/** A text-only button that reads like a link (table headers, "show more"). */
export const LinkButton = (props: Omit<ComponentProps<'button'>, 'className' | 'style'>) => (
  <button
    type="button"
    className="cursor-pointer text-left text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring rounded-sm"
    {...props}
  />
);

/** Opens and closes a filter panel; shows how many filters are active. */
export const FilterButton = ({ label, open, count, onClick }: { label: string; open: boolean; count: number; onClick: () => void }) => (
  <Button variant={open || count > 0 ? 'tonal' : 'outlined'} aria-expanded={open} onClick={onClick}>
    <Icon name="filter" />
    {label}{count > 0 && ` (${count})`}
  </Button>
);

/** A row's text: cut short until pressed, then shown in full. */
export const ExpandableText = ({
  lead,
  text,
  detail,
  note,
  open,
  onToggle,
}: {
  /** Shown above the text, more prominently. */
  lead?: string;
  text: string;
  /** A small line below the text. */
  detail?: string;
  /** What else opening shows, e.g. "3 items". */
  note?: string;
  open: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    title={text}
    aria-expanded={open}
    onClick={onToggle}
    className="block w-full min-w-0 cursor-pointer rounded-sm text-left [overflow-wrap:anywhere] whitespace-normal outline-ring focus-visible:outline-2 md:max-w-md"
  >
    {lead && <span className={cn('block font-medium', !open && 'max-md:line-clamp-1')}>{lead}</span>}
    <span className={cn('block', lead && 'text-muted-foreground', !open && 'line-clamp-2 max-md:line-clamp-1')}>{text}</span>
    {detail && <span className="block text-[0.8rem] text-muted-foreground">{detail}</span>}
    {note && (
      <span className="flex items-center gap-1 text-[0.8rem] text-primary">
        <Icon name={open ? 'chevron-down' : 'chevron-right'} />
        {note}
      </span>
    )}
  </button>
);

/* ---------- Surfaces ---------- */

export const Card = ({
  title,
  actions,
  children,
  variant = 'filled',
  padded = true,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  variant?: 'filled' | 'outlined';
  padded?: boolean;
}) => (
  <ShCard
    className={cn(
      'min-w-0 gap-4 rounded-card py-0',
      variant === 'filled' ? 'bg-card shadow-card' : 'bg-transparent shadow-none',
      padded && 'p-5 md:p-6',
    )}
  >
    {(title || actions) && (
      <div className="flex items-center justify-between gap-3">
        {title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </ShCard>
);

export const Banner = ({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'error'; children: ReactNode }) => (
  <ShAlert
    role={tone === 'error' ? 'alert' : 'status'}
    className={cn(
      'rounded-xl border-0',
      tone === 'error' && 'bg-danger-soft text-on-danger-soft',
      tone === 'warning' && 'bg-warning-soft text-on-warning-soft',
      tone === 'info' && 'bg-secondary text-secondary-foreground',
    )}
  >
    <div className="col-span-2 flex flex-wrap items-center gap-3">{children}</div>
  </ShAlert>
);

/** Asks for something before the rest of the app can be used. */
export const Modal = ({ title, onEscape, children }: { title: string; onEscape?: () => void; children: ReactNode }) => (
  <div
    className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-scrim p-4"
    onKeyDown={(e) => e.key === 'Escape' && onEscape?.()}
  >
    <div className="w-full max-w-md" role="dialog" aria-modal="true" aria-label={title}>
      <Card title={title}>{children}</Card>
    </div>
  </div>
);

export const EmptyState = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <Card>
    <div className="grid justify-items-center gap-3 py-8 text-center">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="text-muted-foreground">{children}</p>
      {action}
    </div>
  </Card>
);

export const Chip = ({ children }: { children: ReactNode }) => (
  <Badge variant="outline" className="rounded-full bg-card px-3 py-1 text-sm font-normal">{children}</Badge>
);

/* ---------- Form controls ---------- */

type TextFieldProps = Omit<ComponentProps<'input'>, 'className' | 'style'> & {
  label?: string;
  width?: 'auto' | 'full' | 'narrow' | 'amount';
  align?: 'left' | 'right';
};

const WIDTH = { auto: 'w-auto', full: 'w-full', narrow: 'w-16', amount: 'w-28' };

export const TextField = ({ label, width = 'auto', align = 'left', ...props }: TextFieldProps) => {
  const input = (
    <Input
      className={cn('h-10 rounded-full bg-card dark:bg-card', width === 'narrow' ? 'px-3' : 'px-4', WIDTH[width], align === 'right' && 'text-right tabular-nums')}
      {...props}
    />
  );
  if (!label) return input;
  return (
    <label className="grid gap-1 text-sm text-muted-foreground">
      {label}
      {input}
    </label>
  );
};

export interface Option {
  value: string;
  label: string;
  /** Listed, but cannot be chosen. */
  disabled?: boolean;
}

// Radix Select reserves "" for "no value"; we allow "" as a normal option value (e.g. "All").
const EMPTY = '__empty__';

export const Select = ({
  value,
  onChange,
  options,
  label,
  placeholder,
  size = 'md',
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  label?: string;
  placeholder?: string;
  size?: 'md' | 'sm';
  'aria-label'?: string;
}) => {
  // "" with no matching option means "nothing chosen": Radix then shows the placeholder.
  const hasEmptyOption = options.some((o) => o.value === '');
  const control = (
    <ShSelect
      value={value === '' ? (hasEmptyOption ? EMPTY : '') : value}
      onValueChange={(v) => onChange(v === EMPTY ? '' : v)}
    >
      <SelectTrigger size={size === 'sm' ? 'sm' : 'default'} aria-label={ariaLabel ?? label} className={cn('rounded-full bg-card dark:bg-card', label ? 'w-full min-w-0' : 'min-w-36', size === 'md' && 'px-4 data-[size=default]:h-10')}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((o) => (
          <SelectItem key={o.value || EMPTY} value={o.value || EMPTY} disabled={o.disabled}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </ShSelect>
  );
  if (!label) return control;
  return (
    <div className="grid min-w-0 gap-1 text-sm text-muted-foreground">
      <span>{label}</span>
      {control}
    </div>
  );
};

export const Checkbox = ({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) => (
  <label className="inline-flex cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default">
    <ShCheckbox checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} />
    {label}
  </label>
);

/** One choice out of a few. */
export const SegmentedButtons = ({
  value,
  onChange,
  options,
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  'aria-label'?: string;
}) => (
  <ToggleGroup
    type="single"
    variant="outline"
    value={value}
    onValueChange={(v) => v && onChange(v)}
    aria-label={ariaLabel}
    className="rounded-full"
  >
    {options.map((o) => (
      <ToggleGroupItem
        key={o.value}
        value={o.value}
        className="h-10 px-4 data-[spacing=0]:first:rounded-l-full data-[spacing=0]:last:rounded-r-full data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
      >
        {o.label}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
);

/* ---------- Tables ---------- */

export const Table = ({ children }: { children: ReactNode }) => <ShTable>{children}</ShTable>;
export const THead = ({ children }: { children: ReactNode }) => <TableHeader>{children}</TableHeader>;
export const TBody = ({ children }: { children: ReactNode }) => <TableBody>{children}</TableBody>;
export const TFoot = ({ children }: { children: ReactNode }) => (
  <TableFooter className="bg-transparent font-medium">{children}</TableFooter>
);
export const Tr = ({
  children,
  tone,
  index,
  rowRef,
}: {
  children: ReactNode;
  tone?: 'sub' | 'highlight';
  /** For virtual lists: the row's position and a ref to measure its height. */
  index?: number;
  rowRef?: Ref<HTMLTableRowElement>;
}) => (
  <TableRow ref={rowRef} data-index={index} className={cn(tone === 'sub' && 'bg-muted/40 text-sm', tone === 'highlight' && 'bg-warning-soft/60')}>
    {children}
  </TableRow>
);

/** Empty space standing in for the rows a virtual list leaves out. */
export const SpacerRow = ({ height, colSpan }: { height: number; colSpan: number }) =>
  height > 0 ? (
    <tr aria-hidden style={{ display: 'table-row', padding: 0 }}>
      <td colSpan={colSpan} style={{ height, padding: 0 }} />
    </tr>
  ) : null;

type CellProps = { children?: ReactNode; numeric?: boolean; muted?: boolean; colSpan?: number; tone?: 'in' | 'out' };

const cellClass = ({ numeric, muted, tone }: CellProps) =>
  cn(numeric && 'text-right tabular-nums', muted && 'text-muted-foreground', tone === 'in' && 'text-good', tone === 'out' && 'text-danger');

export const Th = ({ children, numeric }: CellProps) => (
  <TableHead className={cn('text-muted-foreground', numeric && 'text-right')}>{children}</TableHead>
);
export const Td = ({ children, colSpan, ...rest }: CellProps) => (
  <TableCell colSpan={colSpan} className={cellClass(rest)}>{children}</TableCell>
);
