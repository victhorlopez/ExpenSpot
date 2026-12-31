/**
 * ExpenSpot UI kit: the only components pages may use for controls and surfaces.
 * The API is ours and library-neutral (no Tailwind classes or Radix types leak
 * out), so swapping shadcn/Tailwind for something else means rewriting this
 * file, not the pages.
 */
import { Funnel } from 'lucide-react';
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
import { cn } from './lib/utils';

/* ---------- Buttons (Material 3 variants) ---------- */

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
    className={cn('rounded-full px-5 font-medium tracking-[0.01em]', variant === 'text' && 'px-3 text-primary')}
    {...props}
  />
);

export const IconButton = ({ label, ...props }: Omit<ButtonProps, 'variant' | 'size' | 'aria-label'> & { label: string }) => (
  <ShButton variant="ghost" size="icon-sm" className="rounded-full" aria-label={label} title={label} {...props} />
);

/** A text-only button that reads like a link (table headers, "show more"). */
export const LinkButton = (props: Omit<ComponentProps<'button'>, 'className' | 'style'>) => (
  <button
    type="button"
    className="cursor-pointer text-left text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring rounded-sm"
    {...props}
  />
);

/** Opens and closes a filter panel; shows how many filters are active. */
export const FilterButton = ({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) => (
  <Button variant={open || count > 0 ? 'tonal' : 'outlined'} aria-expanded={open} onClick={onClick}>
    <Funnel aria-hidden />
    Filters{count > 0 && ` (${count})`}
  </Button>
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
      'min-w-0 gap-4 rounded-2xl py-0',
      variant === 'filled'
        ? 'border-outline-variant/50 bg-card shadow-[var(--elevation-1)]'
        : 'bg-transparent shadow-none',
      padded && 'p-5',
    )}
  >
    {(title || actions) && (
      <div className="flex items-center justify-between gap-3">
        {title && <h2 className="text-[0.95rem] font-semibold tracking-tight">{title}</h2>}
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
      tone === 'error' && 'bg-error-container text-on-error-container',
      tone === 'warning' && 'bg-warning-container text-on-warning-container',
      tone === 'info' && 'bg-secondary text-secondary-foreground',
    )}
  >
    <div className="col-span-2 flex flex-wrap items-center gap-3">{children}</div>
  </ShAlert>
);

export const Chip = ({ children }: { children: ReactNode }) => (
  <Badge variant="outline" className="rounded-lg px-3 py-1 text-sm font-normal">{children}</Badge>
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
      className={cn('h-10 bg-transparent', WIDTH[width], align === 'right' && 'text-right tabular-nums')}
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
      <SelectTrigger size={size === 'sm' ? 'sm' : 'default'} aria-label={ariaLabel ?? label} className={cn(size === 'md' && 'h-10', 'min-w-36')}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((o) => (
          <SelectItem key={o.value || EMPTY} value={o.value || EMPTY}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </ShSelect>
  );
  if (!label) return control;
  return (
    <div className="grid gap-1 text-sm text-muted-foreground">
      <span>{label}</span>
      {control}
    </div>
  );
};

export const Checkbox = ({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) => (
  <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
    <ShCheckbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
    {label}
  </label>
);

/** Material 3 segmented button: one choice out of a few. */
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
        className="h-10 px-4 first:rounded-l-full last:rounded-r-full data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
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
  <TableRow ref={rowRef} data-index={index} className={cn(tone === 'sub' && 'bg-muted/40 text-sm', tone === 'highlight' && 'bg-warning-container/60')}>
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
  cn(numeric && 'text-right tabular-nums', muted && 'text-muted-foreground', tone && `amount-${tone}`);

export const Th = ({ children, numeric }: CellProps) => (
  <TableHead className={cn('text-muted-foreground', numeric && 'text-right')}>{children}</TableHead>
);
export const Td = ({ children, colSpan, ...rest }: CellProps) => (
  <TableCell colSpan={colSpan} className={cellClass(rest)}>{children}</TableCell>
);
